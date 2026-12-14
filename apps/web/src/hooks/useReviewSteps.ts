'use client';

import { useEffect, useState } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';
import type { Review } from '@/src/types/api';

// While the AI is working, check back this often
const POLL_MS = 2000;

type Result = {
  url: string;
  review: Review | null;
  error: Error | null;
};

// Loads a PR's review steps, and keeps reloading while they're being generated.
// generate() asks the server to (re)make them.
export function useReviewSteps(url: string) {
  const [result, setResult] = useState<Result | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    // Ignore a response that arrives after the url has already changed
    let cancelled = false;

    fetchJson<Review>(url).then(
      (review) => {
        if (!cancelled) setResult({ url, review, error: null });
      },
      (error: Error) => {
        if (!cancelled) setResult({ url, review: null, error });
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, reloadCount]);

  // A result only counts if it belongs to the current url
  const current = result && result.url === url ? result : null;
  const generating = current?.review?.status === 'generating';

  // Poll: each new result re-arms the timer until the status leaves "generating"
  useEffect(() => {
    if (!generating) return;
    const timer = setTimeout(() => setReloadCount((count) => count + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [generating, current]);

  async function generate() {
    setStarting(true);
    try {
      const review = await fetchJson<Review>(url, { method: 'POST' });
      setResult({ url, review, error: null });
    } catch (error) {
      setResult({ url, review: current?.review ?? null, error: error as Error });
    } finally {
      setStarting(false);
    }
  }

  return {
    review: current?.review ?? null,
    error: current?.error ?? null,
    loading: current === null,
    starting,
    generate,
  };
}
