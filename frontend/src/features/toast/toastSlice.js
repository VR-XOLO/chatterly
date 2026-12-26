import { createSlice, nanoid } from '@reduxjs/toolkit';

const toastSlice = createSlice({
  name: 'toast',
  initialState: [],
  reducers: {
    toastShown: {
      /** @param {{ message: string, tone?: 'info' | 'error' }} toast */
      prepare: ({ message, tone = 'info' }) => ({ payload: { id: nanoid(), message, tone } }),
      reducer: (state, action) => {
        state.push(action.payload);
      },
    },
    toastDismissed: (state, action) => state.filter((toast) => toast.id !== action.payload),
  },
});

export const { toastShown, toastDismissed } = toastSlice.actions;
export const toastReducer = toastSlice.reducer;
