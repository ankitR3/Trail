import { Request, Response } from 'express';
import { loadAiReview, repoScanKey } from '../../../services/ai_review/ai_review_store';
import { loadFixes } from '../../../services/fixes/fix_store';
import { fetchRepo } from '../../../services/github';
import { scanPushTarget } from '../../../services/fixes/push_fix';
import { sendError } from '../send_error';
import { readRepoParams } from './read_repo_params';

// The AI fixes for a repo scan's findings
const listScanFixes = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  try {
    // Asking GitHub first also checks this user can see the repo
    await fetchRepo(req.user!.accessToken, owner, repo);
    const key = repoScanKey(owner, repo);
    const [fixes, scan] = await Promise.all([loadFixes(key), loadAiReview(key)]);
    const pushTo = scanPushTarget(scan.branch);
    // A new scan throws the old fixes away, so a fix always matches the scan it's shown with
    res.json(fixes.map((fix) => ({ ...fix, stale: false, pushTo })));
  } catch (error) {
    sendError(res, error);
  }
};

export default listScanFixes;
