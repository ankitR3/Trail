import { Request, Response } from 'express';
import { fetchPull } from '../../../services/github';
import { loadFixes } from '../../../services/fixes/fix_store';
import { pullPushTarget } from '../../../services/fixes/push_fix';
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
    // Only looked up when there's something to push
    const canPush = fixes.some((fix) => fix.diff && !fix.pushed);
    const pushTo = canPush ? await pullPushTarget(req.user!.accessToken, key, pull) : null;
    // stale = the PR got new commits after the fix was made
    res.json(fixes.map((fix) => ({ ...fix, stale: !fix.pushed && fix.headSha !== pull.head.sha, pushTo })));
  } catch (error) {
    sendError(res, error);
  }
};

export default listFixes;
