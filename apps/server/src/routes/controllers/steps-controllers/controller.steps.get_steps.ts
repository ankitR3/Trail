import { Request, Response } from 'express';
import { fetchPull } from '../../../services/github';
import { loadReview } from '../../../services/steps/review_store';
import { sendError } from '../send_error';
import { readPullParams } from './read_pull_params';

// Get the saved review steps for a PR, and whether they're stale (the PR got new commits since)
const getSteps = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  try {
    // Asking GitHub first also checks this user can see the PR
    const pull = await fetchPull(req.user!.accessToken, key.owner, key.repo, key.number);
    const review = await loadReview(key);

    res.json({
      ...review,
      stale: review.headSha !== null && review.headSha !== pull.head.sha,
    });
  } catch (error) {
    sendError(res, error);
  }
};

export default getSteps;
