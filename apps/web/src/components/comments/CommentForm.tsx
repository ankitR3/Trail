'use client';

import { useState, type FormEvent, type KeyboardEvent } from 'react';

type CommentFormProps = {
  submitLabel: string;
  placeholder: string;
  // Rejects with the reason if GitHub refuses; the text is kept so nothing is lost
  onSubmit: (body: string) => Promise<void>;
  onCancel: () => void;
};

// A text box for a new comment or a reply. ⌘/Ctrl+Enter posts, Esc cancels.
export default function CommentForm({ submitLabel, placeholder, onSubmit, onCancel }: CommentFormProps) {
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canPost = body.trim().length > 0 && !posting;

  async function post() {
    if (!canPost) return;
    setPosting(true);
    setError(null);
    try {
      await onSubmit(body);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Couldn’t post this comment');
      setPosting(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void post();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void post();
    } else if (event.key === 'Escape') {
      onCancel();
    }
  }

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
        <span className='mr-auto text-xs text-zinc-600'>Posts to GitHub</span>
        <button
          type='button'
          onClick={onCancel}
          className='rounded-md px-2.5 py-1 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white'
        >
          Cancel
        </button>
        <button
          type='submit'
          disabled={!canPost}
          className='rounded-md bg-white px-2.5 py-1 text-xs font-medium text-zinc-950 transition-[background-color,transform] hover:bg-zinc-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50'
        >
          {posting ? 'Posting…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
