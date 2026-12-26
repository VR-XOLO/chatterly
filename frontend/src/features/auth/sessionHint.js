/**
 * Remembers which user is signed in on this browser, never a token. It spares visitors without
 * a session a pointless request, and tells other tabs when someone signs in or out.
 */
const KEY = 'chatterly.user';

export function readHint() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return 'unknown'; // Storage is blocked, so ask the server.
  }
}

export function writeHint(userId) {
  try {
    if (userId) localStorage.setItem(KEY, userId);
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage, other tabs find out at their next refresh.
  }
}

/** Reloads this tab when another one signs out or changes account. */
export function followOtherTabs(store) {
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY && event.key !== null) return;
    const { user, status } = store.getState().session;
    if (status !== 'restoring' && readHint() !== (user?.id ?? null)) window.location.reload();
  });
}
