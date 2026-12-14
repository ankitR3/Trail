import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db';
import { getAccessToken } from '../services/github_tokens';
import { sendError } from '../routes/controllers/send_error';

type TokenPayload = { id: number };

// Checks if the user is logged in before allowing access to protected routes
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.token;

  if (!token) {
    res.status(401).json({ error: 'Not logged in' });
    return;
  }

  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET!) as TokenPayload;
  } catch {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }

  // Old cookies (from before users were saved in the DB) have no id — make them log in again
  if (typeof payload.id !== 'number') {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }

  // Load the user from the database — this is where the GitHub tokens live
  const user = await db.orm.public.User.where({ id: payload.id }).first();

  if (!user) {
    res.status(401).json({ error: 'User not found' });
    return;
  }

  // Decrypts the GitHub token, and renews it first if it's about to expire
  let accessToken: string;
  try {
    accessToken = await getAccessToken(user);
  } catch (error) {
    sendError(res, error);
    return;
  }

  // Attach user data to the request so route handlers can use it
  req.user = {
    id: user.id,
    githubId: user.githubId,
    login: user.login,
    name: user.name,
    avatar: user.avatar,
    accessToken,
  };

  next();
}
