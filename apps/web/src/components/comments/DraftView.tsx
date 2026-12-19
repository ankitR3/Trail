'use client';

import { useState } from 'react';
import CommentForm from '@/src/components/comments/CommentForm';
import type { ReviewDraft } from '@/src/types/api';

type DraftViewProps = {
  draft: ReviewDraft;
  onUpdate: (body: string) => void;
  onRemove: () => void;
};

// A comment that's waiting for "Finish review": not on GitHub yet, so it can still be edited or deleted
export default function DraftView({ draft, onUpdate, onRemove }: DraftViewProps) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <div className='rounded-lg border border-dashed border-amber-400/30 bg-zinc-900 p-3'>
        <CommentForm
          submitLabel='Save draft'
          placeholder='Edit your draft'
          initialBody={draft.body}
          note='Still a draft'
          onSubmit={async (body) => {
            onUpdate(body);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }

  return (
    <div className='flex flex-col gap-1.5 rounded-lg border border-dashed border-amber-400/30 bg-zinc-900 p-3'>
      <div className='flex items-center gap-2'>
        <span className='rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300'>Draft</span>
        <span className='text-xs text-zinc-500'>Posts when you finish the review</span>
        <div className='ml-auto flex gap-1'>
          <button
            onClick={() => setEditing(true)}
            className='rounded-md px-2 py-0.5 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white'
          >
            Edit
          </button>
          <button
            onClick={onRemove}
            className='rounded-md px-2 py-0.5 text-xs text-zinc-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300'
          >
            Delete
          </button>
        </div>
      </div>
      <p className='text-sm break-words whitespace-pre-wrap text-zinc-200'>{draft.body}</p>
    </div>
  );
}
