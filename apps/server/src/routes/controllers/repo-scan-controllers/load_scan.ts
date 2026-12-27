import { loadAiReview, repoScanKey, type AiReviewView } from '../../../services/ai_review/ai_review_store';
import { fetchBranch, fetchRepo, GithubError } from '../../../services/github';

async function isStale(accessToken: string, owner: string, repo: string, scan: AiReviewView): Promise<boolean> {
  if (scan.branch === null) return false;
  try {
    const branch = await fetchBranch(accessToken, owner, repo, scan.branch);
    return branch.commit.sha !== scan.headSha;
  } catch (error) {
    // The branch was deleted since the scan
    if (error instanceof GithubError && error.status === 404) return true;
    throw error;
  }
}

// The latest scan of a repo, and whether its branch got new commits since.
// Asks GitHub first, which also checks this user can see the repo.
export async function loadScan(
  accessToken: string,
  owner: string,
  repo: string
): Promise<AiReviewView & { stale: boolean }> {
  await fetchRepo(accessToken, owner, repo);
  const scan = await loadAiReview(repoScanKey(owner, repo));
  return { ...scan, stale: await isStale(accessToken, owner, repo, scan) };
}
