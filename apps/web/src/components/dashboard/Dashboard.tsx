'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api_routes } from '@/src/backend/api/api_routes';
import { ApiError } from '@/src/backend/api/fetch_json';
import { useApi } from '@/src/hooks/useApi';
import DashboardTopBar from '@/src/components/dashboard/DashboardTopBar';
import DashboardLoading from '@/src/components/dashboard/DashboardLoading';
import PullList from '@/src/components/dashboard/PullList';
import PullPreview from '@/src/components/dashboard/PullPreview';
import RepoScan from '@/src/components/scan/RepoScan';
import type { PullDetail, PullSummary, Repo, User } from '@/src/types/api';

// Split view: open PRs on the left, the selected PR's preview on the right.
// The selected repo and PR live in the URL (?repo=owner/name&pr=12) so a refresh keeps them.
// ?view=scan shows the bug scan of the whole repo instead of a PR.
export default function Dashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // 1. Who is logged in? A 401 means no valid cookie → back to the landing page
  const me = useApi<User>(api_routes.auth.me);

  // 2. Their repos (only once we know they're logged in)
  const repos = useApi<Repo[]>(me.data ? api_routes.repos.list : null);
  const repoParam = searchParams.get('repo');
  const selectedRepo =
    repos.data?.find((repo) => repo.fullName === repoParam) ?? repos.data?.[0] ?? null;

  // 3. Open PRs in the selected repo
  const pulls = useApi<PullSummary[]>(
    selectedRepo ? api_routes.repos.pulls(selectedRepo.owner, selectedRepo.name) : null
  );
  const scanning = searchParams.get('view') === 'scan';
  const prParam = Number(searchParams.get('pr'));
  const selectedPull = scanning
    ? null
    : (pulls.data?.find((pull) => pull.number === prParam) ?? pulls.data?.[0] ?? null);

  // 4. Full details (with diff) of the selected PR
  const pull = useApi<PullDetail>(
    selectedRepo && selectedPull
      ? api_routes.repos.pull(selectedRepo.owner, selectedRepo.name, selectedPull.number)
      : null
  );

  // GitHub can refuse the login later too (e.g. Trail's access was revoked), so check every request
  const loginExpired = [me, repos, pulls, pull].some(
    ({ error }) => error instanceof ApiError && error.status === 401
  );

  useEffect(() => {
    if (loginExpired) router.replace('/');
  }, [loginExpired, router]);

  function selectRepo(fullName: string) {
    router.replace(`/dashboard?repo=${encodeURIComponent(fullName)}`);
  }

  function selectPull(number: number) {
    if (!selectedRepo) return;
    router.replace(`/dashboard?repo=${encodeURIComponent(selectedRepo.fullName)}&pr=${number}`);
  }

  function openScan() {
    if (!selectedRepo) return;
    router.replace(`/dashboard?repo=${encodeURIComponent(selectedRepo.fullName)}&view=scan`);
  }

  if (me.loading || loginExpired || !me.data) {
    return <DashboardLoading message={me.error && !loginExpired ? me.error.message : undefined} />;
  }

  return (
    <div className='flex h-dvh flex-col'>
      <DashboardTopBar
        user={me.data}
        repos={repos.data ?? []}
        selectedRepo={selectedRepo?.fullName ?? null}
        onSelectRepo={selectRepo}
      />

      <main className='grid min-h-0 flex-1 md:grid-cols-[minmax(300px,380px)_1fr]'>
        <aside className='flex min-h-0 flex-col border-b border-white/[0.06] md:border-r md:border-b-0'>
          {selectedRepo && (
            <div className='border-b border-white/[0.06] p-2'>
              <button
                onClick={openScan}
                aria-current={scanning}
                className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                  scanning ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <p className={`text-sm ${scanning ? 'font-medium text-white' : 'text-zinc-200'}`}>Find bugs</p>
                <p className='mt-0.5 text-xs text-zinc-500'>Scan the whole repo with AI</p>
              </button>
            </div>
          )}
          <div className='flex items-center justify-between px-5 pt-4 pb-2'>
            <h2 className='text-xs font-medium tracking-wide text-zinc-500 uppercase'>Open pull requests</h2>
            {pulls.data && (
              <span className='text-xs text-zinc-600 tabular-nums'>{pulls.data.length}</span>
            )}
          </div>
          <div className='min-h-0 flex-1 overflow-y-auto'>
            <PullList
              pulls={pulls.data}
              loading={repos.loading || pulls.loading}
              error={repos.error ?? pulls.error}
              selectedNumber={selectedPull?.number ?? null}
              onSelect={selectPull}
            />
          </div>
        </aside>

        <section className='min-h-0 overflow-y-auto'>
          {scanning && selectedRepo ? (
            <RepoScan key={selectedRepo.fullName} owner={selectedRepo.owner} repo={selectedRepo.name} />
          ) : (
            <PullPreview
              repoFullName={selectedRepo?.fullName ?? null}
              pull={pull.data}
              loading={pull.loading}
              error={pull.error}
              viewerLogin={me.data?.login ?? null}
            />
          )}
        </section>
      </main>
    </div>
  );
}
