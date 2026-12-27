'use client';

import { useState } from 'react';
import Avatar from '@/src/components/dashboard/Avatar';
import CommentForm from '@/src/components/comments/CommentForm';
import FixView from '@/src/components/fixes/FixView';
import { usePullFixesContext } from '@/src/components/fixes/PullFixes';
import type { CommentThread } from '@/src/lib/comment_threads';
import { timeAgo } from '@/src/lib/time_ago';
import type { LineComment } from '@/src/types/api';

function CommentView({ comment }: { comment: LineComment }) {
  return (
    <div className='flex gap-2.5'>
      <Avatar src={comment.author.avatar} login={comment.author.login} size='sm' />
      <div className='min-w-0 flex-1'>
        <p className='text-xs text-zinc-500'>
          <span className='font-medium text-zinc-300'>{comment.author.login}</span> · {timeAgo(comment.createdAt)} ·{' '}
          <a href={comment.url} target='_blank' rel='noreferrer' className='hover:text-zinc-300 hover:underline'>
            GitHub
          </a>
        </p>
        {/* Shown as plain text; GitHub's markdown formatting isn't rendered yet */}
        <p className='mt-0.5 text-sm break-words whitespace-pre-wrap text-zinc-200'>{comment.body}</p>
      </div>
    </div>
  );
}

type CommentThreadViewProps = {
  thread: CommentThread;
  onReply: (body: string) => Promise<void>;
};

// A comment, its replies, a reply box, and the AI's fix for it
export default function CommentThreadView({ thread, onReply }: CommentThreadViewProps) {
  const [replying, setReplying] = useState(false);
  const [starting, setStarting] = useState(false);
  const [fixError, setFixError] = useState<string | null>(null);
  const fixes = usePullFixesContext();
  const fix = fixes?.fixFor(thread.root.id) ?? null;

  async function reply(body: string) {
    await onReply(body);
    setReplying(false);
  }

  // Runs a fix action and shows why if the server refuses
  async function runFixAction(action: (commentId: number) => Promise<void>) {
    setStarting(true);
    setFixError(null);
    try {
      await action(thread.root.id);
    } catch (failure) {
      setFixError(failure instanceof Error ? failure.message : 'Something went wrong');
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className='flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-zinc-900 p-3'>
      {[thread.root, ...thread.replies].map((comment) => (
        <CommentView key={comment.id} comment={comment} />
      ))}
      {replying ? (
        <CommentForm
          submitLabel='Reply'
          placeholder='Write a reply'
          onSubmit={reply}
          onCancel={() => setReplying(false)}
        />
      ) : (
        <div className='flex gap-1'>
          <button
            onClick={() => setReplying(true)}
            className='rounded-md px-2 py-1 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white'
          >
            Reply
          </button>
          {fixes?.canStart && !fix && (
            <button
              onClick={() => void runFixAction(fixes.start)}
              disabled={starting}
              className='rounded-md px-2 py-1 text-xs text-emerald-300 transition-colors hover:bg-emerald-500/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-50'
            >
              {starting ? 'Starting…' : 'Fix with AI'}
            </button>
          )}
        </div>
      )}
      {fixError && <p className='text-xs text-rose-300'>{fixError}</p>}
      {fixes && fix && (
        <FixView
          fix={fix}
          busy={starting}
          canRetry={fixes.canStart}
          onRetry={() => void runFixAction(fixes.start)}
          onDiscard={() => void runFixAction(fixes.discard)}
        />
      )}
    </div>
  );
}
