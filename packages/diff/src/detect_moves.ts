import type { DiffFile } from './parse_diff';

// A block of code that was removed in one place and added back somewhere else (another file, or
// further along the same file), so the reviewer doesn't have to read it twice.
export type CodeMove = {
  id: number;
  // exact = every line came back as it was; edited = a few lines inside the block changed
  kind: 'exact' | 'edited';
  // true when the block came back in the same spot, only re-indented (e.g. wrapped in an if)
  reindented: boolean;
  from: LineRange; // old line numbers, where the code was removed
  to: LineRange; // new line numbers, where it was added
  // Lines inside the block that differ between the two sides: the ones worth reading
  changedOld: number[];
  changedNew: number[];
};

export type LineRange = {
  path: string;
  start: number;
  end: number;
};

// One line's part in a move, looked up by path + side + line number (see moveKey)
export type MoveMark = {
  move: CodeMove;
  side: 'old' | 'new';
  changed: boolean;
};

// A block counts as moved only with this many real lines, so a stray "}" or "return;" never matches
const MIN_REAL_LINES = 3;
// Up to this many differing lines between two matching parts still makes one "edited" move
const MAX_EDIT_GAP = 2;
// ...as long as this share of the block matches
const MIN_EDITED_SIMILARITY = 0.8;
// Very common lines can appear hundreds of times; only the first few are tried as match starts
const MAX_CANDIDATES_PER_LINE = 50;

// A run of consecutive removed (or added) lines inside one hunk
type Run = {
  path: string;
  hunk: number;
  // Counts the unchanged lines above this run in its hunk. Two runs with the same count sit
  // right next to each other, with nothing unchanged in between
  block: number;
  numbers: number[]; // old numbers for removed runs, new numbers for added runs
  norms: string[]; // each line with whitespace squashed, for comparing
  real: boolean[]; // false for blank lines and lone brackets
  used: boolean[];
};

// A stretch where removed run lines [rStart, rEnd) equal added run lines [aStart, aEnd)
type Segment = {
  removed: Run;
  added: Run;
  rStart: number;
  rEnd: number;
  aStart: number;
  aEnd: number;
};

// Finds code that moved between or inside files. Pass only the files worth checking
// (lock files and other generated code are best left out).
export function detectMoves(files: DiffFile[]): CodeMove[] {
  const removedRuns = collectRuns(files, 'remove');
  const addedRuns = collectRuns(files, 'add');
  const addedIndex = indexRuns(addedRuns);

  const groups: Segment[][] = [];
  for (const removed of removedRuns) {
    for (let i = 0; i < removed.norms.length; i++) {
      if (removed.used[i] || !removed.real[i]) continue;
      const segment = bestMatch(removed, i, addedIndex.get(removed.norms[i]!) ?? []);
      if (!segment) continue;

      markUsed(segment);
      const group = [segment];
      growAcrossEdits(group);
      groups.push(group);
      i = group[group.length - 1]!.rEnd - 1;
    }
  }

  return groups.map((group, index) => toMove(group, index + 1));
}

// Lets the diff view ask "is this line part of a move?" in one lookup
export function indexMoves(moves: CodeMove[]): Map<string, MoveMark> {
  const index = new Map<string, MoveMark>();

  for (const move of moves) {
    const changedOld = new Set(move.changedOld);
    const changedNew = new Set(move.changedNew);
    for (let number = move.from.start; number <= move.from.end; number++) {
      index.set(moveKey(move.from.path, 'old', number), { move, side: 'old', changed: changedOld.has(number) });
    }
    for (let number = move.to.start; number <= move.to.end; number++) {
      index.set(moveKey(move.to.path, 'new', number), { move, side: 'new', changed: changedNew.has(number) });
    }
  }

  return index;
}

export function moveKey(path: string, side: 'old' | 'new', number: number): string {
  return `${path}:${side}:${number}`;
}

// "a.ts:10–60", or "10–60" when the path is the file being looked at
export function formatRange(range: LineRange, currentPath?: string): string {
  const lines = range.start === range.end ? `${range.start}` : `${range.start}–${range.end}`;
  return range.path === currentPath ? `line ${lines}` : `${range.path}:${lines}`;
}

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

// Blank lines and lines of only brackets/punctuation ("}", "});", "]") say nothing on their own
function isReal(norm: string): boolean {
  return /[A-Za-z0-9]/.test(norm);
}

function collectRuns(files: DiffFile[], kind: 'add' | 'remove'): Run[] {
  const runs: Run[] = [];

  for (const file of files) {
    if (file.binary) continue;
    file.hunks.forEach((hunk, hunkIndex) => {
      let run: Run | null = null;
      let block = 0;
      for (const line of hunk.lines) {
        if (line.kind === 'context') block++;
        const number = kind === 'add' ? line.newNumber : line.oldNumber;
        if (line.kind !== kind || number === null) {
          run = null;
          continue;
        }
        if (!run) {
          run = { path: file.path, hunk: hunkIndex, block, numbers: [], norms: [], real: [], used: [] };
          runs.push(run);
        }
        const norm = normalize(line.text);
        run.numbers.push(number);
        run.norms.push(norm);
        run.real.push(isReal(norm));
        run.used.push(false);
      }
    });
  }

  return runs;
}

type Position = { run: Run; index: number };

// Every real added line, grouped by its text
function indexRuns(runs: Run[]): Map<string, Position[]> {
  const index = new Map<string, Position[]>();

  for (const run of runs) {
    run.norms.forEach((norm, i) => {
      if (!run.real[i]) return;
      const positions = index.get(norm);
      if (!positions) index.set(norm, [{ run, index: i }]);
      else if (positions.length < MAX_CANDIDATES_PER_LINE) positions.push({ run, index: i });
    });
  }

  return index;
}

// The longest stretch starting at removed line i that also appears among the added lines
function bestMatch(removed: Run, i: number, candidates: Position[]): Segment | null {
  let best: Segment | null = null;
  let bestReal = 0;

  for (const { run: added, index: j } of candidates) {
    if (added.used[j]) continue;

    let rEnd = i;
    let aEnd = j;
    while (
      rEnd < removed.norms.length &&
      aEnd < added.norms.length &&
      !removed.used[rEnd] &&
      !added.used[aEnd] &&
      removed.norms[rEnd] === added.norms[aEnd]
    ) {
      rEnd++;
      aEnd++;
    }

    // Take matching filler lines just before the start too (a blank line or "{" above the block)
    let rStart = i;
    let aStart = j;
    while (
      rStart > 0 &&
      aStart > 0 &&
      !removed.used[rStart - 1] &&
      !added.used[aStart - 1] &&
      removed.norms[rStart - 1] === added.norms[aStart - 1]
    ) {
      rStart--;
      aStart--;
    }

    const realCount = countReal(removed, rStart, rEnd);
    if (realCount > bestReal) {
      bestReal = realCount;
      best = { removed, added, rStart, rEnd, aStart, aEnd };
    }
  }

  return bestReal >= MIN_REAL_LINES ? best : null;
}

function countReal(run: Run, start: number, end: number): number {
  let count = 0;
  for (let i = start; i < end; i++) if (run.real[i]) count++;
  return count;
}

function markUsed(segment: Segment): void {
  for (let i = segment.rStart; i < segment.rEnd; i++) segment.removed.used[i] = true;
  for (let i = segment.aStart; i < segment.aEnd; i++) segment.added.used[i] = true;
}

// A move often has a line or two edited inside it. From a strong match, step over up to
// MAX_EDIT_GAP differing lines on each side and keep going while the code matches again.
// The skipped lines become the move's changed lines. (Group parts stay in top-to-bottom order.)
function growAcrossEdits(group: Segment[]): void {
  while (extend(group, 'after')) {}
  while (extend(group, 'before')) {}
}

function extend(group: Segment[], direction: 'before' | 'after'): boolean {
  const edge = direction === 'after' ? group[group.length - 1]! : group[0]!;
  const { removed, added } = edge;
  let best: Segment | null = null;

  for (let removedGap = 0; removedGap <= MAX_EDIT_GAP; removedGap++) {
    for (let addedGap = 0; addedGap <= MAX_EDIT_GAP; addedGap++) {
      if (removedGap === 0 && addedGap === 0) continue;
      const piece =
        direction === 'after'
          ? matchForward(removed, added, edge.rEnd, edge.aEnd, removedGap, addedGap)
          : matchBackward(removed, added, edge.rStart, edge.aStart, removedGap, addedGap);
      if (piece && (!best || piece.rEnd - piece.rStart > best.rEnd - best.rStart)) best = piece;
    }
  }

  if (!best) return false;
  const grown = direction === 'after' ? [...group, best] : [best, ...group];
  if (similarity(grown) < MIN_EDITED_SIMILARITY) return false;

  markUsed(best);
  if (direction === 'after') group.push(best);
  else group.unshift(best);
  return true;
}

// Skips the gap lines after (rFrom, aFrom), then matches as far as the code is equal again
function matchForward(removed: Run, added: Run, rFrom: number, aFrom: number, rGap: number, aGap: number): Segment | null {
  if (!gapIsFree(removed, rFrom, rFrom + rGap) || !gapIsFree(added, aFrom, aFrom + aGap)) return null;
  const rStart = rFrom + rGap;
  const aStart = aFrom + aGap;
  let rEnd = rStart;
  let aEnd = aStart;
  while (sameFreeLine(removed, rEnd, added, aEnd)) {
    rEnd++;
    aEnd++;
  }
  return countReal(removed, rStart, rEnd) > 0 ? { removed, added, rStart, rEnd, aStart, aEnd } : null;
}

// Same as matchForward, walking upwards from just before (rTo, aTo)
function matchBackward(removed: Run, added: Run, rTo: number, aTo: number, rGap: number, aGap: number): Segment | null {
  if (!gapIsFree(removed, rTo - rGap, rTo) || !gapIsFree(added, aTo - aGap, aTo)) return null;
  const rEnd = rTo - rGap;
  const aEnd = aTo - aGap;
  let rStart = rEnd;
  let aStart = aEnd;
  while (sameFreeLine(removed, rStart - 1, added, aStart - 1)) {
    rStart--;
    aStart--;
  }
  return countReal(removed, rStart, rEnd) > 0 ? { removed, added, rStart, rEnd, aStart, aEnd } : null;
}

// Gap lines must exist and not belong to another move
function gapIsFree(run: Run, start: number, end: number): boolean {
  if (start < 0 || end > run.norms.length) return false;
  for (let i = start; i < end; i++) if (run.used[i]) return false;
  return true;
}

function sameFreeLine(removed: Run, i: number, added: Run, j: number): boolean {
  return (
    i >= 0 &&
    j >= 0 &&
    i < removed.norms.length &&
    j < added.norms.length &&
    !removed.used[i] &&
    !added.used[j] &&
    removed.norms[i] === added.norms[j]
  );
}

// Share of the block (from its first to last matching line) that matches
function similarity(group: Segment[]): number {
  const first = group[0]!;
  const last = group[group.length - 1]!;
  const matched = group.reduce((sum, part) => sum + (part.rEnd - part.rStart), 0);
  return matched / Math.max(last.rEnd - first.rStart, last.aEnd - first.aStart);
}

function toMove(group: Segment[], id: number): CodeMove {
  const first = group[0]!;
  const last = group[group.length - 1]!;
  const { removed, added } = first;

  const changedOld: number[] = [];
  const changedNew: number[] = [];
  for (let k = 1; k < group.length; k++) {
    const before = group[k - 1]!;
    const after = group[k]!;
    for (let i = before.rEnd; i < after.rStart; i++) changedOld.push(removed.numbers[i]!);
    for (let i = before.aEnd; i < after.aStart; i++) changedNew.push(added.numbers[i]!);
  }

  return {
    id,
    kind: changedOld.length > 0 || changedNew.length > 0 ? 'edited' : 'exact',
    reindented: removed.path === added.path && removed.hunk === added.hunk && removed.block === added.block,
    from: { path: removed.path, start: removed.numbers[first.rStart]!, end: removed.numbers[last.rEnd - 1]! },
    to: { path: added.path, start: added.numbers[first.aStart]!, end: added.numbers[last.aEnd - 1]! },
    changedOld,
    changedNew,
  };
}
