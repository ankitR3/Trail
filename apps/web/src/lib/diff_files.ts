export type DiffFile = {
  path: string;
  additions: number;
  deletions: number;
};

// Split a raw unified diff into the files it touches, with +/- line counts per file
export function diffFiles(diff: string): DiffFile[] {
  const files: DiffFile[] = [];
  let current: DiffFile | null = null;

  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) {
      // "diff --git a/src/app.ts b/src/app.ts" → "src/app.ts"
      const path = line.split(' b/').pop() ?? line;
      current = { path, additions: 0, deletions: 0 };
      files.push(current);
      continue;
    }

    if (!current || line.startsWith('+++') || line.startsWith('---')) continue;

    if (line.startsWith('+')) current.additions++;
    else if (line.startsWith('-')) current.deletions++;
  }

  return files;
}
