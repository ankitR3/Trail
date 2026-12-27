import { db } from '../../db';
import type { Finding } from '../ai_review/find_problems';
import { fetchTarball } from '../github';
import { getAccessToken } from '../github_tokens';
import type { PullKey } from '../steps/review_store';
import { runFix, type FixRequest } from './run_fix';

// What a fix is for: a GitHub comment's id, or "finding-<id>" for a problem from the AI review or repo scan
export type FixKey = PullKey & { target: string };

export function findingTarget(findingId: string): string {
  return `finding-${findingId}`;
}

// What to fix for a problem the AI found. prTitle is null for a scan of the whole repo.
export function findingRequest(finding: Finding, prTitle: string | null): FixRequest {
  return {
    prTitle,
    path: finding.path,
    line: finding.line,
    side: 'RIGHT',
    diffHunk: null,
    thread: [{ author: 'Trail AI review', body: `${finding.title}\n${finding.explanation}` }],
  };
}

export type FixView = {
  target: string;
  status: 'running' | 'ready' | 'failed';
  error: string | null;
  summary: string | null;
  diff: string | null;
  aiModel: string;
  headSha: string;
  requestedBy: string;
  // While running: what it's doing right now, and when it was asked for
  progress: string | null;
  startedAt: string | null;
};

export type NewFix = {
  key: FixKey;
  headSha: string;
  aiModel: string;
  user: { id: number; login: string };
  request: FixRequest;
};

type FixJob = NewFix & { id: number; progress: string; controller: AbortController };

// Give up on a fix after this long
const MAX_FIX_MS = 20 * 60 * 1000;

// Fixes waiting or running in this server process, by FixJob id, oldest first.
// Like review steps: a fix the database calls "running" that isn't in here died with a restart.
const jobs = new Map<number, FixJob>();
let working = false;

// GitHub names are case-insensitive, so store one spelling
function pullColumns(key: PullKey) {
  return { owner: key.owner.toLowerCase(), repo: key.repo.toLowerCase(), number: key.number };
}

function fixColumns(key: FixKey) {
  return { ...pullColumns(key), commentId: key.target };
}

// Every fix made for a PR's comments and AI review findings
export async function loadFixes(key: PullKey): Promise<FixView[]> {
  const records = await db.orm.public.FixJob.where(pullColumns(key)).all();

  return records.map((record) => {
    const job = jobs.get(record.id);
    const running = record.status === 'running' && job !== undefined;
    const died = record.status === 'running' && !job;
    return {
      target: record.commentId,
      status: died ? 'failed' : record.status,
      error: died ? 'The fix stopped because the Trail server restarted. Try again.' : record.error,
      summary: record.summary,
      diff: record.diff,
      aiModel: record.aiModel,
      headSha: record.headSha,
      requestedBy: record.requestedBy,
      progress: running ? job.progress : null,
      startedAt: running ? record.updatedAt.toISOString() : null,
    };
  });
}

// Saves the fix as "running" and queues it. Returns false if this is already being fixed.
export async function startFix(fix: NewFix): Promise<boolean> {
  const where = fixColumns(fix.key);
  const existing = await db.orm.public.FixJob.where(where).first();
  if (existing && jobs.has(existing.id)) return false;

  const fields = {
    headSha: fix.headSha,
    status: 'running' as const,
    error: null,
    summary: null,
    diff: null,
    aiModel: fix.aiModel,
    requestedBy: fix.user.login,
  };
  const record = await db.orm.public.FixJob.upsert({
    create: { ...where, ...fields },
    update: fields,
    conflictOn: where,
  });
  // Two clicks at the same moment both get here; the first one wins
  if (jobs.has(record.id)) return false;

  jobs.set(record.id, {
    ...fix,
    id: record.id,
    progress: 'Waiting for another fix to finish…',
    controller: new AbortController(),
  });
  void drain();
  return true;
}

// Throws a fix away, stopping it first if it's still running
export async function discardFix(key: FixKey): Promise<void> {
  const where = fixColumns(key);
  const existing = await db.orm.public.FixJob.where(where).first();
  if (!existing) return;
  // Deleted before stopping, so the stopped job finds no row to mark as failed
  await db.orm.public.FixJob.where({ id: existing.id }).delete();
  jobs.get(existing.id)?.controller.abort(new Error('Cancelled'));
}

// Runs the waiting fixes one at a time, so a burst of clicks doesn't start a pile of paid sandboxes
async function drain(): Promise<void> {
  if (working) return;
  working = true;
  try {
    for (;;) {
      const job = jobs.values().next().value;
      if (!job) break;
      try {
        await runJob(job);
      } catch (error) {
        console.error(`Couldn't save the result of fix ${job.id}:`, error);
      } finally {
        jobs.delete(job.id);
      }
    }
  } finally {
    working = false;
  }
}

async function runJob(job: FixJob): Promise<void> {
  const { key, headSha, user, request, controller } = job;
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(MAX_FIX_MS)]);
  const onProgress = (message: string) => {
    job.progress = message;
  };

  try {
    signal.throwIfAborted();
    onProgress('Downloading the code…');
    // Read the token now: the one from the click may have expired while this fix waited
    const requester = await db.orm.public.User.where({ id: user.id }).first();
    if (!requester) throw new Error('The user who asked for this fix no longer exists.');
    const token = await getAccessToken(requester);
    const tarball = await fetchTarball(token, key.owner, key.repo, headSha);

    const { summary, diff } = await runFix(request, tarball, signal, onProgress);
    await db.orm.public.FixJob.where({ id: job.id }).update({ status: 'ready', summary, diff });
  } catch (error) {
    if (controller.signal.aborted) return;
    console.error(`Fix ${job.id} failed:`, error);
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    const message = timedOut
      ? 'The fix took too long, so Trail stopped it.'
      : error instanceof Error
        ? error.message
        : 'Something went wrong while making the fix.';
    await db.orm.public.FixJob.where({ id: job.id }).update({ status: 'failed', error: message });
  }
}
