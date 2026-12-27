'use client';

import { useMemo, useState } from 'react';
import { parseDiff } from '@repo/diff';
import { WithoutPullComments } from '@/src/components/comments/PullComments';
import FileDiff from '@/src/components/diff/FileDiff';
import { MovedCodeProvider } from '@/src/components/diff/MovedCode';

// The files the AI changed, all open to begin with
export default function FixDiff({ diff }: { diff: string }) {
  const files = useMemo(() => parseDiff(diff), [diff]);
  const [closed, setClosed] = useState<Set<string>>(new Set());

  function toggle(path: string) {
    setClosed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  return (
    // This diff has its own line numbers, so the PR's comments and moved code don't apply to it
    <WithoutPullComments>
      <MovedCodeProvider files={files}>
        <ul className='divide-y divide-white/[0.04] overflow-hidden rounded-md border border-white/[0.08]'>
          {files.map((file) => (
            <FileDiff
              key={file.path}
              file={file}
              expanded={!closed.has(file.path)}
              onToggle={() => toggle(file.path)}
            />
          ))}
        </ul>
      </MovedCodeProvider>
    </WithoutPullComments>
  );
}
