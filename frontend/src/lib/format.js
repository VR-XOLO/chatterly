const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

const startOfDay = (value) => new Date(value).setHours(0, 0, 0, 0);

/** Short enough for the chat list: the time today, then the weekday, then the date. */
export function formatListTime(value, now = new Date()) {
  const then = new Date(value);
  const days = Math.round((startOfDay(now) - startOfDay(then)) / 86_400_000);
  if (days <= 0) return time.format(then);
  if (days < 7) return weekday.format(then);
  return then.getFullYear() === now.getFullYear() ? date.format(then) : fullDate.format(then);
}

export const formatTime = (value) => time.format(new Date(value));

/** The length of a recording, as in 1:05. */
export function formatDuration(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export const isSameDay = (a, b) => startOfDay(a) === startOfDay(b);

const dayThisYear = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const dayOtherYear = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

/** The heading above the messages of one day. */
export function formatDay(value, now = new Date()) {
  const then = new Date(value);
  const days = Math.round((startOfDay(now) - startOfDay(then)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return (then.getFullYear() === now.getFullYear() ? dayThisYear : dayOtherYear).format(then);
}

/** Reads on after "last seen". */
export function formatLastSeen(value, now = new Date()) {
  const then = new Date(value);
  const days = Math.round((startOfDay(now) - startOfDay(then)) / 86_400_000);
  if (days <= 0) return `today at ${time.format(then)}`;
  if (days === 1) return `yesterday at ${time.format(then)}`;
  return (then.getFullYear() === now.getFullYear() ? date : fullDate).format(then);
}
