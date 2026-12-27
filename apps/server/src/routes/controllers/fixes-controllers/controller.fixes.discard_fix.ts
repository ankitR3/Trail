import { Request, Response } from 'express';
import { fetchPull } from '../../../services/github';
import { discardFix as removeFix } from '../../../services/fixes/fix_store';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Throw away an AI fix, or cancel it if it's still running
const discardFix = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  try {
    // Asking GitHub first also checks this user can see the PR
    await fetchPull(req.user!.accessToken, key.owner, key.repo, key.number);
    await removeFix({ ...key, target: String(req.params.target) });
    res.json({ discarded: true });
  } catch (error) {
    sendError(res, error);
  }
};

export default discardFix;
