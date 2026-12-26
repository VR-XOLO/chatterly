import { randomBytes, randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';

export const newPerson = () => {
  const username = `u_${randomBytes(6).toString('hex')}`;
  return { username, email: `${username}@example.com`, password: 'correct horse battery' };
};

export async function register(page, person) {
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Priya Nair');
  await page.getByLabel('Username').fill(person.username);
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Password', { exact: true }).fill(person.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Chats' })).toBeVisible();
}

export async function signIn(page, person) {
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Password', { exact: true }).fill(person.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Chats' })).toBeVisible();
}

export async function signOut(page, button = 'Sign out') {
  await page.goto('/settings/sessions');
  await page.getByRole('button', { name: button, exact: true }).click();
  await expect(page).toHaveURL('/login');
}

/** Prepares people and chats through the API, which is much faster than the screens. */
export function prepare(request) {
  const post = async (path, data, person) => {
    const res = await request.post(`/api/${path}`, {
      data,
      headers: person ? { Authorization: `Bearer ${person.token}` } : {},
    });
    expect(res.ok()).toBe(true);
    return (await res.json()).data;
  };
  return {
    async person(name) {
      const person = { ...newPerson(), name };
      const { user, accessToken } = await post('auth/register', person);
      return { ...person, id: user.id, token: accessToken };
    },
    /** An accepted chat between two people. Returns its id. */
    async chat(from, to, text = 'Message 1') {
      const first = { userId: to.id, text, clientId: randomUUID() };
      const { conversation } = await post('conversations/direct', first, from);
      await post(`conversations/${conversation.id}/accept`, {}, to);
      return conversation.id;
    },
    say: (person, id, text) =>
      post(`conversations/${id}/messages`, { text, clientId: randomUUID() }, person),
  };
}

export const composer = (page) => page.getByRole('textbox', { name: /^Message to/ });
export const list = (page) => page.getByRole('region', { name: 'Messages' });

export async function write(page, text) {
  await composer(page).fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}
