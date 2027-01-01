'use client';

import { useState } from 'react';
import { api_routes } from '@/src/backend/api/api_routes';
import ReviewCard from '@/src/components/ai-review/ReviewCard';
import PullFixes from '@/src/components/fixes/PullFixes';
import { useRefresh } from '@/src/components/refresh/Refresh';
import { useAiReview } from '@/src/hooks/useAiReview';
import { useApi } from '@/src/hooks/useApi';

type RepoScanProps = {
  owner: string;
  repo: string;
};

// The AI reads a whole branch and lists the bugs it finds. It only fixes one when you ask,
// and the fix stays in Trail until you open a pull request with it.
export default function RepoScan({ owner, repo }: RepoScanProps) {
  const { refreshKey } = useRefresh();
  const branches = useApi<string[]>(api_routes.repos.branches(owner, repo), refreshKey);
  const scan = useAiReview(api_routes.repos.scan(owner, repo));
  const [picked, setPicked] = useState<string | null>(null);
  // Starts at the branch scanned last; otherwise the default one, which the server lists first
  const lastScanned = branches.data?.find((name) => name === scan.review?.branch);
  const branch = picked ?? lastScanned ?? branches.data?.[0] ?? null;

  return (
    <div className='flex flex-col gap-6 p-6'>
      <div>
        <h1 className='text-xl font-semibold tracking-tight text-white'>Find bugs</h1>
        <p className='mt-1 text-sm text-zinc-500'>
          In all the code of {owner}/{repo}, not just a pull request.
        </p>
      </div>

      {branches.error && !branches.data && <p className='text-sm text-rose-300'>Couldn’t load branches: {branches.error.message}</p>}

      <PullFixes url={api_routes.repos.scanFixes(owner, repo)} owner={owner} repo={repo} canStart>
        <ReviewCard
          state={scan}
          title='Repo scan'
          intro='The AI reads the code in one branch, looks for bugs, and double-checks what it finds. This takes several minutes, and longer for a big repo. Nothing is changed or posted to GitHub.'
          startLabel='Scan for bugs'
          againLabel='Scan again'
          staleText='This branch has new commits since this scan. Scan again to include them.'
          canStart={branch !== null}
          startBody={{ branch }}
          options={
            <label className='flex items-center gap-2 text-xs text-zinc-500'>
              Branch
              <select
                value={branch ?? ''}
                onChange={(event) => setPicked(event.target.value)}
                className='max-w-48 rounded-md border border-white/[0.08] bg-zinc-900 px-2 py-1 text-xs text-zinc-200'
              >
                {branches.data?.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          }
        />
      </PullFixes>
    </div>
  );
}
