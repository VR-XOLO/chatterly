import { createBrowserRouter } from 'react-router';
import { RequireGuest, RequireSession } from '../features/auth/guards.jsx';
import { ErrorPage } from '../pages/ErrorPage.jsx';
import { LandingPage } from '../pages/LandingPage.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { Root } from './Root.jsx';

// The landing page is in the first download. Everything else follows when it is needed, in two
// parts: the forms for visitors, and the app for signed-in people.
const guest = (name) => async () => ({ Component: (await import('./guestPages.js'))[name] });
const signedIn = (name) => async () => ({ Component: (await import('./appPages.jsx'))[name] });

export const routes = [
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    // While the part for the first address loads.
    hydrateFallbackElement: <></>,
    children: [
      {
        element: <RequireGuest />,
        children: [
          { index: true, element: <LandingPage /> },
          { path: 'login', lazy: guest('LoginPage') },
          { path: 'register', lazy: guest('RegisterPage') },
        ],
      },
      {
        element: <RequireSession />,
        children: [
          {
            lazy: signedIn('AppShell'),
            children: [
              { path: 'chats/:id?/info?', lazy: signedIn('Chats') },
              { path: 'requests/:id?', lazy: signedIn('Requests') },
              {
                path: 'settings',
                lazy: signedIn('SettingsLayout'),
                children: [
                  { index: true, lazy: signedIn('ProfileSettings') },
                  { path: 'profile', lazy: signedIn('ProfileSettings') },
                  { path: 'password', lazy: signedIn('PasswordSettings') },
                  { path: 'appearance', lazy: signedIn('AppearanceSettings') },
                  { path: 'sessions', lazy: signedIn('SessionSettings') },
                ],
              },
            ],
          },
        ],
      },
      { path: 'status', lazy: guest('StatusPage') },
      // Vite removes this route and its page from production builds.
      ...(import.meta.env.DEV
        ? [{ path: 'dev/ui', lazy: () => import('../pages/DevUiPage.jsx') }]
        : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
