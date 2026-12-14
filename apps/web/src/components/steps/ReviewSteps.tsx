'use client';

import ElapsedTime from '@/src/components/steps/ElapsedTime';
import StepList from '@/src/components/steps/StepList';
import { api_routes } from '@/src/backend/api/api_routes';
import { useReviewSteps } from '@/src/hooks/useReviewSteps';
import { timeAgo } from '@/src/lib/time_ago';

type ReviewStepsProps = {
  owner: string;
  repo: string;
  number: number;
  diff: string;
};

function Spinner() {
  return (
    <span
      aria-hidden='true'
      className='size-3.5 shrink-0 animate-spin rounded-full border-2 border-zinc-600 border-t-zinc-200'
    />
  );
}

function GenerateButton({ label, busy, onClick }: { label: string; busy: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className='inline-flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-zinc-950 transition-[background-color,transform] hover:bg-zinc-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60'
    >
      {busy && <Spinner />}
      {label}
    </button>
  );
}

// "Review steps" card: generate steps with the AI, watch it work, then review step by step
export default function ReviewSteps({ owner, repo, number, diff }: ReviewStepsProps) {
  const { review, error, loading, starting, generate } = useReviewSteps(api_routes.repos.steps(owner, repo, number));
  const status = review?.status ?? 'none';
  const ready = status === 'ready' && review !== null;

  return (
    <section className='rounded-xl border border-white/[0.08] bg-zinc-900/40'>
      <div className='flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3'>
        <div className='min-w-0'>
          <h2 className='text-sm font-medium text-zinc-200'>Review steps</h2>
          {ready && review.generatedAt && (
            <p className='mt-0.5 truncate text-xs text-zinc-500'>
              {review.steps.length} steps · made {timeAgo(review.generatedAt)}
              {review.aiModel && <> by {review.aiModel}</>}
            </p>
          )}
        </div>
        {ready && <GenerateButton label='Regenerate' busy={starting} onClick={generate} />}
      </div>

      {error && (
        <p className='border-b border-white/[0.06] bg-rose-500/[0.06] px-4 py-2 text-sm text-rose-300'>{error.message}</p>
      )}

      {loading ? (
        <div className='flex flex-col gap-2 p-4'>
          <div className='h-4 w-1/2 animate-pulse rounded bg-white/[0.05]' />
          <div className='h-4 w-1/3 animate-pulse rounded bg-white/[0.04]' />
        </div>
      ) : status === 'generating' ? (
        <div className='flex items-start gap-3 px-4 py-4'>
          <span className='mt-0.5'>
            <Spinner />
          </span>
          <div className='min-w-0'>
            <p className='text-sm text-zinc-200'>
              Splitting this pull request into steps
              {review?.startedAt && (
                <span className='text-zinc-500'>
                  {' '}
                  · <ElapsedTime since={review.startedAt} />
                </span>
              )}
            </p>
            {/* What the server is doing right now, updated every couple of seconds */}
            <p className='mt-1 font-mono text-xs text-sky-300/80'>{review?.progress ?? 'Starting…'}</p>
            <p className='mt-2 text-sm text-zinc-500'>
              The AI ({review?.aiModel ?? 'local model'}) runs on your own computer, so big pull requests can take a
              minute or two. You can leave this page.
            </p>
          </div>
        </div>
      ) : status === 'failed' ? (
        <div className='flex flex-col items-start gap-3 px-4 py-4'>
          <div>
            <p className='text-sm text-zinc-200'>Couldn’t make review steps</p>
            <p className='mt-0.5 text-sm text-zinc-500'>{review?.error ?? 'Something went wrong.'}</p>
          </div>
          <GenerateButton label='Try again' busy={starting} onClick={generate} />
        </div>
      ) : ready ? (
        <>
          {review.stale && (
            <p className='border-b border-white/[0.06] bg-amber-500/[0.06] px-4 py-2 text-sm text-amber-300'>
              This pull request has new commits since these steps were made. Regenerate to include them.
            </p>
          )}
          <StepList
            key={review.generatedAt}
            steps={review.steps}
            diff={diff}
            storageKey={`trail:viewed:${owner}/${repo}#${number}:${review.generatedAt}`}
          />
        </>
      ) : (
        <div className='flex flex-col items-start gap-3 px-4 py-4'>
          <p className='text-sm text-zinc-500 text-pretty'>
            Trail’s AI splits this pull request into small, ordered steps you can review one at a time.
          </p>
          <GenerateButton label='Generate steps' busy={starting} onClick={generate} />
        </div>
      )}
    </section>
  );
}
