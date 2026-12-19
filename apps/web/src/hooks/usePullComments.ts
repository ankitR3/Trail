'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';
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

  useEffect(() => {
    // Ignore a response that arrives after the url has already changed
    let cancelled = false;

    fetchJson<LineComment[]>(url).then(
      (comments) => {
        if (!cancelled) setResult({ url, comments, error: null });
      },
      (error: Error) => {
        if (!cancelled) setResult({ url, comments: [], error });
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, reloadCount]);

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
