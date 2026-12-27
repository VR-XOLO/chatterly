import { cn } from '../../lib/cn.js';

/** How loud each part is, from 0 to 100. Parts that were played are solid. */
export const Waveform = ({ peaks, played = 1, className }) => (
  <div aria-hidden="true" className={cn('flex h-9 items-center gap-px', className)}>
    {peaks.map((peak, index) => (
      <span
        key={index}
        className={cn(
          'min-w-px flex-1 rounded-full bg-current',
          index / peaks.length >= played && 'opacity-45',
        )}
        style={{ height: `${Math.max(8, peak)}%` }}
      />
    ))}
  </div>
);
