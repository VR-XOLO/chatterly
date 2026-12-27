import { z } from 'zod';

const messageId = z.string().regex(/^[0-9a-f]{24}$/, 'This is not a valid id');

export const messageFields = {
  text: z
    .string({ error: 'Write a message' })
    .trim()
    .min(1, 'Write a message')
    .max(4000, 'Use 4,000 characters or fewer'),
  clientId: z.uuid(),
};

const name = z
  .string()
  // Control characters and slashes have no place in a file name.
  .transform((value) => value.replace(/[\p{Cc}\p{Cf}/\\]/gu, ' ').trim())
  .pipe(z.string().min(1).max(200));

// Measured by the browser that recorded it. Wrong numbers only make the message look odd.
const voice = z.object({
  duration: z.number().min(0).max(600),
  peaks: z.array(z.number().int().min(0).max(100)).min(1).max(64),
});

const attachment = z.object({ publicId: z.string().max(300), name, voice: voice.optional() });

// Everyone in the chat loads these addresses, so they may lead only to KLIPY's own files.
const klipyFile = z
  .string()
  .max(500)
  .regex(
    /^https:\/\/static[12]?\.klipy\.com\/[\w./-]+(\?[\w=&.%-]*)?$/,
    'This is not a GIF of KLIPY',
  );
const side = z.number().int().min(1).max(5000);
const gif = z.object({ name, url: klipyFile, thumbUrl: klipyFile, width: side, height: side });

/** Files and GIFs can go without text. */
export const messageBody = z
  .object({
    ...messageFields,
    text: messageFields.text.or(z.string().trim().length(0)).default(''),
    attachments: z
      .array(attachment)
      .max(10, 'Send up to 10 files at once')
      .refine((all) => new Set(all.map((a) => a.publicId)).size === all.length, 'Sent twice')
      .default([]),
    gif: gif.optional(),
    replyToId: messageId.optional(),
  })
  .refine(({ text, attachments, gif }) => text !== '' || attachments.length > 0 || gif, {
    path: ['text'],
    message: 'Write a message',
  })
  .refine(({ attachments, gif }) => !gif || attachments.length === 0, {
    path: ['gif'],
    message: 'Send the GIF and the files one after the other',
  });

const seq = z.coerce.number().int().min(0);

/** "before" pages back through history. "after" with "changedSince" catches up after a gap. */
export const messagesQuery = z
  .object({
    before: seq.optional(),
    // Jumping far back takes larger steps than scrolling.
    limit: z.coerce.number().int().min(1).max(200).optional(),
    after: seq.optional(),
    changedSince: z.iso.datetime().optional(),
  })
  .refine((query) => query.before === undefined || query.after === undefined, {
    path: ['before'],
    message: 'Use either before or after',
  });

export const sharedQuery = z.object({ kind: z.enum(['image', 'file']), before: seq.optional() });

/** The service refuses an empty text when the message has no files. */
export const editBody = z.object({
  text: z.string().trim().max(4000, 'Use 4,000 characters or fewer'),
});

export const deleteQuery = z.object({ for: z.enum(['me', 'everyone']) });

const letters = new Intl.Segmenter('en', { granularity: 'grapheme' });
const isEmoji = (value) =>
  [...letters.segment(value)].length === 1 &&
  /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|\u20E3/u.test(value);

export const reactionBody = z.object({
  emoji: z.string().max(40).refine(isEmoji, 'Choose one emoji'),
});

export const forwardBody = z.object({
  targets: z
    .array(z.object({ conversationId: messageId, clientId: z.uuid() }))
    .min(1, 'Choose a chat')
    .max(5, 'Choose up to 5 chats')
    .refine(
      (all) => new Set(all.map((t) => t.conversationId)).size === all.length,
      'Choose each chat once',
    ),
});
