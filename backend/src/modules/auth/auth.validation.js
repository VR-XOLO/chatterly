import { z } from 'zod';
import { emailField, nameField, newPasswordField, usernameField } from '../user/user.validation.js';

export const registerBody = z.object({
  name: nameField,
  username: usernameField,
  email: emailField,
  password: newPasswordField,
});

export const loginBody = z.object({
  email: emailField,
  password: z.string({ error: 'Enter your password' }).min(1, 'Enter your password').max(1000),
});

export const usernameQuery = z.object({ username: usernameField });
