import { createBrowserRouter, Navigate } from 'react-router';
import { ErrorPage } from '../pages/ErrorPage.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { StatusPage } from '../pages/StatusPage.jsx';
import { Root } from './Root.jsx';

export const routes = [
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    children: [
      // The status page stands in for the landing page until F9.
      { index: true, element: <Navigate to="/status" replace /> },
      { path: 'status', element: <StatusPage /> },
      // Vite removes this route and its page from production builds.
      ...(import.meta.env.DEV
        ? [{ path: 'dev/ui', lazy: () => import('../pages/DevUiPage.jsx') }]
        : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
