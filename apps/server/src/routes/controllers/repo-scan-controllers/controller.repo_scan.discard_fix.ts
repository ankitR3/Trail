import { Request, Response } from 'express';
import { repoScanKey } from '../../../services/ai_review/ai_review_store';
import { discardFix } from '../../../services/fixes/fix_store';
import { fetchRepo } from '../../../services/github';
import { sendError } from '../send_error';
import { readRepoParams } from './read_repo_params';

// Throw away the AI fix for a repo scan's finding, or cancel it if it's still being made
const discardScanFix = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  try {
    // Asking GitHub first also checks this user can see the repo
    await fetchRepo(req.user!.accessToken, owner, repo);
    await discardFix({ ...repoScanKey(owner, repo), target: String(req.params.target) });
    res.json({ discarded: true });
  } catch (error) {
    sendError(res, error);
  }
};

export default discardScanFix;
