'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { DiffLine } from '@repo/diff';
import { api_routes } from '@/src/backend/api/api_routes';
import { usePullComments } from '@/src/hooks/usePullComments';
import { buildThreadIndex, type CommentThread } from '@/src/lib/comment_threads';
import type { NewComment } from '@/src/types/api';

type PullCommentsValue = {
  threadsAt: (path: string, line: DiffLine) => CommentThread[];
  add: (comment: NewComment) => Promise<void>;
};

const PullCommentsContext = createContext<PullCommentsValue | null>(null);

// Diffs inside this can show and post line comments. Outside it (null) they're read-only.
export function usePullCommentsContext(): PullCommentsValue | null {
  return useContext(PullCommentsContext);
}

type PullCommentsProps = {
  owner: string;
  repo: string;
  number: number;
  children: ReactNode;
};

// Loads a PR's line comments once and shares them with every diff below (review steps and "Files changed")
export default function PullComments({ owner, repo, number, children }: PullCommentsProps) {
  const { comments, error, add } = usePullComments(api_routes.repos.comments(owner, repo, number));
  const threadsAt = useMemo(() => buildThreadIndex(comments), [comments]);
  const value = useMemo(() => ({ threadsAt, add }), [threadsAt, add]);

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
