import { toQuote } from '../messages/messagesSlice.js';

export const PEOPLE = [
  { id: 'priya', name: 'Priya Nair', short: 'Priya' },
  { id: 'omar', name: 'Omar Haddad', short: 'Omar' },
];
export const otherOf = (id) => PEOPLE.find((person) => person.id !== id);

const MINUTE = 60_000;

const newMessage = ({ seq, senderId, text, replyTo = null, createdAt, reactions = [] }) => ({
  id: `demo-${seq}`,
  clientId: `demo-${seq}`,
  seq,
  type: 'text',
  senderId,
  text,
  replyTo,
  reactions,
  hiddenFor: [],
  createdAt: new Date(createdAt).toISOString(),
});

/** The conversation as it stands when the page opens. */
export function newDemo(now = Date.now()) {
  const question = newMessage({
    seq: 1,
    senderId: 'omar',
    text: 'Are we still on for Saturday?',
    createdAt: now - 9 * MINUTE,
  });
  const answer = newMessage({
    seq: 2,
    senderId: 'priya',
    text: 'Yes. I booked two seats on the 9:40 train.',
    reactions: [{ userId: 'omar', emoji: '👍' }],
    createdAt: now - 8 * MINUTE,
  });
  const followUp = newMessage({
    seq: 3,
    senderId: 'omar',
    text: 'Which platform does it leave from?',
    replyTo: toQuote(answer),
    createdAt: now - 2 * MINUTE,
  });
  return {
    items: [question, answer, followUp],
    drafts: { priya: '', omar: '' },
    composing: { priya: null, omar: null },
    deliveredSeq: 3,
    readSeq: 3,
  };
}

/** Replaces one message, and the copies of it in replies, as the server does. */
function change(state, id, fields) {
  const changed = { ...state.items.find((item) => item.id === id), ...fields };
  return {
    ...state,
    items: state.items.map((item) => {
      if (item.id === id) return changed;
      return item.replyTo?.id === id ? { ...item, replyTo: toQuote(changed) } : item;
    }),
  };
}

const setFor = (state, key, personId, value) => ({
  ...state,
  [key]: { ...state[key], [personId]: value },
});

function endComposing(state, by) {
  const composing = state.composing[by];
  const next = setFor(state, 'composing', by, null);
  return composing?.mode === 'edit' ? setFor(next, 'drafts', by, composing.draft) : next;
}

function submit(state, by, now) {
  const text = state.drafts[by].trim();
  if (!text) return state;
  const composing = state.composing[by];
  if (composing?.mode === 'edit') {
    const message = state.items.find(({ id }) => id === composing.id);
    const next = endComposing(state, by);
    if (text === message.text) return next;
    return change(next, message.id, { text, editedAt: new Date(now).toISOString() });
  }
  const answered = composing && state.items.find(({ id }) => id === composing.id);
  const message = newMessage({
    seq: state.items.length + 1,
    senderId: by,
    text,
    replyTo: answered && toQuote(answered),
    createdAt: now,
  });
  const next = setFor(setFor(state, 'drafts', by, ''), 'composing', by, null);
  return { ...next, items: [...state.items, message] };
}

function remove(state, by, message) {
  // Whoever is answering or editing it has nothing left to do that with.
  const next = PEOPLE.filter(
    ({ id }) => state.composing[id]?.id === message.id && (id === by || message.senderId === by),
  ).reduce((current, { id }) => endComposing(current, id), state);
  if (message.senderId !== by || message.deletedAt) {
    const { hiddenFor } = state.items.find(({ id }) => id === message.id);
    return change(next, message.id, { hiddenFor: [...hiddenFor, by] });
  }
  return change(next, message.id, {
    text: '',
    reactions: [],
    replyTo: null,
    deletedAt: new Date().toISOString(),
  });
}

/** The rules of the app, without a server. by is the person who acts. */
export function demoReducer(state, action) {
  const { type, by, message } = action;
  switch (type) {
    case 'write':
      return setFor(state, 'drafts', by, action.text);
    case 'submit':
      return submit(state, by, action.at);
    case 'reply':
      return setFor(endComposing(state, by), 'composing', by, { mode: 'reply', id: message.id });
    case 'edit': {
      const ready = endComposing(state, by);
      const composing = { mode: 'edit', id: message.id, draft: ready.drafts[by] };
      return setFor(setFor(ready, 'composing', by, composing), 'drafts', by, message.text);
    }
    case 'cancel':
      return endComposing(state, by);
    case 'react': {
      const { reactions } = state.items.find(({ id }) => id === message.id);
      const others = reactions.filter(({ userId }) => userId !== by);
      const isSame = reactions.some(({ userId, emoji }) => userId === by && emoji === action.emoji);
      return change(state, message.id, {
        reactions:
          isSame || !action.emoji ? others : [...others, { userId: by, emoji: action.emoji }],
      });
    }
    case 'delete':
      return remove(state, by, message);
    case 'delivered':
      return { ...state, deliveredSeq: action.seq };
    case 'read':
      return { ...state, deliveredSeq: action.seq, readSeq: action.seq };
    default:
      return state;
  }
}
