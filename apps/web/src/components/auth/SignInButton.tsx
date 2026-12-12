import { api_routes } from '@/src/backend/api/api_routes';

// Plain <a>, not next/link: this leaves the app for the server, which redirects to GitHub
export default function SignInButton() {
  return (
    <a
      href={api_routes.auth.github}
      className='rounded-lg px-3.5 py-2 text-sm font-medium text-zinc-400 transition-colors hover:text-white'
    >
      Sign in
    </a>
  );
}
