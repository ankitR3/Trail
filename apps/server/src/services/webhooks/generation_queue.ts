import { fetchPull, fetchPullDiff } from '../github';
import { getInstallationToken } from '../github_app';
import { generateAndWait, loadReview, type PullKey } from '../steps/review_store';

// Review steps to make because a PR was opened or got new commits.
// Only used with a local AI (see the webhook controller), which handles one PR at a time, so jobs wait here and run in order.

export type GenerationJob = { key: PullKey; installationId: number };

// One waiting job per PR. Map keeps the order jobs arrived in; a second push to a PR that's
// still waiting just replaces its job, so 5 quick pushes cost one generation, not five.
// A push that arrives while its PR is being worked on is queued again and runs after.
const waiting = new Map<string, GenerationJob>();
let working = false;

function jobId(key: PullKey): string {
  return `${key.owner}/${key.repo}#${key.number}`.toLowerCase();
}

export function enqueueGeneration(job: GenerationJob): void {
  waiting.set(jobId(job.key), job);
  void drain();
}

// How many PRs are waiting (for logs and tests)
export function waitingCount(): number {
  return waiting.size;
}

async function drain(): Promise<void> {
  if (working) return;
  working = true;
  try {
    for (;;) {
      const next = waiting.entries().next();
      if (next.done) break;
      const [id, job] = next.value;
      waiting.delete(id);
      try {
        await runJob(job);
      } catch (error) {
        console.error(`Webhook generation failed for ${id}:`, error);
      }
    }
  } finally {
    working = false;
  }
}

async function runJob({ key, installationId }: GenerationJob): Promise<void> {
  const token = await getInstallationToken(installationId);

  // Read the PR now rather than trusting the webhook: by the time this job runs the PR may
  // have newer commits, or be closed. This always works on the PR as it is right now.
  const pull = await fetchPull(token, key.owner, key.repo, key.number);
  if (pull.state !== 'open') return;

  const review = await loadReview(key);
  if (review.status === 'ready' && review.headSha === pull.head.sha) return;

  const diff = await fetchPullDiff(token, key.owner, key.repo, key.number);
  console.log(`Webhook: making review steps for ${jobId(key)} at ${pull.head.sha.slice(0, 7)}`);
  await generateAndWait(key, pull.head.sha, diff, pull.title);
}
