import { configureStore } from '@reduxjs/toolkit';
import { toastReducer } from '../features/toast/toastSlice.js';
import { api } from '../lib/api.js';

export function createStore() {
  return configureStore({
    reducer: {
      [api.reducerPath]: api.reducer,
      toast: toastReducer,
    },
    middleware: (getDefault) => getDefault().concat(api.middleware),
  });
}
