import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router/dom';
import { createRouter } from './app/router.jsx';
import { createStore } from './app/store.js';
import { restoreSession } from './features/auth/restoreSession.js';
import { followOtherTabs } from './features/auth/sessionHint.js';
import { whenSignedIn } from './features/auth/whenSignedIn.js';
import { startTheme } from './lib/theme.js';
import './styles/index.css';

startTheme();

const store = createStore();
followOtherTabs(store);
// Visitors do not need the code for the live connection.
whenSignedIn(store, async () => (await import('./app/live.js')).startLive(store));
store.dispatch(restoreSession());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <RouterProvider router={createRouter()} />
    </Provider>
  </StrictMode>,
);
