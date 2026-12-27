import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { hasTouchKeyboard, prefersStill, useDebounced } from '../../lib/hooks.js';
import { useGetGifKeyQuery, useGetGifsInfiniteQuery } from './gifsApi.js';

const PAUSE_MS = 500;
const LOAD_AHEAD_PX = 300;

/** Two next to each other, equally high and never cropped, in the order KLIPY gives them. */
function toRows(gifs) {
  return Array.from({ length: Math.ceil(gifs.length / 2) }, (_, i) => gifs.slice(i * 2, i * 2 + 2));
}

function GifButton({ item: { gif, small }, isStill, onPick }) {
  const ratio = gif.width / gif.height;
  return (
    <button
      type="button"
      onClick={() => onPick(gif)}
      title={gif.name}
      className="block min-w-0 overflow-hidden rounded-sm bg-panel"
      style={{ flex: `${ratio} 1 0`, aspectRatio: ratio }}
    >
      <img
        src={isStill ? small.stillUrl : small.url}
        alt={gif.name}
        loading="lazy"
        draggable={false}
        className="size-full object-cover"
      />
    </button>
  );
}

const Notice = ({ children }) => (
  <div className="grid h-full place-content-center justify-items-center gap-3 px-4 text-center wrap-anywhere text-muted">
    {children}
  </div>
);

/** Popular GIFs and search. "Search KLIPY" is the wording their terms ask for. */
export function GifPicker({ onPick }) {
  const isTouch = hasTouchKeyboard();
  const isStill = prefersStill();
  const [query, setQuery] = useState('');
  const search = useDebounced(query.trim(), PAUSE_MS);
  const { data: { key } = {} } = useGetGifKeyQuery();
  const { currentData, isFetching, isError, hasNextPage, fetchNextPage, refetch } =
    useGetGifsInfiniteQuery({ key, search }, { skip: !key });
  const gifs = currentData?.pages.flatMap((page) => page.gifs) ?? [];

  const viewport = useRef(null);
  useEffect(() => {
    viewport.current.scrollTop = 0;
  }, [search]);

  const loadMore = () => {
    const { scrollTop, clientHeight, scrollHeight } = viewport.current;
    const isNearEnd = scrollTop + clientHeight > scrollHeight - LOAD_AHEAD_PX;
    if (isNearEnd && hasNextPage && !isFetching && !isError) fetchNextPage();
  };

  return (
    <div className="flex h-full flex-col">
      <input
        type="search"
        aria-label="Search KLIPY"
        placeholder="Search KLIPY"
        maxLength={100}
        autoFocus={!isTouch}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="mb-1.5 min-h-9.5 w-full shrink-0 rounded-md bg-panel px-3 placeholder:text-muted pointer-coarse:min-h-11 pointer-coarse:text-[1rem]"
      />
      <div
        ref={viewport}
        role="group"
        aria-label="GIFs"
        aria-busy={isFetching}
        tabIndex={-1}
        onScroll={loadMore}
        className="min-h-0 flex-1 overflow-y-auto rounded-sm"
      >
        {gifs.length > 0 ? (
          <div className="grid gap-1.5 p-0.5">
            {toRows(gifs).map((row, index) => (
              // KLIPY may repeat a GIF on a later page, so its name is no key.
              <div key={index} className="flex gap-1.5">
                {row.map((item, place) => (
                  <GifButton key={place} {...{ item, isStill, onPick }} />
                ))}
                {row.length === 1 && <span className="flex-1" />}
              </div>
            ))}
            {hasNextPage && (
              <Button variant="ghost" disabled={isFetching} onClick={() => fetchNextPage()}>
                {isFetching ? 'Loading' : 'More GIFs'}
              </Button>
            )}
          </div>
        ) : isError && !isFetching ? (
          <Notice>
            <p>The GIFs could not be loaded.</p>
            <Button onClick={() => refetch()}>Try again</Button>
          </Notice>
        ) : currentData && !isFetching ? (
          <Notice>
            <p>{search ? <>No GIFs found for &ldquo;{search}&rdquo;</> : 'No GIFs found'}</p>
          </Notice>
        ) : (
          <Notice>
            <p>Loading GIFs</p>
          </Notice>
        )}
      </div>
    </div>
  );
}
