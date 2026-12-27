import SignUpButton from '@/src/components/auth/SignUpButton';
import ReviewPreview from '@/src/components/landing/ReviewPreview';

export default function Hero({ loginFailed }: { loginFailed: boolean }) {
  return (
    <section className='relative isolate overflow-hidden'>
      {/* Background: faint grid fading out, plus a soft glow behind the headline */}
      <div className='absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]' />
      <div className='absolute top-[-10%] left-1/2 -z-10 h-[480px] w-[800px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[120px]' />

      <div className='mx-auto flex max-w-5xl flex-col items-center px-6 pt-24 pb-24 text-center sm:pt-32'>
        <span className='inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-zinc-400'>
          <span className='size-1.5 rounded-full bg-emerald-400' />
          Code review, reimagined
        </span>

        <h1 className='mt-6 max-w-3xl text-5xl font-semibold tracking-tight text-balance text-white sm:text-6xl'>
          Review pull requests,{' '}
          <span className='bg-gradient-to-r from-emerald-300 to-teal-200 bg-clip-text text-transparent'>
            step by step
          </span>
        </h1>

        <p className='mt-6 max-w-xl text-lg text-pretty text-zinc-400'>
          Trail breaks big PRs into small, logical steps so you can review what changed and why,
          one piece at a time.
        </p>

        <div className='mt-10 flex flex-col items-center gap-3'>
          {loginFailed && (
            <p role='alert' className='rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-2 text-sm text-red-300'>
              GitHub login didn’t work. Please try again.
            </p>
          )}
          <SignUpButton size='lg' />
          <p className='text-xs text-zinc-500'>Uses your GitHub account · No new password</p>
        </div>

        <div className='mt-20 w-full'>
          <ReviewPreview />
        </div>
      </div>
    </section>
  );
}
