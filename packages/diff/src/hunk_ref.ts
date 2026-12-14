// Points at one hunk of a PR's diff: the file, and the hunk's position in that file (0 = first).
// Review steps store a list of these, so the web app can show only that step's code.
export type HunkRef = {
  path: string;
  hunk: number;
};

export function hunkKey(ref: HunkRef): string {
  return `${ref.path}#${ref.hunk}`;
}
