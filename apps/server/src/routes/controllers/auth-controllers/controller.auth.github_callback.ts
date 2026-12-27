import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { GithubTokenResponse, GithubUser } from '../../../types/github';
import { db } from '../../../db';
import { tokenColumns } from '../../../services/github_tokens';
import { checkLoginState } from './login_state';

// Give up on GitHub after this long
const GITHUB_TIMEOUT_MS = 15_000;

// Logs in to GitHub with the code and saves the user. Throws if GitHub or the database fails.
async function saveGithubUser(code: string): Promise<{ id: number }> {
  // Step 1: Exchange the code for access token + refresh token
  const tokenResponse = await fetch(
    'https://github.com/login/oauth/access_token',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
      }),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    }
  );
  if (!tokenResponse.ok) throw new Error(`GitHub refused the login code (${tokenResponse.status})`);

  const tokenData = (await tokenResponse.json()) as GithubTokenResponse;
  const accessToken = tokenData.access_token;
  const refreshToken = tokenData.refresh_token;
  const expiresIn = tokenData.expires_in;

  // expires_in is always present because the GitHub app has expiring tokens enabled
  if (!accessToken || !expiresIn) {
    throw new Error(`GitHub gave no access token (${tokenData.error ?? 'no reason given'})`);
  }

  // Step 2: Use the access token to get the user's GitHub profile
  const userResponse = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
  });
  if (!userResponse.ok) throw new Error(`GitHub didn’t return the user’s profile (${userResponse.status})`);

  const githubUser = (await userResponse.json()) as GithubUser;

  // Step 3: Save the user to the database
  // Upsert: create the user on first login, update their profile and tokens on later logins
  const profile = {
    login: githubUser.login,
    name: githubUser.name,
    avatar: githubUser.avatar_url,
    ...tokenColumns(accessToken, refreshToken, expiresIn),
  };

  return db.orm.public.User.upsert({
    create: { githubId: githubUser.id, ...profile },
    update: profile,
    conflictOn: { githubId: githubUser.id },
  });
}

// Phase 2: GitHub sends user back with a code — exchange it for tokens
const githubCallback = async (req: Request, res: Response) => {
  // Trail's own logins always carry a state. Without one the user came from somewhere else, such as
  // installing the GitHub App, so start a normal login instead of trusting this code.
  if (req.query.state === undefined) {
    res.redirect('/auth/github');
    return;
  }

  // The home page tells the user to try again
  const loginFailed = `${process.env.CLIENT_URL}/?login=failed`;
  const { code } = req.query;
  // No code = the user pressed Cancel on GitHub
  if (!checkLoginState(req, res) || typeof code !== 'string' || !code) {
    res.redirect(loginFailed);
    return;
  }

  let user: { id: number };
  try {
    user = await saveGithubUser(code);
  } catch (error) {
    console.error('GitHub login failed:', error);
    res.redirect(loginFailed);
    return;
  }

  // Step 4: Create a JWT for our own auth
  // Only our user id goes in the cookie — GitHub tokens stay in the database
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET!, {
    expiresIn: '7d',
  });

  // Step 5: Set the JWT as an HttpOnly cookie
  res.cookie('token', token, {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  // Step 6: Redirect to the frontend
  res.redirect(process.env.CLIENT_URL + '/dashboard');
};

export default githubCallback;
