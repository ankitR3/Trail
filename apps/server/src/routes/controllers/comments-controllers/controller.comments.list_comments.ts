import { Request, Response } from 'express';
import { fetchReviewComments } from '../../../services/github';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';
import { toComment } from './to_comment';

// Every line comment on a PR, straight from GitHub (Trail doesn't keep its own copy)
const listComments = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  try {
    const comments = await fetchReviewComments(req.user!.accessToken, key.owner, key.repo, key.number);
    res.json(comments.map(toComment));
  } catch (error) {
    sendError(res, error);
  }
};

export default listComments;
