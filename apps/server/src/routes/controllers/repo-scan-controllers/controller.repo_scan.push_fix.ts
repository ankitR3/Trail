import { Request, Response } from 'express';
import { loadAiReview, repoScanKey } from '../../../services/ai_review/ai_review_store';
import { findingTarget } from '../../../services/fixes/fix_store';
import { pushFix, scanPushTarget } from '../../../services/fixes/push_fix';
import { fetchRepo } from '../../../services/github';
import { sendError } from '../send_error';
import { readRepoParams } from './read_repo_params';

// Send a scan finding's fix to GitHub, as a new pull request into the branch that was scanned
const pushScanFix = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  try {
    const { accessToken } = req.user!;
    // Asking GitHub first also checks this user can see the repo
    await fetchRepo(accessToken, owner, repo);
    const key = { ...repoScanKey(owner, repo), target: String(req.params.target) };
    const scan = await loadAiReview(key);
    const target = scanPushTarget(scan.branch);
    const finding = scan.findings.find(({ id }) => findingTarget(id) === key.target);
    const pushed =
      target && (await pushFix({ key, accessToken, target, findingTitle: finding?.title ?? null, commentId: null }));
    if (!pushed) {
      res.status(409).json({ error: 'There’s no fix to push here. It may already be on GitHub.' });
      return;
    }
    res.status(201).json(pushed);
  } catch (error) {
    sendError(res, error);
  }
};

export default pushScanFix;
