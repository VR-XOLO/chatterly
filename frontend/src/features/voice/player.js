import { useSyncExternalStore } from 'react';

const SPEED_KEY = 'chatterly-voice-speed';
const SPEEDS = [1, 1.5, 2];

/**
 * One player for the whole app, so only one voice message plays at a time, and it goes on when
 * its message is scrolled out of view.
 */
let audio = null;
let state = { src: null, isPlaying: false, time: 0, hasFailed: false, speed: null };
const listeners = new Set();

function set(changes) {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
}
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const readSpeed = () => {
  const saved = Number(localStorage.getItem(SPEED_KEY));
  return SPEEDS.includes(saved) ? saved : 1;
};

function load(src, time = 0) {
  audio?.pause();
  const mine = new Audio(src);
  audio = mine;
  const listen = (event, run) =>
    // The one before may still report something.
    mine.addEventListener(event, () => audio === mine && run());
  listen('timeupdate', () => set({ time: mine.currentTime }));
  listen('play', () => set({ isPlaying: true }));
  listen('pause', () => set({ isPlaying: false }));
  listen('ended', () => {
    mine.currentTime = 0;
    set({ isPlaying: false, time: 0 });
  });
  listen('error', () => set({ isPlaying: false, hasFailed: true }));
  mine.playbackRate = readSpeed();
  if (time > 0) mine.currentTime = time;
  set({ src, time, isPlaying: false, hasFailed: false });
}

export function togglePlay(src) {
  if (state.src !== src || state.hasFailed) load(src);
  if (audio.paused) {
    // Refused when it cannot be loaded, which the error event reports, or when paused meanwhile.
    audio.play()?.catch(() => {});
  } else audio.pause();
}

export function seek(src, time) {
  if (state.src !== src || state.hasFailed) load(src, time);
  else {
    audio.currentTime = time;
    set({ time });
  }
}

export function nextSpeed() {
  const speed = SPEEDS[(SPEEDS.indexOf(readSpeed()) + 1) % SPEEDS.length];
  localStorage.setItem(SPEED_KEY, speed);
  if (audio) audio.playbackRate = speed;
  set({ speed });
}

/** Stops this voice message, or whichever is playing. */
export function stopVoice(src = state.src) {
  if (!src || src !== state.src) return;
  audio.pause();
  audio = null;
  set({ src: null, isPlaying: false, time: 0, hasFailed: false });
}

const IDLE = { isPlaying: false, time: 0, hasFailed: false };
const getState = () => state;

export function useVoice(src) {
  const now = useSyncExternalStore(subscribe, getState);
  return { ...(now.src === src ? now : IDLE), speed: now.speed ?? readSpeed() };
}
