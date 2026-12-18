import type { HunkRef } from '@repo/diff';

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

// One AI review step: a small, ordered piece of the PR and the diff hunks that belong to it
export type ReviewStep = {
  order: number;
  title: string;
  summary: string;
  hunks: HunkRef[];
};

// 'none' = Trail hasn't made steps for this PR yet
export type ReviewStatus = 'none' | 'generating' | 'ready' | 'failed';

export type Review = {
  status: ReviewStatus;
  error: string | null;
  aiModel: string | null;
  headSha: string | null;
  generatedAt: string | null;
  // While generating: what the AI is doing right now, and when it started
  progress: string | null;
  startedAt: string | null;
  // true when the PR got new commits after these steps were made
  stale: boolean;
  steps: ReviewStep[];
};

// RIGHT = the new code (added or unchanged lines), LEFT = the old code (removed lines)
export type CommentSide = 'LEFT' | 'RIGHT';

// One line comment on a PR, as stored on GitHub
export type LineComment = {
  id: number;
  // Set on replies: the first comment of the thread
  inReplyTo: number | null;
  path: string;
  // null when the commented line is no longer in the PR's current diff
  line: number | null;
  side: CommentSide | null;
  body: string;
  author: { login: string; avatar: string | null };
  createdAt: string;
  // The comment on github.com
  url: string;
};

// What the web app sends to post a comment: a new thread on a line, or a reply to a thread
export type NewComment =
  | { path: string; line: number; side: CommentSide; body: string }
  | { inReplyTo: number; body: string };
