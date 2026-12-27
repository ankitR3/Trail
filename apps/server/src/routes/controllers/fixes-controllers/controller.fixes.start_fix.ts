import { Request, Response } from 'express';
import type { GithubPull } from '../../../types/github';
import { agentModelName } from '../../../services/agent/agent_model';
import { isSandboxConfigured } from '../../../services/agent/sandbox';
import { loadAiReview } from '../../../services/ai_review/ai_review_store';
import { findingTarget, startFix as queueFix } from '../../../services/fixes/fix_store';
import type { FixRequest } from '../../../services/fixes/run_fix';
import { fetchPull, fetchReviewComments } from '../../../services/github';
import type { PullKey } from '../../../services/steps/review_store';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

type StartFixBody = { kind: 'comment'; commentId: number } | { kind: 'finding'; findingId: string };

// Checks the JSON the web app sent; null if anything is missing or wrong
function readBody(raw: unknown): StartFixBody | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { commentId, findingId } = raw as Record<string, unknown>;
  if (typeof findingId === 'string' && findingId) return { kind: 'finding', findingId };
  if (typeof commentId === 'number' && Number.isSafeInteger(commentId) && commentId > 0) return { kind: 'comment', commentId };
  return null;
}

type Job = { target: string; request: FixRequest };

// What to fix for a GitHub comment thread; null if the comment is gone
async function readComment(accessToken: string, key: PullKey, pull: GithubPull, commentId: number): Promise<Job | null> {
  const comments = await fetchReviewComments(accessToken, key.owner, key.repo, key.number);
  const root = comments.find((comment) => comment.id === commentId);
  if (!root) return null;
  const thread = [root, ...comments.filter((comment) => comment.in_reply_to_id === root.id)];

  return {
    target: String(commentId),
    request: {
      prTitle: pull.title,
      path: root.path,
      line: root.line,
      side: root.side,
      diffHunk: root.diff_hunk ?? null,
      thread: thread.map(({ user, body }) => ({ author: user?.login ?? 'ghost', body })),
    },
  };
}

// What to fix for a problem the AI review found; null if it was dismissed
async function readFinding(key: PullKey, pull: GithubPull, findingId: string): Promise<Job | null> {
  const { findings } = await loadAiReview(key);
  const finding = findings.find(({ id }) => id === findingId);
  if (!finding) return null;

  return {
    target: findingTarget(finding.id),
    request: {
      prTitle: pull.title,
      path: finding.path,
      line: finding.line,
      side: 'RIGHT',
      diffHunk: null,
      thread: [{ author: 'Trail AI review', body: `${finding.title}\n${finding.explanation}` }],
    },
  };
}

// Start fixing one comment or finding with the AI. Answers right away; the web app then polls GET …/fixes.
const startFix = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  const input = readBody(req.body);
  if (!key || !input) {
    res.status(400).json({ error: 'Invalid pull request, comment or finding' });
    return;
  }

  const aiModel = agentModelName();
  if (!aiModel || !isSandboxConfigured()) {
    res.status(503).json({ error: 'Fix with AI isn’t set up: add the FIX_AI_ and MODAL_TOKEN_ lines to .env' });
    return;
  }

  try {
    const { id, login, accessToken } = req.user!;
    const pull = await fetchPull(accessToken, key.owner, key.repo, key.number);
    if (pull.state !== 'open') {
      res.status(409).json({ error: 'This pull request is closed' });
      return;
    }
    // A fork's code comes from someone outside the repo, and Trail couldn't push a fix to it anyway
    if (pull.head.repo?.id !== pull.base.repo.id) {
      res.status(409).json({ error: 'Fix with AI doesn’t work on pull requests from forks' });
      return;
    }

    const job =
      input.kind === 'comment'
        ? await readComment(accessToken, key, pull, input.commentId)
        : await readFinding(key, pull, input.findingId);
    if (!job) {
      res.status(404).json({ error: 'This comment or finding no longer exists' });
      return;
    }

    const started = await queueFix({
      key: { ...key, target: job.target },
      headSha: pull.head.sha,
      aiModel,
      user: { id, login },
      request: job.request,
    });
    res.status(started ? 202 : 200).json({ started });
  } catch (error) {
    sendError(res, error);
  }
};

export default startFix;
