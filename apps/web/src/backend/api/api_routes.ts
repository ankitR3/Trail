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
    // GET = AI fixes for the PR's comments, POST = start one
    fixes: (owner: string, repo: string, number: number) =>
      `${config.BACKEND_URL}/api/repos/${owner}/${repo}/pulls/${number}/fixes`,
  },
};
