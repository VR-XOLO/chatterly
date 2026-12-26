import { useEffect, useState } from 'react';
import { useGetHealthQuery } from './statusApi.js';

export const SLOW_AFTER_MS = 3_000;
export const GIVE_UP_AFTER_MS = 90_000;
const RETRY_EVERY_MS = 3_000;

/**
 * Tracks whether the API is reachable. The free Render server sleeps when idle and needs
 * about a minute to wake, so a slow answer means "waking" long before it means "down".
 *
 * phase: "checking", "waking", "up" or "down"
 */
export function useServerStatus() {
  const [attempt, setAttempt] = useState(0);
  const [waited, setWaited] = useState('short');

  const { currentData: health, refetch } = useGetHealthQuery(undefined, {
    pollingInterval: waited === 'tooLong' ? 0 : RETRY_EVERY_MS,
    refetchOnMountOrArgChange: true,
  });
  const isUp = Boolean(health);

  useEffect(() => {
    if (isUp) return undefined;
    const slow = setTimeout(() => setWaited('long'), SLOW_AFTER_MS);
    const giveUp = setTimeout(() => setWaited('tooLong'), GIVE_UP_AFTER_MS);
    return () => {
      clearTimeout(slow);
      clearTimeout(giveUp);
    };
  }, [isUp, attempt]);

  const retry = () => {
    setWaited('short');
    setAttempt((n) => n + 1);
    refetch();
  };

  const waitingPhase = { short: 'checking', long: 'waking', tooLong: 'down' }[waited];
  return { phase: isUp ? 'up' : waitingPhase, health, retry };
}
