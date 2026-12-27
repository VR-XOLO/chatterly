import { lazy, Suspense } from 'react';

const EmojiPicker = lazy(() =>
  import('./EmojiPicker.jsx').then((module) => ({ default: module.EmojiPicker })),
);

/** Fills its parent, which needs a height. */
export const LazyEmojiPicker = (props) => (
  <Suspense fallback={<p className="grid h-full place-items-center text-muted">Loading emoji</p>}>
    <EmojiPicker {...props} />
  </Suspense>
);
