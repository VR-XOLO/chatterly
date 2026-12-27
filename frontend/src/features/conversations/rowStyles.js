import { cn } from '../../lib/cn.js';

/** One row of a list in the left column. */
export const rowStyles = (isActive) =>
  cn(
    'flex items-center gap-3 rounded-lg px-2.5 py-2.5 -outline-offset-2',
    isActive ? 'bg-selected' : 'hover:bg-panel',
  );
