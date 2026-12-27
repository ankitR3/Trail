import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

// A throwaway Docker container holding a copy of the PR's code.
// The AI reads, edits and runs commands only in here, so it can't touch this machine's files.
// No secrets go in: the server downloads the code and pipes it in, so not even a GitHub token is needed inside.

const DOCKERFILE_DIR = resolve(import.meta.dirname, '../../../sandbox');

// Marks Trail's containers, so ones left behind by a server restart can be found and removed
const LABEL = 'trail-fix-sandbox';

const CPUS = '2';
const MEMORY = '2g';
const MAX_PROCESSES = '512';

// The container stops by itself after this long, even if the server dies and never removes it
const MAX_LIFETIME_SECONDS = 30 * 60;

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

type ExecOptions = { stdin?: string | Uint8Array; timeoutSeconds?: number; maxOutput?: number };

export type Sandbox = {
  // Runs a program inside the box. Arguments are passed as they are, with no shell in between.
  exec: (command: string[], options?: ExecOptions) => Promise<CommandResult>;
  // What happened with the repo's dependencies, told to the AI so it knows if checks can run
  dependencies: string;
  // Everything changed since the box was set up, as a unified diff
  diff: () => Promise<string>;
  destroy: () => Promise<void>;
};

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

async function docker(args: string[], stdin?: string | Uint8Array, maxOutput = DEFAULT_MAX_OUTPUT): Promise<CommandResult> {
  let child;
  try {
    child = Bun.spawn(['docker', ...args], {
      stdin: stdin === undefined ? 'ignore' : Buffer.from(stdin),
      stdout: 'pipe',
      stderr: 'pipe',
    });
  } catch {
    throw new Error('Couldn’t run Docker. Is it installed?');
  }

  const [stdout, stderr, exitCode] = await Promise.all([
    readCapped(child.stdout, maxOutput),
    readCapped(child.stderr, maxOutput),
    child.exited,
  ]);
  return { exitCode, output: stdout.text + stderr.text, truncated: stdout.dropped || stderr.dropped };
}

async function dockerOrThrow(args: string[], what: string): Promise<string> {
  const result = await docker(args);
  if (result.exitCode !== 0) {
    if (/cannot connect to the docker daemon|failed to connect to the docker api/i.test(result.output)) {
      throw new Error('Docker isn’t running. Start Docker Desktop and try again.');
    }
    throw new Error(`${what}: ${result.output.trim().slice(-500)}`);
  }
  return result.output.trim();
}

// The image is named after the Dockerfile's contents, so changing that file builds a new one
async function ensureImage(onProgress: (message: string) => void): Promise<string> {
  const dockerfile = await Bun.file(resolve(DOCKERFILE_DIR, 'Dockerfile')).text();
  const image = `trail-sandbox:${createHash('sha256').update(dockerfile).digest('hex').slice(0, 12)}`;

  if (await dockerOrThrow(['images', '-q', image], 'Couldn’t list Docker images')) return image;

  onProgress('Building the sandbox image (only the first time)…');
  await dockerOrThrow(['build', '-t', image, DOCKERFILE_DIR], 'Couldn’t build the sandbox image');
  return image;
}

// Only one fix runs at a time, so any Trail container that already exists is a leftover
async function removeLeftovers(): Promise<void> {
  const ids = await dockerOrThrow(['ps', '-aq', '--filter', `label=${LABEL}`], 'Couldn’t list Docker containers');
  if (ids) await docker(['rm', '-f', ...ids.split('\n')]);
}

// Lockfile → how to install exactly what it says. Install scripts are off: they'd run code from
// packages while the box still has internet.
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

async function mustRun(exec: Sandbox['exec'], command: string[], what: string, options?: ExecOptions): Promise<void> {
  const result = await exec(command, options);
  if (result.exitCode !== 0) throw new Error(`${what}: ${result.output.trim().slice(-500)}`);
}

// Starts a box with the repo's code in /workspace. `tarball` is GitHub's .tar.gz of one commit.
// Internet is on only while dependencies install, and off before the AI gets control.
export async function createSandbox(
  tarball: Uint8Array,
  signal: AbortSignal,
  onProgress: (message: string) => void
): Promise<Sandbox> {
  onProgress('Starting the sandbox…');
  const image = await ensureImage(onProgress);
  await removeLeftovers();
  signal.throwIfAborted();

  const id = await dockerOrThrow(
    [
      'run', '--detach', '--rm', '--init',
      '--label', LABEL,
      '--cpus', CPUS,
      '--memory', MEMORY,
      '--memory-swap', MEMORY,
      '--pids-limit', MAX_PROCESSES,
      '--cap-drop', 'ALL',
      '--security-opt', 'no-new-privileges',
      image, 'sleep', String(MAX_LIFETIME_SECONDS),
    ],
    'Couldn’t start the sandbox'
  );

  const destroy = async () => {
    signal.removeEventListener('abort', destroy);
    await docker(['rm', '-f', id]);
  };
  // Removing the box also ends whatever command is running in it
  signal.addEventListener('abort', destroy);

  const exec: Sandbox['exec'] = async (command, { stdin, timeoutSeconds = DEFAULT_TIMEOUT_SECONDS, maxOutput } = {}) => {
    signal.throwIfAborted();
    // `timeout` runs inside the box, because stopping `docker exec` leaves its command running
    const result = await docker(
      [
        'exec', ...(stdin === undefined ? [] : ['-i']), '-e', 'CI=1', id,
        'timeout', '--kill-after=5', String(timeoutSeconds), ...command,
      ],
      stdin,
      maxOutput
    );
    signal.throwIfAborted();
    return result;
  };

  try {
    onProgress('Copying the code…');
    // GitHub puts everything in one top folder; strip it
    await mustRun(exec, ['tar', '-xz', '--strip-components=1', '-C', '/workspace'], 'Couldn’t unpack the code', {
      stdin: tarball,
    });

    onProgress('Installing dependencies…');
    const dependencies = await installDependencies(exec);
    await dockerOrThrow(['network', 'disconnect', 'bridge', id], 'Couldn’t turn off the sandbox’s internet');

    // Commit the starting point, so the AI's change is simply "what's different now"
    const baseline =
      'git init -q && echo node_modules >> .git/info/exclude && git add -A && ' +
      'git -c user.name=trail -c user.email=trail@localhost commit -q --allow-empty --no-verify -m baseline && ' +
      'git rev-parse HEAD';
    const commit = await exec(['bash', '-c', baseline]);
    if (commit.exitCode !== 0) throw new Error(`Couldn’t prepare the code: ${commit.output.slice(-500)}`);
    const baselineSha = commit.output.trim().split('\n').at(-1)!;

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
