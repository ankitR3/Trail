import { Request, Response } from 'express';
import { loadAiReview } from '../../../services/ai_review/ai_review_store';
import { findingTarget } from '../../../services/fixes/fix_store';
import { pullPushTarget, pushFix as sendFix } from '../../../services/fixes/push_fix';
import { fetchPull } from '../../../services/github';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Send an AI fix to GitHub: a commit on the PR's branch, or a new PR into it when it's a shared branch like dev
const pushFix = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  try {
    const { accessToken } = req.user!;
    const fixKey = { ...key, target: String(req.params.target) };
    const pull = await fetchPull(accessToken, key.owner, key.repo, key.number);
    const target = await pullPushTarget(accessToken, key, pull);
    if (!target) {
      res.status(409).json({ error: 'Trail can’t push to this pull request: it’s closed or comes from a fork' });
      return;
    }

    const { findings } = await loadAiReview(key);
    const finding = findings.find(({ id }) => findingTarget(id) === fixKey.target);
    const pushed = await sendFix({
      key: fixKey,
      accessToken,
      target,
      findingTitle: finding?.title ?? null,
      // A comment's target is its GitHub id
      commentId: /^\d+$/.test(fixKey.target) ? Number(fixKey.target) : null,
    });
    if (!pushed) {
      res.status(409).json({ error: 'There’s no fix to push here. It may already be on GitHub.' });
      return;
    }
    res.status(201).json(pushed);
  } catch (error) {
    sendError(res, error);
  }
};

export default pushFix;
