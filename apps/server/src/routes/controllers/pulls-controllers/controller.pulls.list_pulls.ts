import { Request, Response } from 'express';
import { fetchOpenPulls } from '../../../services/github';
import { sendError } from '../send_error';

// List open pull requests for a repository
const listPulls = async (req: Request, res: Response) => {
  const { accessToken } = req.user!;
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);

  try {
    const pulls = await fetchOpenPulls(accessToken, owner, repo);

    const result = pulls.map((pr) => ({
      id: pr.id,
      number: pr.number,
      title: pr.title,
      state: pr.state,
      draft: pr.draft,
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
