import { Router } from 'express';
import { githubLogin, githubCallback, getMe, logout } from '../controllers/auth/auth';

const router = Router();

router.get('/github', githubLogin);
router.get('/github/callback', githubCallback);
router.get('/me', getMe);
router.post('/logout', logout);

export default router;
