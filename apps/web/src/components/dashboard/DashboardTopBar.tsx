'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api_routes } from '@/src/backend/api/api_routes';
import { fetchJson } from '@/src/backend/api/fetch_json';
import TrailLogo from '@/src/components/icons/TrailLogo';
import Avatar from '@/src/components/dashboard/Avatar';
import type { Repo, User } from '@/src/types/api';

type DashboardTopBarProps = {
  user: User;
  repos: Repo[];
  selectedRepo: string | null;
  onSelectRepo: (fullName: string) => void;
};

export default function DashboardTopBar({
  user,
  repos,
  selectedRepo,
  onSelectRepo,
}: DashboardTopBarProps) {
  const router = useRouter();

  async function logout() {
    await fetchJson(api_routes.auth.logout, { method: 'POST' });
    router.replace('/');
  }

  return (
    <header className='flex h-14 shrink-0 items-center justify-between border-b border-white/[0.06] bg-zinc-950/70 px-4 backdrop-blur-md'>
      <div className='flex min-w-0 items-center gap-3'>
        <Link href='/' className='flex items-center gap-2 text-white'>
          <TrailLogo className='size-5' />
          <span className='text-[15px] font-semibold tracking-tight'>trail</span>
        </Link>
        <span className='text-zinc-700'>/</span>

        {/* Repo switcher */}
        <label className='relative flex min-w-0 items-center'>
          <span className='sr-only'>Repository</span>
          <select
            value={selectedRepo ?? ''}
            onChange={(event) => onSelectRepo(event.target.value)}
            className='min-w-0 max-w-72 cursor-pointer appearance-none truncate rounded-lg border border-white/[0.08] bg-zinc-900 py-1.5 pr-8 pl-3 text-sm text-zinc-200 transition-colors hover:border-white/20 focus:border-emerald-500/50 focus:outline-none'
          >
            {repos.length === 0 && <option value=''>No repositories</option>}
            {repos.map((repo) => (
              <option key={repo.id} value={repo.fullName}>
                {repo.fullName}
              </option>
            ))}
          </select>
          <svg
            viewBox='0 0 16 16'
            fill='none'
            aria-hidden='true'
            className='pointer-events-none absolute right-2.5 size-3.5 text-zinc-500'
          >
            <path d='m4 6 4 4 4-4' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' />
          </svg>
        </label>
      </div>

      <div className='flex items-center gap-3'>
        <span className='hidden text-sm text-zinc-400 sm:block'>{user.login}</span>
        <Avatar src={user.avatar} login={user.login} />
        <button
          onClick={logout}
          className='rounded-lg px-2.5 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white'
        >
          Log out
        </button>
      </div>
    </header>
  );
}
