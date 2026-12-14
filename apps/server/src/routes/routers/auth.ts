import { Router, type Router as RouterType } from 'express';
import githubLogin from '../controllers/auth-controllers/controller.auth.github_login';
import githubCallback from '../controllers/auth-controllers/controller.auth.github_callback';
import getMe from '../controllers/auth-controllers/controller.auth.get_me';
import logout from '../controllers/auth-controllers/controller.auth.logout';
import { requireAuth } from '../../middleware/auth';

const router: RouterType = Router();

router.get('/github', githubLogin);
router.get('/github/callback', githubCallback);
router.get('/me', requireAuth, getMe);
router.post('/logout', logout);

export default router;
