import { summarize } from '../../lib/files.js';
import { cn } from '../../lib/cn.js';

/** The name and the start of the message that is answered. */
export function Quote({ name, quote, isOnAccent = false }) {
  return (
    <>
      <span className="block truncate font-semibold">{name}</span>
      <span className={cn('line-clamp-2 wrap-anywhere', !isOnAccent && 'text-muted')}>
        {summarize(quote)}
      </span>
    </>
  );
}
