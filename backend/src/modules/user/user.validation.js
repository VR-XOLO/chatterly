import { z } from 'zod';

/**
 * A name that people can see. Drops control characters and those that reverse the text around
 * them, and refuses names made only of invisible ones. Joiners stay, for emoji and Persian.
 */
export const visibleName = (error) =>
  z
    .string({ error })
    .transform((value) => value.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').trim())
    .pipe(
      z
        .string()
        .regex(/[^\p{C}\p{Z}\p{M}\u115f\u1160\u2800\u3164\uffa0]/u, error)
        .max(50, 'Use 50 characters or fewer'),
    );

// Answers of the AI carry this name in chats. Ai is a given name, so only this spelling is taken.
export const nameField = visibleName('Enter your name').refine(
  (name) => name !== 'AI',
  'This name is used by the AI. Choose another one.',
);

export const usernameField = z
  .string({ error: 'Choose a username' })
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, 'Use 3 to 20 letters, numbers or underscores');

export const emailField = z
  .string({ error: 'Enter your email address' })
  .trim()
  .toLowerCase()
  .max(254, 'This email address is too long')
  .pipe(z.email('Enter a full email address, such as priya@example.com'));

export const newPasswordField = z
  .string({ error: 'Choose a password' })
  .min(8, 'Use at least 8 characters')
  // bcrypt silently ignores everything after 72 bytes.
  .refine((value) => Buffer.byteLength(value) <= 72, 'This password is too long');

export const profileBody = z
  .object({
    name: nameField,
    username: usernameField,
    about: z.string().trim().max(140, 'Use 140 characters or fewer'),
  })
  .partial();

export const passwordBody = z.object({
  currentPassword: z
    .string({ error: 'Enter your current password' })
    .min(1, 'Enter your current password')
    .max(1000),
  newPassword: newPasswordField,
});

export const avatarBody = z.object({ publicId: z.string().max(300) });

export const searchQuery = z.object({
  q: z
    .string({ error: 'Enter a username or email' })
    .trim()
    .toLowerCase()
    .max(254)
    // People often type @name.
    .transform((value) => value.replace(/^@/, ''))
    .refine(
      (value) => /^[a-z0-9_]{2,20}$/.test(value) || z.email().safeParse(value).success,
      'Enter at least 2 characters of a username, or a full email address',
    ),
});
