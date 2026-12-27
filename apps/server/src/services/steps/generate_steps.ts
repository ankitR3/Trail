import {
  detectMoves,
  formatRange,
  indexMoves,
  moveKey,
  parseDiff,
  type CodeMove,
  type DiffFile,
  type DiffLine,
  type HunkRef,
  type MoveMark,
} from '@repo/diff';
import { askOllama } from './ollama';

export type GeneratedStep = {
  title: string;
  summary: string;
  hunks: HunkRef[];
};

// Files written by tools, not people. They're huge and say nothing to a reviewer,
// so they skip the AI and go into one final step together.
const GENERATED_FILES = [
  /(^|\/)(bun\.lockb?|bun\.lock|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/,
  /\.min\.(js|css)$/,
  /\.map$/,
  /(^|\/)src\/prisma\/contract\.(json|d\.ts)$/,
  // Prisma migration bookkeeping (migration.ts itself stays: it's worth reading)
  /(^|\/)migrations\/snapshots\//,
  /(^|\/)migrations\/.*\/(ops|migration|db)\.json$/,
];

// The AI gets a short overview of every hunk, not its full code, so a whole PR fits in one call.
// That lets it group related changes across files and put foundations first.
const KEY_LINES_PER_HUNK = 3; // changed lines shown per hunk
const MAX_KEY_LINE_LENGTH = 80;
const OVERVIEW_CHAR_BUDGET = 28_000; // ≈ 7–8K tokens; a PR bigger than this is split into several calls
// A hunk counts as "moved code" when at least this share of its changed lines moved as-is
const MOVED_HUNK_SHARE = 0.7;

const SYSTEM_PROMPT = `You help people review pull requests.
You get an overview of every change ("hunk") in a PR and group the hunks into review steps a reviewer reads in order.
Rules:
- Make 3 to 10 steps. Each step is one feature or concern and usually spans several files
  (for example "Save users to the database on login" = schema + server code that uses it).
- Do NOT make one step per file. Group related files together.
- Order: foundations first. Database schema and shared types, then server code, then UI, then config and docs.
- Every hunk ID belongs to exactly one step. Use only the hunk IDs you were given.
- A hunk marked "MOVED" is code that was relocated, not rewritten. Put both sides of a move
  (the "moved to" hunk and the "moved from" hunk) in the same step, for example "Move parser into its own file".
- title: starts with a verb, at most 8 words.
- summary: ONE short sentence (under 20 words) on what changed and why.`;

const STEPS_SCHEMA = {
  type: 'object',
  properties: {
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          hunks: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'summary', 'hunks'],
      },
    },
  },
  required: ['steps'],
};

// One hunk as the AI sees it: a short ID ("h12") and a one-line-ish overview
type LabeledHunk = {
  id: string;
  ref: HunkRef;
  overview: string;
};

// Called with a plain-English line about what the generator is doing right now
export type OnProgress = (message: string) => void;

// Splits a PR diff into ordered review steps using the local AI
export async function generateSteps(diff: string, prTitle: string, onProgress: OnProgress = () => {}): Promise<GeneratedStep[]> {
  const files = parseDiff(diff);
  const reviewable = files.filter((file) => !isGenerated(file.path));
  const generated = files.filter((file) => isGenerated(file.path));

  // Code that moved as-is needs no re-reading, so the AI gets a one-line note instead of its lines
  const moves = indexMoves(detectMoves(reviewable));
  const hunks = labelHunks(reviewable, moves);
  const steps: GeneratedStep[] = [];
  const used = new Set<string>();

  onProgress(
    `Prepared ${hunks.length} changes in ${reviewable.length} files` +
      (generated.length > 0 ? ` (set aside ${generated.length} lock/generated files)` : '')
  );

  // Almost every PR is one call; only very large ones are split
  const chunks = chunkHunks(hunks);
  for (const [index, chunk] of chunks.entries()) {
    const part = chunks.length > 1 ? `Part ${index + 1} of ${chunks.length}: ` : '';
    onProgress(`${part}AI is reading ${chunk.length} changes…`);

    const answer = await askOllama(SYSTEM_PROMPT, buildPrompt(prTitle, chunk), STEPS_SCHEMA, (tokens) =>
      onProgress(`${part}AI is writing the steps… ${tokens} tokens so far`)
    );
    steps.push(...readSteps(answer, chunk, used));
  }

  onProgress('Checking the AI’s answer and saving the steps');

  // The AI can skip hunks; nothing may go missing from the review
  const leftover = hunks.filter((hunk) => !used.has(hunk.id));
  if (leftover.length > 0) {
    steps.push({
      title: 'Other changes',
      summary: 'Changes the AI didn’t place in a step above.',
      hunks: leftover.map((hunk) => hunk.ref),
    });
  }

  const generatedRefs = generated.flatMap((file) => file.hunks.map((_, index) => ({ path: file.path, hunk: index })));
  if (generatedRefs.length > 0) {
    steps.push({
      title: 'Lock files and generated code',
      summary: 'Written by tools, not people — usually safe to skim.',
      hunks: generatedRefs,
    });
  }

  return steps;
}

export function isGenerated(path: string): boolean {
  return GENERATED_FILES.some((pattern) => pattern.test(path));
}

// Gives every hunk a short ID and an overview line:
//   [h12] packages/database/src/prisma/contract.prisma (added) +12 −0 | model User { | id Int @id …
// Files without hunks (binary files, pure renames) have no code to review, so they're left out.
function labelHunks(files: DiffFile[], moves: Map<string, MoveMark>): LabeledHunk[] {
  const labeled: LabeledHunk[] = [];

  for (const file of files) {
    file.hunks.forEach((hunk, index) => {
      const id = `h${labeled.length + 1}`;
      const status = file.status === 'modified' ? '' : ` (${file.status})`;
      const added = hunk.lines.filter((line) => line.kind === 'add').length;
      const removed = hunk.lines.filter((line) => line.kind === 'remove').length;
      // The function or block the hunk sits in, from its @@ header ("@@ -1,8 +1,11 @@ function foo")
      const context = hunk.header.replace(/^@@[^@]*@@\s*/, '');
      const moveNote = describeMoves(file.path, hunk.lines, moves);
      const keyLines = hunk.lines
        .filter((line) => line.kind !== 'context' && line.text.trim() !== '')
        // In a moved hunk only the lines that really changed are worth showing
        .filter((line) => !moveNote || !movedAsIs(file.path, line, moves))
        .slice(0, KEY_LINES_PER_HUNK)
        .map((line) => line.text.trim().slice(0, MAX_KEY_LINE_LENGTH));

      const parts = [`[${id}] ${file.path}${status} +${added} −${removed}`, context, moveNote, ...keyLines].filter(Boolean);
      labeled.push({ id, ref: { path: file.path, hunk: index }, overview: parts.join(' | ') });
    });
  }

  return labeled;
}

function moveMarkOf(path: string, line: DiffLine, moves: Map<string, MoveMark>): MoveMark | undefined {
  if (line.kind === 'remove' && line.oldNumber !== null) return moves.get(moveKey(path, 'old', line.oldNumber));
  if (line.kind === 'add' && line.newNumber !== null) return moves.get(moveKey(path, 'new', line.newNumber));
  return undefined;
}

function movedAsIs(path: string, line: DiffLine, moves: Map<string, MoveMark>): boolean {
  const mark = moveMarkOf(path, line, moves);
  return mark !== undefined && !mark.changed;
}

// "MOVED from src/a.ts:10–60 (1 line changed)" when most of the hunk is moved code, otherwise null
function describeMoves(path: string, lines: DiffLine[], moves: Map<string, MoveMark>): string | null {
  const changed = lines.filter((line) => line.kind !== 'context');
  const marks = changed.map((line) => moveMarkOf(path, line, moves));
  const asIs = marks.filter((mark) => mark && !mark.changed).length;
  if (changed.length === 0 || asIs / changed.length < MOVED_HUNK_SHARE) return null;

  const seen = new Map<string, { move: CodeMove; side: 'old' | 'new' }>();
  for (const mark of marks) {
    if (mark) seen.set(`${mark.move.id}:${mark.side}`, { move: mark.move, side: mark.side });
  }

  return [...seen.values()]
    .map(({ move, side }) => {
      const edits = side === 'new' ? move.changedNew.length : move.changedOld.length;
      const detail = edits === 0 ? 'unchanged' : `${edits} ${edits === 1 ? 'line' : 'lines'} changed`;
      if (move.reindented) return `MOVED: re-indented only (${detail})`;
      return side === 'new'
        ? `MOVED from ${formatRange(move.from)} (${detail})`
        : `MOVED to ${formatRange(move.to)} (${detail})`;
    })
    .join('; ');
}

// Groups hunk overviews into calls that each fit in the model's memory, keeping file order
function chunkHunks(hunks: LabeledHunk[]): LabeledHunk[][] {
  const chunks: LabeledHunk[][] = [];
  let current: LabeledHunk[] = [];
  let size = 0;

  for (const hunk of hunks) {
    if (current.length > 0 && size + hunk.overview.length > OVERVIEW_CHAR_BUDGET) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(hunk);
    size += hunk.overview.length;
  }
  if (current.length > 0) chunks.push(current);

  return chunks;
}

function buildPrompt(prTitle: string, chunk: LabeledHunk[]): string {
  return `Pull request: ${prTitle}

Group these ${chunk.length} hunks into 3–10 review steps.

${chunk.map((hunk) => hunk.overview).join('\n')}`;
}

// Checks the AI's answer instead of trusting it: unknown or repeated hunks are dropped,
// and steps left with no hunks are skipped
function readSteps(answer: unknown, chunk: LabeledHunk[], used: Set<string>): GeneratedStep[] {
  const byId = new Map(chunk.map((hunk) => [hunk.id, hunk]));
  const byPath = new Map<string, LabeledHunk[]>();
  for (const hunk of chunk) {
    byPath.set(hunk.ref.path, [...(byPath.get(hunk.ref.path) ?? []), hunk]);
  }

  const rawSteps = isRecord(answer) && Array.isArray(answer.steps) ? answer.steps : [];
  const steps: GeneratedStep[] = [];

  for (const raw of rawSteps) {
    if (!isRecord(raw) || !Array.isArray(raw.hunks)) continue;

    const refs: HunkRef[] = [];
    for (const item of raw.hunks) {
      if (typeof item !== 'string') continue;
      for (const hunk of findHunks(item, byId, byPath)) {
        if (used.has(hunk.id)) continue;
        used.add(hunk.id);
        refs.push(hunk.ref);
      }
    }
    if (refs.length === 0) continue;

    steps.push({
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Untitled step',
      summary: typeof raw.summary === 'string' ? raw.summary.trim() : '',
      hunks: refs,
    });
  }

  return steps;
}

// The AI names a hunk in whatever form it likes: "h12", "[h12]", "12",
// or the file's path (which means every hunk of that file)
function findHunks(item: string, byId: Map<string, LabeledHunk>, byPath: Map<string, LabeledHunk[]>): LabeledHunk[] {
  const cleaned = item.trim().replace(/^\[|\]$/g, '');
  const id = /^\d+$/.test(cleaned) ? `h${cleaned}` : cleaned.toLowerCase();

  const hunk = byId.get(id);
  if (hunk) return [hunk];
  return byPath.get(cleaned) ?? [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
