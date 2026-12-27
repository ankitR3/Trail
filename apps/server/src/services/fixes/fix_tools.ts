import type { ToolCall, ToolDefinition } from './fix_model';
import type { Sandbox } from './sandbox';

// What the AI can do inside the sandbox. Mistakes (bad path, text not found) are returned as
// text instead of thrown, so the AI can read what went wrong and try again.

// Longest text one tool may hand back to the AI
const MAX_RESULT = 12_000;
const MAX_FILE = 1_000_000;
const DEFAULT_READ_LINES = 300;
const COMMAND_TIMEOUT_SECONDS = 120;

function tool(name: string, description: string, properties: Record<string, object>, required: string[]): ToolDefinition {
  return { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } };
}

const text = (description: string) => ({ type: 'string', description });

export const fixTools: ToolDefinition[] = [
  tool('list_files', 'List the files in the repo, or in one folder of it.', { path: text('Folder, e.g. "src". Leave out for the whole repo.') }, []),
  tool(
    'read_file',
    'Read a file. Lines come back numbered; the numbers are not part of the file.',
    {
      path: text('File path from the repo root'),
      start_line: { type: 'integer', description: 'First line to read (default 1)' },
      end_line: { type: 'integer', description: `Last line to read (default: ${DEFAULT_READ_LINES} lines)` },
    },
    ['path']
  ),
  tool(
    'search',
    'Search the code for a regular expression. Returns path:line:text.',
    { pattern: text('Regular expression'), path: text('Folder or file to search in. Leave out for the whole repo.') },
    ['pattern']
  ),
  tool(
    'edit_file',
    'Replace one piece of a file. old_text must match the file exactly (without line numbers) and appear only once. To create a new file, use an empty old_text.',
    {
      path: text('File path from the repo root'),
      old_text: text('The exact text to replace, with enough lines around it to be unique'),
      new_text: text('The text to put there instead'),
    },
    ['path', 'old_text', 'new_text']
  ),
  tool('run_command', 'Run a shell command in the repo root, such as its tests or type check. There is no internet.', { command: text('The shell command') }, ['command']),
  tool(
    'finish',
    'Call this once the fix is done, or if no code change is needed.',
    { summary: text('For the reviewer: what you changed and why, and which checks you ran, in 1 to 3 plain sentences.') },
    ['summary']
  ),
];

export type ToolOutcome = { result: string } | { finished: string };

function cap(value: string): string {
  if (value.length <= MAX_RESULT) return value;
  const half = MAX_RESULT / 2;
  return `${value.slice(0, half)}\n… (cut) …\n${value.slice(-half)}`;
}

function readArguments(call: ToolCall): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(call.function.arguments || '{}');
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function readWholeFile(sandbox: Sandbox, path: string): Promise<{ content: string } | { problem: string }> {
  const result = await sandbox.exec(['cat', '--', path], { maxOutput: MAX_FILE });
  if (result.exitCode !== 0) return { problem: `Error: ${result.output.trim()}` };
  if (result.truncated) return { problem: 'Error: this file is too big' };
  return { content: result.output };
}

async function readFile(sandbox: Sandbox, path: string, startLine: unknown, endLine: unknown): Promise<string> {
  const file = await readWholeFile(sandbox, path);
  if ('problem' in file) return file.problem;

  const lines = file.content.split('\n');
  const start = Math.max(1, Number(startLine) || 1);
  const end = Math.min(lines.length, Number(endLine) || start + DEFAULT_READ_LINES - 1);
  const numbered = lines.slice(start - 1, end).map((line, index) => `${start + index}\t${line}`);
  return `Lines ${start}–${end} of ${lines.length}\n${numbered.join('\n')}`;
}

async function editFile(sandbox: Sandbox, path: string, oldText: string, newText: string): Promise<string> {
  let next = newText;

  if (oldText === '') {
    const exists = await sandbox.exec(['test', '-e', path]);
    if (exists.exitCode === 0) return 'Error: this file already exists. Give the old_text to replace.';
  } else {
    const file = await readWholeFile(sandbox, path);
    if ('problem' in file) return file.problem;
    const pieces = file.content.split(oldText);
    if (pieces.length === 1) return 'Error: old_text was not found. Read the file again and copy the text exactly.';
    if (pieces.length > 2) return `Error: old_text appears ${pieces.length - 1} times. Add more lines around it.`;
    next = pieces.join(newText);
  }

  // The path is passed as $1, never pasted into the script
  const saved = await sandbox.exec(['bash', '-c', 'mkdir -p -- "$(dirname -- "$1")" && cat > "$1"', 'write', path], {
    stdin: next,
  });
  return saved.exitCode === 0 ? `Saved ${path}` : `Error: ${saved.output.trim()}`;
}

// A short line for the web app while this tool runs
export function describeToolCall(call: ToolCall): string {
  const args = readArguments(call) ?? {};
  switch (call.function.name) {
    case 'read_file':
      return `Reading ${args.path}`;
    case 'edit_file':
      return `Editing ${args.path}`;
    case 'search':
      return `Searching for “${args.pattern}”`;
    case 'run_command':
      return `Running ${args.command}`;
    case 'finish':
      return 'Finishing up…';
    default:
      return 'Looking around the repo…';
  }
}

export async function runTool(sandbox: Sandbox, call: ToolCall): Promise<ToolOutcome> {
  const args = readArguments(call);
  if (!args) return { result: 'Error: the arguments were not valid JSON. Try again, with a smaller edit if it was long.' };

  const definition = fixTools.find((item) => item.function.name === call.function.name);
  if (!definition) return { result: `Error: there is no tool called ${call.function.name}` };
  const { required } = definition.function.parameters as { required: string[] };
  const missing = required.filter((name) => typeof args[name] !== 'string');
  if (missing.length > 0) return { result: `Error: missing ${missing.join(', ')}` };

  const path = typeof args.path === 'string' && args.path ? args.path : '.';

  switch (call.function.name) {
    case 'list_files': {
      const listed = await sandbox.exec(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '--', path]);
      return { result: cap(listed.output || 'No files here') };
    }
    case 'read_file':
      return { result: cap(await readFile(sandbox, path, args.start_line, args.end_line)) };
    case 'search': {
      const found = await sandbox.exec(['rg', '--line-number', '--no-heading', '--max-columns=300', '-e', String(args.pattern), '--', path]);
      return { result: cap(found.output || 'No matches') };
    }
    case 'edit_file':
      return { result: cap(await editFile(sandbox, path, String(args.old_text), String(args.new_text))) };
    case 'run_command': {
      const ran = await sandbox.exec(['bash', '-c', String(args.command)], { timeoutSeconds: COMMAND_TIMEOUT_SECONDS });
      const status = ran.exitCode === 124 ? `Stopped after ${COMMAND_TIMEOUT_SECONDS}s` : `Exit code ${ran.exitCode}`;
      return { result: cap(`${status}\n${ran.output}`) };
    }
    default:
      return { finished: String(args.summary).trim() };
  }
}
