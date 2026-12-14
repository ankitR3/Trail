import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { GithubTokenResponse, GithubUser } from '../../../types/github';
import { db } from '../../../db';
import { tokenColumns } from '../../../services/github_tokens';

// Phase 2: GitHub sends user back with a code — exchange it for tokens
const githubCallback = async (req: Request, res: Response) => {
  const code = req.query.code as string;

  if (!code) {
    res.status(400).json({ error: 'No code provided' });
    return;
  }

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
    }
  );

  const tokenData = (await tokenResponse.json()) as GithubTokenResponse;
  const accessToken = tokenData.access_token;
  const refreshToken = tokenData.refresh_token;
  const expiresIn = tokenData.expires_in;

  // expires_in is always present because the GitHub app has expiring tokens enabled
  if (!accessToken || !expiresIn) {
    res.status(400).json({ error: 'Failed to get access token' });
    return;
  }

  // Step 2: Use the access token to get the user's GitHub profile
  const userResponse = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const githubUser = (await userResponse.json()) as GithubUser;

  // Step 3: Save the user to the database
  // Upsert: create the user on first login, update their profile and tokens on later logins
  const profile = {
    login: githubUser.login,
    name: githubUser.name,
    avatar: githubUser.avatar_url,
    ...tokenColumns(accessToken, refreshToken, expiresIn),
  };

  const user = await db.orm.public.User.upsert({
    create: { githubId: githubUser.id, ...profile },
    update: profile,
    conflictOn: { githubId: githubUser.id },
  });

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
