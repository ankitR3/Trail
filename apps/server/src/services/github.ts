import type { GithubPull } from '../types/github';

export const LOGIN_EXPIRED_MESSAGE = 'Your GitHub login has expired. Please log in again.';

// A GitHub call that failed — carries GitHub's status (404 = no such PR or no access, 401 = token expired)
export class GithubError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export async function githubFetch(url: string, accessToken: string, accept?: string): Promise<Response> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(accept ? { Accept: accept } : {}),
    },
  });

  if (!response.ok) {
    const message =
      response.status === 404
        ? 'Not found on GitHub, or you don’t have access to it'
        : response.status === 401
          ? LOGIN_EXPIRED_MESSAGE
          : `GitHub request failed (${response.status})`;
    throw new GithubError(response.status, message);
  }

  return response;
}

export async function fetchPull(accessToken: string, owner: string, repo: string, number: number): Promise<GithubPull> {
  const response = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${number}`, accessToken);
  return (await response.json()) as GithubPull;
}

// The PR's changes as one unified diff (the same text `git diff` prints)
export async function fetchPullDiff(accessToken: string, owner: string, repo: string, number: number): Promise<string> {
  const response = await githubFetch(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${number}`,
    accessToken,
    'application/vnd.github.diff'
  );
  return response.text();
}
