import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Virtuoso } from 'react-virtuoso';
import { Button } from '../../components/Button.jsx';
import { WakingNotice } from '../../components/WakingNotice.jsx';
import { useWindowFocus } from '../../lib/hooks.js';
import { summarize } from '../../lib/files.js';
import { isGroup } from '../conversations/conversationsSlice.js';
import { systemText } from '../groups/systemText.js';
import { useNames } from '../groups/useNames.js';
import { toastShown } from '../toast/toastSlice.js';
import { ConversationPhotos } from './ConversationPhotos.jsx';
import { MessageInfoDialog } from './MessageInfoDialog.jsx';
import { loadOlder, openConversation, reach, read, retry } from './messageActions.js';
import { MessageRow } from './MessageRow.jsx';
import { receiptOf } from './receiptOf.js';
import { messagesActions, selectMessages } from './messagesSlice.js';
import { useMessageActions } from './useMessageActions.jsx';
import { buildRows } from './rows.js';

function ListStart({ context: { hasOlder, older, onLoadOlder } }) {
  if (!hasOlder) return <div className="h-3" />;
  return (
    <div className="flex min-h-12 items-center justify-center text-sm text-muted">
      {older === 'failed' ? <Button onClick={onLoadOlder}>Load older messages</Button> : 'Loading'}
    </div>
  );
}

const components = { Header: ListStart };

/** Only draws the messages near the visible part, so long conversations stay fast. */
function LoadedMessages({ conversation, entry, canRead }) {
  const dispatch = useDispatch();
  const list = useRef(null);
  const myId = useSelector((state) => state.session.user.id);
  const { id, lastSeq, lastReadSeq } = conversation;
  const nameOf = useNames(conversation);
  const inGroup = isGroup(conversation);
  const whoIs = (userId) => (userId === myId ? 'You' : nameOf(userId));
  const [infoFor, setInfoFor] = useState(null);
  const [openPhoto, setOpenPhoto] = useState(null);
  const { items, outbox, hasOlder, older } = entry;
  const actions = useMessageActions({ conversation, items, myId, nameOf });
  const [highlighted, setHighlighted] = useState(null);

  const jumpTo = async (seq) => {
    const index = await dispatch(reach(id, seq));
    if (index === -1) {
      dispatch(toastShown({ message: 'The original message cannot be shown' }));
      return;
    }
    // Older messages may just have been added. The list needs a moment to measure them.
    setTimeout(() => list.current?.scrollToIndex({ index, align: 'center' }), 50);
    setHighlighted(seq);
    setTimeout(() => setHighlighted((now) => (now === seq ? null : now)), 2_000);
  };

  const isFocused = useWindowFocus();
  const [isAtBottom, setAtBottom] = useState(false);
  const isReading = canRead && isFocused && isAtBottom;

  const newestSeq = items.at(-1)?.seq ?? 0;
  const newestReceived = items.findLast((message) => message.senderId !== myId);
  const hasUnread = (newestReceived?.seq ?? 0) > lastReadSeq;
  // Announced to screen readers when it arrived after the conversation was opened.
  const [openedAtSeq] = useState(newestSeq);

  // Where "New messages" goes. It stays after reading, and moves when more arrives unseen.
  const [readUpTo, setReadUpTo] = useState(null);
  if (canRead && hasUnread && !isReading && readUpTo !== lastReadSeq) setReadUpTo(lastReadSeq);
  if (outbox.length > 0 && !hasUnread && readUpTo !== null) setReadUpTo(null);

  useEffect(() => {
    if (isReading && hasUnread) dispatch(read(id, newestSeq));
  }, [dispatch, id, isReading, hasUnread, newestSeq]);

  // A reaction or an edit can make the last message taller. Stay at the end if it was visible.
  const lastChange = items.at(-1)?.updatedAt;
  useEffect(() => {
    list.current?.autoscrollToBottom();
  }, [lastChange]);

  const rows = useMemo(
    () => buildRows({ items, outbox, hasOlder, myId, readUpTo }),
    [items, outbox, hasOlder, myId, readUpTo],
  );
  const [startAt] = useState(() => {
    const unread = rows.findIndex((row) => row.isFirstUnread);
    // With unread messages further back than this page, start at the end like any other chat.
    const isWholeGapLoaded = unread > 0 || (unread === 0 && !hasOlder);
    return isWholeGapLoaded
      ? { index: unread, align: 'start' }
      : { index: Math.max(rows.length - 1, 0), align: 'end' };
  });
  const unreadCount = lastSeq - lastReadSeq;

  return (
    <div className="relative min-h-0 flex-1">
      <Virtuoso
        ref={list}
        role="region"
        aria-label="Messages"
        data={rows}
        context={{ hasOlder, older, onLoadOlder: () => dispatch(loadOlder(id)) }}
        components={components}
        computeItemKey={(_index, row) => row.key}
        // Messages are numbered without gaps, so the first number tells the list how many were
        // added on top, and it can stay where it is.
        firstItemIndex={items[0]?.seq ?? 1}
        initialTopMostItemIndex={startAt}
        // The height of a one-line message. Without it, the first row decides, and jumps miss.
        defaultItemHeight={36}
        alignToBottom
        increaseViewportBy={600}
        atBottomThreshold={40}
        atBottomStateChange={setAtBottom}
        startReached={() => older !== 'failed' && dispatch(loadOlder(id))}
        followOutput={(wasAtBottom) => wasAtBottom || rows.at(-1)?.status !== 'sent'}
        itemContent={(_index, row) => (
          <MessageRow
            row={row}
            receipt={receiptOf(conversation, row.seq)}
            senderName={nameOf(row.senderId)}
            showName={inGroup}
            systemMessage={row.system && systemText(row, { myId, nameOf })}
            onShowInfo={inGroup ? setInfoFor : undefined}
            onOpenPhoto={setOpenPhoto}
            onOpenMenu={actions.openMenu}
            onOpenReactions={actions.openReactions}
            onJump={jumpTo}
            quotedName={row.replyTo && whoIs(row.replyTo.senderId)}
            isHighlighted={row.seq !== undefined && row.seq === highlighted}
            onRetry={() => dispatch(retry(id))}
            onRemove={(clientId) => dispatch(messagesActions.unsentRemoved({ id, clientId }))}
          />
        )}
      />
      {!isAtBottom && (
        <Button
          className="absolute right-4 bottom-3 shadow-pop"
          onClick={() => list.current.scrollToIndex({ index: 'LAST', align: 'end' })}
        >
          {canRead && unreadCount > 0 ? `${unreadCount} new, jump to latest` : 'Jump to latest'}
        </Button>
      )}
      <p aria-live="polite" className="sr-only">
        {newestReceived?.seq > openedAtSeq &&
          (newestReceived.system
            ? systemText(newestReceived, { myId, nameOf })
            : `${nameOf(newestReceived.senderId)}: ${summarize(newestReceived)}`)}
      </p>
      {actions.elements}
      {openPhoto && (
        <ConversationPhotos
          messages={items}
          picked={openPhoto}
          nameOf={whoIs}
          onClose={() => setOpenPhoto(null)}
        />
      )}
      {infoFor && <MessageInfoDialog message={infoFor} onClose={() => setInfoFor(null)} />}
    </div>
  );
}

/** The messages of one conversation. Set canRead when looking at them marks them as read. */
export function MessageList({ conversation, canRead }) {
  const dispatch = useDispatch();
  const { id } = conversation;
  const entry = useSelector((state) => selectMessages(state, id));

  useEffect(() => {
    dispatch(openConversation(id));
    return () => dispatch(messagesActions.conversationClosed(id));
  }, [dispatch, id]);

  if (entry?.status === 'ready') {
    return (
      <LoadedMessages
        key={entry.generation}
        conversation={conversation}
        entry={entry}
        canRead={canRead}
      />
    );
  }
  return (
    <div className="min-h-0 flex-1 p-4 md:px-6">
      {entry?.status === 'failed' ? (
        <>
          <p className="mb-3">{entry.error.message}</p>
          <Button onClick={() => dispatch(openConversation(id))}>Try again</Button>
        </>
      ) : (
        <WakingNotice />
      )}
    </div>
  );
}
