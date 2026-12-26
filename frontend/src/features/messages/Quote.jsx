import { summarize } from '../../lib/files.js';

/** The name and the start of the message that is answered. */
export function Quote({ name, quote }) {
  return (
    <>
      <span className="block truncate font-semibold">{name}</span>
      <span className="line-clamp-2 wrap-anywhere text-muted">{summarize(quote)}</span>
    </>
  );
}
