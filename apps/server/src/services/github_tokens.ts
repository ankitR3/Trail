import type { GithubTokenResponse } from '../types/github';
import { db } from '../db';
import { GithubError, LOGIN_EXPIRED_MESSAGE } from './github';
import { decryptToken, encryptToken } from './token_crypto';

// Renew a little early, so a token can't expire in the middle of a request
const RENEW_BEFORE_MS = 5 * 60 * 1000;

type SavedTokens = { accessToken: string; tokenExpiresAt: Date };

// Renewals running right now, by user id. A refresh token works only once, and the dashboard
// sends several requests together, so they must all share one renewal.
const renewals = new Map<number, Promise<string>>();

// The columns to save after a login or a renewal, with both tokens encrypted
export function tokenColumns(accessToken: string, refreshToken: string | undefined, expiresInSeconds: number) {
  return {
    accessToken: encryptToken(accessToken),
    refreshToken: refreshToken ? encryptToken(refreshToken) : null,
    tokenExpiresAt: new Date(Date.now() + expiresInSeconds * 1000),
  };
}

// The user's GitHub access token, ready to use. Gets a new one from GitHub if it's about to expire.
// Throws GithubError 401 if only logging in again can help.
export async function getAccessToken(user: { id: number } & SavedTokens): Promise<string> {
  if (!needsRenewal(user)) return readToken(user.accessToken);

  let renewal = renewals.get(user.id);
  if (!renewal) {
    renewal = renewAccessToken(user.id).finally(() => renewals.delete(user.id));
    renewals.set(user.id, renewal);
  }
  return renewal;
}

async function renewAccessToken(userId: number): Promise<string> {
  // Read the user again: another request may have finished renewing since this one loaded them
  const user = await db.orm.public.User.where({ id: userId }).first();
  if (!user) throw new GithubError(401, LOGIN_EXPIRED_MESSAGE);
  if (!needsRenewal(user)) return readToken(user.accessToken);
  if (!user.refreshToken) throw new GithubError(401, LOGIN_EXPIRED_MESSAGE);

  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      grant_type: 'refresh_token',
      refresh_token: readToken(user.refreshToken),
    }),
  });

  // GitHub reports a bad refresh token with status 200 and an `error` field
  const tokenData = (await response.json().catch(() => ({}))) as GithubTokenResponse;
  if (tokenData.error === 'bad_refresh_token') throw new GithubError(401, LOGIN_EXPIRED_MESSAGE);

  if (!tokenData.access_token || !tokenData.expires_in) {
    throw new GithubError(502, `Couldn’t renew your GitHub login (${tokenData.error ?? response.status}). Try again.`);
  }

  // GitHub replaces the refresh token too, and the old one stops working
  await db.orm.public.User.where({ id: userId }).update(
    tokenColumns(tokenData.access_token, tokenData.refresh_token, tokenData.expires_in)
  );
  return tokenData.access_token;
}

function needsRenewal({ tokenExpiresAt }: SavedTokens): boolean {
  return tokenExpiresAt.getTime() - Date.now() < RENEW_BEFORE_MS;
}

function readToken(saved: string): string {
  const token = decryptToken(saved);
  if (!token) throw new GithubError(401, LOGIN_EXPIRED_MESSAGE);
  return token;
}
