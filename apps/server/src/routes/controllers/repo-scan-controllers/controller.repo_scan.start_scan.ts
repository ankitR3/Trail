import { Request, Response } from 'express';
import { agentModelName } from '../../../services/agent/agent_model';
import { isSandboxConfigured } from '../../../services/agent/sandbox';
import { loadAiReview, repoScanKey, startAiReview } from '../../../services/ai_review/ai_review_store';
import { runScan } from '../../../services/ai_review/run_scan';
import { fetchBranch } from '../../../services/github';
import { sendError } from '../send_error';
import { readRepoParams } from './read_repo_params';

// Start looking for bugs in one branch of a repo. Answers right away; the web app then polls GET …/scan.
const startScan = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  const branchName: unknown = req.body?.branch;
  if (typeof branchName !== 'string' || !branchName) {
    res.status(400).json({ error: 'Pick a branch to scan' });
    return;
  }

  const aiModel = agentModelName();
  if (!aiModel || !isSandboxConfigured()) {
    res.status(503).json({ error: 'Repo scan isn’t set up: add ANTHROPIC_API_KEY, CLAUDE_MODEL and the MODAL_TOKEN_ lines to .env' });
    return;
  }

  try {
    const { login, accessToken } = req.user!;
    const branch = await fetchBranch(accessToken, owner, repo, branchName);
    const key = repoScanKey(owner, repo);
    const started = await startAiReview({
      key,
      headSha: branch.commit.sha,
      branch: branch.name,
      aiModel,
      user: { login, accessToken },
      run: (tarball, signal, onProgress) => runScan(`${owner}/${repo}`, tarball, signal, onProgress),
    });
    res.status(started ? 202 : 200).json({ ...(await loadAiReview(key)), stale: false });
  } catch (error) {
    sendError(res, error);
  }
};

export default startScan;
