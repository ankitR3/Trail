import Avatar from '@/src/components/dashboard/Avatar';
import { timeAgo } from '@/src/lib/time_ago';
import type { PullSummary } from '@/src/types/api';

type PullListProps = {
  pulls: PullSummary[] | null;
  loading: boolean;
  error: Error | null;
  selectedNumber: number | null;
  onSelect: (number: number) => void;
};

function PullIcon({ draft }: { draft: boolean }) {
  return (
    <svg
      viewBox='0 0 16 16'
      fill='none'
      aria-hidden='true'
      className={`mt-0.5 size-4 shrink-0 ${draft ? 'text-zinc-500' : 'text-emerald-400'}`}
    >
      <circle cx='4' cy='3.5' r='1.75' stroke='currentColor' strokeWidth='1.5' />
      <circle cx='4' cy='12.5' r='1.75' stroke='currentColor' strokeWidth='1.5' />
      <circle cx='12' cy='12.5' r='1.75' stroke='currentColor' strokeWidth='1.5' />
      <path d='M4 5.25v5.5M12 10.75V6.5a2 2 0 0 0-2-2H7.5m0 0L9 3m-1.5 1.5L9 6' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' />
    </svg>
  );
}

function ListMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className='px-6 py-12 text-center'>
      <p className='text-sm font-medium text-zinc-300'>{title}</p>
      <p className='mt-1 text-sm text-zinc-500'>{body}</p>
    </div>
  );
}

export default function PullList({ pulls, loading, error, selectedNumber, onSelect }: PullListProps) {
  if (loading) {
    return (
      <ul className='flex flex-col gap-1 p-2'>
        {[0, 1, 2, 3].map((index) => (
          <li key={index} className='h-16 animate-pulse rounded-lg bg-white/[0.03]' />
        ))}
      </ul>
    );
  }

  // After a failed refresh, the list from before is still worth showing
  if (error && !pulls) {
    return <ListMessage title='Couldn’t load pull requests' body={error.message} />;
  }

  if (!pulls || pulls.length === 0) {
    return (
      <ListMessage
        title='No open pull requests'
        body='When someone opens a pull request in this repo, it shows up here.'
      />
    );
  }

  return (
    <ul className='flex flex-col gap-0.5 p-2'>
      {pulls.map((pull) => {
        const selected = pull.number === selectedNumber;

        return (
          <li key={pull.id}>
            <button
              onClick={() => onSelect(pull.number)}
              aria-current={selected}
              className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                selected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'
              }`}
            >
              <PullIcon draft={pull.draft} />
              <div className='min-w-0 flex-1'>
                <p className={`truncate text-sm ${selected ? 'font-medium text-white' : 'text-zinc-200'}`}>
                  {pull.title}
                </p>
                <div className='mt-1 flex items-center gap-1.5 text-xs text-zinc-500'>
                  <Avatar src={pull.author.avatar} login={pull.author.login} size='sm' />
                  <span className='truncate'>
                    {pull.draft && 'Draft · '}#{pull.number} · {pull.author.login} · {timeAgo(pull.updatedAt)}
                  </span>
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
