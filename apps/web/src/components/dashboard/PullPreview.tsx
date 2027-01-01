'use client';

import { useState } from 'react';
import { api_routes } from '@/src/backend/api/api_routes';
import Avatar from '@/src/components/dashboard/Avatar';
import AiReview from '@/src/components/ai-review/AiReview';
import PullComments from '@/src/components/comments/PullComments';
import PullFixes from '@/src/components/fixes/PullFixes';
import FinishReview from '@/src/components/review/FinishReview';
import ChangedFiles from '@/src/components/diff/ChangedFiles';
import Refresh from '@/src/components/refresh/Refresh';
import { useWritingCount, WritingProvider } from '@/src/components/refresh/Writing';
import ReviewSteps from '@/src/components/steps/ReviewSteps';
import { timeAgo } from '@/src/lib/time_ago';
import type { PullDetail } from '@/src/types/api';

type PullPreviewProps = {
  repoFullName: string | null;
  pull: PullDetail | null;
  loading: boolean;
  error: Error | null;
  // The logged-in user's GitHub login (they can't approve their own PR)
  viewerLogin: string | null;
  // Checks GitHub again for the list and this PR
  refresh: () => void;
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

export default function PullPreview({ repoFullName, pull, loading, error, viewerLogin, refresh }: PullPreviewProps) {
  if (loading) return <PreviewSkeleton />;

  // After a failed refresh, the PR from before is still worth showing
  if (error && !pull) {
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

  // key resets everything when you switch to another PR
  return (
    <PullView
      key={`${repoFullName}#${pull.number}`}
      repoFullName={repoFullName}
      latest={pull}
      viewerLogin={viewerLogin}
      refresh={refresh}
    />
  );
}

type PullViewProps = {
  repoFullName: string | null;
  // The PR as it was at the last check; a new object after every check
  latest: PullDetail;
  viewerLogin: string | null;
  refresh: () => void;
};

function PullView({ repoFullName, latest, viewerLogin, refresh }: PullViewProps) {
  const { writing, startWriting } = useWritingCount();
  // The version on screen. New code waits while you're writing, because comments and drafts belong to line numbers.
  const [pull, setPull] = useState(latest);
  const newCode = latest.diff !== pull.diff;
  if (latest !== pull && (!newCode || !writing)) setPull(latest);

  const githubUrl = `https://github.com/${repoFullName}/pull/${pull.number}`;
  const [owner, repo] = repoFullName?.split('/') ?? [];
  const isAuthor = viewerLogin !== null && viewerLogin.toLowerCase() === pull.author.login.toLowerCase();

  return (
    <div className='flex flex-col gap-6 p-6'>
      {/* Header */}
      <div>
        <div className='flex items-center gap-2'>
          <span
            className={`rounded-md px-2 py-0.5 text-xs font-medium capitalize ${
              latest.state === 'open' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.08] text-zinc-400'
            }`}
          >
            {latest.state}
          </span>
          <span className='text-sm text-zinc-500'>#{pull.number}</span>
        </div>
        <h1 className='mt-2 text-xl font-semibold tracking-tight text-white text-balance'>{latest.title}</h1>
        <div className='mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-500'>
          <Avatar src={pull.author.avatar} login={pull.author.login} size='sm' />
          <span className='text-zinc-300'>{pull.author.login}</span>
          <span>wants to merge</span>
          <code className='rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-xs text-zinc-300'>{pull.headBranch}</code>
          <span>into</span>
          <code className='rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-xs text-zinc-300'>{pull.baseBranch}</code>
          <span>· updated {timeAgo(latest.updatedAt)}</span>
        </div>
        <p className='mt-3 text-sm text-zinc-400 tabular-nums'>
          {pull.changedFiles} {pull.changedFiles === 1 ? 'file' : 'files'} ·{' '}
          <span className='text-emerald-400'>+{pull.additions}</span>{' '}
          <span className='text-rose-400'>−{pull.deletions}</span>
        </p>
      </div>

      {newCode && writing && (
        <div className='flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-4 py-2'>
          <p className='text-sm text-amber-300'>
            This pull request has new code. It’s waiting because you have unsent comments, and their lines may move.
          </p>
          <button
            onClick={() => setPull(latest)}
            className='rounded-md bg-white px-3 py-1.5 text-sm font-medium text-zinc-950 transition-[background-color,transform] hover:bg-zinc-200 active:scale-[0.97]'
          >
            Show new code
          </button>
        </div>
      )}

      {/* Comments, steps and AI results load again together with the code, so they always match it */}
      <Refresh refreshKey={pull} refresh={refresh}>
        <WritingProvider startWriting={startWriting}>
          {owner && repo ? (
            // Line comments from GitHub, shared by both diffs below; hover a line and click + to add one
            <PullComments
              key={`${repoFullName}#${pull.number}`}
              owner={owner}
              repo={repo}
              number={pull.number}
              headSha={pull.headSha}
            >
              {/* AI fixes for the comments and AI findings. Closed PRs can't get new ones. */}
              <PullFixes
                url={api_routes.repos.fixes(owner, repo, pull.number)}
                owner={owner}
                repo={repo}
                canStart={latest.state === 'open'}
              >
                {/* Finish review — the verdict and the draft comments go to GitHub together. Closed PRs can't be reviewed,
                    but text you're still writing isn't thrown away when one closes. */}
                {(latest.state === 'open' || writing) && <FinishReview isAuthor={isAuthor} />}

                {/* Review with AI — looks for problems in the changes. Nothing goes to GitHub by itself. */}
                <AiReview owner={owner} repo={repo} number={pull.number} canStart={latest.state === 'open'} />

                {/* Review steps — the AI splits the PR into small ordered steps.
                    key resets its state when you switch to another PR. */}
                <ReviewSteps key={`${repoFullName}#${pull.number}`} owner={owner} repo={repo} number={pull.number} diff={pull.diff} />

                {/* Changed files — click a file to see its code changes.
                    key resets which files are open when you switch to another PR. */}
                <ChangedFiles key={pull.number} diff={pull.diff} />
              </PullFixes>
            </PullComments>
          ) : (
            <ChangedFiles key={pull.number} diff={pull.diff} />
          )}
        </WritingProvider>
      </Refresh>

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
