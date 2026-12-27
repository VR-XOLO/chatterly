import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'chatterly.theme';
const CHOICES = ['system', 'light', 'dark'];
const BAR_COLOURS = { light: '#ffffff', dark: '#161c36' };

const listeners = new Set();
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');

function readChoice() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return CHOICES.includes(saved) ? saved : 'system';
  } catch {
    return 'system'; // Storage can be blocked, for example in private windows.
  }
}

let choice = readChoice();

function apply() {
  const theme = choice === 'system' ? (systemDark().matches ? 'dark' : 'light') : choice;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOURS[theme]);
}

/** What is shown now, "light" or "dark". */
export const shownTheme = () => document.documentElement.dataset.theme;

export function setTheme(next) {
  choice = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // The choice still holds until the tab is closed.
  }
  apply();
  listeners.forEach((notify) => notify());
}

/** Call once at startup. Follows the system setting while the choice is "system". */
export function startTheme() {
  apply();
  systemDark().addEventListener('change', apply);
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Returns [choice, setTheme], where choice is "system", "light" or "dark". */
export function useTheme() {
  return [useSyncExternalStore(subscribe, () => choice), setTheme];
}
