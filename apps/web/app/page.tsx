import { redirect } from 'next/navigation';
import NavBar from '@/src/components/navbar/NavBar';
import Hero from '@/src/components/landing/Hero';
import { isLoggedIn } from '@/src/backend/auth/is_logged_in';

// The landing page is only for logged-out visitors — logged-in users go straight to the dashboard
export default async function Home({ searchParams }: { searchParams: Promise<{ login?: string | string[] }> }) {
  if (await isLoggedIn()) {
    redirect('/dashboard');
  }

  // The server sends the user back here with ?login=failed when a GitHub login doesn't work
  const { login } = await searchParams;

  return (
    <div className='flex min-h-full flex-1 flex-col'>
      <NavBar />
      <Hero loginFailed={login === 'failed'} />
    </div>
  );
}
