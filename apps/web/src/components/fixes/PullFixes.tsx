'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { api_routes } from '@/src/backend/api/api_routes';
import { usePullFixes } from '@/src/hooks/usePullFixes';
import type { Fix } from '@/src/types/api';

type PullFixesValue = {
  // The fix for a thread, by its first comment's id
  fixFor: (commentId: number) => Fix | null;
  canStart: boolean;
  start: (commentId: number) => Promise<void>;
  discard: (commentId: number) => Promise<void>;
};

const PullFixesContext = createContext<PullFixesValue | null>(null);

// Comment threads inside PullFixes can offer "Fix with AI". Outside it (null) they don't.
export function usePullFixesContext(): PullFixesValue | null {
  return useContext(PullFixesContext);
}

type PullFixesProps = {
  owner: string;
  repo: string;
  number: number;
  canStart: boolean;
  children: ReactNode;
};

// Loads a PR's AI fixes once and shares them with every comment thread below
export default function PullFixes({ owner, repo, number, canStart, children }: PullFixesProps) {
  const { fixes, error, start, discard } = usePullFixes(api_routes.repos.fixes(owner, repo, number));

  const value = useMemo(() => {
    const byComment = new Map(fixes.map((fix) => [fix.commentId, fix]));
    return { fixFor: (commentId: number) => byComment.get(commentId) ?? null, canStart, start, discard };
  }, [fixes, canStart, start, discard]);

  return (
    <PullFixesContext.Provider value={value}>
      {error && (
        <p className='rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-4 py-2 text-sm text-rose-300'>
          Couldn’t load AI fixes: {error.message}
        </p>
      )}
      {children}
    </PullFixesContext.Provider>
  );
}
