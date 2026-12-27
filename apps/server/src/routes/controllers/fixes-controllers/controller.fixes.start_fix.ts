import { Request, Response } from 'express';
import { fetchPull, fetchReviewComments } from '../../../services/github';
import { fixModelName } from '../../../services/fixes/fix_model';
import { startFix as queueFix } from '../../../services/fixes/fix_store';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Start fixing one comment with the AI. Answers right away; the web app then polls GET …/fixes.
const startFix = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  const commentId: unknown = req.body?.commentId;
  if (!key || typeof commentId !== 'number' || !Number.isSafeInteger(commentId) || commentId <= 0) {
    res.status(400).json({ error: 'Invalid pull request or comment' });
    return;
  }

  const aiModel = fixModelName();
  if (!aiModel) {
    res.status(503).json({ error: 'Fix with AI isn’t set up: add FIX_AI_BASE_URL and FIX_AI_MODEL to .env' });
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

    const comments = await fetchReviewComments(accessToken, key.owner, key.repo, key.number);
    const root = comments.find((comment) => comment.id === commentId);
    if (!root) {
      res.status(404).json({ error: 'This comment is no longer on GitHub' });
      return;
    }
    const thread = [root, ...comments.filter((comment) => comment.in_reply_to_id === root.id)];

    const started = await queueFix({
      key: { ...key, commentId },
      headSha: pull.head.sha,
      aiModel,
      user: { id, login },
      request: {
        prTitle: pull.title,
        path: root.path,
        line: root.line,
        side: root.side,
        diffHunk: root.diff_hunk ?? null,
        thread: thread.map(({ user, body }) => ({ author: user?.login ?? 'ghost', body })),
      },
    });
    res.status(started ? 202 : 200).json({ started });
  } catch (error) {
    sendError(res, error);
  }
};

export default startFix;
