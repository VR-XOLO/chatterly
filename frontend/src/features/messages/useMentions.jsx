import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { cn } from '../../lib/cn.js';
import { AI_ID } from '../ai/mention.js';
import { isGroup } from '../conversations/conversationsSlice.js';
import { useGetMembersQuery } from '../groups/groupsApi.js';

const MAX_SHOWN = 6;
// The word at the cursor, if it begins with @.
const WORD = /(?:^|[\s(])[@＠]([\p{L}\p{N}_.]*)$/u;
const AI = { id: AI_ID, handle: 'ai', name: 'AI', hint: 'Answers for everyone to see' };

/**
 * The list that opens after an @ in the text field. The field keeps the focus, and screen
 * readers follow through aria-activedescendant. Returns { fieldProps, onKeyDown, element }.
 * onKeyDown returns true when the list has used the key.
 */
export function useMentions({ conversation, field, text, onText, isDisabled }) {
  const listId = useId();
  const myId = useSelector((state) => state.session.user.id);
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState(0);
  // The start of a word whose list was closed with Escape.
  const [closedAt, setClosedAt] = useState(null);
  const nextCursor = useRef(null);

  const typed = isDisabled ? null : WORD.exec(text.slice(0, cursor))?.[1];
  const start = cursor - (typed?.length ?? 0);
  const isWanted = typed !== undefined && typed !== null && closedAt !== start;
  const inGroup = isGroup(conversation);
  const { data } = useGetMembersQuery(conversation.id, { skip: !inGroup || !isWanted });

  const query = (typed ?? '').toLowerCase();
  const matches = ({ handle, name }) =>
    [handle, ...name.split(/\s+/)].some((word) => word.toLowerCase().startsWith(query));
  const people = (data?.members ?? [])
    .filter(({ id }) => id !== myId)
    .map(({ id, name, username }) => ({ id, name, handle: username, hint: `@${username}` }));
  const options = isWanted
    ? [...(conversation.isAiOn ? [AI] : []), ...people].filter(matches).slice(0, MAX_SHOWN)
    : [];
  // Nothing is left to choose once the only name is written out, so Enter can send.
  const isOpen = options.length > 0 && !(options.length === 1 && options[0].handle === query);
  const active = Math.min(picked, options.length - 1);

  // React writes the text first, and the browser then moves the cursor to the end.
  useLayoutEffect(() => {
    if (nextCursor.current === null) return;
    field.current.setSelectionRange(nextCursor.current, nextCursor.current);
    nextCursor.current = null;
  }, [field, text]);

  const pick = ({ handle }) => {
    const after = text.slice(cursor);
    const added = `${handle}${after.startsWith(' ') ? '' : ' '}`;
    nextCursor.current = start + handle.length + 1;
    setCursor(nextCursor.current);
    setPicked(0);
    onText(text.slice(0, start) + added + after);
  };

  const onKeyDown = (event) => {
    if (!isOpen || event.nativeEvent.isComposing || event.shiftKey) return false;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) setPicked((active + step + options.length) % options.length);
    else if (event.key === 'Enter' || event.key === 'Tab') pick(options[active]);
    else if (event.key === 'Escape') setClosedAt(start);
    else return false;
    event.preventDefault();
    return true;
  };

  const optionId = (index) => `${listId}-${index}`;
  return {
    onKeyDown,
    fieldProps: {
      onSelect: (event) => {
        const { selectionStart } = event.target;
        if (selectionStart === cursor) return;
        setCursor(selectionStart);
        setPicked(0);
      },
      'aria-autocomplete': 'list',
      ...(isOpen && { 'aria-controls': listId, 'aria-activedescendant': optionId(active) }),
    },
    /** For the change event, where the cursor has moved together with the text. */
    onTextChange: (event) => {
      setCursor(event.target.selectionStart);
      setPicked(0);
      if (!event.target.value.includes('@')) setClosedAt(null);
    },
    element: isOpen && (
      <ul
        id={listId}
        role="listbox"
        aria-label="Mention"
        className="absolute bottom-full left-0 z-10 mb-3 w-72 max-w-full overflow-hidden rounded-lg border bg-surface py-1.5 shadow-pop"
      >
        {options.map((option, index) => (
          <li
            key={option.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === active}
            // Keeps the focus in the field.
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => pick(option)}
            className={cn(
              'flex cursor-pointer items-baseline gap-2 px-3 py-1.5 hover:bg-panel pointer-coarse:min-h-11 pointer-coarse:items-center',
              index === active && 'bg-selected hover:bg-selected',
            )}
          >
            <span className="truncate font-semibold">{option.name}</span>
            <span className="truncate text-sm text-muted">{option.hint}</span>
          </li>
        ))}
      </ul>
    ),
  };
}
