import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { remove } from './messageActions.js';

const DELETE_WINDOW_MS = 48 * 60 * 60_000;

/** at is when the dialog was opened. */
export function DeleteDialog({ message, at, onClose }) {
  const dispatch = useDispatch();
  const [running, setRunning] = useState(null);
  const { id, isMine, isAi, askedBy, deletedAt, createdAt } = message;
  // An answer of the AI belongs to the person who asked.
  const isAnswerForMe = useSelector((state) => isAi && askedBy === state.session.user.id);
  const canDeleteForEveryone =
    (isMine || isAnswerForMe) &&
    !deletedAt &&
    at - new Date(createdAt).getTime() < DELETE_WINDOW_MS;

  const button = (who, label) => (
    <Button
      variant="danger"
      loading={running === who}
      loadingText="Deleting"
      disabled={running !== null}
      onClick={async () => {
        setRunning(who);
        if (await dispatch(remove(id, who))) onClose();
        else setRunning(null);
      }}
    >
      {label}
    </Button>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title="Delete message"
      actions={
        <>
          {button('me', 'Delete for me')}
          {canDeleteForEveryone && button('everyone', 'Delete for everyone')}
        </>
      }
    >
      <p>
        {canDeleteForEveryone
          ? `${isAi ? 'You asked for this answer, so you can delete it for everyone.' : 'Deleting for everyone also removes its photos and files.'} The others see that a message was deleted.`
          : 'It disappears for you only. Everyone else can still see it.'}
      </p>
    </Dialog>
  );
}
