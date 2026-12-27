'use client';

import type { ReactNode } from 'react';
import FindingItem from '@/src/components/ai-review/FindingItem';
import ElapsedTime from '@/src/components/steps/ElapsedTime';
import type { useAiReview } from '@/src/hooks/useAiReview';

type ReviewCardProps = {
  // The review and the actions on it, from useAiReview
  state: ReturnType<typeof useAiReview>;
  title: string;
  // Shown before the first review
  intro: string;
  startLabel: string;
  againLabel: string;
  staleText: string;
  // false = nothing new can be started (a closed PR)
  canStart: boolean;
  // Sent along when starting
  startBody?: object;
  // Extra choices, shown whenever a review can be started
  options?: ReactNode;
};

// A review by the AI: start it, follow it, then go through what it found.
// Used for a PR's changes and for a whole repo.
export default function ReviewCard({
  state,
  title,
  intro,
  startLabel,
  againLabel,
  staleText,
  canStart,
  startBody,
  options,
}: ReviewCardProps) {
  const { review, error, loading, busy, start, discard, dismiss } = state;
  const status = review?.status ?? 'none';

  // Nothing to show and nothing to do
  if (!canStart && !loading && !error && status === 'none') return null;

  const quietButton =
    'rounded-md px-2 py-1 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <section className='rounded-xl border border-white/[0.08] bg-zinc-900/40'>
      <div className='flex items-center gap-1 border-b border-white/[0.06] px-4 py-3'>
        <h2 className='mr-auto text-sm font-medium text-zinc-200'>
          {title}
          {status === 'ready' && review && review.findings.length > 0 && (
            <span className='ml-2 font-normal text-zinc-500 tabular-nums'>{review.findings.length} found</span>
          )}
        </h2>
        {(status === 'ready' || status === 'failed') && canStart && (
          <>
            {options}
            <button onClick={() => void start(startBody)} disabled={busy} className={quietButton}>
              {againLabel}
            </button>
          </>
        )}
        {status !== 'none' && (
          <button onClick={discard} disabled={busy} className={quietButton}>
            {status === 'running' ? 'Cancel' : 'Discard'}
          </button>
        )}
      </div>

      {error && <p className='border-b border-white/[0.06] px-4 py-2 text-sm text-rose-300'>{error.message}</p>}

      {loading ? (
        <div className='m-4 h-4 w-1/2 animate-pulse rounded bg-white/[0.04]' />
      ) : status === 'running' ? (
        <div className='flex items-center gap-2 px-4 py-4 text-sm text-zinc-400'>
          <span className='size-2 shrink-0 animate-pulse rounded-full bg-emerald-400' />
          <span className='min-w-0 flex-1 truncate'>{review?.progress}</span>
          {review?.startedAt && (
            <span className='shrink-0 text-zinc-500'>
              <ElapsedTime since={review.startedAt} />
            </span>
          )}
        </div>
      ) : status === 'failed' ? (
        <p className='px-4 py-4 text-sm break-words text-rose-300'>{review?.error}</p>
      ) : status === 'ready' && review ? (
        <>
          {review.branch && (
            <p className='border-b border-white/[0.06] px-4 py-2 text-xs text-zinc-500'>
              Scanned <code className='font-mono text-zinc-300'>{review.branch}</code> at{' '}
              <code className='font-mono text-zinc-300'>{review.headSha?.slice(0, 7)}</code>
            </p>
          )}
          {review.stale && (
            <p className='border-b border-white/[0.06] bg-amber-500/[0.06] px-4 py-2 text-sm text-amber-300'>
              {staleText}
            </p>
          )}
          {review.notes && (
            <p className='border-b border-white/[0.06] px-4 py-2 text-sm break-words text-amber-300'>{review.notes}</p>
          )}
          {review.findings.length === 0 ? (
            <p className='px-4 py-4 text-sm text-zinc-500'>
              No open problems. The AI can miss things, so still read the code yourself.
            </p>
          ) : (
            <ul className='divide-y divide-white/[0.06]'>
              {review.findings.map((finding) => (
                <FindingItem
                  key={finding.id}
                  finding={finding}
                  busy={busy}
                  canComment={canStart && !review.stale}
                  onDismiss={() => void dismiss(finding.id)}
                />
              ))}
            </ul>
          )}
        </>
      ) : canStart ? (
        <div className='flex flex-col items-start gap-3 px-4 py-4'>
          <p className='text-sm text-zinc-500 text-pretty'>{intro}</p>
          {options}
          <button
            onClick={() => void start(startBody)}
            disabled={busy}
            className='rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-zinc-950 transition-[background-color,transform] hover:bg-zinc-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50'
          >
            {busy ? 'Starting…' : startLabel}
          </button>
        </div>
      ) : null}
    </section>
  );
}
