import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { VirtuosoMockContext } from 'react-virtuoso';
import { vi } from 'vitest';
import { routes } from '../src/app/router.jsx';
import { createStore } from '../src/app/store.js';

/** Loads every page up front, so tests need not wait for it. The E2E tests cover the waiting. */
async function loadPages({ lazy, children, ...route }) {
  return {
    ...route,
    ...(lazy && (await lazy())),
    ...(children && { children: await Promise.all(children.map(loadPages)) }),
  };
}
const loadedRoutes = await Promise.all(routes.map(loadPages));

/** Renders the whole app at a path, with a fresh store. */
export function renderApp(path, setUp) {
  const store = createStore();
  setUp?.(store);
  const router = createMemoryRouter(loadedRoutes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      {/* jsdom has no layout, so the message list is told its sizes. */}
      <VirtuosoMockContext.Provider value={{ viewportHeight: 2000, itemHeight: 50 }}>
        <RouterProvider router={router} />
      </VirtuosoMockContext.Provider>
    </Provider>,
  );
  return { store, router };
}

export function renderWithStore(ui) {
  const store = createStore();
  render(<Provider store={store}>{ui}</Provider>);
  return { store };
}

export const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export function mockFetch(implementation) {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
