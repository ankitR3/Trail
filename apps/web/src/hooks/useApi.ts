'use client';

import { useEffect, useState } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';

type Result<T> = {
  url: string;
  data: T | null;
  error: Error | null;
};

// Fetch JSON from the Trail server whenever `url` changes.
// Pass null to skip fetching (e.g. while waiting for something else to load).
// When `refreshKey` changes it fetches again, and the old data stays until the new data arrives.
export function useApi<T>(url: string | null, refreshKey?: unknown) {
  const [result, setResult] = useState<Result<T> | null>(null);

  useEffect(() => {
    if (!url) return;

    // Ignore a response that arrives after the url has already changed
    let cancelled = false;

    fetchJson<T>(url).then(
      (data) => {
        if (!cancelled) setResult({ url, data, error: null });
      },
      (error: Error) => {
        // Keep the data we have, so one failed check doesn't hide it
        if (!cancelled) setResult((latest) => ({ url, data: latest?.url === url ? latest.data : null, error }));
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, refreshKey]);

  // A result only counts if it belongs to the current url
  const current = result && result.url === url ? result : null;

  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: url !== null && current === null,
  };
}
