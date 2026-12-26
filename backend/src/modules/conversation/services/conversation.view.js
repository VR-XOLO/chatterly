import {
  AI_SENDER,
  isAiMessage,
  toFileNames,
  toSystemView,
} from '../../message/services/message.service.js';
import { findUsersByIds, toPublicUser } from '../../user/services/user.service.js';
import { Member } from '../models/member.model.js';
import { sameId } from './conversation.store.js';

export const otherIn = (conversation, userId) =>
  conversation.directKey.split(':').find((id) => !sameId(id, userId));

/** How far everyone else has got, as { deliveredSeq, readSeq }. */
export function reachedByOthers(members, userId) {
  const others = members.filter((m) => !sameId(m.userId, userId));
  const lowest = (field) => (others.length ? Math.min(...others.map((m) => m[field])) : 0);
  return { deliveredSeq: lowest('lastDeliveredSeq'), readSeq: lowest('lastReadSeq') };
}

/** Builds what one member sees. The same chat looks different from the other side. */
export function createConversationViews({ realtime }) {
  /** Loads everything the views of these chats need, for any of their members. */
  async function load(conversations) {
    const members = await Member.find({
      conversationId: { $in: conversations.map((c) => c._id) },
      leftAt: null,
    }).lean();
    const shown = conversations.flatMap(({ directKey, lastMessage }) => [
      ...(directKey?.split(':') ?? []),
      ...(lastMessage ? [lastMessage.senderId, ...(lastMessage.system?.userIds ?? [])] : []),
    ]);
    const people = await findUsersByIds([...new Set(shown.map(String))]);
    return {
      personById: new Map(people.map((person) => [String(person._id), person])),
      membersOf: Map.groupBy(members, (m) => String(m.conversationId)),
    };
  }

  function lastMessageView(lastMessage, personById, me) {
    if (!lastMessage) return null;
    const { seq, senderId, type, text, system, attachments, isDeleted, createdAt } = lastMessage;
    const systemView = type === 'system' ? toSystemView(system) : undefined;
    const isHidden = me?.hiddenSeq === seq;
    const sender = isAiMessage(lastMessage) ? AI_SENDER : String(senderId);
    const ids = [sender, ...(systemView?.userIds ?? [])];
    return {
      seq,
      senderId: sender,
      type: type ?? 'text',
      text: isHidden ? '' : (text ?? ''),
      isHidden,
      isDeleted: Boolean(isDeleted),
      system: systemView,
      attachments: isHidden ? [] : toFileNames(attachments),
      // The chat list needs only these, not every member of every group.
      names: Object.fromEntries(
        ids.map((id) => [id, id === AI_SENDER ? 'AI' : personById.get(id)?.name]),
      ),
      createdAt,
    };
  }

  function directFields(conversation, userId, personById) {
    const person = personById.get(otherIn(conversation, userId));
    const offline = { isOnline: false, since: person.lastSeenAt };
    return {
      person: toPublicUser(person),
      // Nobody learns this before their request is accepted.
      presence:
        conversation.request.status === 'accepted'
          ? (realtime.presenceOf(String(person._id)) ?? offline)
          : null,
    };
  }

  const groupFields = ({ name, description, avatar }, members, me) => ({
    person: null,
    presence: null,
    name,
    description: description ?? '',
    avatarUrl: avatar?.url ?? null,
    memberCount: members.length,
    role: me?.role,
  });

  function build(conversation, userId, { personById, membersOf }) {
    const { request } = conversation;
    const isAccepted = request.status === 'accepted';
    const members = membersOf.get(String(conversation._id)) ?? [];
    const me = members.find((m) => sameId(m.userId, userId));
    return {
      id: String(conversation._id),
      type: conversation.type,
      ...(conversation.type === 'group'
        ? groupFields(conversation, members, me)
        : directFields(conversation, userId, personById)),
      // The sender of a declined request is not told, it just stays pending.
      status: isAccepted ? 'accepted' : 'pending',
      isAiOn: Boolean(conversation.ai?.isOn),
      isRequester: sameId(request.requestedBy, userId),
      lastMessage: lastMessageView(conversation.lastMessage, personById, me),
      lastMessageAt: conversation.lastMessageAt,
      // Positions only ever grow, so late updates cannot confuse a browser.
      lastSeq: conversation.lastSeq,
      lastReadSeq: me?.lastReadSeq ?? 0,
      lastDeliveredSeq: me?.lastDeliveredSeq ?? 0,
      ...(isAccepted ? reachedByOthers(members, userId) : { deliveredSeq: 0, readSeq: 0 }),
      updatedAt: conversation.updatedAt,
    };
  }

  async function toViews(conversations, userId) {
    const data = await load(conversations);
    return conversations.map((conversation) => build(conversation, userId, data));
  }

  return {
    toViews,
    toView: async (conversation, userId) => (await toViews([conversation], userId))[0],
    /** One chat as each of its members sees it now: [{ userId, view }]. */
    async forEachMember(conversation) {
      const data = await load([conversation]);
      return (data.membersOf.get(String(conversation._id)) ?? []).map(({ userId }) => ({
        userId: String(userId),
        view: build(conversation, userId, data),
      }));
    },
  };
}
