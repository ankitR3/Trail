'use client';

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { DiffLine } from '@repo/diff';
import { api_routes } from '@/src/backend/api/api_routes';
import { useWriting } from '@/src/components/refresh/Writing';
import { usePullComments } from '@/src/hooks/usePullComments';
import { useReviewDrafts } from '@/src/hooks/useReviewDrafts';
import { useSubmitReview } from '@/src/hooks/useSubmitReview';
import { buildDraftIndex, buildThreadIndex, type CommentThread } from '@/src/lib/comment_threads';
import type { NewComment, ReviewDraft, ReviewEvent, SubmittedReview } from '@/src/types/api';

type PullCommentsValue = {
  threadsAt: (path: string, line: DiffLine) => CommentThread[];
  add: (comment: NewComment) => Promise<void>;
  // Line comments waiting for "Finish review"
  drafts: ReviewDraft[];
  draftsAt: (path: string, line: DiffLine) => ReviewDraft[];
  addDraft: (draft: Omit<ReviewDraft, 'id'>) => void;
  updateDraft: (id: string, body: string) => void;
  removeDraft: (id: string) => void;
  // Sends the verdict with every draft; the drafts are cleared only once GitHub accepts
  submitReview: (event: ReviewEvent, body: string) => Promise<SubmittedReview>;
};

const PullCommentsContext = createContext<PullCommentsValue | null>(null);

// Diffs inside this can show and post line comments. Outside it (null) they're read-only.
export function usePullCommentsContext(): PullCommentsValue | null {
  return useContext(PullCommentsContext);
}

// Hides the PR's comments from the diffs inside, for a diff that isn't the PR's own (an AI fix)
export function WithoutPullComments({ children }: { children: ReactNode }) {
  return <PullCommentsContext.Provider value={null}>{children}</PullCommentsContext.Provider>;
}

type PullCommentsProps = {
  owner: string;
  repo: string;
  number: number;
  // The commit the diff shows; a review is pinned to it
  headSha: string;
  children: ReactNode;
};

// Loads a PR's line comments once and shares them, and the review drafts, with every diff below
// (review steps and "Files changed")
export default function PullComments({ owner, repo, number, headSha, children }: PullCommentsProps) {
  const { comments, error, add, reload } = usePullComments(api_routes.repos.comments(owner, repo, number));
  const { drafts, addDraft, updateDraft, removeDraft, clearDrafts } = useReviewDrafts(
    `trail-drafts:${owner}/${repo}#${number}`
  );
  useWriting(drafts.length > 0);
  const sendReview = useSubmitReview(api_routes.repos.reviews(owner, repo, number));

  const threadsAt = useMemo(() => buildThreadIndex(comments), [comments]);
  const draftsAt = useMemo(() => buildDraftIndex(drafts), [drafts]);

  const submitReview = useCallback(
    async (event: ReviewEvent, body: string) => {
      const review = await sendReview({
        event,
        body,
        headSha,
        comments: drafts.map(({ path, line, side, body: text }) => ({ path, line, side, body: text })),
      });
      clearDrafts();
      // The drafts are real GitHub comments now
      reload();
      return review;
    },
    [sendReview, headSha, drafts, clearDrafts, reload]
  );

  const value = useMemo(
    () => ({ threadsAt, add, drafts, draftsAt, addDraft, updateDraft, removeDraft, submitReview }),
    [threadsAt, add, drafts, draftsAt, addDraft, updateDraft, removeDraft, submitReview]
  );

  return (
    <PullCommentsContext.Provider value={value}>
      {error && (
        <p className='rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-4 py-2 text-sm text-rose-300'>
          Couldn’t load comments: {error.message}
        </p>
      )}
      {children}
    </PullCommentsContext.Provider>
  );
}
