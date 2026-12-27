import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '../../lib/cn.js';
import { GifPicker } from '../gifs/GifPicker.jsx';
import { LazyEmojiPicker } from './LazyEmojiPicker.jsx';

const TABS = [
  ['emoji', 'Emoji'],
  ['gifs', 'GIFs'],
];

/**
 * Opens above the text field and stays open, so several emoji can be picked. The tab with the
 * GIFs is there when onPickGif is.
 */
export function EmojiPanel({ label, buttonRef, onPick, onPickGif, onClose }) {
  const ref = useRef(null);
  const id = useId();
  const [chosen, setChosen] = useState('emoji');
  const tab = onPickGif ? chosen : 'emoji';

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
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose({ refocus: true });
      }}
      className="absolute bottom-full left-4 z-10 flex h-[min(25rem,55dvh)] w-88 max-w-[calc(100%-2rem)] flex-col rounded-lg border bg-surface p-2 shadow-pop"
    >
      {onPickGif && (
        <div role="group" aria-label="Show" className="flex shrink-0 gap-1 pb-1.5">
          {TABS.map(([value, name]) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              aria-controls={id}
              onClick={() => setChosen(value)}
              className={cn(
                'min-h-9 flex-1 rounded-md text-sm font-semibold pointer-coarse:min-h-11',
                tab === value ? 'bg-selected text-link' : 'text-muted hover:bg-panel',
              )}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div id={id} className="min-h-0 flex-1">
        {tab === 'gifs' ? <GifPicker onPick={onPickGif} /> : <LazyEmojiPicker onPick={onPick} />}
      </div>
    </div>
  );
}
