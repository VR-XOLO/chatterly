import { useSelector } from 'react-redux';
import { NavLink, Outlet } from 'react-router';
import { ChatsIcon, RequestsIcon, SettingsIcon } from '../../components/icons.jsx';
import { useGetConversationsQuery } from '../conversations/conversationsApi.js';
import { selectList, selectUnreadInChats } from '../conversations/conversationsSlice.js';
import { ConnectionNotice } from '../connection/ConnectionNotice.jsx';
import { cn } from '../../lib/cn.js';

const SECTIONS = [
  { to: '/chats', label: 'Chats', icon: ChatsIcon },
  { to: '/requests', label: 'Requests', icon: RequestsIcon },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

/** Navigation beside the content on wide screens, below it on phones. */
export function AppShell() {
  const requestCount = useSelector((state) => selectList(state, 'requests').length);
  const unreadCount = useSelector(selectUnreadInChats);
  const counts = { '/chats': unreadCount, '/requests': requestCount };
  // These numbers are needed on every screen.
  useGetConversationsQuery({ filter: 'chats' });
  useGetConversationsQuery({ filter: 'requests' });

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      {/* Phones show the list or the content, so there is nothing to skip. */}
      <a
        href="#content"
        className="sr-only z-50 bg-surface p-3 text-link focus:not-sr-only focus:absolute max-md:hidden"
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
        className="flex shrink-0 border-line bg-panel max-md:border-t max-md:pb-[env(safe-area-inset-bottom)] md:w-22 md:flex-col md:border-r md:pt-2"
      >
        {SECTIONS.map(({ to, label, icon: SectionIcon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold -outline-offset-2 md:flex-none',
                isActive ? 'text-link' : 'text-muted hover:text-ink',
              )
            }
          >
            <span className="relative">
              <SectionIcon />
              {counts[to] > 0 && (
                <span className="absolute -top-1.5 left-4 rounded-sm bg-accent px-1 leading-4 font-bold text-on-accent">
                  {counts[to] > 99 ? '99+' : counts[to]}
                </span>
              )}
            </span>
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
