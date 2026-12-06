import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { listRepos, listPulls, getPull } from '../controllers/pulls/pulls';

const router = Router();

// All PR routes require authentication
router.use(requireAuth);

router.get('/repos', listRepos);
router.get('/repos/:owner/:repo/pulls', listPulls);
router.get('/repos/:owner/:repo/pulls/:number', getPull);

export default router;
