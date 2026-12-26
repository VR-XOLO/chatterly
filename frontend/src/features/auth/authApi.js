import { api } from '../../lib/api.js';
import { sessionEnded, sessionStarted } from './sessionSlice.js';

const post = (url) => (body) => ({ url, method: 'POST', body });

async function startWhenDone(_args, { dispatch, queryFulfilled }) {
  try {
    dispatch(sessionStarted((await queryFulfilled).data));
  } catch {
    // The form shows the error.
  }
}

async function endWhenDone(_args, { dispatch, queryFulfilled }) {
  try {
    await queryFulfilled;
    dispatch(sessionEnded());
  } catch {
    // Still signed in. The page shows the error.
  }
}

export const {
  useRegisterMutation,
  useLoginMutation,
  useLogoutMutation,
  useLogoutAllMutation,
  useUsernameAvailableQuery,
} = api.injectEndpoints({
  endpoints: (build) => ({
    register: build.mutation({ query: post('auth/register'), onQueryStarted: startWhenDone }),
    login: build.mutation({ query: post('auth/login'), onQueryStarted: startWhenDone }),
    logout: build.mutation({ query: post('auth/logout'), onQueryStarted: endWhenDone }),
    logoutAll: build.mutation({ query: post('auth/logout-all'), onQueryStarted: endWhenDone }),
    usernameAvailable: build.query({
      query: (username) => ({ url: 'auth/username-available', params: { username } }),
      keepUnusedDataFor: 5,
    }),
  }),
});
