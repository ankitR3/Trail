import { Request, Response } from 'express';
import { agentModelName } from '../../../services/agent/agent_model';
import { isSandboxConfigured } from '../../../services/agent/sandbox';
import { loadAiReview, repoScanKey } from '../../../services/ai_review/ai_review_store';
import { findingRequest, findingTarget, startFix } from '../../../services/fixes/fix_store';
import { fetchRepo } from '../../../services/github';
import { sendError } from '../send_error';
import { readRepoParams } from './read_repo_params';

// Start fixing one finding of a repo scan. The fix is made on the commit that was scanned.
const startScanFix = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  const findingId: unknown = req.body?.findingId;
  if (typeof findingId !== 'string' || !findingId) {
    res.status(400).json({ error: 'Invalid finding' });
    return;
  }

  const aiModel = agentModelName();
  if (!aiModel || !isSandboxConfigured()) {
    res.status(503).json({ error: 'Fix with AI isn’t set up: add ANTHROPIC_API_KEY, CLAUDE_MODEL and the MODAL_TOKEN_ lines to .env' });
    return;
  }

  try {
    const { id, login, accessToken } = req.user!;
    // Asking GitHub first also checks this user can see the repo
    await fetchRepo(accessToken, owner, repo);
    const key = repoScanKey(owner, repo);
    const scan = await loadAiReview(key);
    const finding = scan.findings.find((item) => item.id === findingId);
    if (!finding || !scan.headSha) {
      res.status(404).json({ error: 'This finding no longer exists' });
      return;
    }

    const started = await startFix({
      key: { ...key, target: findingTarget(finding.id) },
      headSha: scan.headSha,
      aiModel,
      user: { id, login },
      request: findingRequest(finding, null),
    });
    res.status(started ? 202 : 200).json({ started });
  } catch (error) {
    sendError(res, error);
  }
};

export default startScanFix;
