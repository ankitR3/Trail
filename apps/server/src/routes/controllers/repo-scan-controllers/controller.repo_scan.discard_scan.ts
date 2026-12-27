import { Request, Response } from 'express';
import { discardAiReview, loadAiReview, repoScanKey } from '../../../services/ai_review/ai_review_store';
import { fetchRepo } from '../../../services/github';
import { sendError } from '../send_error';
import { readRepoParams } from './read_repo_params';

// Throw away a repo's scan, or cancel it if it's still running
const discardScan = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  try {
    // Asking GitHub first also checks this user can see the repo
    await fetchRepo(req.user!.accessToken, owner, repo);
    const key = repoScanKey(owner, repo);
    await discardAiReview(key);
    res.json({ ...(await loadAiReview(key)), stale: false });
  } catch (error) {
    sendError(res, error);
  }
};

export default discardScan;
