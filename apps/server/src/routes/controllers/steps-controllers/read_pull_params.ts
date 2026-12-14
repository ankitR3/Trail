import { Request, Response } from 'express';
import { GithubError } from '../../../services/github';
import type { PullKey } from '../../../services/steps/review_store';

// Reads :owner, :repo and :number from the URL; null if the number isn't a positive whole number
export function readPullParams(req: Request): PullKey | null {
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);
  const number = Number(req.params.number);
  if (!Number.isInteger(number) || number <= 0) return null;
  return { owner, repo, number };
}

// Turns a failure into a JSON error the web app can show
export function sendStepsError(res: Response, error: unknown) {
  if (error instanceof GithubError) {
    res.status(error.status === 401 ? 401 : error.status === 404 ? 404 : 502).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong on the server' });
}
