import type { HunkRef } from '@repo/diff';
import { db } from '../../db';
import { generateSteps, type GeneratedStep } from './generate_steps';
import { stepsModelName } from './steps_model';

export type PullKey = { owner: string; repo: string; number: number };

export type ReviewStatus = 'none' | 'generating' | 'ready' | 'failed';

export type StepView = { order: number; title: string; summary: string; hunks: HunkRef[] };

export type ReviewView = {
  status: ReviewStatus;
  error: string | null;
  aiModel: string | null;
  headSha: string | null;
  generatedAt: string | null;
  // While generating: what it's doing right now, and when it started
  progress: string | null;
  startedAt: string | null;
  steps: StepView[];
};

// What each running generation is doing right now, by PullRequest id.
// Kept in memory, not the database: it changes many times a second and only matters while the job runs.
// It also tells which jobs are alive: if the server restarts (e.g. `--watch` after a code change),
// this map starts empty, so a PR the database still calls "generating" is known to be dead.
const progressById = new Map<number, string>();

// The running generation itself, by PullRequest id, so a webhook can wait for it to finish
const jobsById = new Map<number, Promise<void>>();

// GitHub names are case-insensitive ("AnkitR3/Trail" = "ankitr3/trail"), so store one spelling
function normalize(key: PullKey): PullKey {
  return { owner: key.owner.toLowerCase(), repo: key.repo.toLowerCase(), number: key.number };
}

// "generating" in the database, but no job for it in this server process: it died with a restart
function isStuck(record: { id: number; status: string }): boolean {
  return record.status === 'generating' && !progressById.has(record.id);
}

// The saved review steps for a PR, or status 'none' if Trail hasn't made any yet
export async function loadReview(key: PullKey): Promise<ReviewView> {
  const record = await db.orm.public.PullRequest.where(normalize(key))
    .include('steps', (steps) => steps.orderBy((step) => step.order.asc()))
    .first();

  if (!record) {
    return {
      status: 'none',
      error: null,
      aiModel: null,
      headSha: null,
      generatedAt: null,
      progress: null,
      startedAt: null,
      steps: [],
    };
  }

  const stuck = isStuck(record);
  const generating = record.status === 'generating' && !stuck;

  return {
    status: stuck ? 'failed' : record.status,
    error: stuck ? 'Generation stopped because the Trail server restarted. Try again.' : record.error,
    aiModel: record.aiModel,
    headSha: record.headSha,
    generatedAt: record.status === 'ready' ? record.updatedAt.toISOString() : null,
    progress: generating ? (progressById.get(record.id) ?? 'Starting…') : null,
    // updatedAt is set when generation starts and not touched again until it ends
    startedAt: generating ? record.updatedAt.toISOString() : null,
    steps: record.steps.map((step) => ({
      order: step.order,
      title: step.title,
      summary: step.summary,
      hunks: toHunkRefs(step.hunks),
    })),
  };
}

// Marks the PR as "generating" and starts the AI in the background.
// Returns false if a generation for this PR is already running.
export async function startGeneration(key: PullKey, headSha: string, diff: string, prTitle: string): Promise<boolean> {
  const where = normalize(key);
  const existing = await db.orm.public.PullRequest.where(where).first();
  if (existing && existing.status === 'generating' && !isStuck(existing)) {
    return false;
  }

  const pullRequestId = await markGenerating(where, headSha);
  // Not awaited: a big PR can take minutes, so the web app polls loadReview until it's done
  void runTracked(pullRequestId, diff, prTitle);
  return true;
}

// For webhooks: waits for any generation already running on this PR, then makes steps for headSha
// and resolves when they're saved. Unlike startGeneration, a new commit is never dropped
// just because the previous one is still being worked on.
export async function generateAndWait(key: PullKey, headSha: string, diff: string, prTitle: string): Promise<void> {
  const where = normalize(key);
  for (;;) {
    const existing = await db.orm.public.PullRequest.where(where).first();
    const running = existing ? jobsById.get(existing.id) : undefined;
    if (!running) break;
    await running;
  }

  const pullRequestId = await markGenerating(where, headSha);
  await runTracked(pullRequestId, diff, prTitle);
}

// Saves the PR as "generating" for headSha and returns its id
async function markGenerating(where: PullKey, headSha: string): Promise<number> {
  const fields = { headSha, status: 'generating' as const, error: null, aiModel: stepsModelName() };
  const record = await db.orm.public.PullRequest.upsert({
    create: { ...where, ...fields },
    update: fields,
    conflictOn: where,
  });
  return record.id;
}

// Runs the AI and remembers the job until it ends. Never rejects: failures are saved on the PR.
async function runTracked(pullRequestId: number, diff: string, prTitle: string): Promise<void> {
  // Set before any await, so isStuck and generateAndWait see the job straight away
  progressById.set(pullRequestId, 'Starting…');
  const job = runGeneration(pullRequestId, diff, prTitle).catch((error) => {
    console.error(`Couldn't save the failure for PullRequest ${pullRequestId}:`, error);
  });
  jobsById.set(pullRequestId, job);
  try {
    await job;
  } finally {
    // A newer job may have taken this PR's slot; only clear our own
    if (jobsById.get(pullRequestId) === job) {
      jobsById.delete(pullRequestId);
      progressById.delete(pullRequestId);
    }
  }
}

async function runGeneration(pullRequestId: number, diff: string, prTitle: string): Promise<void> {
  try {
    const steps = await generateSteps(diff, prTitle, (message) => progressById.set(pullRequestId, message));
    await saveSteps(pullRequestId, steps);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Something went wrong while generating steps.';
    console.error(`Step generation failed for PullRequest ${pullRequestId}:`, error);
    await db.orm.public.PullRequest.where({ id: pullRequestId }).update({ status: 'failed', error: message });
  }
}

// Replaces the PR's old steps with the new ones, all or nothing
async function saveSteps(pullRequestId: number, steps: GeneratedStep[]): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.orm.public.Step.where({ pullRequestId }).deleteAll();
    for (const [index, step] of steps.entries()) {
      await tx.orm.public.Step.create({
        pullRequestId,
        order: index + 1,
        title: step.title,
        summary: step.summary,
        hunks: step.hunks,
      });
    }
    await tx.orm.public.PullRequest.where({ id: pullRequestId }).update({ status: 'ready', error: null });
  });
}

// hunks is a JSON column, so check its shape when reading it back
function toHunkRefs(value: unknown): HunkRef[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is HunkRef =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as Record<string, unknown>).path === 'string' &&
      typeof (item as Record<string, unknown>).hunk === 'number'
  );
}
