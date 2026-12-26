import { useState } from 'react';
import { Input } from '../../components/Input.jsx';
import { PersonSummary } from '../people/PersonSummary.jsx';
import { useGetContactsQuery } from './groupsApi.js';

/** Checkboxes for everyone I have a chat with. picked is a list of ids. */
export function PeoplePicker({ picked, onChange, exceptIds = [] }) {
  const { data, error } = useGetContactsQuery();
  const [text, setText] = useState('');
  const query = text.trim().toLowerCase().replace(/^@/, '');

  if (!data) return <p className="text-muted">{error ? error.message : 'Loading'}</p>;
  const people = data.people.filter((person) => !exceptIds.includes(person.id));
  if (people.length === 0) {
    return (
      <p className="text-muted">
        {data.people.length > 0
          ? 'Everyone you chat with is already in this group.'
          : 'You can add people once they have accepted a chat with you.'}
      </p>
    );
  }
  const shown = people.filter(
    ({ name, username }) => name.toLowerCase().includes(query) || username.includes(query),
  );

  return (
    <>
      <Input
        label="Find someone you chat with"
        autoComplete="off"
        data-autofocus
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <p role="status" className="mt-2 min-h-5 text-sm text-muted">
        {shown.length === 0
          ? 'Nobody you chat with has this name'
          : picked.length > 0 && `${picked.length} chosen`}
      </p>
      <ul className="mt-1 max-h-72 divide-y divide-line overflow-y-auto">
        {shown.map((person) => (
          <li key={person.id}>
            <label className="flex cursor-pointer items-center justify-between gap-3 px-2 py-2 hover:bg-panel">
              <PersonSummary person={person} />
              <input
                type="checkbox"
                className="size-4.5 shrink-0 accent-accent"
                checked={picked.includes(person.id)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...picked, person.id]
                      : picked.filter((id) => id !== person.id),
                  )
                }
              />
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}
