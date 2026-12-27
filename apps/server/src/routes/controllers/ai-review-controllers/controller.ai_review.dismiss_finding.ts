import { Request, Response } from 'express';
import { dismissFinding as removeFinding, loadAiReview } from '../../../services/ai_review/ai_review_store';
import { fetchPull } from '../../../services/github';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Drop one problem from a PR's AI review, with any fix made for it
const dismissFinding = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  try {
    // Asking GitHub first also checks this user can see the PR
    const pull = await fetchPull(req.user!.accessToken, key.owner, key.repo, key.number);
    await removeFinding(key, String(req.params.findingId));
    const review = await loadAiReview(key);
    res.json({ ...review, stale: review.headSha !== null && review.headSha !== pull.head.sha });
  } catch (error) {
    sendError(res, error);
  }
};

export default dismissFinding;
