import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { useNames } from '../groups/useNames.js';
import { messagesActions, selectMessages, toQuote } from './messagesSlice.js';
import { Quote } from './Quote.jsx';

/** Above the text field while answering or editing a message. */
export function ComposingBanner({ conversation, composing }) {
  const dispatch = useDispatch();
  const { id } = conversation;
  const { mode, message } = composing;
  const myId = useSelector((state) => state.session.user.id);
  const nameOf = useNames(conversation);
  // It may be edited or deleted in the meantime.
  const current = useSelector((state) =>
    selectMessages(state, id)?.items.find((item) => item.id === message.id),
  );
  const name = message.senderId === myId ? 'yourself' : nameOf(message.senderId);
  return (
    <div className="mb-2 flex items-start gap-2 rounded-md bg-selected py-1.5 pr-1 pl-2.5 text-sm">
      <div className="min-w-0 flex-1">
        <Quote
          name={mode === 'edit' ? 'Edit message' : `Reply to ${name}`}
          quote={toQuote(current ?? message)}
        />
      </div>
      <Button variant="ghost" onClick={() => dispatch(messagesActions.composingEnded(id))}>
        Cancel
      </Button>
    </div>
  );
}
