import { useState } from 'react';
import { cn } from '../lib/cn.js';

const SIZES = {
  sm: 'size-7 text-xs',
  md: 'size-10 text-base',
  lg: 'size-20 text-xl',
};

function initials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
  // Array.from keeps emoji and other wide characters whole.
  return picked.map((word) => Array.from(word)[0].toLocaleUpperCase()).join('');
}

/** Decorative: the person's name is always written next to it, so screen readers skip it. */
export function Avatar({ name, src, size = 'md' }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const box = cn('shrink-0 rounded-md', SIZES[size]);

  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt=""
        className={cn(box, 'bg-panel object-cover')}
        onError={() => setFailedSrc(src)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        box,
        'inline-flex items-center justify-center border border-line bg-panel font-semibold text-muted select-none',
      )}
    >
      {initials(name)}
    </span>
  );
}
