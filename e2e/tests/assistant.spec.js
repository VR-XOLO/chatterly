import { expect, test } from '@playwright/test';
import { list, prepare, signIn } from './people.js';

const field = (page) => page.getByRole('textbox', { name: 'Question to the AI' });
async function ask(page, text) {
  await field(page).fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

test.beforeEach(async ({ page, request }) => {
  const priya = await prepare(request).person('Priya Nair');
  await page.goto('/login');
  await signIn(page, priya);
  await page.getByRole('link', { name: /AI assistant/ }).click();
  await expect(page.getByText('Ask the AI a question')).toBeVisible();
});

test('answers with formatted text, keeps it, and clears it', async ({ page }) => {
  await ask(page, 'This is **bold** and `code`');
  await expect(list(page).getByText('Answering')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Answer again' })).toBeVisible();
  await expect(list(page).locator('strong')).toHaveText('bold');

  await page.reload();
  await expect(list(page).locator('strong')).toHaveText('bold');
  await page.getByRole('button', { name: 'Clear chat' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear chat' }).click();
  await expect(page.getByText('Ask the AI a question')).toBeVisible();
});

test('goes on after a reload in the middle, and stops when asked', async ({ page }) => {
  // The stand-in repeats the question word by word, so this takes several seconds.
  await ask(page, Array.from({ length: 400 }, (_, n) => `w${n}`).join(' '));
  await expect(list(page).getByText(/You wrote: w0 w1/)).toBeVisible();
  await page.reload();
  await expect(list(page).getByText(/You wrote: w0 w1/)).toBeVisible();
  await expect(list(page).getByText('Answering')).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText('You stopped this answer.')).toBeVisible();
  await expect(list(page).getByText(/You wrote: .* w399/)).toBeHidden();
  // The newest words are in view.
  await expect(page.getByRole('button', { name: 'Answer again' })).toBeInViewport();
});

test('recovers when an answer breaks off', async ({ page }) => {
  await ask(page, `Please break off here ${crypto.randomUUID()} and then say the end`);
  await expect(page.getByText(/The answer broke off/)).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(list(page).getByText(/You wrote: .* say the end/)).toBeVisible();
  await expect(page.getByText(/The answer broke off/)).toBeHidden();
});
