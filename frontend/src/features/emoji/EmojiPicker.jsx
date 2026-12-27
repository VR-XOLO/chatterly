import { EmojiPicker as Picker, defaultEmojiDataResolver } from 'frimousse';
import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { cn } from '../../lib/cn.js';
import { hasTouchKeyboard } from '../../lib/hooks.js';

const TONE_KEY = 'chatterly-skin-tone';

const CategoryHeader = ({ category, ...props }) => (
  <div {...props} className="bg-surface px-1.5 py-1.5 text-sm font-semibold text-muted">
    {category.label}
  </div>
);

// The library counts from 0, but these attributes start at 1. It finds rows by their number when
// it scrolls, so only the first row, which it does not look for, goes without.
const Row = ({ children, 'aria-rowindex': index, ...props }) => (
  <div {...props} aria-rowindex={index || undefined} className="flex">
    {children}
  </div>
);

const Emoji = ({ emoji, 'aria-colindex': index, ...props }) => (
  <button
    {...props}
    aria-colindex={index + 1}
    type="button"
    title={emoji.label}
    className={cn(
      'grid h-9 w-1/9 place-items-center rounded-sm text-xl pointer-coarse:h-11 pointer-coarse:w-1/7 pointer-coarse:text-2xl',
      emoji.isActive && 'bg-selected',
    )}
  >
    {emoji.emoji}
  </button>
);

/**
 * Every emoji, with search and skin tones. The names come from our own site, see vite.config.js.
 * Loads when needed: import it through LazyEmojiPicker.
 */
export function EmojiPicker({ onPick }) {
  const isTouch = hasTouchKeyboard();
  const [tone] = useState(() => localStorage.getItem(TONE_KEY) ?? 'none');
  const [attempt, setAttempt] = useState(0);
  const [hasFailed, setFailed] = useState(false);

  const load = async (locale, options) => {
    try {
      return await defaultEmojiDataResolver(locale, options);
    } catch (error) {
      if (!options.signal?.aborted) setFailed(true);
      throw error;
    }
  };

  if (hasFailed) {
    return (
      <div className="grid h-full place-content-center justify-items-center gap-3">
        <p className="text-muted">The emoji could not be loaded.</p>
        <Button
          onClick={() => {
            setFailed(false);
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <Picker.Root
      key={attempt}
      emojibaseUrl="/emoji"
      resolveEmojiData={load}
      skinTone={tone}
      columns={isTouch ? 7 : 9}
      onEmojiSelect={({ emoji }) => onPick(emoji)}
      className="flex h-full flex-col"
    >
      <div className="flex shrink-0 gap-1.5 pb-1.5">
        <Picker.Search
          aria-label="Search emoji"
          placeholder="Search emoji"
          // On phones this would open the keyboard over the emoji.
          autoFocus={!isTouch}
          data-autofocus={isTouch ? undefined : ''}
          className="min-h-9.5 min-w-0 flex-1 rounded-md bg-panel px-3 placeholder:text-muted pointer-coarse:min-h-11 pointer-coarse:text-[1rem]"
        />
        <Picker.SkinTone>
          {({ skinTone, setSkinTone, skinToneVariations }) => {
            const now = skinToneVariations.findIndex((item) => item.skinTone === skinTone);
            const next = skinToneVariations[(now + 1) % skinToneVariations.length];
            return (
              <button
                type="button"
                aria-label={`Skin tone: ${skinTone === 'none' ? 'default' : skinTone}. Change it`}
                title="Change skin tone"
                onClick={() => {
                  setSkinTone(next.skinTone);
                  localStorage.setItem(TONE_KEY, next.skinTone);
                }}
                className="grid size-9.5 shrink-0 place-items-center rounded-md text-xl hover:bg-panel pointer-coarse:size-11"
              >
                {skinToneVariations[now]?.emoji}
              </button>
            );
          }}
        </Picker.SkinTone>
      </div>
      <Picker.Viewport tabIndex={0} className="min-h-0 flex-1 rounded-sm -outline-offset-2">
        <Picker.Loading className="absolute inset-0 grid place-items-center text-muted">
          Loading emoji
        </Picker.Loading>
        <Picker.Empty>
          {({ search }) => (
            <span className="absolute inset-0 grid place-items-center px-4 text-center wrap-anywhere text-muted">
              No emoji found for &ldquo;{search}&rdquo;
            </span>
          )}
        </Picker.Empty>
        <Picker.List
          aria-label="Emoji"
          className="pb-1 select-none"
          components={{ CategoryHeader, Row, Emoji }}
        />
      </Picker.Viewport>
    </Picker.Root>
  );
}
