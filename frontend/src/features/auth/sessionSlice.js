import { createSlice } from '@reduxjs/toolkit';

// The access token lives here, in memory only. Injected scripts find nothing in localStorage.
const signedOut = { status: 'signedOut', user: null, accessToken: null };

const sessionSlice = createSlice({
  name: 'session',
  /** status: "restoring", "unavailable", "signedIn" or "signedOut" */
  initialState: { ...signedOut, status: 'restoring' },
  reducers: {
    sessionStarted: (_state, { payload }) => ({
      status: 'signedIn',
      user: payload.user,
      accessToken: payload.accessToken,
    }),
    sessionEnded: () => signedOut,
    userUpdated: (state, { payload }) => {
      state.user = payload;
    },
    sessionRestoring: (state) => {
      state.status = 'restoring';
    },
    sessionUnavailable: (state) => {
      state.status = 'unavailable';
    },
  },
});

export const { sessionStarted, sessionEnded, sessionRestoring, sessionUnavailable, userUpdated } =
  sessionSlice.actions;
export const sessionReducer = sessionSlice.reducer;
