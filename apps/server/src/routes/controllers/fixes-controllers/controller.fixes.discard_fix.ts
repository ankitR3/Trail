import { Request, Response } from 'express';
import { fetchPull } from '../../../services/github';
import { discardFix as removeFix } from '../../../services/fixes/fix_store';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Throw away a comment's AI fix, or cancel it if it's still running
const discardFix = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  const commentId = Number(req.params.commentId);
  if (!key || !Number.isSafeInteger(commentId) || commentId <= 0) {
    res.status(400).json({ error: 'Invalid pull request or comment' });
    return;
  }

  try {
    // Asking GitHub first also checks this user can see the PR
    await fetchPull(req.user!.accessToken, key.owner, key.repo, key.number);
    await removeFix({ ...key, commentId });
    res.json({ discarded: true });
  } catch (error) {
    sendError(res, error);
  }
};

export default discardFix;
