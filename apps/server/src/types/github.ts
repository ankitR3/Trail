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
};

export type GithubPull = {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: string;
  user: { login: string; avatar_url: string };
  base: { ref: string };
  head: { ref: string; sha: string };
  created_at: string;
  updated_at: string;
  additions: number;
  deletions: number;
  changed_files: number;
  mergeable: boolean | null;
  labels: { name: string }[];
};
