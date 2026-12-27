import { cn } from '../../lib/cn.js';

/** A panel of its own beside the chat on wide screens. Elsewhere they follow each other. */
export const InfoCard = ({ isTinted = false, className, children }) => (
  <div
    className={cn(
      'shrink-0 xl:min-h-0 xl:shrink xl:overflow-y-auto xl:rounded-xl',
      isTinted ? 'xl:bg-selected' : 'xl:bg-surface',
      className,
    )}
  >
    {children}
  </div>
);
