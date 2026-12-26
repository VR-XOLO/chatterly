import { useState } from 'react';
import { PhotoViewer } from '../attachments/PhotoViewer.jsx';

/** Every photo in these messages, starting at the one that was picked. */
export function ConversationPhotos({ messages, picked, nameOf, onClose }) {
  // As it was at the start, so that new messages do not move the photos around.
  const [photos] = useState(() =>
    messages.flatMap(({ attachments = [], senderId, createdAt }) =>
      attachments
        .filter(({ kind }) => kind === 'image')
        .map((photo) => ({ ...photo, senderName: nameOf(senderId), createdAt })),
    ),
  );
  return (
    <PhotoViewer
      photos={photos}
      startAt={photos.findIndex(({ url }) => url === picked.url)}
      onClose={onClose}
    />
  );
}
