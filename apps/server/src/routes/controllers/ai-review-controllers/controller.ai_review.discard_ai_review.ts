import { Request, Response } from 'express';
import { discardAiReview as removeReview, loadAiReview } from '../../../services/ai_review/ai_review_store';
import { fetchPull } from '../../../services/github';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Throw away a PR's AI review, or cancel it if it's still running
const discardAiReview = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  try {
    // Asking GitHub first also checks this user can see the PR
    await fetchPull(req.user!.accessToken, key.owner, key.repo, key.number);
    await removeReview(key);
    res.json({ ...(await loadAiReview(key)), stale: false });
  } catch (error) {
    sendError(res, error);
  }
};

export default discardAiReview;
