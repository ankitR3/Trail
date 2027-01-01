'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';
import { useRefresh } from '@/src/components/refresh/Refresh';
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
  const { refreshKey } = useRefresh();
  // Goes up when an action has answered, so a check that was already on its way can't undo it
  const answered = useRef(0);

  useEffect(() => {
    // Ignore a response that arrives after the url has already changed
    let cancelled = false;
    const answeredBefore = answered.current;
    const outdated = () => cancelled || answered.current !== answeredBefore;

    fetchJson<AiReview>(url).then(
      (review) => {
        if (!outdated()) setResult({ url, review, error: null });
      },
      (error: Error) => {
        // Keep showing the review we have, so one failed check doesn't hide it
        if (!outdated()) setResult((latest) => ({ url, review: latest?.url === url ? latest.review : null, error }));
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, reloadCount, refreshKey]);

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
      answered.current += 1;
      setResult({ url, review, error: null });
    } catch (error) {
      answered.current += 1;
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
