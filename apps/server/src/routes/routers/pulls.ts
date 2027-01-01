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
import pushFix from '../controllers/fixes-controllers/controller.fixes.push_fix';
import getAiReview from '../controllers/ai-review-controllers/controller.ai_review.get_ai_review';
import startAiReview from '../controllers/ai-review-controllers/controller.ai_review.start_ai_review';
import discardAiReview from '../controllers/ai-review-controllers/controller.ai_review.discard_ai_review';
import dismissFinding from '../controllers/ai-review-controllers/controller.ai_review.dismiss_finding';
import listBranches from '../controllers/repo-scan-controllers/controller.repo_scan.list_branches';
import getScan from '../controllers/repo-scan-controllers/controller.repo_scan.get_scan';
import startScan from '../controllers/repo-scan-controllers/controller.repo_scan.start_scan';
import discardScan from '../controllers/repo-scan-controllers/controller.repo_scan.discard_scan';
import dismissScanFinding from '../controllers/repo-scan-controllers/controller.repo_scan.dismiss_finding';
import listScanFixes from '../controllers/repo-scan-controllers/controller.repo_scan.list_fixes';
import startScanFix from '../controllers/repo-scan-controllers/controller.repo_scan.start_fix';
import discardScanFix from '../controllers/repo-scan-controllers/controller.repo_scan.discard_fix';
import pushScanFix from '../controllers/repo-scan-controllers/controller.repo_scan.push_fix';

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

// Fix with AI — makes a fix for one comment or finding in a sandbox. Only …/push sends it to GitHub.
router.get('/repos/:owner/:repo/pulls/:number/fixes', listFixes);
router.post('/repos/:owner/:repo/pulls/:number/fixes', startFix);
router.post('/repos/:owner/:repo/pulls/:number/fixes/:target/push', pushFix);
router.delete('/repos/:owner/:repo/pulls/:number/fixes/:target', discardFix);

// Review with AI — looks for problems in the PR. Nothing is posted to GitHub.
router.get('/repos/:owner/:repo/pulls/:number/ai-review', getAiReview);
router.post('/repos/:owner/:repo/pulls/:number/ai-review', startAiReview);
router.delete('/repos/:owner/:repo/pulls/:number/ai-review', discardAiReview);
router.delete('/repos/:owner/:repo/pulls/:number/ai-review/findings/:findingId', dismissFinding);

// Repo scan — looks for bugs in a whole branch, and fixes them on request. Only …/push sends a fix to GitHub.
router.get('/repos/:owner/:repo/branches', listBranches);
router.get('/repos/:owner/:repo/scan', getScan);
router.post('/repos/:owner/:repo/scan', startScan);
router.delete('/repos/:owner/:repo/scan', discardScan);
router.delete('/repos/:owner/:repo/scan/findings/:findingId', dismissScanFinding);
router.get('/repos/:owner/:repo/scan/fixes', listScanFixes);
router.post('/repos/:owner/:repo/scan/fixes', startScanFix);
router.post('/repos/:owner/:repo/scan/fixes/:target/push', pushScanFix);
router.delete('/repos/:owner/:repo/scan/fixes/:target', discardScanFix);

export default router;
