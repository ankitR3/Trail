import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// Checks if the user is logged in before allowing access to protected routes
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.token;

  if (!token) {
    res.status(401).json({ error: 'Not logged in' });
    return;
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as any;

    // Attach user data to the request so route handlers can use it
    req.user = {
      userId: payload.userId,
      login: payload.login,
      name: payload.name,
      avatar: payload.avatar,
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      tokenExpiresAt: payload.tokenExpiresAt,
    };

    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}
