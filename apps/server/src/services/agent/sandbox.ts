import { ModalClient, OutboundPolicy, OutboundRoute, type Image } from 'modal';

// A throwaway computer in Modal's cloud holding a copy of the PR's code. Nothing runs on this machine.
// The AI reads, edits and runs commands only in there. No secrets go in: the server downloads the
// code and sends it over, so not even a GitHub token is needed inside.

const APP_NAME = 'trail';
const WORKSPACE = '/workspace';

const CPUS = 2;
const MEMORY_MIB = 4096;

// Modal shuts the sandbox down by itself after this, even if the server dies and never stops it,
// so a crash can't leave one running up a bill
const MAX_LIFETIME_MS = 30 * 60 * 1000;
const MAX_IDLE_MS = 10 * 60 * 1000;

const INSTALL_TIMEOUT_SECONDS = 5 * 60;
const DEFAULT_TIMEOUT_SECONDS = 60;

const DEFAULT_MAX_OUTPUT = 200_000;

export type CommandResult = {
  // 124 = stopped for taking too long
  exitCode: number;
  // What it printed (stdout and stderr together); the middle is dropped when there's too much
  output: string;
  truncated: boolean;
};

type ExecOptions = { stdin?: string; timeoutSeconds?: number; maxOutput?: number };

export type Sandbox = {
  // Runs a program inside the sandbox. Arguments are passed as they are, with no shell in between.
  exec: (command: string[], options?: ExecOptions) => Promise<CommandResult>;
  // What happened with the repo's dependencies, told to the AI so it knows if checks can run
  dependencies: string;
  // Everything changed since the sandbox was set up, as a unified diff
  diff: () => Promise<string>;
  destroy: () => Promise<void>;
};

let client: ModalClient | null = null;

// This is a Modal API token (ak-…/as-…), not the proxy token (wk-…/ws-…) that FIX_AI_API_KEY uses
export function isSandboxConfigured(): boolean {
  return Boolean(process.env.MODAL_TOKEN_ID && process.env.MODAL_TOKEN_SECRET);
}

function getClient(): ModalClient {
  if (!isSandboxConfigured()) throw new Error('The sandbox isn’t set up: add MODAL_TOKEN_ID and MODAL_TOKEN_SECRET to .env');
  client ??= new ModalClient({ tokenId: process.env.MODAL_TOKEN_ID, tokenSecret: process.env.MODAL_TOKEN_SECRET });
  return client;
}

// Modal builds this once and reuses it until these lines change
function sandboxImage(modal: ModalClient): Image {
  return modal.images
    .fromRegistry('node:24-slim')
    .dockerfileCommands([
      'RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git ripgrep && rm -rf /var/lib/apt/lists/*',
      'RUN npm install -g bun@1.3.14 pnpm@10',
      `RUN mkdir ${WORKSPACE}`,
    ]);
}

// Reads a stream but keeps at most `max` characters: the start and the end, where errors usually are
async function readCapped(stream: ReadableStream<Uint8Array>, max: number) {
  const half = Math.floor(max / 2);
  const decoder = new TextDecoder();
  let head = '';
  let tail = '';
  let dropped = false;

  for await (const bytes of stream) {
    let text = decoder.decode(bytes, { stream: true });
    if (head.length < half) {
      const room = half - head.length;
      head += text.slice(0, room);
      text = text.slice(room);
    }
    tail += text;
    if (tail.length > half) {
      tail = tail.slice(-half);
      dropped = true;
    }
  }

  return { text: dropped ? `${head}\n… (output cut) …\n${tail}` : head + tail, dropped };
}

// Lockfile → how to install exactly what it says. Install scripts are off: they'd run code from
// packages while the sandbox still has internet.
const INSTALLERS: { lockfile: string; command: string[] }[] = [
  { lockfile: 'bun.lock', command: ['bun', 'install', '--frozen-lockfile', '--ignore-scripts'] },
  { lockfile: 'bun.lockb', command: ['bun', 'install', '--frozen-lockfile', '--ignore-scripts'] },
  { lockfile: 'pnpm-lock.yaml', command: ['pnpm', 'install', '--frozen-lockfile', '--ignore-scripts'] },
  { lockfile: 'package-lock.json', command: ['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund'] },
];

async function installDependencies(exec: Sandbox['exec']): Promise<string> {
  for (const { lockfile, command } of INSTALLERS) {
    if ((await exec(['test', '-f', lockfile])).exitCode !== 0) continue;
    const result = await exec(command, { timeoutSeconds: INSTALL_TIMEOUT_SECONDS });
    return result.exitCode === 0
      ? `Dependencies are installed (${command[0]}).`
      : 'Installing dependencies failed, so checks that need them won’t work.';
  }
  return 'No dependencies were installed (no supported lockfile found).';
}

async function mustRun(exec: Sandbox['exec'], command: string[], what: string): Promise<string> {
  const result = await exec(command);
  if (result.exitCode !== 0) throw new Error(`${what}: ${result.output.trim().slice(-500)}`);
  return result.output;
}

// Starts a sandbox with the repo's code in it. `tarball` is GitHub's .tar.gz of one commit.
// Internet is on only while dependencies install, and off before the AI gets control.
export async function createSandbox(
  tarball: Uint8Array,
  signal: AbortSignal,
  onProgress: (message: string) => void
): Promise<Sandbox> {
  onProgress('Starting a cloud sandbox…');
  const modal = getClient();
  const app = await modal.apps.fromName(APP_NAME, { createIfMissing: true });
  const box = await modal.sandboxes.create(app, sandboxImage(modal), {
    cpu: CPUS,
    cpuLimit: CPUS,
    memoryMiB: MEMORY_MIB,
    memoryLimitMiB: MEMORY_MIB,
    timeoutMs: MAX_LIFETIME_MS,
    idleTimeoutMs: MAX_IDLE_MS,
    workdir: WORKSPACE,
  });

  const destroy = async () => {
    signal.removeEventListener('abort', destroy);
    try {
      await box.terminate();
    } catch (error) {
      // Not worth failing a finished job over: Modal stops it by itself when it's idle
      console.error('Couldn’t stop a Modal sandbox:', error);
    }
  };
  // Stopping the sandbox also ends whatever command is running in it
  signal.addEventListener('abort', destroy);

  const exec: Sandbox['exec'] = async (command, options = {}) => {
    const { stdin, timeoutSeconds = DEFAULT_TIMEOUT_SECONDS, maxOutput = DEFAULT_MAX_OUTPUT } = options;
    signal.throwIfAborted();
    try {
      const child = await box.exec(['timeout', '--kill-after=5', String(timeoutSeconds), ...command], {
        mode: 'binary',
        workdir: WORKSPACE,
        env: { CI: '1' },
      });
      const sendInput = async () => {
        if (stdin) await child.stdin.writeBytes(new TextEncoder().encode(stdin));
        await child.stdin.close();
      };
      const [stdout, stderr, exitCode] = await Promise.all([
        readCapped(child.stdout, maxOutput),
        readCapped(child.stderr, maxOutput),
        child.wait(),
        // A program that exits without reading its input closes it early; its exit code tells the story
        sendInput().catch(() => {}),
      ]);
      return { exitCode, output: stdout.text + stderr.text, truncated: stdout.dropped || stderr.dropped };
    } finally {
      // A cancelled job should say so, not complain that its sandbox disappeared
      signal.throwIfAborted();
    }
  };

  try {
    signal.throwIfAborted();
    onProgress('Copying the code…');
    await box.filesystem.writeBytes(tarball, '/tmp/repo.tar.gz');
    // GitHub puts everything in one top folder; strip it
    await mustRun(exec, ['tar', '-xzf', '/tmp/repo.tar.gz', '--strip-components=1', '--no-same-owner'], 'Couldn’t unpack the code');

    onProgress('Installing dependencies…');
    const dependencies = await installDependencies(exec);
    await box.setOutboundPolicy(new OutboundPolicy({ routes: [OutboundRoute.any().block()] }));

    // Commit the starting point, so the AI's change is simply "what's different now"
    const baseline =
      'git init -q && echo node_modules >> .git/info/exclude && git add -A && ' +
      'git -c user.name=trail -c user.email=trail@localhost commit -q --allow-empty --no-verify -m baseline && ' +
      'git rev-parse HEAD';
    const committed = await mustRun(exec, ['bash', '-c', baseline], 'Couldn’t prepare the code');
    const baselineSha = committed.trim().split('\n').at(-1)!;

    const diff = async () => {
      await mustRun(exec, ['git', 'add', '-A'], 'Couldn’t read the AI’s changes');
      const result = await exec(['git', 'diff', '--cached', '--no-color', '--no-ext-diff', '--no-textconv', baselineSha], {
        maxOutput: 1_000_000,
      });
      if (result.exitCode !== 0) throw new Error(`Couldn’t read the AI’s changes: ${result.output.slice(-500)}`);
      if (result.truncated) throw new Error('The AI changed too much to show as a fix.');
      return result.output;
    };

    return { exec, dependencies, diff, destroy };
  } catch (error) {
    await destroy();
    throw error;
  }
}
