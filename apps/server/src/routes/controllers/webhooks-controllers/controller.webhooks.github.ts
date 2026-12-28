import { Request, Response } from 'express';
import { isGithubAppConfigured } from '../../../services/github_app';
import { usesLocalModel } from '../../../services/steps/steps_model';
import { enqueueGeneration } from '../../../services/webhooks/generation_queue';
import { isValidSignature } from '../../../services/webhooks/verify_signature';

// PR actions that change what there is to review
const REVIEW_ACTIONS = new Set(['opened', 'reopened', 'synchronize']);

// GitHub sometimes sends the same delivery twice (and "Redeliver" resends it on purpose).
// Remember the last few delivery IDs so one push isn't handled twice.
const MAX_REMEMBERED_DELIVERIES = 500;
const seenDeliveries = new Set<string>();

function rememberDelivery(id: string): boolean {
  if (seenDeliveries.has(id)) return false;
  seenDeliveries.add(id);
  if (seenDeliveries.size > MAX_REMEMBERED_DELIVERIES) {
    // A Set iterates oldest first
    const oldest = seenDeliveries.values().next().value;
    if (oldest !== undefined) seenDeliveries.delete(oldest);
  }
  return true;
}

type PullRequestEvent = {
  action: string;
  number: number;
  repository: { name: string; owner: { login: string } };
  installation: { id: number };
};

// Checks the fields Trail uses instead of trusting the payload's shape
function readPullRequestEvent(payload: unknown): PullRequestEvent | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const event = payload as Record<string, unknown>;
  const repository = event.repository as { name?: unknown; owner?: { login?: unknown } } | undefined;
  const installation = event.installation as { id?: unknown } | undefined;

  if (
    typeof event.action !== 'string' ||
    typeof event.number !== 'number' ||
    typeof repository?.name !== 'string' ||
    typeof repository.owner?.login !== 'string' ||
    typeof installation?.id !== 'number'
  ) {
    return null;
  }

  return {
    action: event.action,
    number: event.number,
    repository: { name: repository.name, owner: { login: repository.owner.login } },
    installation: { id: installation.id },
  };
}

// GitHub calls this when something happens on a repo the Trail App is installed on.
// It must answer within 10 seconds, so the slow work (the AI) is queued and the answer is sent at once.
const githubWebhook = (req: Request, res: Response) => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret || !isGithubAppConfigured()) {
    res.status(503).json({ error: 'Webhooks aren’t set up: add GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY and GITHUB_WEBHOOK_SECRET to .env' });
    return;
  }

  // express.raw gives the exact bytes GitHub signed; parsed-and-reserialized JSON wouldn't match
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!isValidSignature(rawBody, req.get('X-Hub-Signature-256'), secret)) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  const event = req.get('X-GitHub-Event');
  const deliveryId = req.get('X-GitHub-Delivery');

  if (event === 'ping') {
    res.json({ ok: true, message: 'Trail is listening' });
    return;
  }

  if (deliveryId && !rememberDelivery(deliveryId)) {
    res.json({ ignored: 'Already handled this delivery' });
    return;
  }

  if (event !== 'pull_request') {
    res.json({ ignored: `Trail doesn’t use "${event}" events` });
    return;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ error: 'Body isn’t JSON' });
    return;
  }

  const pullEvent = readPullRequestEvent(payload);
  if (!pullEvent) {
    res.status(400).json({ error: 'Not a pull_request event Trail understands' });
    return;
  }

  if (!REVIEW_ACTIONS.has(pullEvent.action)) {
    res.json({ ignored: `Nothing to do for "${pullEvent.action}"` });
    return;
  }

  // Every run on a cloud model costs money, so only a click in Trail starts one. A local model is free.
  if (!usesLocalModel()) {
    res.json({ ignored: 'Review steps are made when someone asks for them in Trail' });
    return;
  }

  enqueueGeneration({
    key: { owner: pullEvent.repository.owner.login, repo: pullEvent.repository.name, number: pullEvent.number },
    installationId: pullEvent.installation.id,
  });

  // 202 = accepted, the steps are made in the background
  res.status(202).json({ queued: true });
};

export default githubWebhook;
