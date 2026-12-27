import { api } from '../../lib/api.js';

const KLIPY = 'https://api.klipy.com/api/v1';
const PER_PAGE = 24;

/** The parts of KLIPY's answer that are used. "small" is for the list, the rest is sent. */
function toGif({ title, file: { hd, sm } }) {
  return {
    small: { url: sm.webp.url, stillUrl: sm.jpg.url },
    gif: {
      kind: 'gif',
      name: title?.trim().slice(0, 200) || 'GIF',
      url: hd.webp.url,
      thumbUrl: hd.jpg.url,
      width: hd.webp.width,
      height: hd.webp.height,
    },
  };
}

export const gifsApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** { key }, which is null when GIFs are switched off. */
    getGifKey: build.query({ query: () => 'gifs/key' }),
    /** Popular GIFs, or those for a search. KLIPY asks that the browser gets them directly. */
    getGifs: build.infiniteQuery({
      infiniteQueryOptions: {
        initialPageParam: 1,
        getNextPageParam: ({ hasMore }, _pages, page) => (hasMore ? page + 1 : undefined),
      },
      async queryFn({ queryArg: { key, search }, pageParam }, { signal }) {
        const params = new URLSearchParams({
          page: pageParam,
          per_page: PER_PAGE,
          content_filter: 'high',
          ...(search && { q: search }),
        });
        try {
          const response = await fetch(
            `${KLIPY}/${encodeURIComponent(key)}/gifs/${search ? 'search' : 'trending'}?${params}`,
            { signal },
          );
          if (!response.ok) return { error: { status: response.status } };
          const { data } = await response.json();
          // Anything else is an advert, which we have not agreed to with KLIPY.
          const gifs = data.data.filter(({ type }) => type === 'gif').map(toGif);
          return { data: { gifs, hasMore: data.has_next } };
        } catch {
          return { error: { status: 'FETCH_ERROR' } };
        }
      },
    }),
  }),
});

export const { useGetGifKeyQuery, useGetGifsInfiniteQuery } = gifsApi;
