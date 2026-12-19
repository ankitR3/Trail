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

export default router;
