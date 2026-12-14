// Extends Express's Request type so req.user is available on protected routes
declare namespace Express {
  interface Request {
    user?: {
      id: number;
      githubId: number;
      login: string;
      name: string | null;
      avatar: string | null;
      accessToken: string;
      refreshToken: string | null;
      tokenExpiresAt: Date;
    };
  }
}
