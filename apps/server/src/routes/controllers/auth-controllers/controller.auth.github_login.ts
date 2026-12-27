import { Request, Response } from 'express';
import { createLoginState } from './login_state';

// Phase 1: Redirect user to GitHub's login page
const githubLogin = (req: Request, res: Response) => {
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID!,
    redirect_uri: `${process.env.SERVER_URL}/auth/github/callback`,
    scope: 'repo',
    state: createLoginState(res),
  });

  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
};

export default githubLogin;
