'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

// Called when something unsent opens; returns what to call when it's gone
type StartWriting = () => () => void;

const WritingContext = createContext<StartWriting | null>(null);

// Counts the open comment boxes and unsent drafts, so new code doesn't move the lines under them
export function useWritingCount() {
  const [count, setCount] = useState(0);

  const startWriting = useCallback<StartWriting>(() => {
    setCount((current) => current + 1);
    return () => setCount((current) => current - 1);
  }, []);

  return { writing: count > 0, startWriting };
}

// Say "the user has something unsent here" for as long as `active` is true
export function useWriting(active: boolean) {
  const startWriting = useContext(WritingContext);

  useEffect(() => {
    if (active && startWriting) return startWriting();
  }, [active, startWriting]);
}

export function WritingProvider({ startWriting, children }: { startWriting: StartWriting; children: ReactNode }) {
  return <WritingContext.Provider value={startWriting}>{children}</WritingContext.Provider>;
}
