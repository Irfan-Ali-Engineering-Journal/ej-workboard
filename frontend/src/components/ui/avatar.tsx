import { cn, getInitials } from '@/lib/utils';

const PALETTES = [
  'bg-slate-800 text-white',
  'bg-indigo-700 text-white',
  'bg-emerald-700 text-white',
  'bg-amber-700 text-white',
  'bg-sky-700 text-white',
  'bg-violet-700 text-white',
];

function getTone(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) {
    sum += name.charCodeAt(i);
  }
  return PALETTES[sum % PALETTES.length];
}

interface InitialsAvatarProps {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function InitialsAvatar({
  name,
  size = 'sm',
  className,
}: InitialsAvatarProps) {
  const sizeClass =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
        ? 'h-7 w-7 text-xs'
        : size === 'lg'
          ? 'h-12 w-12 text-base'
          : 'h-9 w-9 text-xs';

  return (
    <span
      title={name}
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight',
        sizeClass,
        getTone(name),
        className,
      )}
    >
      {getInitials(name)}
    </span>
  );
}
