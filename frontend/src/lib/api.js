import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

const rawQuery = fetchBaseQuery({ baseUrl: `${window.location.origin}/api` });

/**
 * Unwraps the API's { success, data } and { success, error } bodies, so components get plain
 * data or an error shaped { status, code, message, details }. Anything that did not come from
 * our API, such as a proxy error page while Render wakes up, becomes SERVER_UNAVAILABLE.
 */
export async function baseQuery(args, store, extra) {
  const { data: body, error, meta } = await rawQuery(args, store, extra);

  if (body?.success) return { data: body.data, meta };

  const apiError = error?.data?.error;
  if (apiError?.code) return { error: { status: error.status, ...apiError }, meta };

  return {
    error: {
      status: error?.status ?? 'BAD_RESPONSE',
      code: 'SERVER_UNAVAILABLE',
      message: 'The server is not answering.',
    },
    meta,
  };
}

/** Features add their own endpoints with api.injectEndpoints(). */
export const api = createApi({ reducerPath: 'api', baseQuery, endpoints: () => ({}) });
