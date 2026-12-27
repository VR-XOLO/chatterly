import { useCallback, useMemo } from 'react';
import { AI_ID } from '../ai/mention.js';
import { isGroup } from '../conversations/conversationsSlice.js';
import { useGetMembersQuery } from './groupsApi.js';

/** Everyone who is or was in the chat, by user id. */
function usePeople({ id, type, person }) {
  const { data } = useGetMembersQuery(id, { skip: !isGroup({ type }) });
  return useMemo(() => {
    const people = person ? [person] : [...(data?.members ?? []), ...(data?.former ?? [])];
    return new Map(people.map((someone) => [someone.id, someone]));
  }, [person, data]);
}

/** Returns a function from user id to name, for everyone who is or was in the chat. */
export function useNames(conversation) {
  const people = usePeople(conversation);
  return useCallback(
    (userId) => (userId === AI_ID ? 'AI' : (people.get(userId)?.name ?? 'Someone')),
    [people],
  );
}

/** Returns a function from user id to the address of their photo, if they have one. */
export function usePhotos(conversation) {
  const people = usePeople(conversation);
  return useCallback((userId) => people.get(userId)?.avatarUrl, [people]);
}
