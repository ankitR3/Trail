import { Router, type Router as RouterType } from 'express';
import { requireAuth } from '../../middleware/auth';
import listRepos from '../controllers/pulls-controllers/controller.pulls.list_repos';
import listPulls from '../controllers/pulls-controllers/controller.pulls.list_pulls';
import getPull from '../controllers/pulls-controllers/controller.pulls.get_pull';

const router: RouterType = Router();

// All PR routes require authentication
router.use(requireAuth);

router.get('/repos', listRepos);
router.get('/repos/:owner/:repo/pulls', listPulls);
router.get('/repos/:owner/:repo/pulls/:number', getPull);

export default router;
