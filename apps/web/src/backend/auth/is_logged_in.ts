import { cookies } from 'next/headers';
import { api_routes } from '@/src/backend/api/api_routes';

// Server-only: is the visitor logged in?
// Having a cookie isn't enough (it may be expired or from an old login),
// so ask the Trail server to check it.
export async function isLoggedIn(): Promise<boolean> {
  const token = (await cookies()).get('token')?.value;

  // No cookie → definitely logged out, skip the network call
  if (!token) return false;

  const response = await fetch(api_routes.auth.me, {
    headers: { cookie: `token=${token}` },
    cache: 'no-store',
  }).catch(() => null);

  // Server down or cookie rejected → treat as logged out and show the landing page
  return response?.ok ?? false;
}
