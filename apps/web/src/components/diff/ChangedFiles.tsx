'use client';

import { useMemo, useState } from 'react';
import FileDiff from '@/src/components/diff/FileDiff';
import { MovedCodeProvider } from '@/src/components/diff/MovedCode';
import { parseDiff } from '@repo/diff';

type ChangedFilesProps = {
  diff: string;
};

// "Files changed" card: every file in the diff, each expandable to show its code changes
export default function ChangedFiles({ diff }: ChangedFilesProps) {
  const files = useMemo(() => parseDiff(diff), [diff]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const allExpanded = files.length > 0 && expanded.size === files.length;

  function toggle(path: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function toggleAll() {
    setExpanded(allExpanded ? new Set() : new Set(files.map((file) => file.path)));
  }

  return (
    <section className='rounded-xl border border-white/[0.08] bg-zinc-900/40'>
      <div className='flex items-center justify-between border-b border-white/[0.06] px-4 py-3'>
        <h2 className='text-sm font-medium text-zinc-200'>Files changed</h2>
        {files.length > 0 && (
          <button
            onClick={toggleAll}
            className='rounded-md px-2 py-1 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white'
          >
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        )}
      </div>

      {files.length === 0 ? (
        <p className='px-4 py-4 text-sm text-zinc-500'>This pull request has no file changes.</p>
      ) : (
        <MovedCodeProvider files={files}>
          <ul className='divide-y divide-white/[0.04]'>
            {files.map((file) => (
              <FileDiff
                key={file.path}
                file={file}
                expanded={expanded.has(file.path)}
                onToggle={() => toggle(file.path)}
              />
            ))}
          </ul>
        </MovedCodeProvider>
      )}
    </section>
  );
}
