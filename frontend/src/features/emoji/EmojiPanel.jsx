import { useEffect, useRef } from 'react';
import { LazyEmojiPicker } from './LazyEmojiPicker.jsx';

/** Opens above the text field and stays open, so several emoji can be picked. */
export function EmojiPanel({ buttonRef, onPick, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const closeIfOutside = ({ target }) => {
      if (!ref.current.contains(target) && !buttonRef.current.contains(target)) onClose();
    };
    document.addEventListener('pointerdown', closeIfOutside);
    return () => document.removeEventListener('pointerdown', closeIfOutside);
  }, [buttonRef, onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Emoji"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose({ refocus: true });
      }}
      className="absolute bottom-full left-4 z-10 h-[min(22rem,50dvh)] w-88 max-w-[calc(100%-2rem)] rounded-lg border bg-surface p-2 shadow-pop"
    >
      <LazyEmojiPicker onPick={onPick} />
    </div>
  );
}
