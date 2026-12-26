import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ModelError } from '../src/config/gemini.js';
import { Usage } from '../src/modules/ai/models/usage.model.js';
import { AssistantChat } from '../src/modules/assistant/models/assistantChat.model.js';
import { Turn } from '../src/modules/assistant/models/turn.model.js';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase, until } from './helpers.js';
import { createPuppet } from './puppet.js';

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);

let puppet, chat, priya, omar, browser;
beforeEach(async () => {
  puppet = createPuppet();
  chat = await startChatServer({ model: puppet.model });
  [priya, omar] = await Promise.all(['priya', 'omar'].map(chat.register));
  browser = await chat.connect(priya.token);
});
afterEach(() => chat.stop());

const ask = (text = 'Hi', clientId = randomUUID(), person = priya) =>
  person.send('post', 'assistant/questions', { text, clientId });
const load = async (person = priya, query = '') =>
  (await person.send('get', `assistant${query}`).expect(200)).body.data;
const eventsOf = (name, from = browser) =>
  from.events.filter(([event]) => event === `assistant:${name}`).map(([, payload]) => payload);
const ended = (count = 1) =>
  until(() => {
    expect(eventsOf('ended')).toHaveLength(count);
    return eventsOf('ended').at(-1);
  });
/** Waits until the model has been asked this many times, so that words are not handed out early. */
const asked = (count) => until(() => expect(puppet.questions()).toHaveLength(count));
async function askAndFinish(text, answer) {
  const count = puppet.questions().length;
  const { body } = await ask(text).expect(201);
  await asked(count + 1);
  puppet.finish(answer);
  await ended(count + 1);
  return body.data.turn;
}

describe('an answer', () => {
  it('streams to all tabs of the person who asked, to nobody else, and is stored', async () => {
    const second = await chat.connect(priya.token);
    const stranger = await chat.connect(omar.token);
    const { body } = await ask('What is seq?').expect(201);
    const { turn, replyId } = body.data;
    expect(turn).toMatchObject({ seq: 1, question: 'What is seq?', answer: null });
    await asked(1);
    puppet.play('A ');
    puppet.finish('number');

    const { turn: finished, error } = await ended();
    expect(error).toBeNull();
    expect(finished.answer).toEqual({ text: 'A number', status: 'complete' });
    const chunks = [
      { replyId, at: 0, text: 'A ' },
      { replyId, at: 2, text: 'number' },
    ];
    expect(eventsOf('started')).toEqual([{ turn, replyId }]);
    expect(eventsOf('chunk')).toEqual(chunks);
    await until(() => expect(eventsOf('ended', second)).toHaveLength(1));
    expect(eventsOf('chunk', second)).toEqual(chunks);
    expect(stranger.names()).toEqual([]);

    expect(await load()).toEqual({ turns: [finished], hasOlder: false, reply: null });
    expect(await load(omar)).toMatchObject({ turns: [] });
  });

  it('can be picked up again in the middle, after a lost connection', async () => {
    await ask().expect(201);
    await asked(1);
    puppet.play('First ');
    await until(() => expect(eventsOf('chunk')).toHaveLength(1));
    browser.socket.close();
    puppet.play('second ');

    browser = await chat.connect(priya.token);
    const { reply, turns } = await until(async () => {
      const data = await load();
      expect(data.reply.text).toBe('First second ');
      return data;
    });
    expect(reply.turnId).toBe(turns[0].id);
    puppet.finish('third');
    expect((await ended()).turn.answer.text).toBe('First second third');
    expect(eventsOf('chunk')).toEqual([{ replyId: reply.id, at: 13, text: 'third' }]);
  });

  it('keeps what was written when it is stopped', async () => {
    const { replyId } = (await ask()).body.data;
    await asked(1);
    puppet.play('Half');
    await until(() => expect(eventsOf('chunk')).toHaveLength(1));
    // An old id, for example from another tab, stops nothing.
    await priya.send('post', 'assistant/stop', { replyId: randomUUID() }).expect(200);
    expect((await load()).reply).not.toBeNull();
    await priya.send('post', 'assistant/stop', { replyId }).expect(200);
    const { turns, reply } = await load();
    expect(reply).toBeNull();
    expect(turns[0].answer).toEqual({ text: 'Half', status: 'stopped' });
    expect(puppet.requests[0].signal.aborted).toBe(true);
    await askAndFinish('Next', 'Fine');
  });

  it('that breaks off keeps its words, says why, and can be asked again', async () => {
    const { turn } = (await ask()).body.data;
    await asked(1);
    puppet.play('Half', new ModelError('busy', 503));
    const first = await ended();
    expect(first.error.code).toBe('AI_BUSY');
    expect(first.turn.answer).toEqual({ text: 'Half', status: 'failed' });

    await priya.send('post', 'assistant/regenerate', { turnId: turn.id }).expect(200);
    await asked(2);
    puppet.finish('Whole');
    expect((await ended(2)).turn).toMatchObject({
      id: turn.id,
      answer: { text: 'Whole', status: 'complete' },
    });
    // The broken answer is not part of what the model sees.
    expect(puppet.questions()[1].messages).toEqual([{ role: 'user', text: 'Hi' }]);
  });

  it('replaces the old one only once there is a new one', async () => {
    const turn = await askAndFinish('Hi', 'Good');
    await priya.send('post', 'assistant/regenerate', { turnId: turn.id }).expect(200);
    await asked(2);
    puppet.play('Worse', new ModelError('busy', 503));
    expect((await ended(2)).turn.answer).toEqual({ text: 'Good', status: 'complete' });
    expect((await load()).turns[0].answer.text).toBe('Good');

    await askAndFinish('More', 'Yes');
    const res = await priya.send('post', 'assistant/regenerate', { turnId: turn.id }).expect(409);
    expect(res.body.error.code).toBe('NOT_LAST');
  });

  it('is never written twice at once, or twice for the same question', async () => {
    const clientId = randomUUID();
    const first = (await ask('Hi', clientId).expect(201)).body.data;
    expect((await ask('Hi', clientId).expect(201)).body.data).toEqual(first);
    expect((await ask('Other').expect(409)).body.error.code).toBe('AI_ANSWERING');
    // Other people are not held up.
    await ask('Hi', randomUUID(), omar).expect(201);
    await asked(2);
    expect((await load()).turns).toHaveLength(1);
  });

  it('says when nothing is left today, and keeps the question', async () => {
    await askAndFinish('Hi', 'Hello');
    await Usage.updateOne({ who: priya.id }, { requests: 30 });
    await ask('One more').expect(201);
    const { error, turn } = await ended(2);
    expect(error).toMatchObject({ code: 'AI_LIMIT_REACHED' });
    expect(turn).toMatchObject({ question: 'One more', answer: null });
  });

  it('is saved as far as it got when the server stops', async () => {
    await ask().expect(201);
    await asked(1);
    puppet.play('Half');
    await until(() => expect(eventsOf('chunk')).toHaveLength(1));
    await chat.app.locals.stopAnswers();
    expect((await load()).turns[0].answer).toEqual({ text: 'Half', status: 'failed' });
  });
});

describe('the memory', () => {
  it('sends earlier turns, but no question that was never answered', async () => {
    await askAndFinish('My dog is Biscuit', 'Nice');
    await ask('Lost').expect(201);
    await asked(2);
    puppet.play(new ModelError('busy', 503));
    // A busy model is asked up to three times before the first word.
    await until(() => expect(puppet.questions().length).toBeGreaterThan(2), 5_000);
    puppet.play(new ModelError('blocked', 'safety'));
    await ended(2);
    const before = puppet.questions().length;
    await ask('Who is Biscuit?').expect(201);
    await asked(before + 1);
    expect(puppet.questions().at(-1).messages).toEqual([
      { role: 'user', text: 'My dog is Biscuit' },
      { role: 'model', text: 'Nice' },
      { role: 'user', text: 'Who is Biscuit?' },
    ]);
  });

  /** Stores turns without asking the model. */
  async function fill(count, answerLength) {
    await AssistantChat.create({ userId: priya.id, lastSeq: count });
    await Turn.insertMany(
      Array.from({ length: count }, (_, index) => ({
        userId: priya.id,
        seq: index + 1,
        clientId: randomUUID(),
        question: `Question ${index + 1}`,
        answer: { text: 'x'.repeat(answerLength), status: 'complete' },
      })),
    );
  }

  it('turns old messages into a summary, which costs the person no request', async () => {
    await fill(6, 4_000);
    await askAndFinish('Question 7', 'Short');
    const chatRow = await until(async () => {
      const row = await AssistantChat.findOne({ userId: priya.id }).lean();
      expect(row.summary).toBe('Priya likes trains.');
      return row;
    });
    const [{ messages }] = puppet.summaries();
    expect(messages[0].text).toContain('Person: Question 1\n');
    expect(messages[0].text).not.toContain('Question 7');
    expect((await Usage.findOne({ who: priya.id })).requests).toBe(1);
    expect((await Usage.findOne({ who: 'app' })).requests).toBe(2);

    await ask('Question 8').expect(201);
    await asked(2);
    const { system, messages: sent } = puppet.questions()[1];
    expect(system).toContain('Priya likes trains.');
    expect(sent[0].text).toBe(`Question ${chatRow.summarizedSeq + 1}`);
    const size = sent.reduce((sum, { text }) => sum + text.length, 0);
    expect(size).toBeLessThan(13_000);
    // Everything is still there to read.
    expect((await load()).turns).toHaveLength(8);
  });

  it('stays within its budget when no summary could be written', async () => {
    await fill(30, 4_000);
    await ask('Now').expect(201);
    await asked(1);
    const { messages } = puppet.questions()[0];
    const size = messages.reduce((sum, { text }) => sum + text.length, 0);
    expect(size).toBeLessThanOrEqual(40_000);
    expect(messages.at(-3).text).toBe('Question 30');
  });

  it('pages back through old turns', async () => {
    await fill(25, 10);
    const newest = await load();
    expect(newest.turns.map(({ seq }) => seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 6));
    expect(newest.hasOlder).toBe(true);
    const older = await load(priya, '?before=6');
    expect(older.turns.map(({ seq }) => seq)).toEqual([1, 2, 3, 4, 5]);
    expect(older.hasOlder).toBe(false);
  });

  it('is gone after clearing, also when an answer is still being written', async () => {
    await askAndFinish('Secret', 'Noted');
    await ask('More').expect(201);
    await asked(2);
    puppet.play('Half');
    await priya.send('delete', 'assistant').expect(200);
    expect(await load()).toEqual({ turns: [], hasOlder: false, reply: null });
    expect(await AssistantChat.countDocuments()).toBe(0);
    await until(() => expect(eventsOf('cleared')).toHaveLength(1));
    await ask('Fresh').expect(201);
    await asked(3);
    expect(puppet.questions()[2].messages).toEqual([{ role: 'user', text: 'Fresh' }]);
  });
});

it('refuses questions when the server has no AI', async () => {
  const plain = await startChatServer();
  const sam = await plain.register('sam');
  const res = await ask('Hi', randomUUID(), sam).expect(503);
  expect(res.body.error.code).toBe('AI_UNAVAILABLE');
  expect((await load(sam)).turns).toEqual([]);
  await plain.stop();
});
