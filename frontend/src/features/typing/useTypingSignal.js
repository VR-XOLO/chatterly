import { useCallback, useEffect, useRef } from 'react';
import { tellServer } from '../../lib/socket.js';

// The other side forgets it after 6 seconds, so this has to come more often.
const REPEAT_MS = 3_000;

/** Returns a function to call with the text on every change, and with '' once it is sent. */
export function useTypingSignal(id) {
  const lastSent = useRef(0);

  const stop = useCallback(() => {
    if (lastSent.current === 0) return;
    lastSent.current = 0;
    tellServer('typing:stop', { id });
  }, [id]);

  useEffect(() => stop, [stop]);

  return useCallback(
    (text) => {
      if (text.trim() === '') stop();
      else if (Date.now() - lastSent.current >= REPEAT_MS) {
        lastSent.current = Date.now();
        tellServer('typing:start', { id });
      }
    },
    [id, stop],
  );
}
