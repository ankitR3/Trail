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
  draft: boolean;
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
  // The commit the diff shows; a review is pinned to it
  headSha: string;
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

// The three verdicts a review can end with
export type ReviewEvent = 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT';

// A line comment kept in the browser until the review is finished
export type ReviewDraft = {
  // Made in the browser; only used to edit or delete the draft
  id: string;
  path: string;
  line: number;
  side: CommentSide;
  body: string;
};

// What the web app sends to finish a review
export type NewReview = {
  event: ReviewEvent;
  body: string;
  // The commit the reviewer was reading; the server refuses if the PR has moved on
  headSha: string;
  comments: { path: string; line: number; side: CommentSide; body: string }[];
};

// A review GitHub accepted
export type SubmittedReview = {
  id: number;
  // APPROVED, CHANGES_REQUESTED or COMMENTED
  state: string;
  url: string;
  submittedAt: string | null;
};

export type FixStatus = 'running' | 'ready' | 'failed';

// What to fix: a comment thread (its first comment's id), or a problem the AI review found
export type FixRequest = { commentId: number } | { findingId: string };

// Where a fix goes when it's pushed: a commit on the branch, or a new pull request into it
export type PushTarget = { how: 'commit' | 'pull'; branch: string };

// An AI fix. It's only a suggestion in Trail until you push it to GitHub.
export type Fix = {
  // The comment's id, or "finding-<id>"
  target: string;
  status: FixStatus;
  error: string | null;
  // What the AI says it changed
  summary: string | null;
  // The change, on top of headSha. null on a ready fix = the AI decided no change is needed.
  diff: string | null;
  aiModel: string;
  headSha: string;
  requestedBy: string;
  // While running: what the AI is doing right now, and when it was asked for
  progress: string | null;
  startedAt: string | null;
  // true when the PR got new commits after this fix was made
  stale: boolean;
  // Set once it's on GitHub. pr is null when it went straight onto the pull request's own branch.
  pushed: { sha: string; pr: number | null } | null;
  // null when it can't be pushed (the pull request is closed)
  pushTo: PushTarget | null;
};

export type FindingSeverity = 'high' | 'medium' | 'low';

// One problem the AI review found
export type Finding = {
  id: string;
  path: string;
  // In the new version of the file
  line: number;
  severity: FindingSeverity;
  title: string;
  explanation: string;
};

// The AI's review of a PR, or its scan of a whole repo. It only lives in Trail: nothing is posted to GitHub.
export type AiReview = {
  // 'none' = this PR hasn't been reviewed by the AI yet
  status: 'none' | 'running' | 'ready' | 'failed';
  error: string | null;
  findings: Finding[];
  // What the review didn't cover
  notes: string | null;
  aiModel: string | null;
  headSha: string | null;
  // Only for a scan of the whole repo: the branch it read
  branch: string | null;
  // While running: what the AI is doing right now, and when it started
  progress: string | null;
  startedAt: string | null;
  // true when the PR (or the scanned branch) got new commits since
  stale: boolean;
};
