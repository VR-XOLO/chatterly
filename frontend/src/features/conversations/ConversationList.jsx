import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { NavLink, useLocation } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { cn } from '../../lib/cn.js';
import { formatListTime } from '../../lib/format.js';
import { summarize } from '../../lib/files.js';
import { useIsWide } from '../../lib/hooks.js';
import { AI_ID } from '../ai/mention.js';
import { Receipt } from '../messages/Receipt.jsx';
import { receiptOf } from '../messages/receiptOf.js';
import { usePresenceText } from '../presence/usePresenceText.js';
import { systemText } from '../groups/systemText.js';
import { selectTypingText } from '../typing/typingSlice.js';
import { useGetConversationsQuery, useLazyGetConversationsQuery } from './conversationsApi.js';
import { rowStyles } from './rowStyles.js';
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

function Row({ conversation, keepsInfoOpen }) {
  const { name, avatarUrl } = faceOf(conversation);
  const unreadCount = unreadIn(conversation);
  const presenceText = usePresenceText(conversation);
  const path = pathOf(conversation);

  return (
    <li>
      <NavLink
        to={keepsInfoOpen && conversation.status === 'accepted' ? `${path}/info` : path}
        className={({ isActive }) => rowStyles(isActive)}
      >
        <span className="relative shrink-0">
          <Avatar name={name} src={avatarUrl} />
          {presenceText === 'online' && (
            <span className="absolute -right-1 -bottom-1 size-4 rounded-full border-3 border-surface bg-online" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 flex-1 truncate">
              <span className="font-semibold">{name}</span>
              {presenceText === 'online' && <span className="sr-only"> online</span>}
            </span>
            <span className="shrink-0 text-sm text-muted">
              {formatListTime(conversation.lastMessageAt)}
            </span>
          </span>
          <span className="flex min-h-6 items-center justify-between gap-2">
            <span
              className={cn('truncate text-sm', unreadCount > 0 ? 'font-semibold' : 'text-muted')}
            >
              <Preview conversation={conversation} />
            </span>
            {unreadCount > 0 && (
              <span className="min-w-5.5 rounded-md bg-badge px-1.5 text-center text-xs leading-5.5 font-bold text-on-badge">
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

const SHOWS = {
  all: () => true,
  unread: (conversation) => unreadIn(conversation) > 0,
  groups: isGroup,
};

function matches(conversation, query) {
  const { name, username = '' } = faceOf(conversation);
  const wanted = query.toLowerCase();
  return name.toLowerCase().includes(wanted) || username.toLowerCase().includes(wanted);
}

/** query and show narrow the list down. show is "all", "unread" or "groups". */
export function ConversationList({ filter, empty, query = '', show = 'all' }) {
  const conversations = useSelector((state) => selectList(state, filter));
  const { data, error, isLoading, refetch } = useGetConversationsQuery({ filter });
  const [loadMore, more] = useLazyGetConversationsQuery();
  const isWide = useIsWide();
  const keepsInfoOpen = useLocation().pathname.endsWith('/info') && isWide;
  // Undefined until "Show older" is used, then whatever the newest page says.
  const [olderCursor, setOlderCursor] = useState();
  const cursor = olderCursor === undefined ? data?.nextCursor : olderCursor;

  const showOlder = useCallback(
    () =>
      loadMore({ filter, cursor }).then(({ data: page }) => {
        if (page) setOlderCursor(page.nextCursor);
      }),
    [loadMore, filter, cursor],
  );

  // The server sends the chats in pages. A search has to look through all of them.
  const isNarrowed = query !== '' || show !== 'all';
  const isSearchingOn = isNarrowed && Boolean(cursor) && !more.error;
  useEffect(() => {
    if (isSearchingOn) showOlder();
  }, [isSearchingOn, showOlder]);
  const shown = conversations.filter((c) => SHOWS[show](c) && matches(c, query));

  if (error && conversations.length === 0) {
    return (
      <div className="p-4">
        <p className="mb-3">{error.message}</p>
        <Button onClick={refetch}>Try again</Button>
      </div>
    );
  }
  if (conversations.length === 0) {
    return <div className="p-3 text-muted">{isLoading ? 'Loading' : empty}</div>;
  }
  return (
    <>
      <ul className="space-y-0.5">
        {shown.map((conversation) => (
          <Row key={conversation.id} conversation={conversation} keepsInfoOpen={keepsInfoOpen} />
        ))}
      </ul>
      {isNarrowed && (
        <p role="status" className="p-3 text-muted empty:hidden">
          {isSearchingOn && 'Searching'}
          {!isSearchingOn && shown.length === 0 && 'No chats match.'}
        </p>
      )}
      {cursor && !isSearchingOn && (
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
