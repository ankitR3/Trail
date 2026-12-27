import { randomBytes } from 'node:crypto';
import { Request, Response } from 'express';

// A random value that ties a login to the browser that started it. It goes to GitHub in the URL and
// stays here in a cookie, and both must match when GitHub sends the user back. Without it, someone
// could send a victim a callback link that logs them in to the attacker's account.

const COOKIE = 'login_state';
const cookieOptions = { httpOnly: true, secure: false, sameSite: 'lax', path: '/auth' } as const;
const MAX_AGE_MS = 10 * 60 * 1000;

export function createLoginState(res: Response): string {
  const state = randomBytes(32).toString('hex');
  res.cookie(COOKIE, state, { ...cookieOptions, maxAge: MAX_AGE_MS });
  return state;
}

// Whether this callback belongs to a login this browser started. A state works only once.
export function checkLoginState(req: Request, res: Response): boolean {
  const expected: unknown = req.cookies[COOKIE];
  res.clearCookie(COOKIE, cookieOptions);
  return typeof expected === 'string' && expected !== '' && req.query.state === expected;
}
