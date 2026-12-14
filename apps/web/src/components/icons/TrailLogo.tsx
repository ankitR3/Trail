type TrailLogoProps = {
  className?: string;
};

// Three dots joined by a path: a review moving step by step
export default function TrailLogo({ className = 'size-6' }: TrailLogoProps) {
  return (
    <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
      <path
        d='M5 18c3 0 4-6 7-6s4-6 7-6'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeDasharray='0.5 3.5'
      />
      <circle cx='5' cy='18' r='2.5' fill='currentColor' />
      <circle cx='12' cy='12' r='2.5' fill='currentColor' />
      <circle cx='19' cy='6' r='2.5' className='fill-emerald-400' />
    </svg>
  );
}
