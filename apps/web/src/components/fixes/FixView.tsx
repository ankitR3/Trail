'use client';

import dynamic from 'next/dynamic';
import ElapsedTime from '@/src/components/steps/ElapsedTime';
import type { Fixing } from '@/src/components/fixes/PullFixes';

// Loaded on its own because FileDiff shows comment threads, which show this: a plain import would go in a circle
const FixDiff = dynamic(() => import('@/src/components/fixes/FixDiff'));

// The AI's fix for a comment or finding: its live progress, then the change it suggests and a button to send it to GitHub.
// Shows nothing until a fix is asked for.
export default function FixView({ fixing }: { fixing: Fixing }) {
  const { fix, busy, error, canStart, repoUrl, start, push, discard } = fixing;
  if (!fix) return error ? <p className='text-xs text-rose-300'>{error}</p> : null;

  const running = fix.status === 'running';
  const { pushed, pushTo } = fix;
  // The AI looked and decided the code is fine as it is
  const noChange = fix.status === 'ready' && !fix.diff;
  const place = pushed ? 'on GitHub' : noChange ? 'no change needed' : 'not on GitHub';
  // A comment's target is its GitHub id; an AI finding has nothing to reply to
  const repliesToComment = /^\d+$/.test(fix.target);
  const button =
    'rounded-md px-2 py-0.5 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className='flex flex-col gap-2 border-t border-white/[0.08] pt-3'>
      <div className='flex items-center gap-2'>
        <span className='shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300'>
          AI fix
        </span>
        <span className='min-w-0 flex-1 truncate text-xs text-zinc-500'>
          {running ? fix.progress : `${fix.aiModel} · ${place}`}
        </span>
        {fix.startedAt && (
          <span className='shrink-0 text-xs text-zinc-500'>
            <ElapsedTime since={fix.startedAt} />
          </span>
        )}
        {!running && !pushed && canStart && (
          <button onClick={start} disabled={busy} className={button}>
            Try again
          </button>
        )}
        <button onClick={discard} disabled={busy} className={button}>
          {running ? 'Cancel' : pushed ? 'Hide' : 'Discard'}
        </button>
      </div>

      {error && <p className='text-xs text-rose-300'>{error}</p>}
      {fix.status === 'failed' && <p className='text-sm break-words text-rose-300'>{fix.error}</p>}
      {fix.status === 'ready' && (
        <>
          {fix.stale && (
            <p className='text-xs text-amber-300'>This pull request has new commits since this fix was made.</p>
          )}
          {noChange && <p className='text-sm font-medium text-zinc-200'>No change needed</p>}
          {fix.summary && <p className='text-sm break-words whitespace-pre-wrap text-zinc-200'>{fix.summary}</p>}
          {fix.diff && <FixDiff diff={fix.diff} />}
          {pushed ? (
            <a
              href={pushed.pr ? `${repoUrl}/pull/${pushed.pr}` : `${repoUrl}/commit/${pushed.sha}`}
              target='_blank'
              rel='noreferrer'
              className='self-start text-sm text-emerald-300 hover:underline'
            >
              {pushed.pr ? `Opened pull request #${pushed.pr}` : `Pushed as commit ${pushed.sha.slice(0, 7)}`}
            </a>
          ) : (
            fix.diff &&
            pushTo && (
              <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                <button
                  onClick={push}
                  disabled={busy}
                  className='rounded-md bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50'
                >
                  {busy ? 'Working…' : pushTo.how === 'pull' ? 'Open pull request' : 'Push commit'}
                </button>
                <span className='min-w-0 text-xs break-words text-zinc-500'>
                  {pushTo.how === 'pull' ? 'New pull request into ' : 'Adds a commit to '}
                  <code className='font-mono text-zinc-400'>{pushTo.branch}</code>
                  {repliesToComment && ', and replies to this comment'}
                </span>
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
