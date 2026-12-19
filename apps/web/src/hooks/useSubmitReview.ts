'use client';

import { useCallback } from 'react';
import { fetchJson } from '@/src/backend/api/fetch_json';
import type { NewReview, SubmittedReview } from '@/src/types/api';

// Sends a finished review to the Trail server. Throws with the reason if it's refused,
// so the panel can show it and keep the drafts.
export function useSubmitReview(url: string) {
  return useCallback(
    (review: NewReview) =>
      fetchJson<SubmittedReview>(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(review),
      }),
    [url]
  );
}
