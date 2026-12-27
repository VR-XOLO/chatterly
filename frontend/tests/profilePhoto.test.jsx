import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { ProfilePhoto } from '../src/features/people/ProfilePhoto.jsx';

const base = 'https://res.cloudinary.com/demo/image/upload';
const src = `${base}/c_fill,h_256,w_256/f_auto,q_auto/v7/chatterly/avatars/1/a`;

it('opens the photo in the size it is stored in', async () => {
  render(<ProfilePhoto name="Omar Haddad" src={src} />);
  await userEvent.click(screen.getByRole('button', { name: 'View the photo of Omar Haddad' }));
  const photo = screen.getByRole('img', { name: 'Photo of Omar Haddad' });
  expect(photo).toHaveAttribute('src', src.replace('h_256,w_256', 'h_512,w_512'));

  fireEvent.error(photo);
  expect(screen.getByText('This photo could not be loaded.')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('is not a button without a photo', () => {
  render(<ProfilePhoto name="Omar Haddad" src={null} />);
  expect(screen.queryByRole('button')).toBeNull();
});
