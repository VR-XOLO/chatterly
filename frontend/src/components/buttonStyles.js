import { cn } from '../lib/cn.js';

const VARIANTS = {
  primary: 'bg-accent text-on-accent not-aria-disabled:hover:bg-accent-hover',
  secondary: 'border border-line-strong not-aria-disabled:hover:bg-panel',
  ghost: 'text-link not-aria-disabled:hover:bg-panel',
  danger: 'border border-error text-error not-aria-disabled:hover:bg-panel',
};

/** Shared by Button and by links that look like buttons. */
export function buttonStyles({ variant = 'secondary', className } = {}) {
  return cn(
    'inline-flex min-h-8.5 shrink-0 items-center justify-center rounded-md px-3 font-semibold',
    'aria-disabled:cursor-not-allowed aria-disabled:not-aria-busy:opacity-55 pointer-coarse:min-h-11',
    VARIANTS[variant],
    className,
  );
}
