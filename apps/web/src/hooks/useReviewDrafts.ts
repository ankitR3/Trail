'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ReviewDraft } from '@/src/types/api';

type NewDraft = Omit<ReviewDraft, 'id'>;

function isDraft(value: unknown): value is ReviewDraft {
  if (typeof value !== 'object' || value === null) return false;
  const draft = value as Record<string, unknown>;
  return (
    typeof draft.id === 'string' &&
    typeof draft.path === 'string' &&
    typeof draft.line === 'number' &&
    (draft.side === 'LEFT' || draft.side === 'RIGHT') &&
    typeof draft.body === 'string'
  );
}

// Drafts saved earlier in this browser; anything unreadable is dropped
function readStored(storageKey: string): ReviewDraft[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isDraft) : [];
  } catch {
    return [];
  }
}

// Line comments held back until "Finish review". Kept in localStorage, so a refresh doesn't lose them.
export function useReviewDrafts(storageKey: string) {
  const [drafts, setDrafts] = useState<ReviewDraft[]>(() => readStored(storageKey));

  useEffect(() => {
    try {
      if (drafts.length === 0) window.localStorage.removeItem(storageKey);
      else window.localStorage.setItem(storageKey, JSON.stringify(drafts));
    } catch {
      // Storage full or blocked (private mode): the drafts still work until the page closes
    }
  }, [storageKey, drafts]);

  const addDraft = useCallback((draft: NewDraft) => {
    setDrafts((current) => [...current, { ...draft, id: crypto.randomUUID() }]);
  }, []);

  const updateDraft = useCallback((id: string, body: string) => {
    setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, body } : draft)));
  }, []);

  const removeDraft = useCallback((id: string) => {
    setDrafts((current) => current.filter((draft) => draft.id !== id));
  }, []);

  const clearDrafts = useCallback(() => setDrafts([]), []);

  return { drafts, addDraft, updateDraft, removeDraft, clearDrafts };
}
