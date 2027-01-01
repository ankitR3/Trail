'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { usePullFixes } from '@/src/hooks/usePullFixes';
import type { Fix, FixRequest } from '@/src/types/api';

type PullFixesValue = {
  repoUrl: string;
  // The fix for a comment or finding, by its target
  fixFor: (target: string) => Fix | null;
  canStart: boolean;
  start: (request: FixRequest) => Promise<void>;
  push: (target: string) => Promise<string | null>;
  discard: (target: string) => Promise<void>;
};

const PullFixesContext = createContext<PullFixesValue | null>(null);

// One comment's or finding's fix, and the actions on it
export type Fixing = {
  fix: Fix | null;
  canStart: boolean;
  // The repo on github.com, for links to a pushed fix
  repoUrl: string;
  // A start, push or discard request is on its way
  busy: boolean;
  // Why the server refused the last action, or what went wrong after a push
  error: string | null;
  start: () => void;
  push: () => void;
  discard: () => void;
};

// Outside PullFixes there's never a fix, and none can be started
export function useFix(target: string, request: FixRequest): Fixing {
  const fixes = useContext(PullFixesContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<string | null | void> | undefined) {
    setBusy(true);
    setError(null);
    try {
      const warning = await action();
      if (warning) setError(warning);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return {
    fix: fixes?.fixFor(target) ?? null,
    canStart: fixes?.canStart ?? false,
    repoUrl: fixes?.repoUrl ?? '',
    busy,
    error,
    start: () => void run(() => fixes?.start(request)),
    push: () => void run(() => fixes?.push(target)),
    discard: () => void run(() => fixes?.discard(target)),
  };
}

type PullFixesProps = {
  // Where this PR's (or repo scan's) fixes live on the server
  url: string;
  owner: string;
  repo: string;
  canStart: boolean;
  children: ReactNode;
};

// Loads the AI fixes of a PR or repo scan once and shares them with every comment thread and AI finding below
export default function PullFixes({ url, owner, repo, canStart, children }: PullFixesProps) {
  const { fixes, error, start, push, discard } = usePullFixes(url);

  const value = useMemo(() => {
    const byTarget = new Map(fixes.map((fix) => [fix.target, fix]));
    return {
      repoUrl: `https://github.com/${owner}/${repo}`,
      fixFor: (target: string) => byTarget.get(target) ?? null,
      canStart,
      start,
      push,
      discard,
    };
  }, [fixes, owner, repo, canStart, start, push, discard]);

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
