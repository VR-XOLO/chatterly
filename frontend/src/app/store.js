import { configureStore, createListenerMiddleware } from '@reduxjs/toolkit';
import { writeHint } from '../features/auth/sessionHint.js';
import { sessionEnded, sessionReducer, sessionStarted } from '../features/auth/sessionSlice.js';
import { conversationsReducer } from '../features/conversations/conversationsSlice.js';
import { connectionReducer } from '../features/connection/connectionSlice.js';
import { messagesReducer } from '../features/messages/messagesSlice.js';
import { toastReducer } from '../features/toast/toastSlice.js';
import { attachmentsReducer } from '../features/attachments/attachmentsSlice.js';
import { typingReducer } from '../features/typing/typingSlice.js';
import { assistantReducer } from '../features/assistant/assistantSlice.js';
import { api } from '../lib/api.js';

export function createStore() {
  const listener = createListenerMiddleware();

  listener.startListening({
    actionCreator: sessionStarted,
    effect: ({ payload }) => writeHint(payload.user.id),
  });
  listener.startListening({
    actionCreator: sessionEnded,
    effect: (_action, { dispatch }) => {
      writeHint(null);
      // The next person on this device must not see cached data.
      dispatch(api.util.resetApiState());
    },
  });

  return configureStore({
    reducer: {
      [api.reducerPath]: api.reducer,
      session: sessionReducer,
      conversations: conversationsReducer,
      messages: messagesReducer,
      connection: connectionReducer,
      typing: typingReducer,
      attachments: attachmentsReducer,
      assistant: assistantReducer,
      toast: toastReducer,
    },
    middleware: (getDefault) => getDefault().prepend(listener.middleware).concat(api.middleware),
  });
}
