import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { formatDay, formatTime } from '../../lib/format.js';
import { DownloadButton } from './DownloadButton.jsx';

/**
 * One photo at a time over the whole screen. The arrow keys move between photos and Escape
 * closes. photos: [{ url, viewUrl, name, senderName, createdAt }]
 */
export function PhotoViewer({ photos, startAt, onClose }) {
  const ref = useRef(null);
  const [index, setIndex] = useState(startAt);
  const [failedUrl, setFailedUrl] = useState(null);
  const photo = photos[index];
  const go = (step) => setIndex((now) => Math.min(photos.length - 1, Math.max(0, now + step)));

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Photo"
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') go(-1);
        if (event.key === 'ArrowRight') go(1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-surface p-0 text-ink"
    >
      <div className="flex h-full flex-col">
        <header className="flex min-h-14 shrink-0 items-center gap-1 border-b border-line pr-1 pl-4">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{photo.senderName}</p>
            <p className="truncate text-sm text-muted">
              {formatDay(photo.createdAt)}, {formatTime(photo.createdAt)}
            </p>
          </div>
          <DownloadButton file={photo} />
          <Button variant="ghost" autoFocus onClick={() => ref.current.close()}>
            Close
          </Button>
        </header>
        <div className="grid min-h-0 flex-1 place-items-center p-2 md:p-4">
          {failedUrl === photo.viewUrl ? (
            <p className="text-muted">This photo could not be loaded.</p>
          ) : (
            <img
              // A new element, so the previous photo does not stay while this one loads.
              key={photo.viewUrl}
              src={photo.viewUrl}
              alt={photo.name}
              className="size-full min-h-0 object-scale-down"
              onError={() => setFailedUrl(photo.viewUrl)}
            />
          )}
        </div>
        {photos.length > 1 && (
          <footer className="flex min-h-14 shrink-0 items-center justify-center gap-4 border-t border-line">
            <Button disabled={index === 0} onClick={() => go(-1)}>
              Previous
            </Button>
            <span role="status">
              {index + 1} of {photos.length}
            </span>
            <Button disabled={index === photos.length - 1} onClick={() => go(1)}>
              Next
            </Button>
          </footer>
        )}
      </div>
    </dialog>
  );
}
