import { Request, Response } from 'express';
import type { GithubPull } from '../../../types/github';

// Get a single pull request with its diff
const getPull = async (req: Request, res: Response) => {
  const { accessToken } = req.user!;
  const { owner, repo, number } = req.params;

  // Fetch PR metadata
  const metaResponse = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${number}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const pr = (await metaResponse.json()) as GithubPull;

  // Fetch the raw diff
  const diffResponse = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${number}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github.diff',
      },
    }
  );

  const diff = await diffResponse.text();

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
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    additions: pr.additions,
    deletions: pr.deletions,
    changedFiles: pr.changed_files,
    mergeable: pr.mergeable,
    diff,
  });
};

export default getPull;
