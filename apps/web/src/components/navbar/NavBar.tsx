import Link from 'next/link';
import SignInButton from '@/src/components/auth/SignInButton';
import SignUpButton from '@/src/components/auth/SignUpButton';
import TrailLogo from '@/src/components/icons/TrailLogo';

export default function NavBar() {
  return (
    <header className='sticky top-0 z-10 border-b border-white/[0.06] bg-zinc-950/70 backdrop-blur-md'>
      <nav className='mx-auto flex h-16 max-w-6xl items-center justify-between px-6'>
        <Link href='/' className='flex items-center gap-2 text-white'>
          <TrailLogo className='size-6' />
          <span className='text-[17px] font-semibold tracking-tight'>trail</span>
        </Link>
        <div className='flex items-center gap-1'>
          <SignInButton />
          <SignUpButton />
        </div>
      </nav>
    </header>
  );
}
