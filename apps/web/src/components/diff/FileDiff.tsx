'use client';

import { Fragment, useState, type ReactNode } from 'react';
import { formatRange, type DiffFile, type DiffLine, type MoveMark } from '@repo/diff';
import CommentForm from '@/src/components/comments/CommentForm';
import CommentThreadView from '@/src/components/comments/CommentThreadView';
import DraftView from '@/src/components/comments/DraftView';
import { usePullCommentsContext } from '@/src/components/comments/PullComments';
import { useMoveMark } from '@/src/components/diff/MovedCode';
import { commentTarget } from '@/src/lib/comment_threads';

type FileDiffProps = {
  file: DiffFile;
  expanded: boolean;
  onToggle: () => void;
};

const lineStyles: Record<DiffLine['kind'], string> = {
  add: 'bg-emerald-500/10',
  remove: 'bg-rose-500/10',
  context: '',
};

const markStyles: Record<DiffLine['kind'], string> = {
  add: 'text-emerald-400',
  remove: 'text-rose-400',
  context: 'text-zinc-700',
};

const marks: Record<DiffLine['kind'], string> = {
  add: '+',
  remove: '-',
  context: ' ',
};

const statusBadges: Record<DiffFile['status'], { label: string; className: string } | null> = {
  added: { label: 'New', className: 'bg-emerald-500/15 text-emerald-400' },
  deleted: { label: 'Deleted', className: 'bg-rose-500/15 text-rose-400' },
  renamed: { label: 'Renamed', className: 'bg-sky-500/15 text-sky-300' },
  modified: null,
};

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox='0 0 16 16'
      fill='none'
      aria-hidden='true'
      className={`size-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
    >
      <path d='m6 4 4 4-4 4' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' />
    </svg>
  );
}

function DiffBody({ file }: { file: DiffFile }) {
  if (file.binary) {
    return <p className='px-4 py-3 text-sm text-zinc-500'>Binary file — no text diff to show.</p>;
  }

  if (file.hunks.length === 0) {
    return <p className='px-4 py-3 text-sm text-zinc-500'>No line changes (file mode or rename only).</p>;
  }

  return (
    <div className='overflow-x-auto'>
      <table className='w-full border-collapse font-mono text-xs leading-5'>
        <tbody>
          {file.hunks.map((hunk, hunkIndex) => (
            <HunkRows key={hunkIndex} path={file.path} header={hunk.header} lines={hunk.lines} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A full-width row under a code line, for its comment threads or the new-comment box
function CommentRow({ children }: { children: ReactNode }) {
  return (
    <tr>
      <td colSpan={4} className='border-y border-white/[0.04] bg-zinc-950 px-4 py-2 font-sans whitespace-normal'>
        <div className='flex max-w-2xl flex-col gap-2'>{children}</div>
      </td>
    </tr>
  );
}

// "↪ Moved from a.ts:10–60 · 1 line changed", with a button to show or hide the moved lines
function MoveBanner({
  mark,
  path,
  lineCount,
  open,
  forcedOpen,
  onToggle,
}: {
  mark: MoveMark;
  path: string;
  lineCount: number;
  open: boolean;
  forcedOpen: boolean;
  onToggle: () => void;
}) {
  const { move, side } = mark;
  const changed = side === 'new' ? move.changedNew.length : move.changedOld.length;
  const where = move.reindented
    ? side === 'new'
      ? 'Re-indented in place'
      : 'Re-indented just below'
    : side === 'new'
      ? `Moved from ${formatRange(move.from, path)}`
      : `Moved to ${formatRange(move.to, path)}`;
  const detail = changed === 0 ? 'unchanged' : `${changed} ${changed === 1 ? 'line' : 'lines'} changed`;

  return (
    <tr className='bg-violet-500/[0.07]'>
      <td colSpan={4} className='px-4 py-1 font-sans select-none'>
        <div className='flex items-center gap-2 text-xs'>
          <span className='text-violet-300'>{side === 'new' ? '↪' : '↩'}</span>
          <span className='text-violet-200'>{where}</span>
          <span className='text-zinc-500'>· {detail}</span>
          {!forcedOpen && (
            <button
              onClick={onToggle}
              className='ml-auto rounded px-1.5 py-0.5 text-violet-300 transition-colors hover:bg-violet-500/15 hover:text-violet-100'
            >
              {open ? 'Hide moved lines' : `Show ${lineCount} moved ${lineCount === 1 ? 'line' : 'lines'}`}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

function HunkRows({ path, header, lines }: { path: string; header: string; lines: DiffLine[] }) {
  const comments = usePullCommentsContext();
  const moveMarkOf = useMoveMark();
  // The line whose new-comment box is open (its index in this hunk) — not a review draft
  const [draftLine, setDraftLine] = useState<number | null>(null);
  // Moved blocks the reviewer opened (they start folded: the code was already read elsewhere)
  const [openMoves, setOpenMoves] = useState<Set<string>>(new Set());

  // Each line's move, and each run of lines from the same move ("3:new"), with its size.
  // A block holding comments, drafts or an open comment box always stays open so nothing hides.
  const moveMarks = lines.map((line) => moveMarkOf(path, line));
  const groupOf = moveMarks.map((mark) => (mark ? `${mark.move.id}:${mark.side}` : null));
  const groupSizes = new Map<string, number>();
  const forcedOpen = new Set<string>();
  groupOf.forEach((group, index) => {
    if (!group) return;
    // Counts only the lines a folded block hides (changed lines always show)
    if (!moveMarks[index]?.changed) groupSizes.set(group, (groupSizes.get(group) ?? 0) + 1);
    const line = lines[index]!;
    const busy =
      draftLine === index ||
      (comments && (comments.threadsAt(path, line).length > 0 || comments.draftsAt(path, line).length > 0));
    if (busy) forcedOpen.add(group);
  });

  function toggleMove(group: string) {
    setOpenMoves((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  }

  return (
    <>
      <tr className='bg-sky-500/[0.06]'>
        <td colSpan={4} className='px-4 py-1 text-sky-300/70 select-none'>
          {header}
        </td>
      </tr>
      {lines.map((line, index) => {
        const moveMark = moveMarks[index] ?? null;
        const group = groupOf[index] ?? null;
        const startsGroup = group !== null && groupOf[index - 1] !== group;
        const groupOpen = group !== null && (openMoves.has(group) || forcedOpen.has(group));
        // Inside a folded move only the changed lines show; moved-as-is lines are tucked away
        const hidden = moveMark !== null && !moveMark.changed && !groupOpen;
        const movedAsIs = moveMark !== null && !moveMark.changed;

        const banner =
          startsGroup && moveMark && group ? (
            <MoveBanner
              mark={moveMark}
              path={path}
              lineCount={groupSizes.get(group) ?? 0}
              open={groupOpen}
              forcedOpen={forcedOpen.has(group)}
              onToggle={() => toggleMove(group)}
            />
          ) : null;

        if (hidden) return <Fragment key={index}>{banner}</Fragment>;

        const target = comments ? commentTarget(line) : null;
        const threads = comments ? comments.threadsAt(path, line) : [];
        const drafts = comments ? comments.draftsAt(path, line) : [];

        return (
          <Fragment key={index}>
            {banner}
            <tr className={`group ${movedAsIs ? 'bg-violet-500/[0.03]' : lineStyles[line.kind]}`}>
              <td className='w-12 min-w-12 pr-2 text-right text-zinc-600 tabular-nums select-none'>
                {line.oldNumber ?? ''}
              </td>
              <td className='w-12 min-w-12 pr-2 text-right text-zinc-600 tabular-nums select-none'>
                {line.newNumber ?? ''}
              </td>
              <td
                className={`relative w-5 min-w-5 text-center select-none ${movedAsIs ? 'text-violet-400/60' : markStyles[line.kind]}`}
              >
                {movedAsIs ? (moveMark.side === 'new' ? '↪' : '↩') : marks[line.kind]}
                {target && comments && (
                  <button
                    onClick={() => setDraftLine(index)}
                    aria-label={`Comment on line ${target.line}`}
                    title='Comment on this line'
                    className='absolute inset-0 flex items-center justify-center rounded-sm bg-sky-500 font-sans text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100'
                  >
                    +
                  </button>
                )}
              </td>
              <td className={`pr-4 whitespace-pre ${movedAsIs ? 'text-zinc-500' : 'text-zinc-300'}`}>{line.text}</td>
            </tr>

            {comments && (threads.length > 0 || drafts.length > 0) && (
              <CommentRow>
                {threads.map((thread) => (
                  <CommentThreadView
                    key={thread.root.id}
                    thread={thread}
                    onReply={(body) => comments.add({ inReplyTo: thread.root.id, body })}
                  />
                ))}
                {drafts.map((draft) => (
                  <DraftView
                    key={draft.id}
                    draft={draft}
                    onUpdate={(body) => comments.updateDraft(draft.id, body)}
                    onRemove={() => comments.removeDraft(draft.id)}
                  />
                ))}
              </CommentRow>
            )}

            {comments && target && draftLine === index && (
              <CommentRow>
                <CommentForm
                  submitLabel='Comment now'
                  placeholder={`Comment on line ${target.line}`}
                  note='Drafts post when you finish the review'
                  onSubmit={async (body) => {
                    await comments.add({ path, line: target.line, side: target.side, body });
                    setDraftLine(null);
                  }}
                  onSaveDraft={(body) => {
                    comments.addDraft({ path, line: target.line, side: target.side, body });
                    setDraftLine(null);
                  }}
                  onCancel={() => setDraftLine(null)}
                />
              </CommentRow>
            )}
          </Fragment>
        );
      })}
    </>
  );
}

// One changed file: a clickable header row that expands into its line-by-line diff
export default function FileDiff({ file, expanded, onToggle }: FileDiffProps) {
  const badge = statusBadges[file.status];

  return (
    <li>
      <button
        onClick={onToggle}
        aria-expanded={expanded}
        className='flex w-full items-center gap-2 px-4 py-2 text-left transition-colors hover:bg-white/[0.03]'
      >
        <Chevron open={expanded} />
        <span className='min-w-0 flex-1 truncate font-mono text-xs text-zinc-300'>
          {file.oldPath && <span className='text-zinc-500'>{file.oldPath} → </span>}
          {file.path}
        </span>
        {badge && (
          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}>
            {badge.label}
          </span>
        )}
        <span className='shrink-0 font-mono text-xs tabular-nums'>
          <span className='text-emerald-400'>+{file.additions}</span>{' '}
          <span className='text-rose-400'>−{file.deletions}</span>
        </span>
      </button>

      {expanded && (
        <div className='border-t border-white/[0.04] bg-zinc-950/60'>
          <DiffBody file={file} />
        </div>
      )}
    </li>
  );
}
