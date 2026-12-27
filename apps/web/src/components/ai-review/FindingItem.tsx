'use client';

import { usePullCommentsContext } from '@/src/components/comments/PullComments';
import FixButton from '@/src/components/fixes/FixButton';
import FixView from '@/src/components/fixes/FixView';
import { useFix } from '@/src/components/fixes/PullFixes';
import type { Finding, FindingSeverity } from '@/src/types/api';

const severityBadges: Record<FindingSeverity, { label: string; className: string }> = {
  high: { label: 'High', className: 'bg-rose-500/15 text-rose-300' },
  medium: { label: 'Medium', className: 'bg-amber-400/15 text-amber-300' },
  low: { label: 'Low', className: 'bg-zinc-500/20 text-zinc-300' },
};

type FindingItemProps = {
  finding: Finding;
  // A review request is on its way
  busy: boolean;
  // Findings from an older commit may point at the wrong line, so they can't become comments
  canComment: boolean;
  onDismiss: () => void;
};

// One problem the AI found, and what to do about it: fix it, comment on it, or dismiss it
export default function FindingItem({ finding, busy, canComment, onDismiss }: FindingItemProps) {
  const comments = usePullCommentsContext();
  const fixing = useFix(`finding-${finding.id}`, { findingId: finding.id });
  const badge = severityBadges[finding.severity];
  const { path, line } = finding;

  const body = `${finding.title}\n\n${finding.explanation}`;
  const inReview = comments?.drafts.some((draft) => draft.path === path && draft.line === line && draft.body === body);
  const button =
    'rounded-md px-2 py-1 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <li className='flex flex-col gap-2 px-4 py-3'>
      <div className='flex items-start gap-2'>
        <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}>
          {badge.label}
        </span>
        <div className='min-w-0 flex-1'>
          <p className='text-sm font-medium break-words text-zinc-200'>{finding.title}</p>
          <p className='mt-0.5 font-mono text-xs break-all text-zinc-500'>
            {path}:{line}
          </p>
        </div>
      </div>
      <p className='text-sm break-words whitespace-pre-wrap text-zinc-400'>{finding.explanation}</p>

      <div className='-ml-2 flex flex-wrap gap-1'>
        <FixButton fixing={fixing} />
        {comments && (canComment || inReview) && (
          <button
            onClick={() => comments.addDraft({ path, line, side: 'RIGHT', body })}
            disabled={inReview}
            className={button}
          >
            {inReview ? 'Added to review' : 'Add to review'}
          </button>
        )}
        <button onClick={onDismiss} disabled={busy} className={button}>
          Dismiss
        </button>
      </div>
      <FixView fixing={fixing} />
    </li>
  );
}
