import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Avatar } from '../src/components/Avatar.jsx';
import { Button } from '../src/components/Button.jsx';
import { Dialog } from '../src/components/Dialog.jsx';
import { Input } from '../src/components/Input.jsx';
import { Menu } from '../src/components/Menu.jsx';
import { INFO_VISIBLE_MS, Toaster } from '../src/features/toast/Toaster.jsx';
import { toastShown } from '../src/features/toast/toastSlice.js';
import { renderWithStore } from './helpers.jsx';

describe('Button', () => {
  it('ignores clicks and form submits while loading, but keeps focus', async () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((event) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" loading loadingText="Saving" onClick={onClick}>
          Save
        </Button>
      </form>,
    );
    const button = screen.getByRole('button', { name: 'Saving' });
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(button).toHaveFocus();
  });
});

describe('Input', () => {
  it('connects the label, hint and error to the field', () => {
    render(<Input label="Username" hint="3 to 20 letters" error="Already taken" />);
    const field = screen.getByLabelText('Username');
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription('3 to 20 letters Already taken');
  });
});

describe('Avatar', () => {
  it.each([
    ['Priya Nair', 'PN'],
    ['Mary Jane van Dyke', 'MD'],
    ['sam', 'S'],
    ['🦊 Fox', '🦊F'],
    ['  ', ''],
  ])('turns "%s" into "%s"', (name, expected) => {
    const { container } = render(<Avatar name={name} />);
    expect(container).toHaveTextContent(expected);
  });

  it('falls back to initials when the image fails', () => {
    const { container } = render(<Avatar name="Priya Nair" src="/missing.png" />);
    fireEvent.error(container.querySelector('img'));
    expect(container).toHaveTextContent('PN');
  });
});

describe('Dialog', () => {
  function Example() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Open</button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Leave group?">
          You will stop getting messages.
        </Dialog>
      </>
    );
  }

  it('opens with a name, closes, and can open again', async () => {
    render(<Example />);
    for (let round = 0; round < 2; round += 1) {
      await userEvent.click(screen.getByRole('button', { name: 'Open' }));
      expect(screen.getByRole('dialog', { name: 'Leave group?' })).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    }
  });
});

describe('Menu', () => {
  const setup = () => {
    const onReply = vi.fn();
    render(
      <Menu
        label="Options"
        items={[
          { label: 'Reply', onSelect: onReply },
          { label: 'Edit', onSelect: vi.fn() },
          { label: 'Delete', onSelect: vi.fn(), isDanger: true },
        ]}
      />,
    );
    return { onReply, button: screen.getByRole('button', { name: 'Options' }) };
  };
  const item = (name) => screen.getByRole('menuitem', { name });
  const menu = () => screen.queryByRole('menu');

  it('can be used with the keyboard alone', async () => {
    const { onReply, button } = setup();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(item('Reply')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(item('Delete')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(onReply).toHaveBeenCalledOnce();
    expect(menu()).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('opens on the last item with the up arrow, and Escape returns focus', async () => {
    const { button } = setup();
    button.focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(item('Delete')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(menu()).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('closes on a click elsewhere', async () => {
    const { button } = setup();
    await userEvent.click(button);
    expect(menu()).toBeInTheDocument();
    await userEvent.click(document.body);
    expect(menu()).not.toBeInTheDocument();
  });
});

describe('Toaster', () => {
  it('removes information by itself but keeps errors until dismissed', () => {
    vi.useFakeTimers();
    const { store } = renderWithStore(<Toaster />);
    act(() => {
      store.dispatch(toastShown({ message: 'Photo sent' }));
      store.dispatch(toastShown({ message: 'Upload failed', tone: 'error' }));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Photo sent');

    act(() => vi.advanceTimersByTime(INFO_VISIBLE_MS));
    expect(screen.queryByText('Photo sent')).not.toBeInTheDocument();
    expect(screen.getByText('Upload failed')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Upload failed')).not.toBeInTheDocument();
  });
});
