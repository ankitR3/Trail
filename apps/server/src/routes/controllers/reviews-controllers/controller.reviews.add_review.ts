import { Request, Response } from 'express';
import { fetchPull, postReview, type NewReview, type ReviewEvent } from '../../../services/github';
import { sendError } from '../send_error';
import { readPullParams } from '../steps-controllers/read_pull_params';

// GitHub's limit for one comment or review summary
const MAX_BODY_LENGTH = 65536;
// More draft comments than this in one review is almost certainly a mistake
const MAX_COMMENTS = 100;

const EVENTS: ReviewEvent[] = ['APPROVE', 'REQUEST_CHANGES', 'COMMENT'];

type AddReviewBody = Omit<NewReview, 'commitId'> & { headSha: string };

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function readComment(raw: unknown): NewReview['comments'][number] | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { path, line, side, body } = raw as Record<string, unknown>;
  const text = typeof body === 'string' ? body.trim() : '';
  if (!text || text.length > MAX_BODY_LENGTH) return null;
  if (typeof path !== 'string' || !path || !isPositiveInteger(line)) return null;
  if (side !== 'LEFT' && side !== 'RIGHT') return null;
  return { path, line, side, body: text };
}

// Checks the JSON the web app sent; a message saying what's wrong, or the review
function readBody(raw: unknown): AddReviewBody | string {
  if (typeof raw !== 'object' || raw === null) return 'Missing review';
  const input = raw as Record<string, unknown>;

  const event = EVENTS.find((name) => name === input.event);
  if (!event) return 'Pick Approve, Request changes or Comment';

  if (typeof input.headSha !== 'string' || !/^[0-9a-f]{7,64}$/i.test(input.headSha)) {
    return 'Missing the commit you reviewed';
  }

  const body = typeof input.body === 'string' ? input.body.trim() : '';
  if (body.length > MAX_BODY_LENGTH) return 'The summary is too long';

  const rawComments = input.comments ?? [];
  if (!Array.isArray(rawComments) || rawComments.length > MAX_COMMENTS) {
    return `A review can hold at most ${MAX_COMMENTS} comments`;
  }
  const comments = rawComments.map(readComment);
  if (comments.some((comment) => comment === null)) return 'A draft comment is missing its text or line';

  // GitHub refuses these, so say why before asking it
  if (event === 'REQUEST_CHANGES' && !body) return 'Add a summary so the author knows what to fix';
  if (event === 'COMMENT' && !body && comments.length === 0) return 'Write a summary or add a comment first';

  return { event, body, headSha: input.headSha, comments: comments as NewReview['comments'] };
}

// Finish a review: send the verdict, the summary and the draft line comments to GitHub in one go
const addReview = async (req: Request, res: Response) => {
  const key = readPullParams(req);
  if (!key) {
    res.status(400).json({ error: 'Invalid pull request number' });
    return;
  }

  const input = readBody(req.body);
  if (typeof input === 'string') {
    res.status(400).json({ error: input });
    return;
  }

  try {
    const { accessToken, login } = req.user!;
    const pull = await fetchPull(accessToken, key.owner, key.repo, key.number);

    if (pull.state !== 'open') {
      res.status(422).json({ error: 'This pull request is closed, so it can’t be reviewed' });
      return;
    }
    if (input.event === 'APPROVE' && pull.user.login.toLowerCase() === login.toLowerCase()) {
      res.status(422).json({ error: 'You can’t approve your own pull request' });
      return;
    }
    // The drafts point at line numbers in the diff the reviewer read; after a new push they may point at other code
    if (pull.head.sha !== input.headSha) {
      res.status(409).json({
        error: 'New commits were pushed since you opened this pull request. Reload to see them; your drafts are kept.',
      });
      return;
    }

    const review = await postReview(accessToken, key.owner, key.repo, key.number, {
      commitId: input.headSha,
      event: input.event,
      body: input.body,
      comments: input.comments,
    });

    res.status(201).json({
      id: review.id,
      state: review.state,
      url: review.html_url,
      submittedAt: review.submitted_at,
    });
  } catch (error) {
    sendError(res, error);
  }
};

export default addReview;
