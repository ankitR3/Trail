import type { GithubBranch, GithubPull, GithubRepo, GithubReview, GithubReviewComment } from '../types/github';

export const LOGIN_EXPIRED_MESSAGE = 'Your GitHub login has expired. Please log in again.';

const NO_WRITE_ACCESS_MESSAGE =
  'GitHub didn’t let Trail post this. The Trail GitHub App needs the “Pull requests: Read and write” permission, and you need write access to this repo.';

// A GitHub call that failed — carries GitHub's status (404 = no such PR or no access, 401 = token expired)
export class GithubError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

type GithubRequest = {
  accept?: string;
  method?: 'GET' | 'POST';
  // Sent as JSON
  body?: unknown;
};

async function githubRequest(url: string, accessToken: string, request: GithubRequest = {}): Promise<Response> {
  const response = await fetch(url, {
    method: request.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(request.accept ? { Accept: request.accept } : {}),
      ...(request.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: request.body !== undefined ? JSON.stringify(request.body) : undefined,
  });

  if (!response.ok) throw new GithubError(response.status, await errorMessage(response, request.method ?? 'GET'));

  return response;
}

async function errorMessage(response: Response, method: 'GET' | 'POST'): Promise<string> {
  if (response.status === 404) return 'Not found on GitHub, or you don’t have access to it';
  if (response.status === 401) return LOGIN_EXPIRED_MESSAGE;
  // A refused write is almost always a missing permission (a 403 on a read is usually GitHub's rate limit)
  if (response.status === 403 && method === 'POST') return NO_WRITE_ACCESS_MESSAGE;

  // 422 = GitHub understood the request but refused it (e.g. that line isn't part of the diff) — show its reason
  if (response.status === 422) {
    const body = (await response.json().catch(() => null)) as { message?: string; errors?: unknown[] } | null;
    const detail = body?.errors?.map((error) => (typeof error === 'string' ? error : JSON.stringify(error))).join(', ');
    return `GitHub refused this: ${detail || body?.message || 'invalid request'}`;
  }

  return `GitHub request failed (${response.status})`;
}

export async function githubFetch(url: string, accessToken: string, accept?: string): Promise<Response> {
  return githubRequest(url, accessToken, { accept });
}

export async function fetchPull(accessToken: string, owner: string, repo: string, number: number): Promise<GithubPull> {
  const response = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${number}`, accessToken);
  return (await response.json()) as GithubPull;
}

// GitHub hands out at most 100 PRs per page; stop after this many pages
const MAX_PULL_PAGES = 10;

// Every open PR in the repo, newest first
export async function fetchOpenPulls(accessToken: string, owner: string, repo: string): Promise<GithubPull[]> {
  const pulls: GithubPull[] = [];

  for (let page = 1; page <= MAX_PULL_PAGES; page++) {
    const response = await githubFetch(
      `https://api.github.com/repos/${owner}/${repo}/pulls?state=open&per_page=100&page=${page}`,
      accessToken
    );
    const batch = (await response.json()) as GithubPull[];
    pulls.push(...batch);
    if (batch.length < 100) break;
  }

  return pulls;
}

export async function fetchRepo(accessToken: string, owner: string, repo: string): Promise<GithubRepo> {
  const response = await githubFetch(`https://api.github.com/repos/${owner}/${repo}`, accessToken);
  return (await response.json()) as GithubRepo;
}

// The repo's branches, at most 100 of them
export async function fetchBranches(accessToken: string, owner: string, repo: string): Promise<GithubBranch[]> {
  const response = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/branches?per_page=100`, accessToken);
  return (await response.json()) as GithubBranch[];
}

export async function fetchBranch(accessToken: string, owner: string, repo: string, branch: string): Promise<GithubBranch> {
  const url = `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`;
  const response = await githubFetch(url, accessToken);
  return (await response.json()) as GithubBranch;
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

// The whole repo at one commit, as a .tar.gz
export async function fetchTarball(accessToken: string, owner: string, repo: string, sha: string): Promise<Uint8Array> {
  const response = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/tarball/${sha}`, accessToken);
  return new Uint8Array(await response.arrayBuffer());
}

// GitHub hands out at most 100 comments per page; stop after this many pages
const MAX_COMMENT_PAGES = 10;

// Every line comment on the PR (the "Files changed" comments on GitHub, not the main conversation)
export async function fetchReviewComments(
  accessToken: string,
  owner: string,
  repo: string,
  number: number
): Promise<GithubReviewComment[]> {
  const comments: GithubReviewComment[] = [];

  for (let page = 1; page <= MAX_COMMENT_PAGES; page++) {
    const response = await githubFetch(
      `https://api.github.com/repos/${owner}/${repo}/pulls/${number}/comments?per_page=100&page=${page}`,
      accessToken
    );
    const batch = (await response.json()) as GithubReviewComment[];
    comments.push(...batch);
    if (batch.length < 100) break;
  }

  return comments;
}

export type NewLineComment = {
  // The PR's latest commit — GitHub needs it to know which version of the file the line belongs to
  commitId: string;
  path: string;
  line: number;
  // RIGHT = the new code (added or unchanged lines), LEFT = the old code (removed lines)
  side: 'LEFT' | 'RIGHT';
  body: string;
};

// Start a new comment thread on one line of the PR's diff
export async function postLineComment(
  accessToken: string,
  owner: string,
  repo: string,
  number: number,
  comment: NewLineComment
): Promise<GithubReviewComment> {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${number}/comments`,
    accessToken,
    {
      method: 'POST',
      body: {
        commit_id: comment.commitId,
        path: comment.path,
        line: comment.line,
        side: comment.side,
        body: comment.body,
      },
    }
  );
  return (await response.json()) as GithubReviewComment;
}

// Answer an existing comment thread
export async function postReply(
  accessToken: string,
  owner: string,
  repo: string,
  number: number,
  commentId: number,
  body: string
): Promise<GithubReviewComment> {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${number}/comments/${commentId}/replies`,
    accessToken,
    { method: 'POST', body: { body } }
  );
  return (await response.json()) as GithubReviewComment;
}

export type ReviewEvent = 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT';

export type NewReview = {
  // The commit the reviewer was reading; the line comments are pinned to it
  commitId: string;
  event: ReviewEvent;
  // The overall summary (may be empty for an approval)
  body: string;
  // New line comments sent together with the verdict
  comments: Omit<NewLineComment, 'commitId'>[];
};

// Submit a review: the verdict, its summary and any line comments, as one review the author is notified about once
export async function postReview(
  accessToken: string,
  owner: string,
  repo: string,
  number: number,
  review: NewReview
): Promise<GithubReview> {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${number}/reviews`,
    accessToken,
    {
      method: 'POST',
      body: {
        commit_id: review.commitId,
        event: review.event,
        ...(review.body ? { body: review.body } : {}),
        comments: review.comments.map(({ path, line, side, body }) => ({ path, line, side, body })),
      },
    }
  );
  return (await response.json()) as GithubReview;
}
