import { isSameDay } from '../../lib/format.js';

const GROUP_GAP_MS = 5 * 60_000;

/**
 * Turns messages into what the list draws. readUpTo is the read position from before the
 * new messages, or null when there is nothing to point out.
 */
export function buildRows({ items, outbox, hasOlder, myId, readUpTo }) {
  const all = [...items, ...outbox.map((message) => ({ ...message, senderId: myId }))];
  const continues = (a, b) =>
    Boolean(a && b) &&
    a.type !== 'system' &&
    b.type !== 'system' &&
    a.senderId === b.senderId &&
    new Date(b.createdAt) - new Date(a.createdAt) < GROUP_GAP_MS &&
    isSameDay(a.createdAt, b.createdAt);

  // Messages someone deleted for themselves stay in the list, because it counts on numbers
  // without gaps. Their neighbours look past them.
  const visible = all.filter((message) => !message.isHidden);
  const placeOf = new Map(visible.map((message, place) => [message, place]));

  let isUnreadMarked = readUpTo === null;
  return all.map((message) => {
    if (message.isHidden) return { key: message.clientId, isHidden: true, status: 'sent' };
    const place = placeOf.get(message);
    const isMine = message.senderId === myId;
    const isFirstUnread = !isUnreadMarked && !isMine && message.seq > readUpTo;
    isUnreadMarked ||= isFirstUnread;
    const previous = visible[place - 1];
    return {
      // The same before and after sending, so the message does not flicker when confirmed.
      key: message.clientId,
      id: message.id,
      seq: message.seq,
      senderId: message.senderId,
      system: message.system,
      text: message.text,
      attachments: message.attachments ?? [],
      reactions: message.reactions ?? [],
      replyTo: message.replyTo,
      isForwarded: message.isForwarded,
      editedAt: message.editedAt,
      deletedAt: message.deletedAt,
      createdAt: message.createdAt,
      status: message.status ?? 'sent',
      isMine,
      isFirstUnread,
      // While older messages exist, the day of the first one may have started before it.
      isNewDay: previous ? !isSameDay(previous.createdAt, message.createdAt) : !hasOlder,
      isGroupStart: !continues(previous, message),
      isGroupEnd: !continues(message, visible[place + 1]),
    };
  });
}
