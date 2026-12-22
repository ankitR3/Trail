import express, { Router, type Router as RouterType } from 'express';
import githubWebhook from '../controllers/webhooks-controllers/controller.webhooks.github';

const router: RouterType = Router();

// No requireAuth: GitHub calls these, not a logged-in user. The signature check takes its place.
// express.raw keeps the body as the exact bytes GitHub signed (GitHub's payloads are at most 25 MB).
router.post('/github', express.raw({ type: 'application/json', limit: '25mb' }), githubWebhook);

export default router;
