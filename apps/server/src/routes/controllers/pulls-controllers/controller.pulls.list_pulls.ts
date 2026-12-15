import { Request, Response } from 'express';
import type { GithubPull } from '../../../types/github';
import { githubFetch } from '../../../services/github';
import { sendError } from '../send_error';

// List open pull requests for a repository
const listPulls = async (req: Request, res: Response) => {
  const { accessToken } = req.user!;
  const { owner, repo } = req.params;

  try {
    const response = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/pulls?state=open`, accessToken);
    const pulls = (await response.json()) as GithubPull[];

    const result = pulls.map((pr) => ({
      id: pr.id,
      number: pr.number,
      title: pr.title,
      state: pr.state,
      author: {
        login: pr.user.login,
        avatar: pr.user.avatar_url,
      },
      createdAt: pr.created_at,
      updatedAt: pr.updated_at,
      additions: pr.additions,
      deletions: pr.deletions,
      changedFiles: pr.changed_files,
      labels: pr.labels.map((l) => l.name),
    }));

    res.json(result);
  } catch (error) {
    sendError(res, error);
  }
};

export default listPulls;
