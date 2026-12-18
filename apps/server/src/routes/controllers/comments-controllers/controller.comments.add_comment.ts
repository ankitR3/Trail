import { Request, Response } from 'express';
import { fetchPull, postLineComment, postReply } from '../../../services/github';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';
import { toComment } from './to_comment';

// GitHub's limit for one comment
const MAX_BODY_LENGTH = 65536;

type AddCommentBody =
  | { kind: 'reply'; inReplyTo: number; body: string }
  | { kind: 'line'; path: string; line: number; side: 'LEFT' | 'RIGHT'; body: string };

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

// Checks the JSON the web app sent; null if anything is missing or wrong
function readBody(raw: unknown): AddCommentBody | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const input = raw as Record<string, unknown>;

  const body = typeof input.body === 'string' ? input.body.trim() : '';
  if (!body || body.length > MAX_BODY_LENGTH) return null;

  if (input.inReplyTo !== undefined) {
    return isPositiveInteger(input.inReplyTo) ? { kind: 'reply', inReplyTo: input.inReplyTo, body } : null;
  }

  const { path, line, side } = input;
  if (typeof path !== 'string' || !path || !isPositiveInteger(line)) return null;
  if (side !== 'LEFT' && side !== 'RIGHT') return null;
  return { kind: 'line', path, line, side, body };
}

// Post a comment on a line of the PR, or a reply to a thread — it goes straight to GitHub
const addComment = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  const input = readBody(req.body);
  if (!input) {
    res.status(400).json({ error: 'A comment needs some text, and a line or a thread to go on' });
    return;
  }

  try {
    const { accessToken } = req.user!;

    if (input.kind === 'reply') {
      const reply = await postReply(accessToken, key.owner, key.repo, key.number, input.inReplyTo, input.body);
      res.status(201).json(toComment(reply));
      return;
    }

    // Pin the comment to the PR's latest commit, so it lands on the code the reviewer is looking at
    const pull = await fetchPull(accessToken, key.owner, key.repo, key.number);
    const comment = await postLineComment(accessToken, key.owner, key.repo, key.number, {
      commitId: pull.head.sha,
      path: input.path,
      line: input.line,
      side: input.side,
      body: input.body,
    });
    res.status(201).json(toComment(comment));
  } catch (error) {
    sendError(res, error);
  }
};

export default addComment;
