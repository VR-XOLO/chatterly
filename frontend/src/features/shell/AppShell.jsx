import { useSelector } from 'react-redux';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { iconButton } from '../../components/buttonStyles.js';
import { ChatsIcon, RequestsIcon, SettingsIcon, ThemeIcon } from '../../components/icons.jsx';
import { useGetConversationsQuery } from '../conversations/conversationsApi.js';
import { selectList, selectUnreadInChats } from '../conversations/conversationsSlice.js';
import { ConnectionNotice } from '../connection/ConnectionNotice.jsx';
import { cn } from '../../lib/cn.js';
import { setTheme, shownTheme } from '../../lib/theme.js';

const SECTIONS = [
  { to: '/chats', label: 'Chats', icon: ChatsIcon },
  { to: '/requests', label: 'Requests', icon: RequestsIcon },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

/** Navigation beside the content on wide screens, below it on phones. */
export function AppShell() {
  const requestCount = useSelector((state) => selectList(state, 'requests').length);
  const user = useSelector((state) => state.session.user);
  const isInChat = /^\/(chats|requests)\/./.test(useLocation().pathname);
  const unreadCount = useSelector(selectUnreadInChats);
  const counts = { '/chats': unreadCount, '/requests': requestCount };
  // These numbers are needed on every screen.
  useGetConversationsQuery({ filter: 'chats' });
  useGetConversationsQuery({ filter: 'requests' });

  return (
    <div className="flex h-dvh flex-col bg-frame md:flex-row md:gap-3 md:p-3">
      {/* Phones show the list or the content, so there is nothing to skip. */}
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-surface p-3 text-link focus:not-sr-only focus:absolute max-md:hidden"
      >
        Skip to content
      </a>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col md:order-2">
        <ConnectionNotice />
        <div className="flex min-h-0 flex-1">
          <Outlet />
        </div>
      </div>
      <nav
        aria-label="Main"
        className={cn(
          'flex shrink-0 gap-1.5 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:w-19 md:flex-col md:px-0',
          // On phones a chat needs the room, and has its own way back.
          isInChat && 'max-md:hidden',
        )}
      >
        <img src="/logo-light.svg" alt="" className="mx-auto mb-5 size-11 max-md:hidden" />
        {SECTIONS.map(({ to, label, icon: SectionIcon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-xs font-semibold outline-on-accent md:min-h-16 md:flex-none',
                isActive ? 'bg-on-accent text-brand' : 'text-on-frame hover:bg-hover',
              )
            }
          >
            <span className="relative">
              <SectionIcon className="size-6" />
              {counts[to] > 0 && (
                <span className="absolute -top-2 left-4.5 min-w-5 rounded-md bg-badge px-1.5 text-center leading-5 font-bold text-on-badge">
                  {counts[to] > 99 ? '99+' : counts[to]}
                </span>
              )}
            </span>
            {label}
          </NavLink>
        ))}
        <div className="mt-auto flex flex-col items-center gap-3 max-md:hidden">
          <button
            type="button"
            aria-label="Switch theme"
            title="Switch theme"
            onClick={() => setTheme(shownTheme() === 'dark' ? 'light' : 'dark')}
            className={cn(iconButton, 'bg-on-accent/12 text-on-accent outline-on-accent')}
          >
            <ThemeIcon />
          </button>
          <Avatar name={user.name} src={user.avatarUrl} />
        </div>
      </nav>
    </div>
  );
}
