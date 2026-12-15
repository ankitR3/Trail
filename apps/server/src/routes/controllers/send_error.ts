import { Response } from 'express';
import { GithubError } from '../../services/github';

// Turns a failure into a JSON error the web app can show
export function sendError(res: Response, error: unknown) {
  if (error instanceof GithubError) {
    // GitHub no longer accepts this login, so end the Trail login too: the user has to log in again
    if (error.status === 401) res.clearCookie('token');
    res.status(error.status === 401 ? 401 : error.status === 404 ? 404 : 502).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong on the server' });
}
