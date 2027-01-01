'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// While Trail is on screen, check GitHub for changes this often
const POLL_MS = 20_000;
// Coming back to the tab fires more than one event, and so does clicking around between windows
const MIN_GAP_MS = 5000;

// Says when to load things again. Each number goes up when it's time:
// `polls` every 20 seconds while Trail is on screen, `visits` when you come back to it.
// refresh() counts as a visit, for when Trail itself changed something on GitHub.
export function useAutoRefresh() {
  const [polls, setPolls] = useState(0);
  const [visits, setVisits] = useState(0);
  const lastVisit = useRef(0);

  const refresh = useCallback(() => {
    lastVisit.current = Date.now();
    setVisits((count) => count + 1);
  }, []);

  useEffect(() => {
    // The page has only just loaded, so there's nothing new yet
    lastVisit.current = Date.now();

    function onReturn() {
      if (document.hidden || Date.now() - lastVisit.current < MIN_GAP_MS) return;
      refresh();
    }

    const timer = setInterval(() => {
      if (!document.hidden) setPolls((count) => count + 1);
    }, POLL_MS);
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, [refresh]);

  return { polls, visits, refresh };
}
