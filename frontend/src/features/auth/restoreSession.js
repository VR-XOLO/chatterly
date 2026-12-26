import { refreshSession } from '../../lib/api.js';
import { readHint } from './sessionHint.js';
import { sessionEnded, sessionRestoring, sessionUnavailable } from './sessionSlice.js';

export const RETRY_EVERY_MS = 3_000;
export const GIVE_UP_AFTER_MS = 90_000;

/** Signs the person back in after a page load. Keeps trying while the server wakes up. */
export const restoreSession = () => async (dispatch, getState) => {
  if (!readHint()) {
    dispatch(sessionEnded());
    return;
  }

  dispatch(sessionRestoring());
  const giveUpAt = Date.now() + GIVE_UP_AFTER_MS;

  while ((await refreshSession({ dispatch, getState })) === 'unavailable') {
    if (Date.now() >= giveUpAt) {
      dispatch(sessionUnavailable());
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_EVERY_MS));
  }
};
