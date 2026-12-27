import { cn } from '../lib/cn.js';

const VARIANTS = {
  primary: 'bg-accent text-on-accent not-aria-disabled:hover:bg-accent-hover',
  secondary: 'bg-fill not-aria-disabled:hover:bg-fill-hover',
  ghost: 'text-link not-aria-disabled:hover:bg-hover',
  /** On a tinted bar. */
  light: 'bg-surface text-link not-aria-disabled:hover:bg-panel',
  danger: 'border border-error text-error not-aria-disabled:hover:bg-hover',
};

/** A square button that shows only an icon. It needs an aria-label. */
export const iconButton = 'grid size-11 shrink-0 place-items-center rounded-md';

/** Shared by Button and by links that look like buttons. */
export function buttonStyles({ variant = 'secondary', className } = {}) {
  return cn(
    'inline-flex min-h-9.5 shrink-0 items-center justify-center rounded-md px-3.5 font-semibold',
    'aria-disabled:cursor-not-allowed aria-disabled:not-aria-busy:opacity-55 pointer-coarse:min-h-11',
    VARIANTS[variant],
    className,
  );
}
