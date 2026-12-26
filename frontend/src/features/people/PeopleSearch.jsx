import { useId, useState } from 'react';
import { Input } from '../../components/Input.jsx';
import { cn } from '../../lib/cn.js';
import { useDebounced } from '../../lib/hooks.js';
import { useSearchPeopleQuery } from '../conversations/conversationsApi.js';
import { PersonSummary } from './PersonSummary.jsx';

const SEARCHABLE = /^(@?[a-z0-9_]{2,20}|\S+@\S+\.\S+)$/;

/** A search field with results that can be picked by mouse, touch or arrow keys. */
export function PeopleSearch({ onPick }) {
  const listId = useId();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const query = useDebounced(text.trim().toLowerCase(), 250);
  const canSearch = SEARCHABLE.test(query);
  const { currentData, error, isFetching } = useSearchPeopleQuery(query, { skip: !canSearch });
  const people = (canSearch && currentData?.users) || [];
  const activeIndex = Math.min(active, people.length - 1);
  const optionId = (index) => `${listId}-${index}`;

  const onKeyDown = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && people.length > 0) {
      event.preventDefault();
      setActive((activeIndex + step + people.length) % people.length);
    } else if (event.key === 'Enter' && people[activeIndex]) {
      event.preventDefault();
      onPick(people[activeIndex]);
    }
  };

  let status = '';
  if (error) status = error.message;
  else if (canSearch && currentData && people.length === 0) {
    status = query.slice(1).includes('@')
      ? 'Nobody uses this email address'
      : 'No username starts like this';
  } else if (isFetching) status = 'Searching';
  else if (people.length > 0) status = `${people.length} found`;

  return (
    <>
      <Input
        label="Username or email"
        role="combobox"
        aria-expanded={people.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={people.length > 0 ? optionId(activeIndex) : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        data-autofocus
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <p role="status" className="mt-2 min-h-5 text-sm text-muted">
        {status}
      </p>
      <ul
        id={listId}
        role="listbox"
        aria-label="People"
        className="mt-1 max-h-72 divide-y divide-line overflow-y-auto"
      >
        {people.map((person, index) => (
          <li
            key={person.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            className={cn('cursor-pointer px-2 py-2', index === activeIndex && 'bg-selected')}
            onPointerMove={() => setActive(index)}
            onClick={() => onPick(person)}
          >
            <PersonSummary person={person} />
          </li>
        ))}
      </ul>
    </>
  );
}
