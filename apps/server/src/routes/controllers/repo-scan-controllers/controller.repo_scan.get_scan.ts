import { Request, Response } from 'express';
import { sendError } from '../send_error';
import { loadScan } from './load_scan';
import { readRepoParams } from './read_repo_params';

const getScan = async (req: Request, res: Response) => {
  const { owner, repo } = readRepoParams(req);
  try {
    res.json(await loadScan(req.user!.accessToken, owner, repo));
  } catch (error) {
    sendError(res, error);
  }
};

export default getScan;
