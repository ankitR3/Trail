import { db } from '../../db';
import { discardFix, findingTarget } from '../fixes/fix_store';
import { fetchTarball } from '../github';
import type { PullKey } from '../steps/review_store';
import { SEVERITIES, type Finding, type ReviewResult } from './find_problems';

export type AiReviewView = {
  status: 'none' | 'running' | 'ready' | 'failed';
  error: string | null;
  findings: Finding[];
  notes: string | null;
  aiModel: string | null;
  headSha: string | null;
  // Only for a scan of the whole repo: the branch it read
  branch: string | null;
  // While running: what the AI is doing right now, and when it started
  progress: string | null;
  startedAt: string | null;
};

export type NewAiReview = {
  key: PullKey;
  headSha: string;
  branch: string | null;
  aiModel: string;
  user: { login: string; accessToken: string };
  // Does the work, given the repo's code at headSha
  run: (tarball: Uint8Array, signal: AbortSignal, onProgress: (message: string) => void) => Promise<ReviewResult>;
};

type ReviewJob = { progress: string; controller: AbortController };

// A scan of the whole repo is stored like a review of PR 0: GitHub's PR numbers start at 1
export function repoScanKey(owner: string, repo: string): PullKey {
  return { owner, repo, number: 0 };
}

// Give up on a review after this long
const MAX_REVIEW_MS = 25 * 60 * 1000;

// Reviews running in this server process, by AiReview id. One the database calls "running"
// that isn't in here died with a restart.
const jobs = new Map<number, ReviewJob>();

// GitHub names are case-insensitive, so store one spelling
function columns(key: PullKey) {
  return { owner: key.owner.toLowerCase(), repo: key.repo.toLowerCase(), number: key.number };
}

// The latest AI review of a PR (or scan of a repo), or status 'none'
export async function loadAiReview(key: PullKey): Promise<AiReviewView> {
  const record = await db.orm.public.AiReview.where(columns(key)).first();
  if (!record) {
    return {
      status: 'none',
      error: null,
      findings: [],
      notes: null,
      aiModel: null,
      headSha: null,
      branch: null,
      progress: null,
      startedAt: null,
    };
  }

  const job = record.status === 'running' ? jobs.get(record.id) : undefined;
  const died = record.status === 'running' && !job;
  return {
    status: died ? 'failed' : record.status,
    error: died ? 'The review stopped because the Trail server restarted. Try again.' : record.error,
    findings: toFindings(record.findings),
    notes: record.notes,
    aiModel: record.aiModel,
    headSha: record.headSha,
    branch: record.branch,
    progress: job?.progress ?? null,
    startedAt: job ? record.updatedAt.toISOString() : null,
  };
}

// Saves the review as "running" and starts it in the background.
// Returns false if this PR is already being reviewed.
export async function startAiReview(review: NewAiReview): Promise<boolean> {
  const where = columns(review.key);
  const existing = await db.orm.public.AiReview.where(where).first();
  if (existing && jobs.has(existing.id)) return false;

  const fields = {
    headSha: review.headSha,
    branch: review.branch,
    status: 'running' as const,
    error: null,
    findings: [],
    notes: null,
    aiModel: review.aiModel,
    requestedBy: review.user.login,
  };
  const record = await db.orm.public.AiReview.upsert({
    create: { ...where, ...fields },
    update: fields,
    conflictOn: where,
  });
  // Two clicks at the same moment both get here; the first one wins
  if (jobs.has(record.id)) return false;

  const job = { progress: 'Starting…', controller: new AbortController() };
  jobs.set(record.id, job);
  // Not awaited: a review takes minutes, so the web app polls loadAiReview until it's done
  void runJob(record.id, job, review)
    .catch((error) => console.error(`Couldn't save the result of AI review ${record.id}:`, error))
    .finally(() => jobs.delete(record.id));

  // The old findings are gone, so fixes made for them have nothing to show under
  if (existing) await discardFindingFixes(review.key, toFindings(existing.findings));
  return true;
}

// Throws the review away, stopping it first if it's still running
export async function discardAiReview(key: PullKey): Promise<void> {
  const existing = await db.orm.public.AiReview.where(columns(key)).first();
  if (!existing) return;
  // Deleted before stopping, so the stopped job finds no row to mark as failed
  await db.orm.public.AiReview.where({ id: existing.id }).delete();
  jobs.get(existing.id)?.controller.abort(new Error('Cancelled'));
  await discardFindingFixes(key, toFindings(existing.findings));
}

export async function dismissFinding(key: PullKey, findingId: string): Promise<void> {
  const existing = await db.orm.public.AiReview.where(columns(key)).first();
  if (!existing) return;
  const findings = toFindings(existing.findings);
  await db.orm.public.AiReview.where({ id: existing.id }).update({
    findings: findings.filter((finding) => finding.id !== findingId),
  });
  await discardFindingFixes(key, findings.filter((finding) => finding.id === findingId));
}

async function discardFindingFixes(key: PullKey, findings: Finding[]): Promise<void> {
  for (const finding of findings) await discardFix({ ...key, target: findingTarget(finding.id) });
}

async function runJob(id: number, job: ReviewJob, { key, headSha, user, run }: NewAiReview): Promise<void> {
  const signal = AbortSignal.any([job.controller.signal, AbortSignal.timeout(MAX_REVIEW_MS)]);
  const onProgress = (message: string) => {
    job.progress = message;
  };

  try {
    onProgress('Downloading the code…');
    const tarball = await fetchTarball(user.accessToken, key.owner, key.repo, headSha);
    const { findings, notes } = await run(tarball, signal, onProgress);
    await db.orm.public.AiReview.where({ id }).update({ status: 'ready', findings, notes });
  } catch (error) {
    if (job.controller.signal.aborted) return;
    console.error(`AI review ${id} failed:`, error);
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    const message = timedOut
      ? 'The review took too long, so Trail stopped it.'
      : error instanceof Error
        ? error.message
        : 'Something went wrong while reviewing.';
    await db.orm.public.AiReview.where({ id }).update({ status: 'failed', error: message });
  }
}

// findings is a JSON column, so check its shape when reading it back
function toFindings(value: unknown): Finding[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Finding => {
    if (typeof item !== 'object' || item === null) return false;
    const finding = item as Record<string, unknown>;
    return (
      typeof finding.id === 'string' &&
      typeof finding.path === 'string' &&
      typeof finding.line === 'number' &&
      SEVERITIES.some((severity) => severity === finding.severity) &&
      typeof finding.title === 'string' &&
      typeof finding.explanation === 'string'
    );
  });
}
