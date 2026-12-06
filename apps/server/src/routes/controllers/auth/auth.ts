import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';

// Phase 1: Redirect user to GitHub's login page
export function githubLogin(req: Request, res: Response) {
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID!,
    redirect_uri: `${process.env.SERVER_URL}/auth/github/callback`,
    scope: 'repo',
  });

  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
}

// Phase 2: GitHub sends user back with a code — exchange it for tokens
export async function githubCallback(req: Request, res: Response) {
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

  const tokenData = await tokenResponse.json();
  const accessToken = tokenData.access_token;
  const refreshToken = tokenData.refresh_token;
  const expiresIn = tokenData.expires_in;

  if (!accessToken) {
    res.status(400).json({ error: 'Failed to get access token' });
    return;
  }

  // Step 2: Use the access token to get the user's GitHub profile
  const userResponse = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const githubUser = await userResponse.json();

  // Step 3: Save the user to the database
  // TODO: Add Prisma later. For now we store tokens in the JWT (temporary)

  // Step 4: Create a JWT for our own auth
  const token = jwt.sign(
    {
      userId: githubUser.id,
      login: githubUser.login,
      name: githubUser.name,
      avatar: githubUser.avatar_url,
      accessToken,
      refreshToken,
      tokenExpiresAt: Date.now() + expiresIn * 1000,
    },
    process.env.JWT_SECRET!,
    { expiresIn: '7d' }
  );

  // Step 5: Set the JWT as an HttpOnly cookie
  res.cookie('token', token, {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  // Step 6: Redirect to the frontend
  res.redirect(process.env.CLIENT_URL + '/dashboard');
}

// Get the currently logged-in user
export function getMe(req: Request, res: Response) {
  const token = req.cookies?.token;

  if (!token) {
    res.status(401).json({ error: 'Not logged in' });
    return;
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as any;

    res.json({
      userId: payload.userId,
      login: payload.login,
      name: payload.name,
      avatar: payload.avatar,
    });
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// Log out — clear the cookie
export function logout(req: Request, res: Response) {
  res.clearCookie('token');
  res.json({ message: 'Logged out' });
}
