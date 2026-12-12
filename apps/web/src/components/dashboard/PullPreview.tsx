import Avatar from '@/src/components/dashboard/Avatar';
import { diffFiles } from '@/src/lib/diff_files';
import { timeAgo } from '@/src/lib/time_ago';
import type { PullDetail } from '@/src/types/api';

type PullPreviewProps = {
  repoFullName: string | null;
  pull: PullDetail | null;
  loading: boolean;
  error: Error | null;
};

function PreviewMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className='flex h-full items-center justify-center p-8'>
      <div className='max-w-sm text-center'>
        <p className='text-sm font-medium text-zinc-300'>{title}</p>
        <p className='mt-1 text-sm text-zinc-500'>{body}</p>
      </div>
    </div>
  );
}

function PreviewSkeleton() {
  return (
    <div className='flex flex-col gap-4 p-6'>
      <div className='h-6 w-2/3 animate-pulse rounded bg-white/[0.05]' />
      <div className='h-4 w-1/3 animate-pulse rounded bg-white/[0.04]' />
      <div className='mt-4 h-28 animate-pulse rounded-xl bg-white/[0.03]' />
      <div className='h-40 animate-pulse rounded-xl bg-white/[0.03]' />
    </div>
  );
}

export default function PullPreview({ repoFullName, pull, loading, error }: PullPreviewProps) {
  if (loading) return <PreviewSkeleton />;

  if (error) {
    return <PreviewMessage title='Couldn’t load this pull request' body={error.message} />;
  }

  if (!pull) {
    return (
      <PreviewMessage
        title='Pick a pull request'
        body='Its details and review steps show up here.'
      />
    );
  }

  const files = diffFiles(pull.diff);
  const githubUrl = `https://github.com/${repoFullName}/pull/${pull.number}`;

  return (
    <div className='flex flex-col gap-6 p-6'>
      {/* Header */}
      <div>
        <div className='flex items-center gap-2'>
          <span className='rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-400 capitalize'>
            {pull.state}
          </span>
          <span className='text-sm text-zinc-500'>#{pull.number}</span>
        </div>
        <h1 className='mt-2 text-xl font-semibold tracking-tight text-white text-balance'>{pull.title}</h1>
        <div className='mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-500'>
          <Avatar src={pull.author.avatar} login={pull.author.login} size='sm' />
          <span className='text-zinc-300'>{pull.author.login}</span>
          <span>wants to merge</span>
          <code className='rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-xs text-zinc-300'>{pull.headBranch}</code>
          <span>into</span>
          <code className='rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-xs text-zinc-300'>{pull.baseBranch}</code>
          <span>· updated {timeAgo(pull.updatedAt)}</span>
        </div>
        <p className='mt-3 text-sm text-zinc-400 tabular-nums'>
          {pull.changedFiles} {pull.changedFiles === 1 ? 'file' : 'files'} ·{' '}
          <span className='text-emerald-400'>+{pull.additions}</span>{' '}
          <span className='text-rose-400'>−{pull.deletions}</span>
        </p>
      </div>

      {/* Review steps — filled in once AI step grouping exists */}
      <section className='rounded-xl border border-white/[0.08] bg-zinc-900/40'>
        <div className='flex items-center justify-between border-b border-white/[0.06] px-4 py-3'>
          <h2 className='text-sm font-medium text-zinc-200'>Review steps</h2>
          <span className='rounded-md bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300'>Coming soon</span>
        </div>
        <p className='px-4 py-4 text-sm text-zinc-500'>
          Trail will split this pull request into small, ordered steps you can review one at a time.
          Until then, here are the files it changes.
        </p>
      </section>

      {/* Changed files */}
      <section className='rounded-xl border border-white/[0.08] bg-zinc-900/40'>
        <h2 className='border-b border-white/[0.06] px-4 py-3 text-sm font-medium text-zinc-200'>
          Files changed
        </h2>
        {files.length === 0 ? (
          <p className='px-4 py-4 text-sm text-zinc-500'>This pull request has no file changes.</p>
        ) : (
          <ul className='divide-y divide-white/[0.04]'>
            {files.map((file) => (
              <li key={file.path} className='flex items-center justify-between gap-4 px-4 py-2'>
                <span className='truncate font-mono text-xs text-zinc-300'>{file.path}</span>
                <span className='shrink-0 font-mono text-xs tabular-nums'>
                  <span className='text-emerald-400'>+{file.additions}</span>{' '}
                  <span className='text-rose-400'>−{file.deletions}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div>
        <a
          href={githubUrl}
          target='_blank'
          rel='noreferrer'
          className='inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-zinc-950 transition-colors hover:bg-zinc-200 active:scale-[0.98]'
        >
          View on GitHub
        </a>
      </div>
    </div>
  );
}
