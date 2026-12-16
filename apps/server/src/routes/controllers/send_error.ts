import { Response } from 'express';
import { GithubError } from '../../services/github';

// Turns a failure into a JSON error the web app can show
export function sendError(res: Response, error: unknown) {
  if (error instanceof GithubError) {
    // GitHub no longer accepts this login, so end the Trail login too: the user has to log in again
    if (error.status === 401) res.clearCookie('token');
    // GitHub's 4xx answers (no access, refused write, bad line) are passed on; anything else means GitHub itself failed
    const status = error.status >= 400 && error.status < 500 ? error.status : 502;
    res.status(status).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong on the server' });
}
