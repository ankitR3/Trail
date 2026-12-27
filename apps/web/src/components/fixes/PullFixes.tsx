'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { api_routes } from '@/src/backend/api/api_routes';
import { usePullFixes } from '@/src/hooks/usePullFixes';
import type { Fix, FixRequest } from '@/src/types/api';

type PullFixesValue = {
  // The fix for a comment or finding, by its target
  fixFor: (target: string) => Fix | null;
  canStart: boolean;
  start: (request: FixRequest) => Promise<void>;
  discard: (target: string) => Promise<void>;
};

const PullFixesContext = createContext<PullFixesValue | null>(null);

// One comment's or finding's fix, and the actions on it
export type Fixing = {
  fix: Fix | null;
  canStart: boolean;
  // A start or discard request is on its way
  busy: boolean;
  // Why the server refused the last action
  error: string | null;
  start: () => void;
  discard: () => void;
};

// Outside PullFixes there's never a fix, and none can be started
export function useFix(target: string, request: FixRequest): Fixing {
  const fixes = useContext(PullFixesContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void> | undefined) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return {
    fix: fixes?.fixFor(target) ?? null,
    canStart: fixes?.canStart ?? false,
    busy,
    error,
    start: () => void run(() => fixes?.start(request)),
    discard: () => void run(() => fixes?.discard(target)),
  };
}

type PullFixesProps = {
  owner: string;
  repo: string;
  number: number;
  canStart: boolean;
  children: ReactNode;
};

// Loads a PR's AI fixes once and shares them with every comment thread and AI finding below
export default function PullFixes({ owner, repo, number, canStart, children }: PullFixesProps) {
  const { fixes, error, start, discard } = usePullFixes(api_routes.repos.fixes(owner, repo, number));

  const value = useMemo(() => {
    const byTarget = new Map(fixes.map((fix) => [fix.target, fix]));
    return { fixFor: (target: string) => byTarget.get(target) ?? null, canStart, start, discard };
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
