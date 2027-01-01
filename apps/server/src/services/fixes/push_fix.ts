import { applyHunks, parsePatches, type FilePatch } from '@repo/diff';
import type { GithubPull, GithubTreeEntry } from '../../types/github';
import {
  createBranch,
  createCommit,
  createPull,
  deleteBranch,
  fetchBlob,
  fetchBranch,
  fetchTree,
  fetchTreeSha,
  GithubError,
  moveBranch,
  postReply,
  type TreeChange,
} from '../github';
import type { PullKey } from '../steps/review_store';
import { pushOnce, type FixKey, type ReadyFix } from './fix_store';

// A fix that can't go to GitHub, with a message for the user
export class PushError extends Error {}

// Where a fix goes: a commit on the branch, or a new pull request into it
export type PushTarget = { how: 'commit' | 'pull'; branch: string };

export type PushResult = {
  sha: string;
  // The pull request opened for it, if one was
  pr: number | null;
  // The fix is on GitHub, but something after that didn't work
  warning: string | null;
};

// Shared branches that never get a commit directly, even when a PR comes from one (like dev → main)
const SHARED_BRANCHES = new Set(['main', 'master', 'dev', 'develop']);

const OUTDATED_MESSAGE =
  'The code this fix changes is different on GitHub now, so nothing was pushed. Run Fix with AI again to get a fix for the latest code.';

// More files than this isn't a small fix, and would be a lot of calls to GitHub
const MAX_FILES = 50;

// Where a fix for this PR goes. null when Trail can't push to it: it's closed, or comes from a fork.
export async function pullPushTarget(accessToken: string, key: PullKey, pull: GithubPull): Promise<PushTarget | null> {
  if (pull.state !== 'open' || pull.head.repo?.id !== pull.base.repo.id) return null;

  const branch = pull.head.ref;
  if (SHARED_BRANCHES.has(branch) || branch === pull.base.repo.default_branch) return { how: 'pull', branch };
  const { protected: isProtected } = await fetchBranch(accessToken, key.owner, key.repo, branch);
  return { how: isProtected ? 'pull' : 'commit', branch };
}

// A scan's fix always gets its own pull request into the branch that was scanned
export function scanPushTarget(branch: string | null): PushTarget | null {
  return branch === null ? null : { how: 'pull', branch };
}

type PushRequest = {
  key: FixKey;
  accessToken: string;
  target: PushTarget;
  // What the AI found; null for a comment, or if the finding is gone
  findingTitle: string | null;
  // The comment to answer once the fix is on GitHub
  commentId: number | null;
};

// Sends a fix to GitHub as the user who clicked. Returns null if there's nothing to push (see pushOnce).
export async function pushFix(request: PushRequest): Promise<PushResult | null> {
  return pushOnce(request.key, (fix) => push(fix, request));
}

async function push(fix: ReadyFix, { key, accessToken, target, findingTitle, commentId }: PushRequest): Promise<PushResult> {
  const { owner, repo } = key;
  const patches = parsePatches(fix.diff);
  const notAllowed = notAllowedMessage(patches);

  const headSha = await latestCommit(accessToken, key, target.branch);
  const baseTreeSha = await fetchTreeSha(accessToken, owner, repo, headSha);
  const changes = await buildChanges(accessToken, key, patches, fix.headSha, headSha, baseTreeSha);

  const title = fixTitle(findingTitle, patches);
  const sha = await createCommit(accessToken, owner, repo, {
    parentSha: headSha,
    baseTreeSha,
    message: fix.summary ? `${title}\n\n${fix.summary}` : title,
    changes,
    notAllowed,
  });

  let pr: number | null = null;
  if (target.how === 'commit') {
    try {
      await moveBranch(accessToken, owner, repo, target.branch, sha, notAllowed);
    } catch (error) {
      // Someone pushed in the last second
      if (error instanceof GithubError && error.status === 422 && /fast.forward/i.test(error.message)) {
        throw new PushError(`${target.branch} just got a new commit, so nothing was pushed. Try again.`);
      }
      throw error;
    }
  } else {
    const branch = `fix/trail-${fix.id}-${sha.slice(0, 6)}`;
    await createBranch(accessToken, owner, repo, branch, sha, notAllowed);
    try {
      const body = [fix.summary, `Made with Fix with AI in Trail (${fix.aiModel}). Please check it before merging.`];
      const pull = await createPull(accessToken, owner, repo, {
        title,
        body: body.filter(Boolean).join('\n\n'),
        head: branch,
        base: target.branch,
        notAllowed,
      });
      pr = pull.number;
    } catch (error) {
      // Don't leave a branch behind that nobody asked for
      await deleteBranch(accessToken, owner, repo, branch).catch((failure) =>
        console.error(`Couldn't delete the branch ${branch}:`, failure)
      );
      throw error;
    }
  }

  return { sha, pr, warning: await answerComment(accessToken, key, commentId, pr === null ? `Fixed in ${sha}` : `Fix opened in #${pr}`) };
}

function notAllowedMessage(patches: FilePatch[]): string {
  const message =
    'GitHub didn’t let Trail push this. The Trail GitHub App needs “Contents” and “Pull requests” set to “Read and write”, and you need write access to this repo.';
  const changesWorkflow = patches.some(({ oldPath, newPath }) =>
    [oldPath, newPath].some((path) => path?.startsWith('.github/workflows/'))
  );
  return changesWorkflow ? `${message} This fix changes a GitHub Actions file, which also needs “Workflows”.` : message;
}

async function latestCommit(accessToken: string, { owner, repo }: PullKey, branch: string): Promise<string> {
  try {
    return (await fetchBranch(accessToken, owner, repo, branch)).commit.sha;
  } catch (error) {
    if (error instanceof GithubError && error.status === 404) throw new PushError(`The branch ${branch} is no longer on GitHub.`);
    throw error;
  }
}

async function listFiles(accessToken: string, { owner, repo }: PullKey, sha: string): Promise<Map<string, GithubTreeEntry>> {
  const tree = await fetchTree(accessToken, owner, repo, sha);
  if (!tree) throw new PushError('This repo has too many files for Trail to push to it.');
  return new Map(tree.map((entry) => [entry.path, entry]));
}

// Turns the fix into the files of a new commit. Throws if a file it touches is different now
// from what the AI worked on, so newer code is never overwritten.
async function buildChanges(
  accessToken: string,
  key: PullKey,
  patches: FilePatch[],
  fixedSha: string,
  headSha: string,
  headTreeSha: string
): Promise<TreeChange[]> {
  if (patches.length === 0) throw new PushError('This fix has no changes to push.');
  if (patches.length > MAX_FILES) throw new PushError(`This fix changes more than ${MAX_FILES} files, which is too many to push.`);

  const now = await listFiles(accessToken, key, headTreeSha);
  const before = fixedSha === headSha ? now : await listFiles(accessToken, key, fixedSha);

  const changes = await Promise.all(
    patches.map(async (patch): Promise<TreeChange[]> => {
      const { oldPath, newPath, hunks } = patch;
      if (patch.binary) throw new PushError(`Trail can’t push this fix: ${newPath ?? oldPath} isn’t a text file.`);
      if (newPath !== null && newPath !== oldPath && now.has(newPath)) throw new PushError(OUTDATED_MESSAGE);

      const file = oldPath === null ? null : now.get(oldPath);
      if (file === undefined || (file && file.sha !== before.get(oldPath!)?.sha)) throw new PushError(OUTDATED_MESSAGE);

      const mode = patch.mode ?? file?.mode ?? '100644';
      if (![mode, file?.mode ?? mode].every((value) => value === '100644' || value === '100755')) {
        throw new PushError(`Trail can’t push this fix: ${newPath ?? oldPath} is a link, not a normal file.`);
      }

      const removed: TreeChange[] = file && oldPath !== newPath ? [{ path: file.path, mode: file.mode, sha: null }] : [];
      if (newPath === null) return removed;
      // Only renamed, or only made executable
      if (file && hunks.length === 0) return [...removed, { path: newPath, mode, sha: file.sha }];

      const text = file ? decode(await fetchBlob(accessToken, key.owner, key.repo, file.sha), file.path) : '';
      const content = applyHunks(text, hunks);
      if (content === null) throw new PushError(OUTDATED_MESSAGE);
      return [...removed, { path: newPath, mode, content }];
    })
  );
  return changes.flat();
}

function decode(bytes: Uint8Array, path: string): string {
  try {
    // Strict, and keeps a byte order mark: the file has to come out exactly as it went in
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new PushError(`Trail can’t push this fix: ${path} isn’t saved as UTF-8 text.`);
  }
}

// The commit's first line, and the pull request's title
function fixTitle(findingTitle: string | null, patches: FilePatch[]): string {
  const path = patches[0]?.newPath ?? patches[0]?.oldPath ?? '';
  const title = `fix: ${findingTitle?.replace(/\s+/g, ' ').trim() || `review comment on ${path.split('/').pop()}`}`;
  return title.length > 72 ? `${title.slice(0, 71)}…` : title;
}

// Tells the comment's thread where the fix is. The push already worked, so a failure here is only a warning.
async function answerComment(accessToken: string, key: PullKey, commentId: number | null, body: string): Promise<string | null> {
  if (commentId === null) return null;
  try {
    await postReply(accessToken, key.owner, key.repo, key.number, commentId, body);
    return null;
  } catch (error) {
    console.error(`Couldn't answer comment ${commentId}:`, error);
    return 'The fix is on GitHub, but Trail couldn’t reply to the comment.';
  }
}
