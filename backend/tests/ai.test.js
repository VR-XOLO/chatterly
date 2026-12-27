import { setTimeout as wait } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelError, toModelError } from '../src/config/gemini.js';
import { Usage } from '../src/modules/ai/models/usage.model.js';
import { createAiService } from '../src/modules/ai/services/ai.service.js';
import { createAiAccessService } from '../src/modules/conversation/services/aiAccess.service.js';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase, testEnv, until } from './helpers.js';

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);

const DONE = { usage: { input: 12, output: 3 }, isCut: false };

describe('the AI service', () => {
  const userId = 'a'.repeat(24);
  const ask = {
    userId,
    purpose: 'test',
    system: 'Be brief.',
    messages: [{ role: 'user', text: 'Hi' }],
  };
  let logger;
  beforeEach(() => {
    logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  });
  afterEach(() => Usage.deleteMany({}));

  /** Each try plays one script: texts, a final part, errors to throw, or "silence". */
  function setUp(scripts, env = {}) {
    const requests = [];
    const model = {
      async *stream(request) {
        requests.push(request);
        for (const part of scripts[Math.min(requests.length, scripts.length) - 1]) {
          if (part instanceof Error) throw part;
          if (part === 'silence') await wait(5_000, null, { signal: request.signal });
          yield typeof part === 'string' ? { text: part } : part;
        }
      },
    };
    const options = { logger, retryMs: 1, silenceMs: 60, env: { ...testEnv, ...env } };
    return { requests, ai: createAiService({ model, ...options }) };
  }
  async function collect(stream) {
    const parts = [];
    for await (const part of stream) parts.push(part);
    return parts;
  }
  const countOf = async (who) => (await Usage.findOne({ who }).lean()) ?? { requests: 0 };

  it('streams an answer and counts it', async () => {
    const { ai, requests } = setUp([['Hel', 'lo', DONE]]);
    expect(await collect(ai.stream(ask))).toEqual([
      { text: 'Hel' },
      { text: 'lo' },
      { isCut: false },
    ]);
    expect(requests[0]).toMatchObject({ system: 'Be brief.', maxOutputTokens: 1024 });
    const spent = { requests: 1, inputTokens: 12, outputTokens: 3 };
    expect(await countOf(userId)).toMatchObject(spent);
    expect(await countOf('app')).toMatchObject(spent);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'complete', inputTokens: 12 }),
      'AI request',
    );
  });

  it('tries again when the model is busy, but not once words are out', async () => {
    const busy = new ModelError('busy', 503);
    const recovered = setUp([[busy], [busy], ['Hi', DONE]]);
    expect(await collect(recovered.ai.stream(ask))).toHaveLength(2);
    expect(recovered.requests).toHaveLength(3);

    const halfway = setUp([['Hel', busy]]);
    await expect(collect(halfway.ai.stream(ask))).rejects.toMatchObject({ code: 'AI_BUSY' });
    expect(halfway.requests).toHaveLength(1);
  });

  it.each([
    ['busy', 'AI_BUSY', 3, 0],
    ['quota', 'AI_QUOTA_REACHED', 1, 0],
    ['setup', 'AI_UNAVAILABLE', 1, 0],
    // Counted, or somebody could send such texts all day.
    ['blocked', 'AI_BLOCKED', 1, 1],
  ])('explains a failure of kind %s', async (kind, code, tries, counted) => {
    const { ai, requests } = setUp([[new ModelError(kind, 'x')]]);
    await expect(collect(ai.stream(ask))).rejects.toMatchObject({ code });
    expect(requests).toHaveLength(tries);
    expect(await countOf(userId)).toMatchObject({ requests: counted });
    expect(await countOf('app')).toMatchObject({ requests: counted });
  });

  it('gives up when the model falls silent or ends early', async () => {
    const silent = setUp([['silence']]);
    await expect(collect(silent.ai.stream(ask))).rejects.toMatchObject({ code: 'AI_BUSY' });
    expect(silent.requests).toHaveLength(1);
    const ended = setUp([['Half an ans']]);
    await expect(collect(ended.ai.stream(ask))).rejects.toMatchObject({ code: 'AI_BUSY' });
  });

  it('stops when asked to, or when nobody reads on, and still counts it', async () => {
    const { ai, requests } = setUp([['One ', 'silence']]);
    const stop = new AbortController();
    const parts = [];
    for await (const part of ai.stream({ ...ask, signal: stop.signal })) {
      parts.push(part);
      stop.abort();
    }
    expect(parts).toEqual([{ text: 'One ' }]);
    for await (const part of ai.stream(ask)) if (part) break;
    expect(requests.every(({ signal }) => signal.aborted)).toBe(true);
    expect(await countOf(userId)).toMatchObject({ requests: 2, outputTokens: 2 });
  });

  it('does not wait for a model that ignores the signal', async () => {
    const model = {
      async *stream() {
        for (;;) {
          yield { text: 'more ' };
          await wait(300);
        }
      },
    };
    const ai = createAiService({ model, logger, env: testEnv, silenceMs: 60 });
    await expect(collect(ai.stream(ask))).rejects.toMatchObject({ code: 'AI_BUSY' });

    const patient = createAiService({ model, logger, env: testEnv });
    const stop = new AbortController();
    const parts = [];
    let startedAt;
    for await (const part of patient.stream({ ...ask, signal: stop.signal })) {
      parts.push(part);
      startedAt = Date.now();
      setTimeout(() => stop.abort(), 50);
    }
    expect(parts).toEqual([{ text: 'more ' }]);
    expect(Date.now() - startedAt).toBeLessThan(250);
  });

  it('keeps to the limits, also when many ask at once', async () => {
    const { ai } = setUp([['Hi', DONE]], { AI_DAILY_LIMIT_PER_PERSON: 3, AI_DAILY_LIMIT: 4 });
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => collect(ai.stream(ask))),
    );
    const refused = results.filter((r) => r.status === 'rejected').map((r) => r.reason);
    expect(refused.map((err) => err.code)).toEqual(Array(5).fill('AI_LIMIT_REACHED'));
    expect(await ai.getInfo(userId)).toMatchObject({ leftToday: 0 });

    const other = { ...ask, userId: 'b'.repeat(24) };
    await collect(ai.stream(other));
    await expect(collect(ai.stream(other))).rejects.toMatchObject({ code: 'AI_APP_LIMIT_REACHED' });
    // The refused one does not count for the person.
    expect(await countOf(other.userId)).toMatchObject({ requests: 1 });
  });

  it('refuses too much text, and everything without a key', async () => {
    const { ai, requests } = setUp([['Hi', DONE]]);
    const long = { ...ask, messages: [{ role: 'user', text: 'x'.repeat(60_001) }] };
    await expect(collect(ai.stream(long))).rejects.toMatchObject({ code: 'AI_INPUT_TOO_LONG' });
    expect(requests).toHaveLength(0);
    const off = createAiService({ model: null, env: testEnv, logger });
    await expect(collect(off.stream(ask))).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect(await off.getInfo(userId)).toMatchObject({ isAvailable: false });
  });

  it('never logs what was written', async () => {
    const secret = { ...ask, messages: [{ role: 'user', text: 'my secret' }] };
    await collect(setUp([['my secret answer', DONE]]).ai.stream(secret));
    await collect(setUp([[new ModelError('setup', 401)]]).ai.stream(secret)).catch(() => {});
    const calls = Object.values(logger).flatMap((log) => log.mock.calls);
    expect(calls.length).toBeGreaterThan(2);
    expect(JSON.stringify(calls)).not.toContain('secret');
  });

  it('sorts the errors of Gemini', () => {
    const kindOf = (fields) => toModelError(fields).kind;
    expect(kindOf({ status: 503, code: 'service_unavailable' })).toBe('busy');
    expect(kindOf({ status: 429, code: 'rate_limit_exceeded' })).toBe('busy');
    expect(kindOf({ status: 429, code: 'quota_exceeded' })).toBe('quota');
    expect(kindOf({ status: 400, code: 'invalid_request' })).toBe('setup');
    expect(kindOf({ status: 404 })).toBe('setup');
    expect(kindOf({ code: 'safety' })).toBe('blocked');
    expect(kindOf({})).toBe('busy');
  });
});

describe('the AI switch', () => {
  let chat;
  let priya;
  let omar;
  let lena;
  // Reading needs none of what the switch uses.
  const access = createAiAccessService({});
  const read = async (person, id) => (await access.read(person.id, id)).map((m) => m.text);

  async function start(model) {
    chat = await startChatServer({ model });
    [priya, omar, lena] = await Promise.all(['priya', 'omar', 'lena'].map(chat.register));
  }
  beforeEach(() => start({}));
  afterEach(() => chat.stop());

  const directChat = async (a, b) => {
    const { conversation } = (await a.write(b, 'Before')).body.data;
    await b.send('post', `conversations/${conversation.id}/accept`).expect(200);
    return conversation.id;
  };
  const turn = (person, id, isOn) => person.send('put', `conversations/${id}/ai`, { isOn });
  async function makeGroup() {
    await Promise.all([directChat(priya, omar), directChat(priya, lena)]);
    const res = await priya.send('post', 'conversations/group', {
      name: 'Trip',
      memberIds: [omar.id],
      clientId: crypto.randomUUID(),
    });
    return res.body.data.conversation.id;
  }

  it('is off at first, and everyone sees who changed it', async () => {
    const id = await directChat(priya, omar);
    const { events } = await chat.connect(priya.token);
    expect((await omar.list())[0].isAiOn).toBe(false);
    await expect(read(omar, id)).rejects.toMatchObject({ code: 'AI_OFF' });

    const { conversation } = (await turn(omar, id, true).expect(200)).body.data;
    expect(conversation).toMatchObject({ isAiOn: true });
    expect(conversation.lastMessage.system.event).toBe('aiOn');
    await until(() => expect(events.map(([name]) => name)).toContain('conversation:updated'));
    const [, update] = events.find(([name]) => name === 'conversation:updated');
    expect(update.conversation.isAiOn).toBe(true);
    expect(update.conversation.lastMessage.senderId).toBe(omar.id);

    // Repeating it changes nothing.
    const again = (await turn(priya, id, true).expect(200)).body.data.conversation;
    expect(again.lastSeq).toBe(conversation.lastSeq);
  });

  it('gives AI nothing from before, and nothing while it was off', async () => {
    const id = await directChat(priya, omar);
    await turn(priya, id, true).expect(200);
    await omar.say(id, 'First');
    expect(await read(priya, id)).toEqual(['First']);

    await turn(omar, id, false).expect(200);
    await priya.say(id, 'In between');
    await expect(read(priya, id)).rejects.toMatchObject({ code: 'AI_OFF' });
    await turn(priya, id, true).expect(200);
    await priya.say(id, 'Second');
    expect(await read(priya, id)).toEqual(['Second']);
  });

  it('leaves out old text in quotes, and deleted messages', async () => {
    const id = await directChat(priya, omar);
    const [old] = (await priya.send('get', `conversations/${id}/messages`)).body.data.messages;
    await turn(priya, id, true).expect(200);
    const reply = async (replyTo, text) =>
      (
        await omar.send('post', `conversations/${id}/messages`, {
          ...{ text, replyToId: replyTo, clientId: crypto.randomUUID() },
        })
      ).body.data.message;
    const first = await reply(old.id, 'About the old one');
    await reply(first.id, 'About the new one');
    // Editing an old message does not make it new.
    await priya.send('patch', `messages/${old.id}`, { text: 'Before, changed' }).expect(200);
    const gone = await reply(undefined, 'Gone');
    const hidden = await reply(undefined, 'Hidden');
    await omar.send('delete', `messages/${gone.id}?for=everyone`).expect(200);
    await priya.send('delete', `messages/${hidden.id}?for=me`).expect(200);

    const all = (await priya.send('get', `conversations/${id}/messages`)).body.data.messages;
    expect(all.find((m) => m.id === first.id).replyTo.text).toBe('Before, changed');
    const messages = await access.read(priya.id, id);
    expect(messages).toEqual([
      expect.objectContaining({ name: 'omar', text: 'About the old one' }),
      expect.objectContaining({
        text: 'About the new one',
        quote: { name: 'omar', text: 'About the old one' },
      }),
    ]);
    expect(JSON.stringify(messages)).not.toContain('Before');
  });

  it('belongs to the admins in a group, and respects when someone joined', async () => {
    const id = await makeGroup();
    const refused = await turn(omar, id, true).expect(403);
    expect(refused.body.error.code).toBe('ADMINS_ONLY');
    await turn(priya, id, true).expect(200);
    await priya.say(id, 'For two');
    await priya.send('post', `conversations/${id}/members`, { userIds: [lena.id] }).expect(200);
    await priya.say(id, 'For three');
    expect(await read(lena, id)).toEqual(['For three']);
    expect(await read(omar, id)).toEqual(['For two', 'For three']);
    await priya.send('delete', `conversations/${id}/members/${omar.id}`).expect(200);
    await expect(read(omar, id)).rejects.toMatchObject({ code: 'CONVERSATION_NOT_FOUND' });
  });

  it('needs an accepted chat', async () => {
    const { conversation } = (await priya.write(omar)).body.data;
    const res = await turn(priya, conversation.id, true).expect(403);
    expect(res.body.error.code).toBe('REQUEST_PENDING');
  });

  it('cannot be turned on without a key, but always off', async () => {
    const info = (await priya.send('get', 'ai').expect(200)).body.data;
    expect(info).toEqual({ isAvailable: true, isPaidTier: false, leftToday: 30 });
    await chat.stop();
    await start(null);
    const id = await directChat(priya, omar);
    await turn(priya, id, true).expect(503);
    await turn(priya, id, false).expect(200);
  });
});
