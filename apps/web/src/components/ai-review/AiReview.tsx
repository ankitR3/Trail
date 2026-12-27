'use client';

import { api_routes } from '@/src/backend/api/api_routes';
import FindingItem from '@/src/components/ai-review/FindingItem';
import ElapsedTime from '@/src/components/steps/ElapsedTime';
import { useAiReview } from '@/src/hooks/useAiReview';

type AiReviewProps = {
  owner: string;
  repo: string;
  number: number;
  // Closed PRs can't be reviewed
  canStart: boolean;
};

// "AI review" card: the AI looks for problems in the PR's changes and lists what it found
export default function AiReview({ owner, repo, number, canStart }: AiReviewProps) {
  const { review, error, loading, busy, start, discard, dismiss } = useAiReview(
    api_routes.repos.aiReview(owner, repo, number)
  );
  const status = review?.status ?? 'none';

  // Nothing to show and nothing to do
  if (!canStart && !loading && !error && status === 'none') return null;

  const quietButton =
    'rounded-md px-2 py-1 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <section className='rounded-xl border border-white/[0.08] bg-zinc-900/40'>
      <div className='flex items-center gap-1 border-b border-white/[0.06] px-4 py-3'>
        <h2 className='mr-auto text-sm font-medium text-zinc-200'>
          AI review
          {status === 'ready' && review && review.findings.length > 0 && (
            <span className='ml-2 font-normal text-zinc-500 tabular-nums'>{review.findings.length} found</span>
          )}
        </h2>
        {(status === 'ready' || status === 'failed') && canStart && (
          <button onClick={start} disabled={busy} className={quietButton}>
            Review again
          </button>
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
          {review.stale && (
            <p className='border-b border-white/[0.06] bg-amber-500/[0.06] px-4 py-2 text-sm text-amber-300'>
              This pull request has new commits since this review. Review again to include them.
            </p>
          )}
          {review.notes && (
            <p className='border-b border-white/[0.06] px-4 py-2 text-sm break-words text-amber-300'>{review.notes}</p>
          )}
          {review.findings.length === 0 ? (
            <p className='px-4 py-4 text-sm text-zinc-500'>
              No open problems. The AI can miss things, so still read the changes yourself.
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
          <p className='text-sm text-zinc-500 text-pretty'>
            The AI reads the changes, looks for bugs, and double-checks what it finds. Nothing is posted to GitHub.
          </p>
          <button
            onClick={start}
            disabled={busy}
            className='rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-zinc-950 transition-[background-color,transform] hover:bg-zinc-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50'
          >
            {busy ? 'Starting…' : 'Review with AI'}
          </button>
        </div>
      ) : null}
    </section>
  );
}
