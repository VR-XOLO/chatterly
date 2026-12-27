import { z } from 'zod';

const MB = 1024 * 1024;

/**
 * Limits per kind of upload. "raw" is Cloudinary's name for files it stores as they are.
 * Nothing here can run as a page or a program in someone's browser.
 */
export const UPLOAD_KINDS = {
  avatar: {
    folder: 'avatars',
    resource: 'image',
    formats: ['jpg', 'png', 'webp'],
    maxBytes: 2 * MB,
  },
  image: {
    folder: 'images',
    resource: 'image',
    formats: ['jpg', 'png', 'webp', 'gif'],
    maxBytes: 10 * MB,
    // Applied before storing. Also drops the location that phones write into photos.
    transformation: 'c_limit,h_2560,w_2560',
  },
  file: {
    folder: 'files',
    resource: 'raw',
    formats: [
      ...['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp'],
      ...['txt', 'csv', 'md', 'zip', 'mp3', 'mp4'],
    ],
    maxBytes: 10 * MB,
  },
  // Recorded in the browser. Which of these it can record differs, but all of them can play.
  voice: { folder: 'voice', resource: 'raw', formats: ['m4a', 'webm', 'ogg'], maxBytes: 10 * MB },
};

/** What can go into a message. */
export const MESSAGE_KINDS = ['image', 'file', 'voice'];

export const signatureBody = z
  .object({
    kind: z.enum(Object.keys(UPLOAD_KINDS)),
    format: z.string(),
    bytes: z.number().int().positive(),
  })
  .superRefine(({ kind, format, bytes }, ctx) => {
    const { formats, maxBytes } = UPLOAD_KINDS[kind];
    if (!formats.includes(format)) {
      ctx.addIssue({ code: 'custom', path: ['format'], message: `Use ${formats.join(', ')}` });
    }
    if (bytes > maxBytes) {
      ctx.addIssue({ code: 'custom', path: ['bytes'], message: 'This file is too large' });
    }
  });
