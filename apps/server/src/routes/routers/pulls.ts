import { Router, type Router as RouterType } from 'express';
import { requireAuth } from '../../middleware/auth';
import listRepos from '../controllers/pulls-controllers/controller.pulls.list_repos';
import listPulls from '../controllers/pulls-controllers/controller.pulls.list_pulls';
import getPull from '../controllers/pulls-controllers/controller.pulls.get_pull';
import getSteps from '../controllers/steps-controllers/controller.steps.get_steps';
import generateSteps from '../controllers/steps-controllers/controller.steps.generate_steps';

const router: RouterType = Router();

// All PR routes require authentication
router.use(requireAuth);

router.get('/repos', listRepos);
router.get('/repos/:owner/:repo/pulls', listPulls);
router.get('/repos/:owner/:repo/pulls/:number', getPull);

// AI review steps
router.get('/repos/:owner/:repo/pulls/:number/steps', getSteps);
router.post('/repos/:owner/:repo/pulls/:number/steps', generateSteps);

export default router;
