// Shapes of the JSON the Trail server returns

export type User = {
  id: number;
  githubId: number;
  login: string;
  name: string | null;
  avatar: string | null;
};

export type Repo = {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  description: string | null;
  private: boolean;
  language: string | null;
  updatedAt: string;
};

export type PullAuthor = {
  login: string;
  avatar: string;
};

export type PullSummary = {
  id: number;
  number: number;
  title: string;
  state: string;
  author: PullAuthor;
  createdAt: string;
  updatedAt: string;
  labels: string[];
};

export type PullDetail = {
  id: number;
  number: number;
  title: string;
  description: string | null;
  state: string;
  author: PullAuthor;
  baseBranch: string;
  headBranch: string;
  createdAt: string;
  updatedAt: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  mergeable: boolean | null;
  diff: string;
};
