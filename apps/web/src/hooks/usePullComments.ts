'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';
import { useRefresh } from '@/src/components/refresh/Refresh';
import type { LineComment, NewComment } from '@/src/types/api';

type Result = {
  url: string;
  comments: LineComment[];
  error: Error | null;
};

// Loads a PR's line comments from the Trail server; add() posts a new one to GitHub.
export function usePullComments(url: string) {
  const [result, setResult] = useState<Result | null>(null);
  // Bumped by reload() to fetch the comments again (after a review posts its drafts)
  const [reloadCount, setReloadCount] = useState(0);
  const { refreshKey } = useRefresh();
  // How many comments were posted from here
  const posted = useRef(0);

  useEffect(() => {
    // Ignore a response that arrives after the url has already changed
    let cancelled = false;
    const postedBefore = posted.current;

    fetchJson<LineComment[]>(url).then(
      (comments) => {
        if (cancelled) return;
        // This list was asked for before a comment was posted, so it may be missing it: ask again
        if (posted.current !== postedBefore) setReloadCount((count) => count + 1);
        else setResult({ url, comments, error: null });
      },
      (error: Error) => {
        // Keep showing the comments we have, so one failed check doesn't hide them
        if (!cancelled) setResult((latest) => (latest?.url === url ? latest : { url, comments: [], error }));
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, reloadCount, refreshKey]);

  // A result only counts if it belongs to the current url
  const current = result && result.url === url ? result : null;

  // Throws if GitHub refuses, so the comment box can show why and keep the text
  const add = useCallback(
    async (comment: NewComment): Promise<void> => {
      const saved = await fetchJson<LineComment>(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(comment),
      });
      posted.current += 1;
      setResult((latest) =>
        latest && latest.url === url ? { ...latest, comments: [...latest.comments, saved] } : latest
      );
    },
    [url]
  );

  // Keeps showing the current comments until the new ones arrive
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  return {
    comments: current?.comments ?? [],
    error: current?.error ?? null,
    loading: current === null,
    add,
    reload,
  };
}
