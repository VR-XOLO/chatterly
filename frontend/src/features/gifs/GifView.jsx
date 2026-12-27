import { useState } from 'react';
import { prefersStill } from '../../lib/hooks.js';

const WIDTH = 288;
const MAX_HEIGHT = 320;

/** A GIF in a message. Moving pictures can distract, so a click stops and starts it. */
export function GifView({ gif }) {
  const [isMoving, setMoving] = useState(() => !prefersStill());
  const { name, url, thumbUrl, width, height } = gif;
  return (
    <button
      type="button"
      aria-label={`${isMoving ? 'Stop' : 'Play'} GIF: ${name}`}
      title={isMoving ? 'Stop' : 'Play'}
      onClick={() => setMoving(!isMoving)}
      className="relative block max-w-full overflow-hidden rounded-md bg-panel"
      // Known before it loads, so nothing moves afterwards.
      style={{
        width: Math.round(Math.min(WIDTH, (MAX_HEIGHT * width) / height)),
        aspectRatio: width / height,
      }}
    >
      <img
        src={isMoving ? url : thumbUrl}
        alt=""
        draggable={false}
        className="size-full object-cover"
      />
      {!isMoving && (
        <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-surface px-2 py-0.5 text-sm font-semibold text-ink">
          Play GIF
        </span>
      )}
    </button>
  );
}
