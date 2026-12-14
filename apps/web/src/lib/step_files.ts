import { hunkKey, type DiffFile, type HunkRef } from '@repo/diff';

// The part of the diff that belongs to one review step: only its files, and in each file only its hunks.
// +/− counts are recounted so they describe just this step.
export function filesForStep(files: DiffFile[], refs: HunkRef[]): DiffFile[] {
  const wanted = new Set(refs.map(hunkKey));

  return files.flatMap((file) => {
    const hunks = file.hunks.filter((_, index) => wanted.has(hunkKey({ path: file.path, hunk: index })));
    if (hunks.length === 0) return [];

    const lines = hunks.flatMap((hunk) => hunk.lines);
    return [
      {
        ...file,
        hunks,
        additions: lines.filter((line) => line.kind === 'add').length,
        deletions: lines.filter((line) => line.kind === 'remove').length,
      },
    ];
  });
}
