import { z } from 'zod';
import { visibleName } from '../user/user.validation.js';
import { messageFields } from '../message/message.validation.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'This is not a valid id');

export const MAX_MEMBERS = 100;

const groupName = visibleName('Give the group a name');
// More than can fit is refused by the service, with a message meant for people.
const userIds = z.array(id).min(1, 'Choose at least one person').max(500);
const publicId = z.string().max(300);

export const groupBody = z.object({
  name: groupName,
  memberIds: userIds,
  clientId: z.uuid(),
  photoId: publicId.optional(),
});
export const groupChanges = z
  .object({
    name: groupName,
    description: z.string().trim().max(500, 'Use 500 characters or fewer'),
  })
  .partial();
export const photoBody = z.object({ publicId });
export const membersBody = z.object({ userIds });
export const roleBody = z.object({ role: z.enum(['admin', 'member']) });
export const aiBody = z.object({ isOn: z.boolean() });
export const aiStopBody = z.object({ replyId: z.uuid() });
export const summaryBody = z
  .object({ after: z.number().int().min(0), upTo: z.number().int().min(1) })
  .refine(({ after, upTo }) => after < upTo, {
    path: ['upTo'],
    message: 'This has to come after the start',
  });
export const memberParams = z.object({ id, userId: id });

export const idParams = z.object({ id });
export const personParams = z.object({ userId: id });
export const directBody = z.object({ userId: id, ...messageFields });
export const readBody = z.object({ seq: z.number().int().min(1) });
export const deliveredEvent = z.object({ id, seq: z.number().int().min(1) });
export const typingEvent = z.object({ id });
export const listQuery = z.object({
  filter: z.enum(['chats', 'requests']).default('chats'),
  cursor: z
    .string()
    .regex(/^\d{1,15}_[0-9a-f]{24}$/)
    .optional(),
});
