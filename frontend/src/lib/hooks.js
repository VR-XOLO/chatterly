import { useEffect, useState, useSyncExternalStore } from 'react';

/** The value, once it has stopped changing for the given time. */
export function useDebounced(value, ms) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

function subscribeToFocus(onChange) {
  window.addEventListener('focus', onChange);
  window.addEventListener('blur', onChange);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    window.removeEventListener('focus', onChange);
    window.removeEventListener('blur', onChange);
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** Whether someone is likely looking at this window right now. */
export const useWindowFocus = () =>
  useSyncExternalStore(
    subscribeToFocus,
    () => document.visibilityState === 'visible' && document.hasFocus(),
  );

function subscribeToNetwork(onChange) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** False when the device has no network. True does not promise that the server answers. */
export const useIsOnline = () => useSyncExternalStore(subscribeToNetwork, () => navigator.onLine);

const wideScreen = () => window.matchMedia('(min-width: 80rem)');
function subscribeToWidth(onChange) {
  const query = wideScreen();
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether the info panel fits beside the chat. The same width as Tailwind's xl. */
export const useIsWide = () => useSyncExternalStore(subscribeToWidth, () => wideScreen().matches);

export const hasTouchKeyboard = () => window.matchMedia('(pointer: coarse)').matches;

/** Whether someone asked their device for less motion. */
export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
