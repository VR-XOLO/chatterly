import { createSlice } from '@reduxjs/toolkit';
import { sessionEnded } from '../auth/sessionSlice.js';

const connectionSlice = createSlice({
  name: 'connection',
  /** Whether live updates arrive. True until the connection turns out to be missing. */
  initialState: { isLive: true },
  reducers: {
    connectionLost: (state) => {
      state.isLive = false;
    },
    connectionReady: (state) => {
      state.isLive = true;
    },
  },
  extraReducers: (builder) => builder.addCase(sessionEnded, () => ({ isLive: true })),
});

export const { connectionLost, connectionReady } = connectionSlice.actions;
export const connectionReducer = connectionSlice.reducer;
