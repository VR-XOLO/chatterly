import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Avatar } from '../components/Avatar.jsx';
import { Button } from '../components/Button.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Input } from '../components/Input.jsx';
import { Menu } from '../components/Menu.jsx';
import { toastShown } from '../features/toast/toastSlice.js';
import { cn } from '../lib/cn.js';
import { useTheme } from '../lib/theme.js';

const CHATS = [
  { name: 'Priya Nair', text: 'See you at 6, bring the charger', time: '14:02', unread: 2 },
  { name: 'Design team', text: 'Omar: pushed it to staging', time: '13:40', unread: 11 },
  { name: 'Sam Lee', text: 'Photo', time: 'Tue', unread: 0 },
];

const COLOURS = [
  ['Surface', 'bg-surface'],
  ['Panel', 'bg-panel'],
  ['Selected', 'bg-selected'],
  ['Line', 'bg-line'],
  ['Strong line', 'bg-line-strong'],
  ['Ink', 'bg-ink'],
  ['Muted', 'bg-muted'],
  ['Accent', 'bg-accent'],
  ['Link', 'bg-link'],
  ['Error', 'bg-error'],
  ['Frame', 'bg-frame'],
  ['Ground', 'bg-ground'],
  ['Bubble', 'bg-bubble'],
  ['Button', 'bg-fill'],
  ['Badge', 'bg-badge'],
];

function Section({ title, children }) {
  return (
    <section className="border-t border-line py-6 sm:grid sm:grid-cols-[9rem_1fr] sm:gap-6">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function ChatSample() {
  return (
    <div className="border border-line md:grid md:grid-cols-[18rem_1fr]">
      <ul className="divide-y divide-line max-md:border-b md:border-r">
        {CHATS.map((chat, index) => (
          <li
            key={chat.name}
            className={cn('flex items-center gap-2.5 px-3 py-2', index === 0 && 'bg-selected')}
          >
            <Avatar name={chat.name} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold">{chat.name}</span>
                <span className="text-sm text-muted">{chat.time}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-muted">{chat.text}</span>
                {chat.unread > 0 && (
                  <span className="rounded-md bg-badge px-1.5 text-xs leading-5 font-bold text-on-badge">
                    {chat.unread}
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-col justify-end gap-1.5 p-3">
        <p className="max-w-[85%] self-start rounded-md bg-panel px-2.5 py-1.5">
          Are we still on for tonight? I can be there by 18:30.{' '}
          <span className="text-sm text-muted">14:01</span>
        </p>
        <p className="max-w-[85%] self-end rounded-md bg-accent px-2.5 py-1.5 text-on-accent">
          Yes, see you at 6 <span className="text-sm">14:02 Read</span>
        </p>
      </div>
    </div>
  );
}

/** Development only: every shared component in one place. */
export function Component() {
  const dispatch = useDispatch();
  const [theme, setTheme] = useTheme();
  const [isDialogOpen, setDialogOpen] = useState(false);

  return (
    <main className="mx-auto max-w-4xl px-5 py-8">
      <title>Components, Chatterly</title>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Components</h1>
        <fieldset className="flex gap-4">
          <legend className="sr-only">Theme</legend>
          {['system', 'light', 'dark'].map((choice) => (
            <label key={choice} className="flex items-center gap-1.5 capitalize">
              <input
                type="radio"
                name="theme"
                className="accent-accent"
                checked={theme === choice}
                onChange={() => setTheme(choice)}
              />
              {choice}
            </label>
          ))}
        </fieldset>
      </div>

      <Section title="In context">
        <ChatSample />
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary">Send request</Button>
          <Button>Decline</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">Leave group</Button>
          <Button variant="primary" loading loadingText="Sending">
            Send request
          </Button>
          <Button disabled>Unavailable</Button>
        </div>
      </Section>

      <Section title="Fields">
        <div className="grid max-w-sm gap-4">
          <Input label="Name" placeholder="Priya Nair" />
          <Input label="Username" hint="3 to 20 letters, numbers or underscores" />
          <Input
            label="Email"
            type="email"
            defaultValue="priya@"
            error="Enter a full email address, such as priya@example.com"
          />
        </div>
      </Section>

      <Section title="Avatars">
        <div className="flex items-end gap-3">
          <Avatar name="Priya Nair" size="sm" />
          <Avatar name="Design team" />
          <Avatar name="Sam" size="lg" />
        </div>
      </Section>

      <Section title="Overlays">
        <div className="flex flex-wrap gap-2">
          <Menu
            label="Message options"
            items={[
              { label: 'Reply', onSelect: () => dispatch(toastShown({ message: 'Reply chosen' })) },
              { label: 'Edit', onSelect: () => dispatch(toastShown({ message: 'Edit chosen' })) },
              { label: 'Delete', isDanger: true, onSelect: () => setDialogOpen(true) },
            ]}
          />
          <Button onClick={() => setDialogOpen(true)}>Open dialog</Button>
          <Button
            onClick={() =>
              dispatch(toastShown({ message: 'Photo could not be uploaded', tone: 'error' }))
            }
          >
            Show error
          </Button>
        </div>
        <Dialog
          open={isDialogOpen}
          onClose={() => setDialogOpen(false)}
          title="Delete this message?"
          actions={
            <>
              <Button onClick={() => setDialogOpen(false)}>Keep message</Button>
              <Button variant="danger" onClick={() => setDialogOpen(false)}>
                Delete for everyone
              </Button>
            </>
          }
        >
          <p>It disappears for everyone in this chat. You cannot undo this.</p>
        </Dialog>
      </Section>

      <Section title="Colours">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
          {COLOURS.map(([name, swatch]) => (
            <li key={name} className="flex items-center gap-2.5">
              <span className={cn('size-7 rounded-sm border border-line-strong', swatch)} />
              {name}
            </li>
          ))}
        </ul>
      </Section>
    </main>
  );
}
