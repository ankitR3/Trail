'use client';

import dynamic from 'next/dynamic';
import ElapsedTime from '@/src/components/steps/ElapsedTime';
import type { Fixing } from '@/src/components/fixes/PullFixes';

// Loaded on its own because FileDiff shows comment threads, which show this: a plain import would go in a circle
const FixDiff = dynamic(() => import('@/src/components/fixes/FixDiff'));

// The AI's fix for a comment or finding: its live progress, then the change it suggests.
// Shows nothing until a fix is asked for.
export default function FixView({ fixing }: { fixing: Fixing }) {
  const { fix, busy, error, canStart, start, discard } = fixing;
  if (!fix) return error ? <p className='text-xs text-rose-300'>{error}</p> : null;

  const running = fix.status === 'running';
  const button =
    'rounded-md px-2 py-0.5 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className='flex flex-col gap-2 border-t border-white/[0.08] pt-3'>
      <div className='flex items-center gap-2'>
        <span className='shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300'>
          AI fix
        </span>
        <span className='min-w-0 flex-1 truncate text-xs text-zinc-500'>
          {running ? fix.progress : `${fix.aiModel} · not on GitHub`}
        </span>
        {fix.startedAt && (
          <span className='shrink-0 text-xs text-zinc-500'>
            <ElapsedTime since={fix.startedAt} />
          </span>
        )}
        {!running && canStart && (
          <button onClick={start} disabled={busy} className={button}>
            Try again
          </button>
        )}
        <button onClick={discard} disabled={busy} className={button}>
          {running ? 'Cancel' : 'Discard'}
        </button>
      </div>

      {error && <p className='text-xs text-rose-300'>{error}</p>}
      {fix.status === 'failed' && <p className='text-sm break-words text-rose-300'>{fix.error}</p>}
      {fix.status === 'ready' && (
        <>
          {fix.stale && (
            <p className='text-xs text-amber-300'>This pull request has new commits since this fix was made.</p>
          )}
          {fix.summary && <p className='text-sm break-words whitespace-pre-wrap text-zinc-200'>{fix.summary}</p>}
          {fix.diff && <FixDiff diff={fix.diff} />}
        </>
      )}
    </div>
  );
}
