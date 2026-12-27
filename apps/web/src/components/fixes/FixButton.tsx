'use client';

import type { Fixing } from '@/src/components/fixes/PullFixes';

// Starts an AI fix. Gone once there is one: FixView takes over from there.
export default function FixButton({ fixing }: { fixing: Fixing }) {
  if (!fixing.canStart || fixing.fix) return null;

  return (
    <button
      onClick={fixing.start}
      disabled={fixing.busy}
      className='rounded-md px-2 py-1 text-xs text-emerald-300 transition-colors hover:bg-emerald-500/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-50'
    >
      {fixing.busy ? 'Starting…' : 'Fix with AI'}
    </button>
  );
}
