import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionEnded, sessionStarted } from '../src/features/auth/sessionSlice.js';
import { demoReducer, newDemo } from '../src/features/demo/demoState.js';
import { mockFetch, renderApp } from './helpers.jsx';

let fetchMock;
beforeEach(() => {
  fetchMock = mockFetch(() => new Promise(() => {}));
});

const open = () => {
  renderApp('/', (store) => store.dispatch(sessionEnded()));
  return ['Priya', 'Omar'].map((name) =>
    within(screen.getByRole('region', { name: `${name}'s screen` })),
  );
};
const choose = async (side, text, action) => {
  fireEvent.contextMenu(side.getByText(text));
  await userEvent.click(await screen.findByRole('menuitem', { name: action }));
};

describe('landing page', () => {
  it('links to an account, the sign-in and the code', () => {
    open();
    const [first] = screen.getAllByRole('link', { name: 'Create account' });
    expect(first).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Read the code on GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/VR-XOLO/chatterly',
    );
  });

  it('says what AI reads, and that it is off at first', () => {
    open();
    expect(screen.getByRole('heading', { name: 'What AI reads' })).toBeInTheDocument();
    expect(screen.getByText(/^AI is off in every chat until/)).toBeInTheDocument();
    expect(screen.queryByText(/no AI features yet/)).toBeNull();
  });

  it('sends signed-in people to their chats', async () => {
    const user = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
    const { router } = renderApp('/', (store) =>
      store.dispatch(sessionStarted({ user, accessToken: 'token' })),
    );
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/chats'));
  });
});

describe('demo', () => {
  it('shows typing, the message and its ticks on both screens, without a request', async () => {
    const [priya, omar] = open();
    await userEvent.type(priya.getByRole('textbox'), 'Platform 4');
    expect(omar.getByText('Priya is typing')).toBeInTheDocument();

    vi.useFakeTimers();
    fireEvent.keyDown(priya.getByRole('textbox'), { key: 'Enter' });
    expect(omar.queryByText('Priya is typing')).not.toBeInTheDocument();
    expect(omar.getByText('Platform 4')).toBeInTheDocument();
    expect(priya.getByText('Platform 4')).toBeInTheDocument();
    expect(priya.getByTitle('Sent')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(600));
    expect(priya.getByTitle('Delivered')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1_000));
    expect(priya.queryByTitle('Delivered')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers, edits and deletes on both screens', async () => {
    const [priya, omar] = open();
    await choose(priya, 'Are we still on for Saturday?', 'Reply');
    expect(priya.getByText('Reply to Omar Haddad')).toBeInTheDocument();
    await userEvent.type(priya.getByRole('textbox'), 'Sure{Enter}');
    expect(omar.getAllByText('Are we still on for Saturday?')).toHaveLength(2);

    await choose(priya, 'Sure', 'Edit');
    await userEvent.type(priya.getByRole('textbox'), ' thing{Enter}');
    expect(omar.getByText('Sure thing')).toBeInTheDocument();
    expect(omar.getByText('Edited')).toBeInTheDocument();

    await choose(priya, 'Sure thing', 'Delete');
    expect(omar.queryByText('Sure thing')).not.toBeInTheDocument();
    expect(omar.getByText('This message was deleted')).toBeInTheDocument();
  });

  it('reacts, and offers nothing that needs other chats', async () => {
    const [priya, omar] = open();
    fireEvent.contextMenu(priya.getByText('Which platform does it leave from?'));
    expect(screen.queryByRole('menuitem', { name: 'Forward' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Heart' }));
    expect(omar.getByText('❤️')).toBeInTheDocument();
  });

  it('keeps an unfinished message while editing, and hides only for the person who deletes', () => {
    const run = (...actions) => actions.reduce(demoReducer, newDemo());
    const [question, answer] = newDemo().items;
    const edited = run(
      { type: 'write', by: 'priya', text: 'Half a tho' },
      { type: 'edit', by: 'priya', message: answer },
      { type: 'write', by: 'priya', text: 'Yes.' },
      { type: 'submit', by: 'priya', at: Date.now() },
    );
    expect(edited.drafts.priya).toBe('Half a tho');
    expect(edited.items[1].text).toBe('Yes.');
    expect(edited.items[2].replyTo.text).toBe('Yes.');

    const hidden = run({ type: 'delete', by: 'priya', message: question });
    expect(hidden.items[0]).toMatchObject({ hiddenFor: ['priya'], text: question.text });
  });
});
