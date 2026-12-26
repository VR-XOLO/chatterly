import { useCallback, useMemo } from 'react';
import { AI_ID } from '../ai/mention.js';
import { isGroup } from '../conversations/conversationsSlice.js';
import { useGetMembersQuery } from './groupsApi.js';

/** Returns a function from user id to name, for everyone who is or was in the chat. */
export function useNames(conversation) {
  const { id, person } = conversation;
  const { data } = useGetMembersQuery(id, { skip: !isGroup(conversation) });
  const names = useMemo(() => {
    const people = person ? [person] : [...(data?.members ?? []), ...(data?.former ?? [])];
    return new Map(people.map(({ id: userId, name }) => [userId, name]));
  }, [person, data]);
  return useCallback(
    (userId) => (userId === AI_ID ? 'AI' : (names.get(userId) ?? 'Someone')),
    [names],
  );
}
