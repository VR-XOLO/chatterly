import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { formatListTime } from '../../lib/format.js';
import { useNames } from '../groups/useNames.js';
import { FileRow } from './FileRow.jsx';
import { PhotoViewer } from './PhotoViewer.jsx';
import { useGetSharedInfiniteQuery } from './sharedApi.js';

function useShared(id, kind) {
  const { data, error, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } =
    useGetSharedInfiniteQuery({ id, kind });
  return {
    items: data?.pages.flatMap((page) => page.items) ?? [],
    isLoaded: Boolean(data),
    error,
    refetch,
    more: hasNextPage && (
      <Button
        className="mt-3 w-full"
        loading={isFetchingNextPage}
        loadingText="Loading"
        onClick={fetchNextPage}
      >
        Show older
      </Button>
    ),
  };
}

function Section({ title, empty, shared, children }) {
  return (
    <section className="border-b border-line p-4">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {shared.items.length > 0 ? (
        <>
          {children}
          {shared.more}
        </>
      ) : (
        <p className="text-muted">
          {shared.error ? shared.error.message : shared.isLoaded ? empty : 'Loading'}
        </p>
      )}
      {shared.error && (
        <Button className="mt-2" onClick={shared.refetch}>
          Try again
        </Button>
      )}
    </section>
  );
}

/** Everything that was sent in a chat, for its info panel. */
export function SharedFiles({ conversation, myId }) {
  const nameOf = useNames(conversation);
  const photos = useShared(conversation.id, 'image');
  const files = useShared(conversation.id, 'file');
  const [open, setOpen] = useState(null);
  const senderOf = ({ senderId }) => (senderId === myId ? 'You' : nameOf(senderId));

  return (
    <>
      <Section title="Photos" empty="No photos yet" shared={photos}>
        <ul className="grid grid-cols-3 gap-1">
          {photos.items.map((photo) => (
            <li key={photo.id}>
              <button
                type="button"
                className="block aspect-square w-full overflow-hidden rounded-sm bg-panel"
                onClick={() => setOpen(photo.id)}
              >
                <span className="sr-only">Open</span>{' '}
                <img
                  src={photo.thumbUrl}
                  alt={photo.name}
                  loading="lazy"
                  className="size-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Files" empty="No files yet" shared={files}>
        <ul className="divide-y divide-line">
          {files.items.map((file) => (
            <li key={file.id}>
              <FileRow file={file} note={`${senderOf(file)}, ${formatListTime(file.createdAt)}`} />
            </li>
          ))}
        </ul>
      </Section>
      {open && (
        <PhotoViewer
          // The panel shows the newest first, and "Next" goes the same way.
          photos={photos.items.map((photo) => ({ ...photo, senderName: senderOf(photo) }))}
          startAt={photos.items.findIndex((photo) => photo.id === open)}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
