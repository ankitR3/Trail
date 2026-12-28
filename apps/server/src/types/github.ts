// Only the fields trail reads from GitHub's REST API responses

export type GithubTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
};

export type GithubUser = {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
};

export type GithubRepo = {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string };
  description: string | null;
  private: boolean;
  language: string | null;
  updated_at: string;
  default_branch: string;
};

export type GithubBranch = {
  name: string;
  // Its latest commit
  commit: { sha: string };
};

export type GithubPull = {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: string;
  // GitHub calls a draft PR "open" too; only this tells them apart
  draft: boolean;
  user: { login: string; avatar_url: string };
  base: { ref: string; repo: { id: number } };
  // repo is null when the fork the PR came from was deleted
  head: { ref: string; sha: string; repo: { id: number } | null };
  created_at: string;
  updated_at: string;
  additions: number;
  deletions: number;
  changed_files: number;
  mergeable: boolean | null;
  labels: { name: string }[];
};

// One line comment on a PR (GitHub calls these "review comments")
export type GithubReviewComment = {
  id: number;
  // Set on replies: the first comment of the thread
  in_reply_to_id?: number;
  path: string;
  // null when the commented line is no longer in the PR's current diff ("outdated")
  line: number | null;
  side: 'LEFT' | 'RIGHT' | null;
  // The piece of diff the comment was made on
  diff_hunk?: string;
  body: string;
  user: { login: string; avatar_url: string } | null;
  created_at: string;
  html_url: string;
};

// A submitted review on a PR: the verdict plus its summary
export type GithubReview = {
  id: number;
  // APPROVED, CHANGES_REQUESTED or COMMENTED once submitted
  state: string;
  body: string;
  html_url: string;
  submitted_at: string | null;
  user: { login: string; avatar_url: string } | null;
};
