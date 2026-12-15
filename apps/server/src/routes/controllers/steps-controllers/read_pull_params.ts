import { Request } from 'express';
import type { PullKey } from '../../../services/steps/review_store';

// Reads :owner, :repo and :number from the URL; null if the number isn't a positive whole number
export function readPullParams(req: Request): PullKey | null {
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);
  const number = Number(req.params.number);
  if (!Number.isInteger(number) || number <= 0) return null;
  return { owner, repo, number };
}
