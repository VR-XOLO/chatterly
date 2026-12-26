const RETRY_MS = 3_000;

/** Runs a task once, at the first sign-in after loading the page. Tries again if it fails. */
export function whenSignedIn(store, task) {
  const start = () => task().catch(() => setTimeout(start, RETRY_MS));
  const unsubscribe = store.subscribe(() => {
    if (store.getState().session.status !== 'signedIn') return;
    unsubscribe();
    start();
  });
}
