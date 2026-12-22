import jwt from 'jsonwebtoken';

// Trail acting as the GitHub App itself, not as a logged-in user.
// Webhooks arrive with no user attached, so to read a PR the server asks GitHub for an
// "installation token": a 1-hour token for the repos the App is installed on.

type CachedToken = { token: string; expiresAt: number };

// Ask for a new token when the cached one has less than this left
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

const tokensByInstallation = new Map<number, CachedToken>();

// .env files hold one line per value, so the PEM key is saved with "\n" in place of line breaks
function readPrivateKey(): string | null {
  const key = process.env.GITHUB_APP_PRIVATE_KEY;
  if (!key) return null;
  return key.replace(/\\n/g, '\n');
}

// True when the App's ID, private key and the webhook secret are all in .env
export function isGithubAppConfigured(): boolean {
  return Boolean(process.env.GITHUB_APP_ID && readPrivateKey() && process.env.GITHUB_WEBHOOK_SECRET);
}

// A short-lived JWT that proves "this request comes from the Trail App".
// This is the GitHub App's own ID, not GITHUB_CLIENT_ID: login uses a separate OAuth App,
// and OAuth Apps can't receive webhooks.
function createAppJwt(): string {
  const appId = process.env.GITHUB_APP_ID;
  const privateKey = readPrivateKey();
  if (!appId || !privateKey) {
    throw new Error('GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY must be set in .env');
  }

  const now = Math.floor(Date.now() / 1000);
  // iat 60s in the past covers clock drift; GitHub refuses an exp more than 10 minutes ahead
  return jwt.sign({ iat: now - 60, exp: now + 9 * 60, iss: appId }, privateKey, { algorithm: 'RS256' });
}

// A token for one installation, reused until it's about to expire
export async function getInstallationToken(installationId: number): Promise<string> {
  const cached = tokensByInstallation.get(installationId);
  if (cached && cached.expiresAt - Date.now() > REFRESH_MARGIN_MS) return cached.token;

  const response = await fetch(`https://api.github.com/app/installations/${installationId}/access_tokens`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${createAppJwt()}`, Accept: 'application/vnd.github+json' },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(
      `GitHub refused an installation token for installation ${installationId} (${response.status}): ${body?.message ?? 'no reason given'}`
    );
  }

  const data = (await response.json()) as { token: string; expires_at: string };
  tokensByInstallation.set(installationId, { token: data.token, expiresAt: Date.parse(data.expires_at) });
  return data.token;
}
