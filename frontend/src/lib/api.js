import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { sessionEnded, sessionStarted } from '../features/auth/sessionSlice.js';

const rawQuery = fetchBaseQuery({
  baseUrl: `${window.location.origin}/api`,
  prepareHeaders: (headers, { getState }) => {
    const token = getState().session?.accessToken;
    if (token) headers.set('Authorization', `Bearer ${token}`);
  },
});

/**
 * Unwraps the API's { success, data } and { success, error } bodies, so components get plain
 * data or an error shaped { status, code, message, details }. Anything that did not come from
 * our API, such as a proxy error page while Render wakes up, becomes SERVER_UNAVAILABLE.
 */
export async function callApi(args, store, extra) {
  const { data: body, error, meta } = await rawQuery(args, store, extra);

  if (body?.success) return { data: body.data, meta };

  const apiError = error?.data?.error;
  if (apiError?.code) return { error: { status: error.status, ...apiError }, meta };

  return {
    error: {
      status: error?.status ?? 'BAD_RESPONSE',
      code: 'SERVER_UNAVAILABLE',
      message: 'The server is not answering. Check your connection, then try again.',
    },
    meta,
  };
}

let refreshInProgress = null;

async function refresh({ dispatch, getState }) {
  const { signal } = new AbortController();
  const { data, error } = await callApi(
    { url: 'auth/refresh', method: 'POST' },
    { dispatch, getState, signal },
    {},
  );
  if (data) {
    dispatch(sessionStarted(data));
    return 'renewed';
  }
  if (error.status === 401) {
    dispatch(sessionEnded());
    return 'ended';
  }
  // A server problem says nothing about the session, so do not sign anyone out for it.
  return 'unavailable';
}

/** Gets a new access token. Calls made while one is on its way share its result. */
export function refreshSession(store) {
  refreshInProgress ??= refresh(store).finally(() => {
    refreshInProgress = null;
  });
  return refreshInProgress;
}

/** When the access token has expired, renews it and repeats the request once. */
export async function baseQuery(args, store, extra) {
  const tokenUsed = store.getState().session?.accessToken;
  const result = await callApi(args, store, extra);
  if (result.error?.code !== 'UNAUTHENTICATED' || !tokenUsed) return result;

  const alreadyRenewed = ![tokenUsed, null].includes(store.getState().session.accessToken);
  if (alreadyRenewed || (await refreshSession(store)) === 'renewed') {
    return callApi(args, store, extra);
  }
  return result;
}

/** Features add their own endpoints with api.injectEndpoints(). */
export const api = createApi({ reducerPath: 'api', baseQuery, endpoints: () => ({}) });
