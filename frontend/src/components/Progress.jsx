import { cn } from '../lib/cn.js';

/** value goes from 0 to 1. Browsers draw a sized progress bar in grey unless each part is styled. */
export const Progress = ({ label, value, className }) => (
  <progress
    aria-label={label}
    value={value}
    className={cn(
      'block h-1.5 w-full appearance-none overflow-hidden rounded-sm border-0 bg-line',
      '[&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-accent',
      className,
    )}
  />
);
