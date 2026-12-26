import { useSelector } from 'react-redux';
import { formatLastSeen } from '../../lib/format.js';

/** Whether the other person is here, in words. Null for groups and while it is not known. */
export function usePresenceText({ presence }) {
  // Without a connection the last news may be long outdated.
  const isLive = useSelector((state) => state.connection.isLive);
  if (!isLive || !presence) return null;
  if (presence.isOnline) return 'online';
  return presence.since && `last seen ${formatLastSeen(presence.since)}`;
}
