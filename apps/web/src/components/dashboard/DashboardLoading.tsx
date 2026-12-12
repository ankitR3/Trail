import TrailLogo from '@/src/components/icons/TrailLogo';

type DashboardLoadingProps = {
  message?: string;
};

// Full-screen placeholder while we check who is logged in
export default function DashboardLoading({ message }: DashboardLoadingProps) {
  return (
    <div className='flex h-dvh flex-col items-center justify-center gap-3'>
      <TrailLogo className={`size-8 text-white ${message ? '' : 'animate-pulse'}`} />
      {message && <p className='text-sm text-zinc-500'>{message}</p>}
    </div>
  );
}
