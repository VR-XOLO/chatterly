import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { hasTouchKeyboard } from '../../lib/hooks.js';
import { MessageMenu } from '../messages/MessageMenu.jsx';
import { MessageRow } from '../messages/MessageRow.jsx';
import { toQuote } from '../messages/messagesSlice.js';
import { Quote } from '../messages/Quote.jsx';
import { ReactionList, ReactionPicker } from '../messages/ReactionDialogs.jsx';
import { receiptOf } from '../messages/receiptOf.js';
import { buildRows } from '../messages/rows.js';
import { otherOf } from './demoState.js';

const MAX_LENGTH = 4000;
const SEEDED = 3; // There from the start, so not announced.

function DemoComposer({ me, state, act }) {
  const field = useRef(null);
  const other = otherOf(me.id);
  const text = state.drafts[me.id];
  const composing = state.composing[me.id];
  const message = composing && state.items.find(({ id }) => id === composing.id);
  const isEditing = composing?.mode === 'edit';
  const composingKey = composing && `${composing.mode} ${composing.id}`;

  useEffect(() => {
    if (composingKey) field.current.focus();
  }, [composingKey]);

  useLayoutEffect(() => {
    const { style } = field.current;
    style.height = 'auto';
    style.height = `${field.current.scrollHeight + 2}px`;
  }, [text]);

  const submit = (event) => {
    event.preventDefault();
    act('submit', { at: Date.now() });
  };
  const onKeyDown = (event) => {
    if (event.key === 'Escape' && composing) act('cancel');
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    if (!hasTouchKeyboard()) submit(event);
  };

  return (
    <form onSubmit={submit} className="border-t border-line px-4 py-2.5 md:px-6">
      {message && (
        <div className="mb-2 flex items-start gap-2 rounded-md bg-selected py-1.5 pr-1 pl-2.5 text-sm">
          <div className="min-w-0 flex-1">
            <Quote
              name={
                isEditing
                  ? 'Edit message'
                  : `Reply to ${message.senderId === me.id ? 'yourself' : other.name}`
              }
              quote={toQuote(message)}
            />
          </div>
          <Button variant="ghost" onClick={() => act('cancel')}>
            Cancel
          </Button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <textarea
          ref={field}
          rows={1}
          maxLength={MAX_LENGTH}
          aria-label={`Write to ${other.short} as ${me.short}`}
          placeholder={`Write as ${me.short}`}
          value={text}
          onChange={(event) => act('write', { text: event.target.value })}
          onKeyDown={onKeyDown}
          className="block max-h-24 min-w-0 flex-1 resize-none rounded-md border border-line-strong bg-surface px-2.5 py-1.5 pointer-coarse:py-2.5 pointer-coarse:text-[1rem]"
        />
        <Button
          type="submit"
          variant="primary"
          disabled={text.trim() === ''}
          onPointerDown={(event) => event.preventDefault()}
        >
          {isEditing ? 'Save' : 'Send'}
        </Button>
      </div>
    </form>
  );
}

/** One person's screen. */
export function DemoWindow({ me, state, dispatch }) {
  const list = useRef(null);
  const other = otherOf(me.id);
  const [menu, setMenu] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [highlighted, setHighlighted] = useState(null);
  const act = (type, fields) => dispatch({ type, by: me.id, ...fields });

  const items = state.items.map((item) => ({ ...item, isHidden: item.hiddenFor.includes(me.id) }));
  const rows = buildRows({ items, outbox: [], hasOlder: false, myId: me.id, readUpTo: null });
  const opened = items.find(({ id }) => id === dialog?.message.id);
  const newest = items.at(-1);
  const isTyping =
    state.drafts[other.id].trim() !== '' && state.composing[other.id]?.mode !== 'edit';

  useLayoutEffect(() => {
    const element = list.current;
    const toEnd = () => {
      element.scrollTop = element.scrollHeight;
    };
    toEnd();
    // The text takes up more room once its typeface has loaded.
    document.fonts?.ready.then(toEnd);
  }, [items.length]);

  const jump = (seq) => {
    const row = list.current.children[seq - 1];
    list.current.scrollTop = row.offsetTop - list.current.clientHeight / 3;
    setHighlighted(seq);
    setTimeout(() => setHighlighted((now) => (now === seq ? null : now)), 2_000);
  };

  const onAction = (action, message, emoji) => {
    if (action === 'copy') navigator.clipboard?.writeText(message.text).catch(() => {});
    else if (action === 'pickReaction') setDialog({ type: 'pick', message });
    else act(action, { message, emoji });
  };

  return (
    <section aria-label={`${me.short}'s screen`} className="flex min-w-0 flex-col bg-surface">
      <h2 className="border-b border-line bg-panel px-4 py-1.5 text-sm font-semibold md:px-6">
        {me.short}&rsquo;s screen
      </h2>
      <div className="flex min-h-14 items-center gap-2.5 border-b border-line px-4 md:px-6">
        <Avatar name={other.name} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-lg leading-tight font-bold">{other.name}</p>
          <p className="truncate text-sm text-muted">
            {isTyping ? `${other.short} is typing` : 'online'}
          </p>
        </div>
      </div>
      <div
        ref={list}
        role="region"
        aria-label={`Messages on ${me.short}'s screen`}
        tabIndex={0}
        className="relative h-48 overflow-y-auto pt-2 -outline-offset-2 md:h-72"
      >
        {rows.map((row) => (
          <MessageRow
            key={row.key}
            row={row}
            receipt={receiptOf(state, row.seq)}
            senderName={other.name}
            quotedName={row.replyTo?.senderId === me.id ? 'You' : other.name}
            isHighlighted={row.seq === highlighted}
            onOpenMenu={(message, button, point) =>
              setMenu({ row: message, button, point, at: Date.now() })
            }
            onOpenReactions={(message) => setDialog({ type: 'reactions', message })}
            onJump={jump}
          />
        ))}
      </div>
      <p aria-live="polite" className="sr-only">
        {newest.senderId === other.id && newest.text !== '' && newest.seq > SEEDED
          ? `On ${me.short}'s screen, from ${other.short}: ${newest.text}`
          : ''}
      </p>
      <DemoComposer me={me} state={state} act={act} />

      {menu && (
        <MessageMenu
          key={menu.at}
          opened={menu}
          myId={me.id}
          canReply
          canForward={false}
          onAction={onAction}
          onClose={({ refocus, button }) => {
            setMenu(null);
            if (refocus) button?.focus();
          }}
        />
      )}
      {dialog?.type === 'pick' && (
        <ReactionPicker
          onClose={() => setDialog(null)}
          onPick={(emoji) => {
            setDialog(null);
            act('react', { message: dialog.message, emoji });
          }}
        />
      )}
      {dialog?.type === 'reactions' && opened?.reactions.length > 0 && (
        <ReactionList
          reactions={opened.reactions}
          myId={me.id}
          nameOf={() => other.name}
          onClose={() => setDialog(null)}
          onRemove={() => {
            setDialog(null);
            act('react', { message: opened, emoji: null });
          }}
        />
      )}
    </section>
  );
}
