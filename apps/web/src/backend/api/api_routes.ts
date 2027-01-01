import { config } from '@/src/config/config.env';

export const api_routes = {
  auth: {
    github: `${config.BACKEND_URL}/auth/github`,
    me: `${config.BACKEND_URL}/auth/me`,
    logout: `${config.BACKEND_URL}/auth/logout`,
  },
  repos: {
    list: `${config.BACKEND_URL}/api/repos`,
    pulls: (owner: string, repo: string) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/pulls`,
    pull: (owner: string, repo: string, number: number) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/pulls/${number}`,
    // GET = saved review steps, POST = (re)generate them with the AI
    steps: (owner: string, repo: string, number: number) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/pulls/${number}/steps`,
    // GET = line comments from GitHub, POST = post one to GitHub
    comments: (owner: string, repo: string, number: number) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/pulls/${number}/comments`,
    // POST = finish a review (verdict + draft comments) on GitHub
    reviews: (owner: string, repo: string, number: number) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/pulls/${number}/reviews`,
    // GET = the AI's review of the PR, POST = start one, DELETE = discard or cancel it
    aiReview: (owner: string, repo: string, number: number) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/pulls/${number}/ai-review`,
    // GET = AI fixes for the PR's comments and AI findings, POST = start one, POST …/<target>/push = send one to GitHub
    fixes: (owner: string, repo: string, number: number) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/pulls/${number}/fixes`,
    // The branches a scan can read, the default one first
    branches: (owner: string, repo: string) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/branches`,
    // GET = the latest scan of the whole repo, POST = start one, DELETE = discard or cancel it
    scan: (owner: string, repo: string) => `${config.BACKEND_URL}/api/repos/${owner}/${repo}/scan`,
    // GET = AI fixes for the scan's findings, POST = start one, POST …/<target>/push = send one to GitHub
    scanFixes: (owner: string, repo: string) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/scan/fixes`,
  },
};
