import { SearchIcon } from '../../components/icons.jsx';
import { cn } from '../../lib/cn.js';

const SHOWS = [
  ['all', 'All'],
  ['unread', 'Unread'],
  ['groups', 'Groups'],
];

/** The search field and the filters above the chats. */
export function ListTools({ query, onQuery, show, onShow }) {
  return (
    <div className="shrink-0 px-4 pb-2">
      <div className="relative">
        <SearchIcon className="absolute top-3 left-3.5 size-5 text-muted" />
        <input
          type="search"
          aria-label="Search chats"
          placeholder="Search chats"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          className="block h-11 w-full rounded-md bg-panel pr-3 pl-11 placeholder:text-muted pointer-coarse:text-[1rem]"
        />
      </div>
      <div role="group" aria-label="Show" className="mt-2 flex gap-1">
        {SHOWS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={show === value}
            onClick={() => onShow(value)}
            className={cn(
              'min-h-9 rounded-md px-3.5 text-sm font-semibold pointer-coarse:min-h-11',
              show === value ? 'bg-selected text-link' : 'text-muted hover:bg-panel',
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
