'use client';

import { useEffect, useState } from 'react';

// Live "1m 05s" counter since `since`, ticking every second
export default function ElapsedTime({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, '0');

  return <span className='tabular-nums'>{minutes > 0 ? `${minutes}m ${rest}s` : `${seconds}s`}</span>;
}
