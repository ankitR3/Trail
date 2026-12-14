import { Request, Response } from 'express';

// Get the currently logged-in user
// requireAuth runs first and loads the user from the database into req.user
const getMe = (req: Request, res: Response) => {
  const { id, githubId, login, name, avatar } = req.user!;

  // Never send GitHub tokens to the browser
  res.json({ id, githubId, login, name, avatar });
};

export default getMe;
