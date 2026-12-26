import { randomUUID } from 'node:crypto';
import { Conversation } from '../src/modules/conversation/models/conversation.model.js';
import { Member } from '../src/modules/conversation/models/member.model.js';
import { directKeyOf } from '../src/modules/conversation/services/conversation.store.js';
import { Message } from '../src/modules/message/models/message.model.js';
import { toPreview, toQuote } from '../src/modules/message/services/message.service.js';
import { createUser, updateProfile } from '../src/modules/user/services/user.service.js';

/** Everyone in the sample data signs in with this. It exists only in the temporary database. */
export const SAMPLE_PASSWORD = 'sample password';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const PEOPLE = {
  priya: ['Priya Nair', 'At the climbing wall on Tuesdays'],
  omar: ['Omar Haddad', 'Better on the phone'],
  lena: ['Lena Fischer', ''],
  sam: ['Sam Lee', 'Out until Monday'],
  noor: ['Noor Rahman', ''],
};

/** lines: [who, text, how long ago, { reply, reactions, system, isEdited, ai }?], oldest first. */
async function addChat({ people, ids, lines, unread = {}, request, ...fields }) {
  const now = Date.now();
  const conversation = new Conversation({
    ...fields,
    request: { status: 'accepted', requestedBy: ids[people[0]], ...request },
  });
  const messages = [];
  lines.forEach(([who, text, ago, { reply, reactions = [], system, isEdited, ai } = {}], index) => {
    const createdAt = new Date(now - ago);
    messages.push({
      ...{ _id: new Message()._id, conversationId: conversation._id, seq: index + 1 },
      ...{ senderId: ids[who], clientId: randomUUID(), createdAt, updatedAt: createdAt },
      ...(system ? { type: 'system', system, text: '' } : { type: ai ? 'ai' : 'text', text }),
      ...(ai && { aiStatus: 'complete' }),
      ...(reply !== undefined && { replyTo: toQuote(messages[reply]) }),
      ...(isEdited && { editedAt: createdAt }),
      reactions: reactions.map(([by, emoji]) => ({ userId: ids[by], emoji })),
    });
  });
  const last = messages.at(-1);
  conversation.set({
    lastSeq: last.seq,
    lastMessageAt: last.createdAt,
    lastMessage: { ...last, text: toPreview(last.text) },
  });
  await conversation.save();
  await Member.insertMany(
    people.map((who, index) => {
      const lastReadSeq = last.seq - (unread[who] ?? 0);
      return {
        conversationId: conversation._id,
        userId: ids[who],
        role: fields.type === 'group' && index === 0 ? 'admin' : 'member',
        joinedAt: messages[0].createdAt,
        ...{ lastReadSeq, lastDeliveredSeq: lastReadSeq },
      };
    }),
  );
  await Message.insertMany(messages, { timestamps: false });
}

const TALK = [
  'Did you see the forecast?',
  'Not yet. Is it bad?',
  'Rain until four, then clear.',
  'Then we go after four.',
  'I can bring the big umbrella, the one that survived last autumn and two train journeys.',
  'Good. And something to eat?',
  'Bread, cheese and whatever is left of the cake.',
  'Perfect',
];

/** Fills an empty database with people and chats. messages is the length of one extra chat. */
export async function addSampleData({ messages = 0 } = {}) {
  const ids = {};
  for (const [username, [name, about]] of Object.entries(PEOPLE)) {
    const email = `${username}@example.com`;
    const user = await createUser({ name, username, email, password: SAMPLE_PASSWORD });
    ids[username] = user._id;
    if (about) await updateProfile(user._id, { about });
  }
  const direct = (a, b, lines, more) =>
    addChat({
      ...{ type: 'direct', directKey: directKeyOf(ids[a], ids[b]), people: [a, b], ids, lines },
      ...more,
    });

  await direct(
    'priya',
    'omar',
    [
      ['omar', 'Are we still on for Saturday?', DAY + 3 * HOUR],
      ['priya', 'Yes. I booked two seats on the 9:40 train.', DAY + 2 * HOUR],
      ['omar', 'Great. Which platform?', DAY + 2 * HOUR - MINUTE, { reply: 1 }],
      ['priya', 'Platform 4, next to the coffee stand', DAY, { reactions: [['omar', '👍']] }],
      ['omar', 'I made a list of places to eat: https://example.com/lunch', 40 * MINUTE],
      ['omar', 'Tell me which one you like', 39 * MINUTE],
    ],
    { unread: { priya: 2 } },
  );
  await addChat({
    ...{ type: 'group', name: 'Weekend hike', description: 'One walk every month', ids },
    people: ['priya', 'omar', 'lena', 'sam'],
    lines: [
      ['priya', '', 3 * DAY, { system: { event: 'created', name: 'Weekend hike' } }],
      ['priya', 'Lake or forest this time?', 3 * DAY - HOUR],
      ['lena', 'Forest. It will be hot.', 2 * DAY, { reactions: [['sam', '🌲']] }],
      ['sam', 'Forest, but only if we start after ten', 2 * DAY - HOUR, { isEdited: true }],
      ['omar', 'I can drive. There is room for four.', 5 * HOUR],
      ['priya', 'Forest it is. Meet at ten by the station.', 4 * HOUR],
    ].map((line, index) =>
      index === 5
        ? [...line, { reply: 3, reactions: ['omar', 'lena', 'sam'].map((who) => [who, '🎉']) }]
        : line,
    ),
  });
  // AI is on here, and there is enough to sum up.
  const tripLines = [
    ['omar', '', { system: { event: 'created', name: 'Trip to Lisbon' } }],
    ['omar', '', { system: { event: 'aiOn' } }],
    ['omar', '@ai What is the weather in Lisbon like in March?'],
    [
      'omar',
      'Mild and changeable. Most days reach **16 to 18 degrees**, and it can rain for a day or two at a time. Bring a light jacket.',
      { reply: 2, ai: true },
    ],
    ['priya', 'That settles my packing'],
    ['lena', 'Who is still awake?'],
    ['sam', 'Me, sadly'],
    ['omar', 'I found flights for 120 euros, leaving Friday at 18:40'],
    ['lena', 'From which airport?'],
    ['omar', 'The small one. The bus takes 40 minutes'],
    ['sam', 'I can live with that'],
    ['lena', 'Same'],
    ['sam', 'My suitcase has lost a wheel again'],
    ['lena', 'It was a good wheel'],
    ['omar', 'Priya, are you fine with leaving on Friday evening? I want to book tomorrow at noon'],
    ['sam', 'There is a flat near the river with four beds, 95 euros a night'],
    ['lena', 'Looks lovely. Is there a lift?'],
    ['sam', 'Third floor, no lift'],
    ['lena', 'Then my knee votes for the hotel'],
    ['omar', 'The hotel is 140 a night, with breakfast'],
    ['sam', 'Breakfast wins. Let us take the hotel'],
    ['lena', 'Thank you, says the knee'],
    ['omar', 'I reserved the hotel. We can cancel for free until Tuesday'],
    ['lena', 'Has anyone been to the tile museum?'],
    ['sam', 'No, but I want to'],
    ['lena', 'It is closed on Mondays, so Saturday or Sunday'],
    ['sam', 'Saturday then'],
    ['omar', 'Priya, could you book a table for Saturday evening? You always find the good places'],
    ['lena', 'She does'],
    ['sam', 'Nothing with too much garlic please'],
    ['omar', 'Everything with garlic please'],
  ];
  await addChat({
    ...{ type: 'group', name: 'Trip to Lisbon', description: '', ids, unread: { priya: 26 } },
    ai: { isOn: true, changedBy: ids.omar, fromSeq: 2 },
    people: ['omar', 'priya', 'lena', 'sam'],
    lines: tripLines.map(([who, text, more], index) => [
      ...[who, text, HOUR + (tripLines.length - index) * 4 * MINUTE],
      ...(more ? [more] : []),
    ]),
  });
  await direct('priya', 'lena', [
    ['lena', 'Can you send me the recipe?', 6 * DAY],
    ['priya', 'Tonight, when I am home', 6 * DAY - HOUR],
  ]);
  await direct('noor', 'priya', [['noor', 'Hi Priya, we met at the workshop.', 2 * HOUR]], {
    request: { status: 'pending' },
    unread: { priya: 1 },
  });
  if (messages > 0) {
    const lines = Array.from({ length: messages }, (_, index) => [
      index % 5 < 2 ? 'sam' : 'priya',
      `${index + 1}. ${TALK[index % TALK.length]}`,
      (messages - index) * 7 * MINUTE,
      ...(index % 50 === 49 ? [{ reply: Math.max(0, index - 40) }] : []),
    ]);
    // An answer to something from the very beginning.
    lines[messages - 1][3] = { reply: 4 };
    await direct('sam', 'priya', lines);
  }
}
