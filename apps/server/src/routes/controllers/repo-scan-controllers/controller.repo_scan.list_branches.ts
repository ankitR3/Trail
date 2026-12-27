import { Request, Response } from 'express';
import { fetchBranches, fetchRepo } from '../../../services/github';
import { sendError } from '../send_error';
import { readRepoParams } from './read_repo_params';

// The branches a scan can read, the repo's default one first
const listBranches = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  try {
    const { accessToken } = req.user!;
    const [{ default_branch: defaultBranch }, branches] = await Promise.all([
      fetchRepo(accessToken, owner, repo),
      fetchBranches(accessToken, owner, repo),
    ]);
    const others = branches.map(({ name }) => name).filter((name) => name !== defaultBranch);
    res.json([defaultBranch, ...others]);
  } catch (error) {
    sendError(res, error);
  }
};

export default listBranches;
