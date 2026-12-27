import { Router, type Router as RouterType } from 'express';
import { requireAuth } from '../../middleware/auth';
import listRepos from '../controllers/pulls-controllers/controller.pulls.list_repos';
import listPulls from '../controllers/pulls-controllers/controller.pulls.list_pulls';
import getPull from '../controllers/pulls-controllers/controller.pulls.get_pull';
import getSteps from '../controllers/steps-controllers/controller.steps.get_steps';
import generateSteps from '../controllers/steps-controllers/controller.steps.generate_steps';
import listComments from '../controllers/comments-controllers/controller.comments.list_comments';
import addComment from '../controllers/comments-controllers/controller.comments.add_comment';
import addReview from '../controllers/reviews-controllers/controller.reviews.add_review';
import listFixes from '../controllers/fixes-controllers/controller.fixes.list_fixes';
import startFix from '../controllers/fixes-controllers/controller.fixes.start_fix';
import discardFix from '../controllers/fixes-controllers/controller.fixes.discard_fix';

const router: RouterType = Router();

// All PR routes require authentication
router.use(requireAuth);

router.get('/repos', listRepos);
router.get('/repos/:owner/:repo/pulls', listPulls);
router.get('/repos/:owner/:repo/pulls/:number', getPull);

// AI review steps
router.get('/repos/:owner/:repo/pulls/:number/steps', getSteps);
router.post('/repos/:owner/:repo/pulls/:number/steps', generateSteps);

// Line comments — read from and posted to GitHub
router.get('/repos/:owner/:repo/pulls/:number/comments', listComments);
router.post('/repos/:owner/:repo/pulls/:number/comments', addComment);

// Finish a review — the verdict and draft comments go to GitHub as one review
router.post('/repos/:owner/:repo/pulls/:number/reviews', addReview);

// Fix with AI — makes a fix for one comment in a sandbox. Nothing is pushed to GitHub.
router.get('/repos/:owner/:repo/pulls/:number/fixes', listFixes);
router.post('/repos/:owner/:repo/pulls/:number/fixes', startFix);
router.delete('/repos/:owner/:repo/pulls/:number/fixes/:commentId', discardFix);

export default router;
