import { Request, Response } from 'express';
import { fetchPull } from '../../../services/github';
import { loadFixes } from '../../../services/fixes/fix_store';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Every AI fix made for a PR's comments and AI review findings
const listFixes = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  try {
    // Asking GitHub first also checks this user can see the PR
    const pull = await fetchPull(req.user!.accessToken, key.owner, key.repo, key.number);
    const fixes = await loadFixes(key);
    // stale = the PR got new commits after the fix was made
    res.json(fixes.map((fix) => ({ ...fix, stale: fix.headSha !== pull.head.sha })));
  } catch (error) {
    sendError(res, error);
  }
};

export default listFixes;
