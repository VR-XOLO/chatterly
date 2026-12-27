import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useIsOnline } from '../../lib/hooks.js';

// Short interruptions fix themselves before anyone needs to know.
const SHOW_AFTER_MS = 3_000;

/** Says why nothing new arrives, and that written messages are not lost. */
export function ConnectionNotice() {
  const isOnline = useIsOnline();
  const isLive = useSelector((state) => state.connection.isLive);
  const [isLong, setLong] = useState(false);

  useEffect(() => {
    if (isLive) return undefined;
    const timer = setTimeout(() => setLong(true), SHOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setLong(false);
    };
  }, [isLive]);

  let text = '';
  if (!isOnline) text = 'You are offline. Messages you write are sent once you are back.';
  else if (!isLive && isLong) {
    text = 'Reconnecting. If the server was asleep, this can take about a minute.';
  }
  return (
    <p
      role="status"
      className={
        text
          ? 'shrink-0 bg-surface px-5 py-2 text-sm max-md:border-b md:mb-3 md:rounded-md'
          : 'sr-only'
      }
    >
      {text}
    </p>
  );
}
