/**
 * Who is online, counted over all of a person's tabs and devices. Kept in memory, because one
 * server holds every connection.
 *
 * A state is { isOnline, since }. "since" only ever grows, so whoever receives two states can
 * tell which one is newer.
 */
export function createPresence({ offlineAfterMs, onChange }) {
  const people = new Map();
  let isClosed = false;

  function goOffline(userId, since) {
    clearTimeout(people.get(userId).timer);
    people.delete(userId);
    return onChange(userId, { isOnline: false, since });
  }

  return {
    get(userId) {
      const person = people.get(userId);
      return person ? { isOnline: true, since: person.since } : null;
    },

    connected(userId) {
      if (isClosed) return;
      const person = people.get(userId);
      if (person) {
        clearTimeout(person.timer);
        person.connections += 1;
        return;
      }
      const since = new Date();
      people.set(userId, { connections: 1, since, timer: null });
      onChange(userId, { isOnline: true, since });
    },

    /** Waits a moment before calling someone offline, because a refresh also disconnects. */
    disconnected(userId) {
      const person = people.get(userId);
      if (!person) return;
      person.connections -= 1;
      if (person.connections > 0) return;
      const leftAt = new Date();
      person.timer = setTimeout(() => goOffline(userId, leftAt), offlineAfterMs);
    },

    /** Saves when everyone was last here, before the server stops. */
    async close() {
      isClosed = true;
      const now = new Date();
      await Promise.all([...people.keys()].map((userId) => goOffline(userId, now)));
    },
  };
}
