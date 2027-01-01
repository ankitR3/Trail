'use client';

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useWriting } from '@/src/components/refresh/Writing';

type CommentFormProps = {
  submitLabel: string;
  placeholder: string;
  // Text to start with (editing a draft)
  initialBody?: string;
  // Shown bottom-left, e.g. "Posts to GitHub"
  note?: string;
  // Rejects with the reason if GitHub refuses; the text is kept so nothing is lost
  onSubmit: (body: string) => Promise<void>;
  // When given, an "Add to review" button keeps the comment as a draft instead of posting it.
  // It becomes the main action (and what ⌘/Ctrl+Enter does).
  onSaveDraft?: (body: string) => void;
  onCancel: () => void;
};

// A text box for a new comment, a reply or a draft. ⌘/Ctrl+Enter does the main action, Esc cancels.
export default function CommentForm({
  submitLabel,
  placeholder,
  initialBody = '',
  note = 'Posts to GitHub',
  onSubmit,
  onSaveDraft,
  onCancel,
}: CommentFormProps) {
  const [body, setBody] = useState(initialBody);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canPost = body.trim().length > 0 && !posting;
  // The line under this box must not move while it's open
  useWriting(true);

  async function post() {
    if (!canPost) return;
    setPosting(true);
    setError(null);
    try {
      await onSubmit(body.trim());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Couldn’t post this comment');
      setPosting(false);
    }
  }

  function saveDraft() {
    if (!canPost || !onSaveDraft) return;
    onSaveDraft(body.trim());
  }

  function mainAction() {
    if (onSaveDraft) saveDraft();
    else void post();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    mainAction();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      mainAction();
    } else if (event.key === 'Escape') {
      onCancel();
    }
  }

  const primaryButton =
    'rounded-md bg-white px-2.5 py-1 text-xs font-medium text-zinc-950 transition-[background-color,transform] hover:bg-zinc-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50';
  const secondaryButton =
    'rounded-md border border-white/[0.1] px-2.5 py-1 text-xs text-zinc-200 transition-[background-color,transform] hover:bg-white/[0.06] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <form onSubmit={handleSubmit} className='flex flex-col gap-2'>
      <textarea
        autoFocus
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={3}
        disabled={posting}
        className='w-full resize-y rounded-md border border-white/[0.1] bg-zinc-950 px-3 py-2 font-sans text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-sky-500/50 focus:outline-none disabled:opacity-60'
      />
      {error && <p className='text-xs text-rose-300'>{error}</p>}
      <div className='flex items-center justify-end gap-2'>
        <span className='mr-auto text-xs text-zinc-600'>{note}</span>
        <button
          type='button'
          onClick={onCancel}
          className='rounded-md px-2.5 py-1 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white'
        >
          Cancel
        </button>
        {onSaveDraft ? (
          <>
            <button type='button' onClick={() => void post()} disabled={!canPost} className={secondaryButton}>
              {posting ? 'Posting…' : submitLabel}
            </button>
            <button type='submit' disabled={!canPost} className={primaryButton}>
              Add to review
            </button>
          </>
        ) : (
          <button type='submit' disabled={!canPost} className={primaryButton}>
            {posting ? 'Posting…' : submitLabel}
          </button>
        )}
      </div>
    </form>
  );
}
