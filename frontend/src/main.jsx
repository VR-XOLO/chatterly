import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router/dom';
import { createRouter } from './app/router.jsx';
import { createStore } from './app/store.js';
import { startTheme } from './lib/theme.js';
import './styles/index.css';

startTheme();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={createStore()}>
      <RouterProvider router={createRouter()} />
    </Provider>
  </StrictMode>,
);
