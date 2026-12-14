import { Request, Response } from 'express';
import type { GithubRepo } from '../../../types/github';

// List the logged-in user's GitHub repositories
const listRepos = async (req: Request, res: Response) => {
  const { accessToken } = req.user!;

  const response = await fetch(
    'https://api.github.com/user/repos?sort=pushed&per_page=30',
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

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
};

export default listRepos;
