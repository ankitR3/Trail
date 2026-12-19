import { Request, Response } from 'express';
import { fetchPull, fetchPullDiff } from '../../../services/github';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Get a single pull request with its diff
const getPull = async (req: Request, res: Response) => {
  const { accessToken } = req.user!;
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }
  const { owner, repo, number } = key;

  try {
    // Fetch PR metadata
    const pr = await fetchPull(accessToken, owner, repo, number);

    // Fetch the raw diff
    const diff = await fetchPullDiff(accessToken, owner, repo, number);

    res.json({
      id: pr.id,
      number: pr.number,
      title: pr.title,
      description: pr.body,
      state: pr.state,
      author: {
        login: pr.user.login,
        avatar: pr.user.avatar_url,
      },
      baseBranch: pr.base.ref,
      headBranch: pr.head.ref,
      // The commit this diff shows; a review is pinned to it
      headSha: pr.head.sha,
      createdAt: pr.created_at,
      updatedAt: pr.updated_at,
      additions: pr.additions,
      deletions: pr.deletions,
      changedFiles: pr.changed_files,
      mergeable: pr.mergeable,
      diff,
    });
  } catch (error) {
    sendError(res, error);
  }
};

export default getPull;
