import { Request, Response } from 'express';

// List the logged-in user's GitHub repositories
export async function listRepos(req: Request, res: Response) {
  const { accessToken } = req.user!;

  const response = await fetch(
    'https://api.github.com/user/repos?sort=pushed&per_page=30',
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const repos = await response.json();

  // Return only the fields the frontend needs
  const result = repos.map((repo: any) => ({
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
}

// List open pull requests for a repository
export async function listPulls(req: Request, res: Response) {
  const { accessToken } = req.user!;
  const { owner, repo } = req.params;

  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/pulls?state=open`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const pulls = await response.json();

  const result = pulls.map((pr: any) => ({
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
    labels: pr.labels.map((l: any) => l.name),
  }));

  res.json(result);
}

// Get a single pull request with its diff
export async function getPull(req: Request, res: Response) {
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

  const pr = await metaResponse.json();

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
}
