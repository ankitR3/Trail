import { Request, Response } from 'express';
import { fetchPull, fetchPullDiff } from '../../../services/github';
import { loadReview, startGeneration } from '../../../services/steps/review_store';
import { sendError } from '../send_error';
import { readPullParams } from './read_pull_params';

// Start (re)generating a PR's review steps with the local AI.
// Answers right away with status "generating"; the web app then polls GET …/steps until it's ready.
const generateSteps = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  try {
    const { accessToken } = req.user!;
    const pull = await fetchPull(accessToken, key.owner, key.repo, key.number);
    const diff = await fetchPullDiff(accessToken, key.owner, key.repo, key.number);

    const started = await startGeneration(key, pull.head.sha, diff, pull.title);
    const review = await loadReview(key);

    res.status(started ? 202 : 200).json({ ...review, stale: false });
  } catch (error) {
    sendError(res, error);
  }
};

export default generateSteps;
