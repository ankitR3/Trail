import { afterAll, expect, test } from 'bun:test';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyHunks, parsePatches } from '../src/index';

// Real git makes the diffs, so these check Trail against git itself
const repo = mkdtempSync(join(tmpdir(), 'trail-apply-'));
afterAll(() => rmSync(repo, { recursive: true, force: true }));

function git(...args: string[]): string {
  const result = Bun.spawnSync(['git', '-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'core.autocrlf=false', ...args], {
    cwd: repo,
  });
  if (result.exitCode !== 0) throw new Error(result.stderr.toString());
  return result.stdout.toString();
}

function write(path: string, text: string) {
  mkdirSync(join(repo, path, '..'), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function commit() {
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '--no-verify', '-m', 'x');
}

function stagedDiff(): string {
  git('add', '-A');
  return git('diff', '--cached', '--no-color', '--no-ext-diff');
}

git('init', '-q');

const numbered = Array.from({ length: 40 }, (_, index) => `line ${index}\n`).join('');

const cases: [string, string, string][] = [
  ['changes far apart', numbered, numbered.replace('line 3\n', 'three\n').replace('line 30\n', 'thirty\nmore\n')],
  ['lines added at the top', numbered, `new\n${numbered}`],
  ['lines added at the end', numbered, `${numbered}new\n`],
  ['last line break removed', 'a\nb\n', 'a\nb'],
  ['last line break added', 'a\nb', 'a\nb\n'],
  ['no line break before or after', 'a\nb', 'a\nc'],
  ['Windows line breaks', 'a\r\nb\r\nc\r\n', 'a\r\nB\r\nc\r\n'],
  ['lines that look like diff headers', '-- a/x\n++ b/x\nz\n', '++ b/x\n@@ -1 +1 @@\nz\n'],
  ['everything removed', 'a\nb\n', ''],
  ['text added to an empty file', '', 'a\n'],
  ['a byte order mark and accents', '\uFEFFcafé\nb\n', '\uFEFFcafé ☕\nb\n'],
];

for (const [name, before, after] of cases) {
  test(name, () => {
    write('file.txt', before);
    commit();
    write('file.txt', after);
    const [patch] = parsePatches(stagedDiff());
    expect(applyHunks(before, patch!.hunks)).toBe(after);
    commit();
  });
}

test('new, deleted, renamed and executable files', () => {
  write('gone.txt', 'bye\n');
  write('old name.txt', numbered);
  write('run.sh', 'echo hi\n');
  commit();
  rmSync(join(repo, 'gone.txt'));
  renameSync(join(repo, 'old name.txt'), join(repo, 'new é.txt'));
  chmodSync(join(repo, 'run.sh'), 0o755);
  write('src/new.txt', 'hello\n');

  const patches = parsePatches(stagedDiff());
  const summary = patches.map(({ oldPath, newPath, mode }) => ({ oldPath, newPath, mode }));
  expect(summary).toContainEqual({ oldPath: 'gone.txt', newPath: null, mode: null });
  expect(summary).toContainEqual({ oldPath: 'old name.txt', newPath: 'new é.txt', mode: null });
  expect(summary).toContainEqual({ oldPath: 'run.sh', newPath: 'run.sh', mode: '100755' });
  expect(summary).toContainEqual({ oldPath: null, newPath: 'src/new.txt', mode: '100644' });
  expect(patches).toHaveLength(4);
  expect(readFileSync(join(repo, 'src/new.txt'), 'utf8')).toBe(applyHunks('', patches.find((p) => p.newPath === 'src/new.txt')!.hunks)!);
  commit();
});

test('refuses a file that changed', () => {
  write('file.txt', numbered);
  commit();
  write('file.txt', numbered.replace('line 20\n', 'twenty\n'));
  const [patch] = parsePatches(stagedDiff());
  expect(applyHunks(`extra\n${numbered}`, patch!.hunks)).toBeNull();
  expect(applyHunks(numbered.replace('line 19\n', 'other\n'), patch!.hunks)).toBeNull();
  expect(applyHunks('', patch!.hunks)).toBeNull();
});

test('refuses a diff that was cut off', () => {
  expect(() => parsePatches('diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1,3 +1,3 @@\n a\n-b\n')).toThrow();
});
