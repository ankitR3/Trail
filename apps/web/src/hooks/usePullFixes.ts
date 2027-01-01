'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';
import { useRefresh } from '@/src/components/refresh/Refresh';
import type { Fix, FixRequest } from '@/src/types/api';

// While a fix is being made, check back this often
const POLL_MS = 3000;

type Result = {
  url: string;
  fixes: Fix[];
  error: Error | null;
};

// Loads the AI fixes for a PR's comments and AI findings, and keeps reloading while one is being made.
export function usePullFixes(url: string) {
  const [result, setResult] = useState<Result | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const { refreshKey, refresh } = useRefresh();

  useEffect(() => {
    // Ignore a response that arrives after the url has already changed
    let cancelled = false;

    fetchJson<Fix[]>(url).then(
      (fixes) => {
        if (!cancelled) setResult({ url, fixes, error: null });
      },
      (error: Error) => {
        // Keep showing the fixes we have, so one failed check doesn't hide them
        if (!cancelled) setResult((latest) => ({ url, fixes: latest?.url === url ? latest.fixes : [], error }));
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, reloadCount, refreshKey]);

  // A result only counts if it belongs to the current url
  const current = result && result.url === url ? result : null;
  const running = current?.fixes.some((fix) => fix.status === 'running') ?? false;

  // Poll: each new result re-arms the timer until nothing is running
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setReloadCount((count) => count + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [running, current]);

  // These throw if the server refuses, so the comment or finding can show why
  const start = useCallback(
    async (request: FixRequest): Promise<void> => {
      await fetchJson(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      setReloadCount((count) => count + 1);
    },
    [url]
  );

  const discard = useCallback(
    async (target: string): Promise<void> => {
      await fetchJson(`${url}/${encodeURIComponent(target)}`, { method: 'DELETE' });
      setReloadCount((count) => count + 1);
    },
    [url]
  );

  // Sends a fix to GitHub. Returns a warning if it's there but something after that didn't work.
  const push = useCallback(
    async (target: string): Promise<string | null> => {
      const { warning } = await fetchJson<{ warning: string | null }>(`${url}/${encodeURIComponent(target)}/push`, {
        method: 'POST',
      });
      setReloadCount((count) => count + 1);
      // The pull request has a new commit, or there's a new pull request
      refresh();
      return warning;
    },
    [url, refresh]
  );

  return { fixes: current?.fixes ?? [], error: current?.error ?? null, start, push, discard };
}
