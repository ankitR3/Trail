// Extends Express's Request type so req.user is available on protected routes
declare namespace Express {
  interface Request {
    user?: {
      userId: number;
      login: string;
      name: string;
      avatar: string;
      accessToken: string;
      refreshToken: string;
      tokenExpiresAt: number;
    };
  }
}
