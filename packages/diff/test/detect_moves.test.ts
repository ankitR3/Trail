import { describe, expect, test } from 'bun:test';
import { detectMoves, indexMoves, moveKey, parseDiff } from '../src';

// Builds a unified diff: each file gets one hunk made of ' ', '+' and '-' lines
function diffOf(files: { path: string; oldStart?: number; newStart?: number; lines: string[] }[]): string {
  return files
    .map(({ path, oldStart = 1, newStart = 1, lines }) => {
      const oldCount = lines.filter((line) => !line.startsWith('+')).length;
      const newCount = lines.filter((line) => !line.startsWith('-')).length;
      return [
        `diff --git a/${path} b/${path}`,
        `--- a/${path}`,
        `+++ b/${path}`,
        `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`,
        ...lines,
      ].join('\n');
    })
    .join('\n');
}

const parser = [
  'export function parse(input: string) {',
  '  const parts = input.split(",");',
  '  const trimmed = parts.map((part) => part.trim());',
  '  return trimmed.filter(Boolean);',
  '}',
];

const prefix = (mark: string, lines: string[]) => lines.map((line) => mark + line);

describe('detectMoves', () => {
  test('finds a block moved to another file', () => {
    const diff = diffOf([
      { path: 'src/a.ts', oldStart: 10, lines: [' import x from "x";', ...prefix('-', parser)] },
      { path: 'src/parse.ts', newStart: 1, lines: prefix('+', parser) },
    ]);

    const moves = detectMoves(parseDiff(diff));

    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      kind: 'exact',
      reindented: false,
      from: { path: 'src/a.ts', start: 11, end: 15 },
      to: { path: 'src/parse.ts', start: 1, end: 5 },
      changedOld: [],
      changedNew: [],
    });
  });

  test('ignores indentation changes', () => {
    const diff = diffOf([
      { path: 'a.ts', lines: prefix('-', parser) },
      { path: 'b.ts', lines: prefix('+', parser.map((line) => `    ${line}`)) },
    ]);

    expect(detectMoves(parseDiff(diff))).toHaveLength(1);
  });

  test('marks the one changed line inside a move', () => {
    const edited = [...parser];
    edited[2] = '  const trimmed = parts.map((part) => part.trim().toLowerCase());';
    const diff = diffOf([
      { path: 'a.ts', lines: prefix('-', [...parser, '// end of parser', 'export const y = 2;']) },
      { path: 'b.ts', lines: prefix('+', [...edited, '// end of parser', 'export const y = 2;']) },
    ]);

    const moves = detectMoves(parseDiff(diff));

    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ kind: 'edited', changedOld: [3], changedNew: [3] });
    expect(moves[0]!.from).toMatchObject({ start: 1, end: 7 });
  });

  test('finds a block moved further down the same file', () => {
    const diff = diffOf([
      {
        path: 'a.ts',
        lines: [
          ...prefix('-', parser),
          ' export const one = 1;',
          ' export const two = 2;',
          ' export const three = 3;',
          ...prefix('+', parser),
        ],
      },
    ]);

    const moves = detectMoves(parseDiff(diff));

    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ reindented: false, from: { start: 1, end: 5 }, to: { start: 4, end: 8 } });
  });

  test('labels code re-indented in place', () => {
    const diff = diffOf([
      {
        path: 'a.ts',
        lines: [
          ...prefix('-', parser),
          '+if (enabled) {',
          ...prefix('+', parser.map((line) => `  ${line}`)),
          '+}',
        ],
      },
    ]);

    const moves = detectMoves(parseDiff(diff));

    expect(moves).toHaveLength(1);
    expect(moves[0]!.reindented).toBe(true);
  });

  test('does not match blocks of brackets and blank lines', () => {
    const filler = ['  }', '', '}', ');', '  ]'];
    const diff = diffOf([
      { path: 'a.ts', lines: prefix('-', filler) },
      { path: 'b.ts', lines: prefix('+', filler) },
    ]);

    expect(detectMoves(parseDiff(diff))).toHaveLength(0);
  });

  test('does not match fewer than 3 real lines', () => {
    const short = ['const a = 1;', 'const b = 2;'];
    const diff = diffOf([
      { path: 'a.ts', lines: prefix('-', short) },
      { path: 'b.ts', lines: prefix('+', short) },
    ]);

    expect(detectMoves(parseDiff(diff))).toHaveLength(0);
  });

  test('does not call rewritten code a move', () => {
    const diff = diffOf([
      { path: 'a.ts', lines: prefix('-', parser) },
      { path: 'b.ts', lines: prefix('+', ['export function parse(input: string) {', '  return JSON.parse(input);', '}']) },
    ]);

    expect(detectMoves(parseDiff(diff))).toHaveLength(0);
  });

  test('stays fast with many repeated lines', () => {
    const repeated = Array.from({ length: 3000 }, (_, i) => (i % 2 === 0 ? 'return null;' : `value${i % 7}();`));
    const diff = diffOf([
      { path: 'a.ts', lines: prefix('-', repeated) },
      { path: 'b.ts', lines: prefix('+', repeated) },
    ]);

    const started = performance.now();
    const moves = detectMoves(parseDiff(diff));

    expect(performance.now() - started).toBeLessThan(1000);
    expect(moves.length).toBeGreaterThan(0);
  });
});

describe('indexMoves', () => {
  test('looks up each line of a move by path, side and number', () => {
    const edited = [...parser];
    edited[2] = '  const trimmed = parts.map((part) => part.trim().toLowerCase());';
    const diff = diffOf([
      { path: 'a.ts', lines: prefix('-', [...parser, '// end', 'export const y = 2;']) },
      { path: 'b.ts', lines: prefix('+', [...edited, '// end', 'export const y = 2;']) },
    ]);

    const index = indexMoves(detectMoves(parseDiff(diff)));

    expect(index.get(moveKey('a.ts', 'old', 1))).toMatchObject({ side: 'old', changed: false });
    expect(index.get(moveKey('b.ts', 'new', 3))).toMatchObject({ side: 'new', changed: true });
    expect(index.get(moveKey('b.ts', 'old', 1))).toBeUndefined();
  });
});
