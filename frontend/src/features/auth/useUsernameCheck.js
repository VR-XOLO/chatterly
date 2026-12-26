import { useDebounced } from '../../lib/hooks.js';
import { useUsernameAvailableQuery } from './authApi.js';

const USERNAME = /^[a-z0-9_]{3,20}$/;

export const validateUsername = (value) =>
  USERNAME.test(value.trim().toLowerCase()) || 'Use 3 to 20 letters, numbers or underscores';

/** Asks the server about a username once typing pauses. Skips the one the person has already. */
export function useUsernameCheck(typed, current) {
  const username = typed.trim().toLowerCase();
  const settled = useDebounced(username, 400);
  const canAsk = USERNAME.test(settled) && settled !== current;
  const { currentData } = useUsernameAvailableQuery(settled, { skip: !canAsk });

  // While typing, the last answer belongs to a different name.
  if (settled !== username || !canAsk || !currentData) return {};
  return currentData.available
    ? { hint: `${username} is available` }
    : { error: 'This username is taken' };
}
