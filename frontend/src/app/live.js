import { guardUnsent } from '../features/messages/messageActions.js';
import { followSocket } from '../lib/socket.js';

/** What runs in the background once someone has signed in. */
export function startLive(store) {
  followSocket(store);
  guardUnsent(store);
}
