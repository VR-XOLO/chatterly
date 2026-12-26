import { useSelector } from 'react-redux';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { cn } from '../../lib/cn.js';
import { Columns, DetailHeader } from '../shell/Columns.jsx';
import { PageTitle } from '../shell/PageTitle.jsx';

const PAGES = [
  { path: 'profile', label: 'Profile', about: 'Photo, name, username' },
  { path: 'password', label: 'Password', about: 'Change your password' },
  { path: 'appearance', label: 'Appearance', about: 'Light or dark theme' },
  { path: 'sessions', label: 'Sign out', about: 'On this device or everywhere' },
];

export function SettingsLayout() {
  const user = useSelector((state) => state.session.user);
  const { pathname } = useLocation();
  const picked = PAGES.find(({ path }) => pathname.startsWith(`/settings/${path}`));
  // Wide screens have room for a page right away, phones start with the list.
  const page = picked ?? PAGES[0];

  return (
    <Columns
      title="Settings"
      isDetailOpen={Boolean(picked)}
      list={
        <>
          <div className="flex items-center gap-3 border-b border-line p-4">
            <Avatar name={user.name} src={user.avatarUrl} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-muted">@{user.username}</p>
            </div>
          </div>
          <nav aria-label="Settings">
            {PAGES.map(({ path, label, about }) => (
              <NavLink
                key={path}
                to={`/settings/${path}`}
                className={cn(
                  'block border-b border-line px-4 py-2.5 -outline-offset-2',
                  path === page.path ? 'md:bg-selected' : 'hover:bg-panel',
                )}
              >
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-muted">{about}</span>
              </NavLink>
            ))}
          </nav>
        </>
      }
    >
      <PageTitle>{picked ? picked.label : 'Settings'}</PageTitle>
      <DetailHeader title={page.label} backTo="/settings" backLabel="Back to settings" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="max-w-md p-4 md:p-6">
          <Outlet />
        </div>
      </div>
    </Columns>
  );
}
