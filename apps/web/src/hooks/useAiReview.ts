'use client';

import { useEffect, useState } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';
import type { AiReview } from '@/src/types/api';

// While the AI is reviewing, check back this often
const POLL_MS = 3000;

type Result = {
  url: string;
  review: AiReview | null;
  error: Error | null;
};

// Loads the AI's review of a PR (or its scan of a repo), and keeps reloading while it's being made.
export function useAiReview(url: string) {
  const [result, setResult] = useState<Result | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Ignore a response that arrives after the url has already changed
    let cancelled = false;

    fetchJson<AiReview>(url).then(
      (review) => {
        if (!cancelled) setResult({ url, review, error: null });
      },
      (error: Error) => {
        // Keep showing the review we have, so one failed check doesn't hide it
        if (!cancelled) setResult((latest) => ({ url, review: latest?.url === url ? latest.review : null, error }));
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, reloadCount]);

  // A result only counts if it belongs to the current url
  const current = result && result.url === url ? result : null;
  const running = current?.review?.status === 'running';

  // Poll: each new result re-arms the timer until the review is done
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setReloadCount((count) => count + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [running, current]);

  // Every action answers with the review as it is afterwards
  async function send(actionUrl: string, method: 'POST' | 'DELETE', body?: object) {
    setBusy(true);
    try {
      const review = await fetchJson<AiReview>(actionUrl, {
        method,
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      setResult({ url, review, error: null });
    } catch (error) {
      setResult({ url, review: current?.review ?? null, error: error as Error });
    } finally {
      setBusy(false);
    }
  }

  return {
    review: current?.review ?? null,
    error: current?.error ?? null,
    loading: current === null,
    // A start, discard or dismiss request is on its way
    busy,
    start: (body?: object) => send(url, 'POST', body),
    discard: () => send(url, 'DELETE'),
    dismiss: (findingId: string) => send(`${url}/findings/${encodeURIComponent(findingId)}`, 'DELETE'),
  };
}
