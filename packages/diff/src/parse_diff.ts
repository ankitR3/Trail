import { readHeaderPath, unquotePath } from './file_paths';

export type DiffLine = {
  kind: 'add' | 'remove' | 'context';
  text: string;
  oldNumber: number | null;
  newNumber: number | null;
};

export type DiffHunk = {
  // "@@ -12,7 +12,9 @@ function name" — shown as a divider between chunks of a file
  header: string;
  lines: DiffLine[];
};

export type DiffFile = {
  path: string;
  oldPath: string | null;
  status: 'added' | 'deleted' | 'renamed' | 'modified';
  binary: boolean;
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
};

const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

// Turn a raw unified diff (what GitHub returns for a PR) into files → hunks → lines,
// with old/new line numbers worked out for every line.
export function parseDiff(diff: string): DiffFile[] {
  const files: DiffFile[] = [];
  let file: DiffFile | null = null;
  let hunk: DiffHunk | null = null;
  let oldNumber = 0;
  let newNumber = 0;

  for (const line of diff.split('\n')) {
    // Start of a new file: "diff --git a/src/app.ts b/src/app.ts"
    if (line.startsWith('diff --git ')) {
      file = {
        path: readHeaderPath(line),
        oldPath: null,
        status: 'modified',
        binary: false,
        additions: 0,
        deletions: 0,
        hunks: [],
      };
      files.push(file);
      hunk = null;
      continue;
    }

    if (!file) continue;

    // File header lines (only appear before the first hunk of a file)
    if (!hunk) {
      if (line.startsWith('new file mode')) file.status = 'added';
      else if (line.startsWith('deleted file mode')) file.status = 'deleted';
      else if (line.startsWith('rename from ')) {
        file.status = 'renamed';
        file.oldPath = unquotePath(line.slice('rename from '.length));
      } else if (line.startsWith('rename to ')) file.path = unquotePath(line.slice('rename to '.length));
      else if (line.startsWith('Binary files')) file.binary = true;
    }

    // Start of a hunk: "@@ -12,7 +12,9 @@"
    const match = HUNK_HEADER.exec(line);
    if (match) {
      oldNumber = Number(match[1]);
      newNumber = Number(match[2]);
      hunk = { header: line, lines: [] };
      file.hunks.push(hunk);
      continue;
    }

    if (!hunk || line === '') continue;

    if (line.startsWith('+')) {
      hunk.lines.push({ kind: 'add', text: line.slice(1), oldNumber: null, newNumber: newNumber++ });
      file.additions++;
    } else if (line.startsWith('-')) {
      hunk.lines.push({ kind: 'remove', text: line.slice(1), oldNumber: oldNumber++, newNumber: null });
      file.deletions++;
    } else if (line.startsWith(' ')) {
      hunk.lines.push({ kind: 'context', text: line.slice(1), oldNumber: oldNumber++, newNumber: newNumber++ });
    }
    // Lines starting with "\" ("\ No newline at end of file") are notes, not code — skipped
  }

  return files;
}
