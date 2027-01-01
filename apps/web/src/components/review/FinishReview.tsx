'use client';

import { useState, type FormEvent } from 'react';
import { usePullCommentsContext } from '@/src/components/comments/PullComments';
import { useWriting } from '@/src/components/refresh/Writing';
import type { ReviewEvent, SubmittedReview } from '@/src/types/api';

type Choice = {
  event: ReviewEvent;
  label: string;
  hint: string;
};

const CHOICES: Choice[] = [
  { event: 'COMMENT', label: 'Comment', hint: 'General feedback, no decision' },
  { event: 'APPROVE', label: 'Approve', hint: 'Looks good, ready to merge' },
  { event: 'REQUEST_CHANGES', label: 'Request changes', hint: 'Must be fixed before merging' },
];

const RESULT_LABELS: Record<string, string> = {
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  COMMENTED: 'Commented',
};

type FinishReviewProps = {
  // GitHub doesn't let you approve your own PR
  isAuthor: boolean;
};

// "Finish review": pick a verdict, write a summary, and send it to GitHub with every draft comment
export default function FinishReview({ isAuthor }: FinishReviewProps) {
  const comments = usePullCommentsContext();
  const [open, setOpen] = useState(false);
  const [event, setEvent] = useState<ReviewEvent | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedReview | null>(null);

  useWriting(open);

  if (!comments) return null;
  const draftCount = comments.drafts.length;
  const submitReview = comments.submitReview;

  // Says what's missing before anything is sent; null when the review can go
  function problem(): string | null {
    if (!event) return 'Pick Comment, Approve or Request changes';
    if (event === 'REQUEST_CHANGES' && !body.trim()) return 'Add a summary so the author knows what to fix';
    if (event === 'COMMENT' && !body.trim() && draftCount === 0) return 'Write a summary or add a draft comment first';
    return null;
  }

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault();
    const missing = problem();
    if (missing || !event) {
      setError(missing);
      return;
    }

    setSending(true);
    setError(null);
    try {
      const review = await submitReview(event, body.trim());
      setSubmitted(review);
      setOpen(false);
      setEvent(null);
      setBody('');
    } catch (failure) {
      // The drafts and the summary stay, so nothing is lost
      setError(failure instanceof Error ? failure.message : 'Couldn’t submit the review');
    } finally {
      setSending(false);
    }
  }

  function openPanel() {
    setOpen(true);
    setSubmitted(null);
    setError(null);
  }

  return (
    <div className='flex flex-col gap-3'>
      <div className='flex items-center gap-3'>
        <button
          onClick={() => (open ? setOpen(false) : openPanel())}
          aria-expanded={open}
          className='inline-flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-zinc-950 transition-[background-color,transform] hover:bg-zinc-200 active:scale-[0.97]'
        >
          Finish review
          {draftCount > 0 && (
            <span className='rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-zinc-950 tabular-nums'>
              {draftCount}
            </span>
          )}
        </button>
        {submitted && (
          <p className='text-sm text-emerald-300'>
            Review submitted: {RESULT_LABELS[submitted.state] ?? submitted.state} ·{' '}
            <a href={submitted.url} target='_blank' rel='noreferrer' className='underline hover:text-emerald-200'>
              View on GitHub
            </a>
          </p>
        )}
      </div>

      {open && (
        <form
          onSubmit={handleSubmit}
          className='flex max-w-xl flex-col gap-3 rounded-xl border border-white/[0.08] bg-zinc-900 p-4'
        >
          <textarea
            autoFocus
            value={body}
            onChange={(change) => {
              setBody(change.target.value);
              setError(null);
            }}
            placeholder='Leave a summary (needed for Request changes)'
            rows={3}
            disabled={sending}
            className='w-full resize-y rounded-md border border-white/[0.1] bg-zinc-950 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-sky-500/50 focus:outline-none disabled:opacity-60'
          />

          <fieldset className='flex flex-col gap-1' disabled={sending}>
            <legend className='sr-only'>Your verdict</legend>
            {CHOICES.map((choice) => {
              const blocked = choice.event === 'APPROVE' && isAuthor;
              return (
                <label
                  key={choice.event}
                  title={blocked ? 'You can’t approve your own pull request' : undefined}
                  className={`flex items-start gap-2.5 rounded-md px-2 py-1.5 ${
                    blocked ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:bg-white/[0.03]'
                  }`}
                >
                  <input
                    type='radio'
                    name='review-event'
                    value={choice.event}
                    checked={event === choice.event}
                    disabled={blocked}
                    onChange={() => {
                      setEvent(choice.event);
                      setError(null);
                    }}
                    className='mt-1 accent-sky-500'
                  />
                  <span>
                    <span className='block text-sm text-zinc-200'>{choice.label}</span>
                    <span className='block text-xs text-zinc-500'>
                      {blocked ? 'You can’t approve your own pull request' : choice.hint}
                    </span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          {error && <p className='text-sm text-rose-300'>{error}</p>}

          <div className='flex items-center justify-end gap-2'>
            <span className='mr-auto text-xs text-zinc-500'>
              {draftCount === 0
                ? 'No draft comments'
                : `${draftCount} draft ${draftCount === 1 ? 'comment' : 'comments'} will be posted with this`}
            </span>
            <button
              type='button'
              onClick={() => setOpen(false)}
              className='rounded-md px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white'
            >
              Cancel
            </button>
            <button
              type='submit'
              disabled={sending}
              className='rounded-md bg-white px-3 py-1.5 text-sm font-medium text-zinc-950 transition-[background-color,transform] hover:bg-zinc-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50'
            >
              {sending ? 'Submitting…' : 'Submit review'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
