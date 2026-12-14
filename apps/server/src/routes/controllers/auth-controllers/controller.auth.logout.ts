import { Request, Response } from 'express';

// Log out — clear the cookie
const logout = (req: Request, res: Response) => {
  res.clearCookie('token');
  res.json({ message: 'Logged out' });
};

export default logout;
