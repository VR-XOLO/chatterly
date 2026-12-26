import { useEffect, useReducer } from 'react';
import { DemoWindow } from './DemoWindow.jsx';
import { demoReducer, newDemo, PEOPLE } from './demoState.js';

// Long enough to see the ticks change.
const DELIVERED_AFTER_MS = 500;
const READ_AFTER_MS = 1_400;

/** Both sides of one conversation, drawn with the components of the app. Nothing leaves the page. */
export function DemoChat() {
  const [state, dispatch] = useReducer(demoReducer, undefined, () => newDemo());
  const last = state.items.length;

  useEffect(() => {
    const delivered = setTimeout(
      () => dispatch({ type: 'delivered', seq: last }),
      DELIVERED_AFTER_MS,
    );
    const read = setTimeout(() => dispatch({ type: 'read', seq: last }), READ_AFTER_MS);
    return () => {
      clearTimeout(delivered);
      clearTimeout(read);
    };
  }, [last]);

  return (
    <div className="grid overflow-hidden rounded-lg border border-line-strong max-md:divide-y md:grid-cols-2 md:divide-x">
      {PEOPLE.map((person) => (
        <DemoWindow key={person.id} me={person} state={state} dispatch={dispatch} />
      ))}
    </div>
  );
}
