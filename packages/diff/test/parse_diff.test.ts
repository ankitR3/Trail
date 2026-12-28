import { describe, expect, test } from 'bun:test';
import { parseDiff } from '../src';

const pathsOf = (...header: string[]) => {
  const [file] = parseDiff([...header, '@@ -1 +1 @@', '-a', '+b'].join('\n'));
  return { path: file!.path, oldPath: file!.oldPath };
};

describe('file names', () => {
  test.each([
    ['a/src/app.ts b/src/app.ts', 'src/app.ts'],
    ['a/my file.ts b/my file.ts', 'my file.ts'],
    ['a/docs/a b/guide.md b/docs/a b/guide.md', 'docs/a b/guide.md'],
    ['"a/caf\\303\\251.ts" "b/caf\\303\\251.ts"', 'café.ts'],
    ['"a/tab\\tx \\"q\\" \\\\.ts" "b/tab\\tx \\"q\\" \\\\.ts"', 'tab\tx "q" \\.ts'],
  ])('%s', (names, path) => {
    expect(pathsOf(`diff --git ${names}`)).toEqual({ path, oldPath: null });
  });

  test('renames', () => {
    expect(
      pathsOf('diff --git a/old b/x.ts "b/caf\\303\\251.ts"', 'similarity index 90%', 'rename from old b/x.ts', 'rename to "caf\\303\\251.ts"')
    ).toEqual({ path: 'café.ts', oldPath: 'old b/x.ts' });
  });
});
