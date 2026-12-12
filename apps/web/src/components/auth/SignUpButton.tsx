import { api_routes } from '@/src/backend/api/api_routes';
import GithubIcon from '@/src/components/icons/GithubIcon';

type SignUpButtonProps = {
  size?: 'sm' | 'lg';
};

// Sign up and sign in hit the same GitHub OAuth flow; the server creates the user on first login
export default function SignUpButton({ size = 'sm' }: SignUpButtonProps) {
  const sizeClass =
    size === 'lg' ? 'gap-2.5 px-5 py-3 text-[15px]' : 'gap-2 px-3.5 py-2 text-sm';

  return (
    <a
      href={api_routes.auth.github}
      className={`inline-flex items-center rounded-lg bg-white font-medium text-zinc-950 shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_8px_24px_-8px_rgba(255,255,255,0.35)] transition hover:bg-zinc-200 ${sizeClass}`}
    >
      <GithubIcon className={size === 'lg' ? 'size-5' : 'size-4'} />
      {size === 'lg' ? 'Sign up with GitHub' : 'Sign up'}
    </a>
  );
}
