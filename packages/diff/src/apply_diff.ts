import { readHeaderPath, unquotePath } from './file_paths';

// One line of a hunk. text includes its line break, unless the file ends without one.
type PatchLine = { kind: 'add' | 'remove' | 'context'; text: string };

type PatchHunk = { oldStart: number; oldCount: number; lines: PatchLine[] };

// What a diff does to one file, with everything needed to do it again somewhere else.
// (parseDiff is for showing a diff: it leaves out file modes and missing line breaks at the end.)
export type FilePatch = {
  // null for a new file
  oldPath: string | null;
  // null for a deleted file
  newPath: string | null;
  // Git's file mode, like 100644 or 100755 (a program). null when the diff doesn't say, so it stays the same.
  mode: string | null;
  binary: boolean;
  hunks: PatchHunk[];
};

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@/;

export function parsePatches(diff: string): FilePatch[] {
  const patches: FilePatch[] = [];
  let patch: FilePatch | null = null;
  let hunk: PatchHunk | null = null;
  // Lines the current hunk still has to come, from its header. This is what tells a removed
  // line "-- a/x" from the file header "--- a/x".
  let oldLeft = 0;
  let newLeft = 0;

  for (const line of diff.split('\n')) {
    if (hunk && line.startsWith('\\')) {
      // "\ No newline at end of file" is about the line before it
      const last = hunk.lines.at(-1);
      if (last) last.text = last.text.replace(/\n$/, '');
      continue;
    }

    if (hunk && (oldLeft > 0 || newLeft > 0)) {
      const kind = line.startsWith('+') ? 'add' : line.startsWith('-') ? 'remove' : line.startsWith(' ') ? 'context' : null;
      if (!kind) throw new Error('This diff is cut off or damaged');
      hunk.lines.push({ kind, text: `${line.slice(1)}\n` });
      if (kind !== 'add') oldLeft--;
      if (kind !== 'remove') newLeft--;
      continue;
    }

    if (line.startsWith('diff --git ')) {
      const path = readHeaderPath(line);
      patch = { oldPath: path, newPath: path, mode: null, binary: false, hunks: [] };
      patches.push(patch);
      hunk = null;
      continue;
    }
    if (!patch) continue;

    const match = HUNK_HEADER.exec(line);
    if (match) {
      oldLeft = Number(match[2] ?? 1);
      newLeft = Number(match[3] ?? 1);
      hunk = { oldStart: Number(match[1]), oldCount: oldLeft, lines: [] };
      patch.hunks.push(hunk);
    } else if (line.startsWith('new file mode ')) {
      patch.oldPath = null;
      patch.mode = line.slice('new file mode '.length).trim();
    } else if (line.startsWith('deleted file mode ')) patch.newPath = null;
    else if (line.startsWith('new mode ')) patch.mode = line.slice('new mode '.length).trim();
    else if (line.startsWith('rename from ')) patch.oldPath = unquotePath(line.slice('rename from '.length));
    else if (line.startsWith('rename to ')) patch.newPath = unquotePath(line.slice('rename to '.length));
    else if (line.startsWith('Binary files ') || line.startsWith('GIT binary patch')) patch.binary = true;
  }

  if (oldLeft > 0 || newLeft > 0) throw new Error('This diff is cut off or damaged');
  return patches;
}

// The file's new text, or null if the hunks don't fit it exactly. It never guesses.
export function applyHunks(text: string, hunks: PatchHunk[]): string | null {
  // Every line with its line break; the last one may have none
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const result: string[] = [];
  let position = 0;

  for (const hunk of hunks) {
    // A hunk that only adds lines names the line before them; others name their first line
    const start = hunk.oldCount === 0 ? hunk.oldStart : hunk.oldStart - 1;
    if (start < position || start > lines.length) return null;
    result.push(...lines.slice(position, start));
    position = start;

    for (const line of hunk.lines) {
      if (line.kind !== 'add' && lines[position++] !== line.text) return null;
      if (line.kind !== 'remove') result.push(line.text);
    }
  }

  return [...result, ...lines.slice(position)].join('');
}
