'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';
import { useRefresh } from '@/src/components/refresh/Refresh';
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
  const { refreshKey } = useRefresh();
  // Goes up when an action has answered, so a check that was already on its way can't undo it
  const answered = useRef(0);

  useEffect(() => {
    // Ignore a response that arrives after the url has already changed
    let cancelled = false;
    const answeredBefore = answered.current;
    const outdated = () => cancelled || answered.current !== answeredBefore;

    fetchJson<Review>(url).then(
      (review) => {
        if (!outdated()) setResult({ url, review, error: null });
      },
      (error: Error) => {
        // Keep showing the steps we have, so one failed check doesn't hide them or stop the polling
        if (!outdated()) setResult((latest) => ({ url, review: latest?.url === url ? latest.review : null, error }));
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, reloadCount, refreshKey]);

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
      answered.current += 1;
      setResult({ url, review, error: null });
    } catch (error) {
      answered.current += 1;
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
