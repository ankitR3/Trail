import { Request } from 'express';

export function readRepoParams(req: Request): { owner: string; repo: string } {
  return { owner: String(req.params.owner), repo: String(req.params.repo) };
}
