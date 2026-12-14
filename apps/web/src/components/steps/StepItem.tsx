'use client';

import { useMemo, useState } from 'react';
import type { DiffFile } from '@repo/diff';
import FileDiff from '@/src/components/diff/FileDiff';
import { filesForStep } from '@/src/lib/step_files';
import type { ReviewStep } from '@/src/types/api';

type StepItemProps = {
  step: ReviewStep;
  allFiles: DiffFile[];
  open: boolean;
  viewed: boolean;
  onToggleOpen: () => void;
  onToggleViewed: () => void;
};

// One review step: number, title and summary; opens to show only this step's code
export default function StepItem({ step, allFiles, open, viewed, onToggleOpen, onToggleViewed }: StepItemProps) {
  const files = useMemo(() => filesForStep(allFiles, step.hunks), [allFiles, step.hunks]);
  const additions = files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = files.reduce((sum, file) => sum + file.deletions, 0);

  // Inside an open step every file starts expanded; the reviewer can fold ones they've read
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  function toggleFile(path: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  return (
    <li className={viewed ? 'bg-emerald-500/[0.02]' : ''}>
      <div className='flex items-start gap-3 px-4 py-3'>
        <span
          className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums ${
            viewed ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-zinc-300'
          }`}
        >
          {viewed ? '✓' : step.order}
        </span>

        <button onClick={onToggleOpen} aria-expanded={open} className='min-w-0 flex-1 text-left'>
          <p className={`text-sm font-medium ${viewed ? 'text-zinc-400' : 'text-zinc-100'}`}>{step.title}</p>
          {step.summary && <p className='mt-0.5 text-sm text-zinc-500 text-pretty'>{step.summary}</p>}
          <p className='mt-1 font-mono text-xs text-zinc-500 tabular-nums'>
            {files.length} {files.length === 1 ? 'file' : 'files'} ·{' '}
            <span className='text-emerald-400'>+{additions}</span>{' '}
            <span className='text-rose-400'>−{deletions}</span>
            <span className='ml-2 text-zinc-600'>{open ? 'Hide code' : 'Show code'}</span>
          </p>
        </button>

        <label className='mt-0.5 flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-zinc-500 select-none hover:text-zinc-300'>
          <input
            type='checkbox'
            checked={viewed}
            onChange={onToggleViewed}
            className='size-3.5 accent-emerald-500'
          />
          Viewed
        </label>
      </div>

      {open && (
        <ul className='mx-4 mb-4 divide-y divide-white/[0.04] overflow-hidden rounded-lg border border-white/[0.06]'>
          {files.length === 0 ? (
            <li className='px-4 py-3 text-sm text-zinc-500'>This step’s code isn’t in the current diff.</li>
          ) : (
            files.map((file) => (
              <FileDiff
                key={file.path}
                file={file}
                expanded={!collapsed.has(file.path)}
                onToggle={() => toggleFile(file.path)}
              />
            ))
          )}
        </ul>
      )}
    </li>
  );
}
