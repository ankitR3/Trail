import { Request, Response } from 'express';
import { dismissFinding as removeFinding, repoScanKey } from '../../../services/ai_review/ai_review_store';
import { fetchRepo } from '../../../services/github';
import { sendError } from '../send_error';
import { loadScan } from './load_scan';
import { readRepoParams } from './read_repo_params';

// Drop one problem from a repo's scan, with any fix made for it
const dismissFinding = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  try {
    const { accessToken } = req.user!;
    // Asking GitHub first also checks this user can see the repo
    await fetchRepo(accessToken, owner, repo);
    await removeFinding(repoScanKey(owner, repo), String(req.params.findingId));
    res.json(await loadScan(accessToken, owner, repo));
  } catch (error) {
    sendError(res, error);
  }
};

export default dismissFinding;
