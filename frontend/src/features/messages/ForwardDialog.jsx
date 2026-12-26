import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Input } from '../../components/Input.jsx';
import { summarize } from '../../lib/files.js';
import {
  useGetConversationsQuery,
  useLazyGetConversationsQuery,
} from '../conversations/conversationsApi.js';
import { conversationsReceived, faceOf, selectList } from '../conversations/conversationsSlice.js';
import { toastShown } from '../toast/toastSlice.js';
import { useForwardMutation } from './messagesApi.js';

const MAX_CHATS = 5;

export function ForwardDialog({ message, onClose }) {
  const dispatch = useDispatch();
  const chats = useSelector((state) => selectList(state, 'chats'));
  const { data } = useGetConversationsQuery({ filter: 'chats' });
  const [loadMore, more] = useLazyGetConversationsQuery();
  const cursor = more.data ? more.data.nextCursor : data?.nextCursor;
  const [forward, { isLoading, error }] = useForwardMutation();
  const [text, setText] = useState('');
  const [picked, setPicked] = useState([]);
  // One per chat, kept for a second try, so that nobody gets the message twice.
  const [clientIds] = useState(() => new Map());

  const query = text.trim().toLowerCase();
  const shown = chats.filter(
    (chat) => chat.status === 'accepted' && faceOf(chat).name.toLowerCase().includes(query),
  );
  const isFull = picked.length === MAX_CHATS;

  const send = async () => {
    const targets = picked.map((conversationId) => {
      if (!clientIds.has(conversationId)) clientIds.set(conversationId, crypto.randomUUID());
      return { conversationId, clientId: clientIds.get(conversationId) };
    });
    const result = await forward({ id: message.id, targets });
    if (result.error) return;
    dispatch(conversationsReceived(result.data.conversations));
    const [first] = result.data.conversations;
    const where = picked.length === 1 ? faceOf(first).name : `${picked.length} chats`;
    dispatch(toastShown({ message: `Forwarded to ${where}` }));
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Forward message"
      actions={
        <Button
          variant="primary"
          disabled={picked.length === 0}
          loading={isLoading}
          loadingText="Forwarding"
          onClick={send}
        >
          Forward
        </Button>
      }
    >
      <p className="mb-4 line-clamp-2 rounded-md bg-panel px-2.5 py-1.5 wrap-anywhere">
        {summarize(message)}
      </p>
      <Input
        label="Find a chat"
        autoComplete="off"
        data-autofocus
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <p role="status" className="mt-2 min-h-5 text-sm text-muted">
        {shown.length === 0
          ? 'No chat has this name'
          : `${picked.length} of up to ${MAX_CHATS} chats chosen`}
      </p>
      <ul className="mt-1 max-h-64 divide-y divide-line overflow-y-auto">
        {shown.map((chat) => {
          const { name, avatarUrl } = faceOf(chat);
          const isPicked = picked.includes(chat.id);
          return (
            <li key={chat.id}>
              <label className="flex cursor-pointer items-center gap-2.5 px-2 py-2 hover:bg-panel">
                <Avatar name={name} src={avatarUrl} size="sm" />
                <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                <input
                  type="checkbox"
                  className="size-4.5 shrink-0 accent-accent"
                  checked={isPicked}
                  disabled={isFull && !isPicked}
                  onChange={() =>
                    setPicked(
                      isPicked ? picked.filter((id) => id !== chat.id) : [...picked, chat.id],
                    )
                  }
                />
              </label>
            </li>
          );
        })}
      </ul>
      {cursor && (
        <Button
          className="mt-3 w-full"
          loading={more.isFetching}
          loadingText="Loading"
          onClick={() => loadMore({ filter: 'chats', cursor })}
        >
          Show older chats
        </Button>
      )}
      <p role="alert" className="mt-2 text-error empty:hidden">
        {error?.message}
      </p>
    </Dialog>
  );
}
