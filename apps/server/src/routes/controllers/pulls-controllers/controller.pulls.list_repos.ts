import { Request, Response } from 'express';
import type { GithubRepo } from '../../../types/github';
import { githubFetch } from '../../../services/github';
import { sendError } from '../send_error';

// List the logged-in user's GitHub repositories
const listRepos = async (req: Request, res: Response) => {
  const { accessToken } = req.user!;

  try {
    const response = await githubFetch('https://api.github.com/user/repos?sort=pushed&per_page=30', accessToken);
    const repos = (await response.json()) as GithubRepo[];

    // Return only the fields the frontend needs
    const result = repos.map((repo) => ({
      id: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      owner: repo.owner.login,
      description: repo.description,
      private: repo.private,
      language: repo.language,
      updatedAt: repo.updated_at,
    }));

    res.json(result);
  } catch (error) {
    sendError(res, error);
  }
};

export default listRepos;
