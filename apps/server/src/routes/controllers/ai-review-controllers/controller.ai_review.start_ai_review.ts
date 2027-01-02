import { Request, Response } from 'express';
import { agentModelName } from '../../../services/agent/agent_model';
import { isSandboxConfigured } from '../../../services/agent/sandbox';
import { loadAiReview, startAiReview as startReview } from '../../../services/ai_review/ai_review_store';
import { runReview } from '../../../services/ai_review/run_review';
import { fetchPull, fetchPullDiff } from '../../../services/github';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// Start reviewing a PR with the AI. Answers right away; the web app then polls GET …/ai-review.
const startAiReview = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  const aiModel = agentModelName();
  if (!aiModel || !isSandboxConfigured()) {
    res.status(503).json({ error: 'Review with AI isn’t set up: add ANTHROPIC_API_KEY, CLAUDE_MODEL and the MODAL_TOKEN_ lines to .env' });
    return;
  }

  try {
    const { login, accessToken } = req.user!;
    const pull = await fetchPull(accessToken, key.owner, key.repo, key.number);
    if (pull.state !== 'open') {
      res.status(409).json({ error: 'This pull request is closed' });
      return;
    }

    const diff = await fetchPullDiff(accessToken, key.owner, key.repo, key.number);
    const started = await startReview({
      key,
      headSha: pull.head.sha,
      branch: null,
      aiModel,
      user: { login, accessToken },
      run: (tarball, signal, onProgress) =>
        runReview({ prTitle: pull.title, prDescription: pull.body, diff }, tarball, signal, onProgress),
    });
    res.status(started ? 202 : 200).json({ ...(await loadAiReview(key)), stale: false });
  } catch (error) {
    sendError(res, error);
  }
};

export default startAiReview;
