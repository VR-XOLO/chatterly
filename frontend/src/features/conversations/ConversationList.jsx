import { useState } from 'react';
import { useSelector } from 'react-redux';
import { NavLink } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { cn } from '../../lib/cn.js';
import { formatListTime } from '../../lib/format.js';
import { summarize } from '../../lib/files.js';
import { AI_ID } from '../ai/mention.js';
import { Receipt } from '../messages/Receipt.jsx';
import { receiptOf } from '../messages/receiptOf.js';
import { usePresenceText } from '../presence/usePresenceText.js';
import { systemText } from '../groups/systemText.js';
import { selectTypingText } from '../typing/typingSlice.js';
import { useGetConversationsQuery, useLazyGetConversationsQuery } from './conversationsApi.js';
import { faceOf, isGroup, pathOf, selectList, unreadIn } from './conversationsSlice.js';

/** The second line of a row: who is typing, or the last message. */
function Preview({ conversation }) {
  const myId = useSelector((state) => state.session.user.id);
  const typingText = useSelector((state) => selectTypingText(state, conversation.id));
  const { lastMessage } = conversation;

  if (typingText) return <span className="text-link">{typingText}</span>;
  if (!lastMessage) return null;
  const nameOf = (id) => lastMessage.names?.[id] ?? 'Someone';
  if (lastMessage.system) return systemText(lastMessage, { myId, nameOf });
  if (lastMessage.senderId === myId) {
    return (
      <>
        <Receipt value={receiptOf(conversation, lastMessage.seq)} /> You: {summarize(lastMessage)}
      </>
    );
  }
  return isGroup(conversation) || lastMessage.senderId === AI_ID
    ? `${nameOf(lastMessage.senderId)}: ${summarize(lastMessage)}`
    : summarize(lastMessage);
}

function Row({ conversation }) {
  const { name, avatarUrl } = faceOf(conversation);
  const unreadCount = unreadIn(conversation);
  const presenceText = usePresenceText(conversation);

  return (
    <li>
      <NavLink
        to={pathOf(conversation)}
        className={({ isActive }) =>
          cn(
            'flex items-center gap-2.5 border-b border-line px-3 py-2 -outline-offset-2',
            isActive ? 'bg-selected' : 'hover:bg-panel',
          )
        }
      >
        <Avatar name={name} src={avatarUrl} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 flex-1 truncate">
              <span className="font-semibold">{name}</span>
              {presenceText === 'online' && <span className="text-sm text-muted"> online</span>}
            </span>
            <span className="shrink-0 text-sm text-muted">
              {formatListTime(conversation.lastMessageAt)}
            </span>
          </span>
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-muted">
              <Preview conversation={conversation} />
            </span>
            {unreadCount > 0 && (
              <span className="rounded-sm bg-accent px-1.5 text-xs leading-5 font-bold text-on-accent">
                {unreadCount}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </span>
        </span>
      </NavLink>
    </li>
  );
}

export function ConversationList({ filter, empty }) {
  const conversations = useSelector((state) => selectList(state, filter));
  const { data, error, isLoading, refetch } = useGetConversationsQuery({ filter });
  const [loadMore, more] = useLazyGetConversationsQuery();
  // Undefined until "Show older" is used, then whatever the newest page says.
  const [olderCursor, setOlderCursor] = useState();
  const cursor = olderCursor === undefined ? data?.nextCursor : olderCursor;

  const showOlder = async () => {
    const result = await loadMore({ filter, cursor });
    if (result.data) setOlderCursor(result.data.nextCursor);
  };

  if (error && conversations.length === 0) {
    return (
      <div className="p-4">
        <p className="mb-3">{error.message}</p>
        <Button onClick={refetch}>Try again</Button>
      </div>
    );
  }
  if (conversations.length === 0) {
    return <div className="p-4 text-muted">{isLoading ? 'Loading' : empty}</div>;
  }
  return (
    <>
      <ul>
        {conversations.map((conversation) => (
          <Row key={conversation.id} conversation={conversation} />
        ))}
      </ul>
      {cursor && (
        <div className="p-3">
          <Button
            className="w-full"
            loading={more.isFetching}
            loadingText="Loading"
            onClick={showOlder}
          >
            Show older
          </Button>
          {more.error && <p className="mt-2 text-sm text-error">{more.error.message}</p>}
        </div>
      )}
    </>
  );
}
