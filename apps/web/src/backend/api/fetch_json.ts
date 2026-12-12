// Error with the HTTP status, so callers can tell "not logged in" (401) apart from other failures
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// GET/POST JSON from the Trail server.
// credentials: 'include' sends the login cookie, which lives on the server's origin.
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: 'include', ...init });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(response.status, body?.error ?? `Request failed (${response.status})`);
  }

  return (await response.json()) as T;
}
