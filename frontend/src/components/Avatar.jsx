import { useState } from 'react';
import { cn } from '../lib/cn.js';
import { tileColour } from './person.js';

const SIZES = {
  sm: 'size-9 rounded-md text-sm',
  md: 'size-12 rounded-[16px] text-base',
  lg: 'size-20 rounded-xl text-2xl',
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
  const box = cn('shrink-0', SIZES[size]);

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
        tileColour(name),
        'inline-flex items-center justify-center font-heading font-semibold text-on-tile select-none',
      )}
    >
      {initials(name)}
    </span>
  );
}

/** The AI, in the shape of the logo. */
export function AiAvatar({ size = 'md' }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn('shrink-0 bg-brand', SIZES[size])}>
      <path
        fill="#fff"
        d="M12 12h24a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H19l-7 6v-6a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z"
      />
      <path
        fill="none"
        stroke="#2f55e8"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m16 29 4-12h2.500l4 12M17.500 25.500H25M31.500 17v12"
      />
    </svg>
  );
}
