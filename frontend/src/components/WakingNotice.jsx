import { useEffect, useState } from 'react';

export const SLOW_AFTER_MS = 3_000;

/** Render this while waiting for the server. It explains the wait once that gets long. */
export function WakingNotice() {
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <p role="status" className="text-muted">
      {isSlow && 'Waking the server. This can take about a minute.'}
    </p>
  );
}
