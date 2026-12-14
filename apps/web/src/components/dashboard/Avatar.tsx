import Image from 'next/image';

type AvatarProps = {
  src: string | null;
  login: string;
  size?: 'sm' | 'md';
};

const sizes = {
  sm: { px: 20, className: 'size-5 text-[9px]' },
  md: { px: 28, className: 'size-7 text-[11px]' },
};

// GitHub avatar, or the first two letters of the login when there is no picture
export default function Avatar({ src, login, size = 'md' }: AvatarProps) {
  const { px, className } = sizes[size];

  if (!src) {
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold uppercase text-indigo-300 ${className}`}
      >
        {login.slice(0, 2)}
      </span>
    );
  }

  return (
    <Image
      src={src}
      alt={login}
      width={px}
      height={px}
      className={`shrink-0 rounded-full ring-1 ring-white/10 ${className}`}
    />
  );
}
