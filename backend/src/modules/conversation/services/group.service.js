import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { AppError } from '../../../utils/AppError.js';
import { findByClientId } from '../../message/services/message.service.js';
import { findUsersByIds, toPublicUser } from '../../user/services/user.service.js';
import { MAX_MEMBERS } from '../conversation.validation.js';
import { Conversation } from '../models/conversation.model.js';
import { Member } from '../models/member.model.js';
import {
  activeMembers,
  addMessage,
  directKeyOf,
  findForMember,
  notFound,
  sameId,
} from './conversation.store.js';

const DUPLICATE_KEY = 11000;

const isAdmin = (member) => member.role === 'admin';

const tooManyMembers = () =>
  new AppError(400, 'GROUP_FULL', `A group can have up to ${MAX_MEMBERS} members`);

/** Being added to a group by a stranger would get around chat requests. */
async function requireContacts(userId, otherIds, session) {
  const count = await Conversation.countDocuments({
    directKey: { $in: otherIds.map((id) => directKeyOf(userId, id)) },
    'request.status': 'accepted',
  }).session(session);
  if (count !== otherIds.length) {
    throw new AppError(403, 'NOT_A_CONTACT', 'You can only add people you already chat with');
  }
}

export function createGroupService({ announcer, views }) {
  /**
   * Runs one change to a group in a transaction. work gets the current members and a function
   * that stores a system message. It may return who joined or was removed.
   */
  async function change(actorId, id, { adminOnly }, work) {
    const result = await mongoose.connection.transaction(async (session) => {
      const members = await activeMembers(id, session);
      const me = members.find((m) => sameId(m.userId, actorId));
      let conversation = me && (await Conversation.findById(id).session(session));
      if (!conversation) throw notFound();
      if (conversation.type !== 'group') {
        throw new AppError(400, 'NOT_A_GROUP', 'This only works in groups');
      }
      if (adminOnly && !isAdmin(me)) {
        throw new AppError(403, 'ADMINS_ONLY', 'Only admins of this group can do this');
      }
      const messages = [];
      const say = async (system) => {
        const written = await addMessage({
          conversationId: id,
          senderId: actorId,
          clientId: randomUUID(),
          system,
          session,
        });
        conversation = written.conversation;
        messages.push(written.message);
        return written.message.seq;
      };
      const outcome = await work({ conversation, members, me, say, session });
      return { ...outcome, conversation, messages };
    });

    if (result.messages.length > 0) {
      const joined = new Set(result.joined?.map(String));
      await announcer.messagesAdded({
        ...result,
        eventFor: (userId) => (joined.has(userId) ? 'conversation:new' : 'conversation:updated'),
      });
    }
    return result;
  }

  const asAdmin = (actorId, id, work) => change(actorId, id, { adminOnly: true }, work);
  const setFields = (id, fields, session) =>
    Conversation.updateOne({ _id: id }, { $set: fields }, { session });
  const setRole = (member, role, session) =>
    Member.updateOne({ _id: member._id }, { role }, { session });
  const setLeft = (member, session) =>
    Member.updateOne({ _id: member._id }, { leftAt: new Date(), role: 'member' }, { session });

  function findMember(members, userId) {
    const member = members.find((m) => sameId(m.userId, userId));
    if (!member) throw new AppError(404, 'NOT_A_MEMBER', 'This person is not in the group');
    return member;
  }

  const viewFor = (userId, { conversation }) => views.toView(conversation, userId);

  return {
    /** The people someone may add to a group. */
    async listContacts(userId) {
      const chats = await Conversation.find(
        {
          _id: {
            $in: (await Member.find({ userId }, 'conversationId').lean()).map(
              (m) => m.conversationId,
            ),
          },
          type: 'direct',
          'request.status': 'accepted',
        },
        'directKey',
      ).lean();
      const ids = chats.flatMap((c) => c.directKey.split(':')).filter((id) => !sameId(id, userId));
      const people = await findUsersByIds(ids);
      return people.map(toPublicUser).sort((a, b) => a.name.localeCompare(b.name));
    },

    /** clientId makes repeating the request safe, as with messages. */
    async create(userId, { name, memberIds, clientId, avatar }) {
      const others = [...new Set(memberIds)].filter((id) => !sameId(id, userId));
      if (others.length === 0) {
        throw new AppError(400, 'NO_MEMBERS', 'Choose at least one other person');
      }
      if (others.length >= MAX_MEMBERS) throw tooManyMembers();

      const findRepeat = async () => {
        const sent = await findByClientId(userId, clientId);
        if (!sent) return null;
        const { conversation } = await findForMember(sent.conversationId, userId);
        return views.toView(conversation, userId);
      };
      const repeat = await findRepeat();
      if (repeat) return repeat;

      let created;
      try {
        created = await mongoose.connection.transaction(async (session) => {
          await requireContacts(userId, others, session);
          const [group] = await Conversation.create(
            [
              {
                type: 'group',
                name,
                ...(avatar && { avatar }),
                request: { status: 'accepted', requestedBy: userId },
                lastMessageAt: new Date(),
              },
            ],
            { session },
          );
          await Member.create(
            [userId, ...others].map((id) => ({
              conversationId: group._id,
              userId: id,
              role: sameId(id, userId) ? 'admin' : 'member',
            })),
            { session, ordered: true },
          );
          return addMessage({
            conversationId: group._id,
            senderId: userId,
            clientId,
            system: { event: 'created', name },
            session,
          });
        });
      } catch (err) {
        const stored = err.code === DUPLICATE_KEY ? await findRepeat() : null;
        if (stored) return stored;
        throw err;
      }
      await announcer.messagesAdded({
        conversation: created.conversation,
        messages: [created.message],
        joined: [userId, ...others],
        eventFor: () => 'conversation:new',
      });
      return viewFor(userId, created);
    },

    async update(actorId, id, fields) {
      const result = await asAdmin(actorId, id, async ({ conversation, say, session }) => {
        await setFields(id, fields, session);
        if (fields.name !== undefined && fields.name !== conversation.name) {
          await say({ event: 'renamed', name: fields.name });
        }
        if (
          fields.description !== undefined &&
          fields.description !== (conversation.description ?? '')
        ) {
          await say({ event: 'description' });
        }
      });
      return viewFor(actorId, result);
    },

    /** avatar is { publicId, url } or null. Also returns the publicId it replaced, if any. */
    async setAvatar(actorId, id, avatar) {
      const result = await asAdmin(actorId, id, async ({ conversation, say, session }) => {
        const replaced = conversation.avatar?.publicId ?? null;
        if (!avatar && !replaced) return { replaced };
        await Conversation.updateOne(
          { _id: id },
          avatar ? { $set: { avatar } } : { $unset: { avatar: 1 } },
          { session },
        );
        await say({ event: avatar ? 'photo' : 'photoRemoved' });
        return { replaced };
      });
      return { conversation: await viewFor(actorId, result), replaced: result.replaced };
    },

    /** Everyone in the group, and the names of people who used to be. */
    async listMembers(userId, id) {
      await findForMember(id, userId);
      const all = await Member.find({ conversationId: id }).sort({ joinedAt: 1, _id: 1 }).lean();
      const people = await findUsersByIds(all.map((m) => m.userId));
      const byId = new Map(people.map((p) => [String(p._id), toPublicUser(p)]));
      const known = all.filter((m) => byId.has(String(m.userId)));
      return {
        members: known
          .filter((m) => !m.leftAt)
          .map((m) => ({ ...byId.get(String(m.userId)), role: m.role })),
        former: known.filter((m) => m.leftAt).map((m) => byId.get(String(m.userId))),
      };
    },

    async addMembers(actorId, id, userIds) {
      const result = await asAdmin(actorId, id, async ({ members, say, session }) => {
        const present = new Set(members.map((m) => String(m.userId)));
        const joined = [...new Set(userIds)].filter((userId) => !present.has(userId));
        if (joined.length === 0) return {};
        if (members.length + joined.length > MAX_MEMBERS) throw tooManyMembers();
        await requireContacts(actorId, joined, session);

        const seq = await say({ event: 'added', userIds: joined });
        const fresh = {
          role: 'member',
          // They see who added them, and nothing from before.
          joinedSeq: seq,
          joinedAt: new Date(),
          leftAt: null,
          lastReadSeq: seq - 1,
          lastDeliveredSeq: seq - 1,
        };
        await Member.bulkWrite(
          joined.map((userId) => ({
            updateOne: {
              filter: { conversationId: id, userId },
              update: { $set: fresh },
              upsert: true,
            },
          })),
          { session },
        );
        return { joined };
      });
      return viewFor(actorId, result);
    },

    async removeMember(actorId, id, userId) {
      if (sameId(actorId, userId)) {
        throw new AppError(400, 'OWN_ACCOUNT', 'Leave the group instead of removing yourself');
      }
      const result = await asAdmin(actorId, id, async ({ members, say, session }) => {
        await setLeft(findMember(members, userId), session);
        await say({ event: 'removed', userIds: [userId] });
        return { removed: [userId] };
      });
      return viewFor(actorId, result);
    },

    async setRole(actorId, id, userId, role) {
      const result = await asAdmin(actorId, id, async ({ members, say, session }) => {
        const member = findMember(members, userId);
        if (member.role === role) return;
        if (role === 'member' && members.filter(isAdmin).length === 1) {
          throw new AppError(409, 'LAST_ADMIN', 'Make someone else an admin first');
        }
        await setRole(member, role, session);
        await say({ event: role === 'admin' ? 'promoted' : 'demoted', userIds: [userId] });
      });
      return viewFor(actorId, result);
    },

    async leave(userId, id) {
      await change(userId, id, { adminOnly: false }, async ({ members, me, say, session }) => {
        const others = members.filter((m) => m !== me);
        await setLeft(me, session);
        await say({ event: 'left' });
        // A group always has someone who can manage it.
        if (others.length > 0 && !others.some(isAdmin)) {
          await setRole(others[0], 'admin', session);
          await say({ event: 'inherited', userIds: [String(others[0].userId)] });
        }
        return { removed: [userId] };
      });
    },
  };
}
