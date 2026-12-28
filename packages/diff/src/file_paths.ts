// Reads file names out of a git diff's header lines.

const ESCAPES: Record<string, number> = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13 };

// Git puts names with accents, quotes or control characters in quotes, with every special byte escaped:
//   "caf\303\251.ts" → café.ts
// Other names, even ones with spaces, are written as they are.
export function unquotePath(name: string): string {
  if (name.length < 2 || !name.startsWith('"') || !name.endsWith('"')) return name;

  const bytes: number[] = [];
  // Each match is one escape or a run of normal text
  for (const [part, octal, letter] of name.slice(1, -1).matchAll(/\\([0-7]{3})|\\(.)|[^\\]+/g)) {
    if (octal) bytes.push(parseInt(octal, 8));
    else if (letter) bytes.push(ESCAPES[letter] ?? letter.charCodeAt(0));
    else bytes.push(...new TextEncoder().encode(part));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

// The path in "diff --git a/src/app.ts b/src/app.ts".
// Both sides hold the same name unless the file was renamed, and then a "rename to" line follows with the new one.
export function readHeaderPath(line: string): string {
  const names = line.slice('diff --git '.length);
  // The same name twice with a space between, so the second one starts right after the middle.
  // Splitting there works even when the name itself contains " b/".
  const second = names.slice((names.length + 1) / 2);
  const path = unquotePath(second);
  if (names.length % 2 === 1 && path.startsWith('b/')) return path.slice(2);
  return names.split(' b/').pop() ?? names;
}
