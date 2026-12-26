import { z } from 'zod';
import { messageFields } from '../message/message.validation.js';

export const askBody = z.object(messageFields);
export const listQuery = z.object({ before: z.coerce.number().int().min(1).optional() });
export const regenerateBody = z.object({ turnId: z.string().regex(/^[0-9a-f]{24}$/) });
export const stopBody = z.object({ replyId: z.uuid() });
