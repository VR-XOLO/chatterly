import { useId, useLayoutEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { hasTouchKeyboard } from '../../lib/hooks.js';
import { isSendKey, useGrowingField } from '../messages/field.js';
import { stop } from './assistantActions.js';
import { assistantActions, selectAssistant } from './assistantSlice.js';

const MAX_LENGTH = 4000;
const SHOW_LEFT_FROM = 5;
const count = new Intl.NumberFormat();

export function AssistantComposer({ info, isBusy, onAsk }) {
  const dispatch = useDispatch();
  const field = useRef(null);
  const noteId = useId();
  const { draft, reply } = useSelector(selectAssistant);
  const text = draft.trim();
  const isTooLong = text.length > MAX_LENGTH;
  const canSend = text !== '' && !isTooLong && !isBusy;
  useGrowingField(field, draft);
  // On phones this would open the keyboard over the messages.
  useLayoutEffect(() => {
    if (!hasTouchKeyboard()) field.current.focus();
  }, []);

  const submit = (event) => {
    event.preventDefault();
    if (!canSend) return;
    dispatch(assistantActions.draftChanged(''));
    onAsk(text);
  };
  const { leftToday, isPaidTier } = info;

  return (
    <form onSubmit={submit} className="shrink-0 border-t border-line px-4 py-2.5 md:px-6">
      <div className="flex items-end gap-2">
        <textarea
          ref={field}
          rows={1}
          aria-label="Question to the AI"
          aria-describedby={noteId}
          aria-invalid={isTooLong || undefined}
          placeholder="Write a question"
          value={draft}
          onChange={(event) => dispatch(assistantActions.draftChanged(event.target.value))}
          onKeyDown={(event) => isSendKey(event) && submit(event)}
          className="block max-h-40 min-w-0 flex-1 resize-none rounded-md border border-line-strong bg-surface px-2.5 py-1.5 pointer-coarse:py-2.5 pointer-coarse:text-[1rem]"
        />
        {reply ? (
          <Button onClick={() => dispatch(stop(reply.id))}>Stop</Button>
        ) : (
          <Button
            type="submit"
            variant="primary"
            disabled={!canSend}
            // Keeps the focus in the field, and with it the keyboard on phones.
            onPointerDown={(event) => event.preventDefault()}
          >
            Send
          </Button>
        )}
      </div>
      <p id={noteId} role="status" className="text-sm text-error empty:hidden">
        {isTooLong &&
          `${count.format(text.length - MAX_LENGTH)} characters too long. The limit is ${count.format(MAX_LENGTH)}.`}
      </p>
      <p className="pt-1.5 text-sm text-muted">
        {isPaidTier
          ? 'Goes to Google Gemini. Answers can be wrong.'
          : 'Goes to Google Gemini, and people at Google may read it. Answers can be wrong.'}
        {leftToday <= SHOW_LEFT_FROM &&
          ` ${leftToday} ${leftToday === 1 ? 'question' : 'questions'} left today.`}
      </p>
    </form>
  );
}
