import { useState } from 'react';
import { Avatar } from '../../components/Avatar.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { toLargePhoto } from './largePhoto.js';

/** The photo of a person or group, which opens in large. Without a photo there is nothing to open. */
export function ProfilePhoto({ name, src, size }) {
  const [isOpen, setOpen] = useState(false);
  const [failedSrc, setFailedSrc] = useState(null);
  const avatar = <Avatar name={name} src={src} size={size} />;
  if (!src) return avatar;

  return (
    <>
      <button
        type="button"
        aria-label={`View the photo of ${name}`}
        title="View photo"
        onClick={() => setOpen(true)}
        className="block shrink-0 rounded-md"
      >
        {avatar}
      </button>
      {isOpen && (
        <Dialog open onClose={() => setOpen(false)} title={name}>
          {failedSrc === src ? (
            <p className="text-muted">This photo could not be loaded.</p>
          ) : (
            <img
              src={toLargePhoto(src)}
              alt={`Photo of ${name}`}
              className="aspect-square w-full rounded-lg bg-panel object-cover"
              onError={() => setFailedSrc(src)}
            />
          )}
        </Dialog>
      )}
    </>
  );
}
