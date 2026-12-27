import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase } from './helpers.js';

const voice = { duration: 12.3, peaks: [0, 40, 100] };
let chat;
let files;
let storage;
let priya;
let omar;
let id;

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  files = new Map();
  storage = {
    signUpload: (fields, resource) => ({ url: `https://upload.example/${resource}`, fields }),
    inspectMany: vi.fn(async (ids) => new Map(ids.map((one) => [one, files.get(one)]))),
    remove: vi.fn(async () => {}),
    fileUrl: (publicId) => `https://files.example/${publicId}`,
  };
  chat = await startChatServer({ storage });
  [priya, omar] = await Promise.all([chat.register('priya'), chat.register('omar')]);
  id = (await priya.write(omar, 'First')).body.data.conversation.id;
  await omar.send('post', `conversations/${id}/accept`).expect(200);
});
afterEach(() => chat.stop());

async function upload(kind, format, bytes = 1000) {
  const res = await priya.send('post', 'uploads/signature', { kind, format, bytes }).expect(200);
  const { url, fields } = res.body.data;
  files.set(fields.public_id, { bytes, version: 1 });
  return { url, publicId: fields.public_id };
}
const send = (attachments) =>
  priya.send('post', `conversations/${id}/messages`, { clientId: randomUUID(), attachments });

it('a voice message is stored with its length and waveform, and named in previews', async () => {
  const { url, publicId } = await upload('voice', 'm4a');
  expect(url).toBe('https://upload.example/raw');
  expect(publicId).toMatch(new RegExp(`^chatterly/voice/${priya.id}/.+\\.m4a$`));
  const file = await upload('file', 'pdf');
  const { message } = (
    await send([
      { publicId, name: 'Voice message.m4a', voice },
      { publicId: file.publicId, name: 'Plan.pdf' },
    ]).expect(201)
  ).body.data;
  expect(message.attachments[0]).toEqual({
    ...{ kind: 'voice', name: 'Voice message.m4a', bytes: 1000, format: 'm4a' },
    url: `https://files.example/${publicId}`,
    ...voice,
  });
  expect(message.attachments[1]).not.toHaveProperty('peaks');
  // Both are raw files, so one question to Cloudinary is enough.
  expect(storage.inspectMany).toHaveBeenCalledTimes(1);
  expect((await omar.list())[0].lastMessage.attachments).toEqual([
    { kind: 'voice', name: 'Voice message.m4a' },
    { kind: 'file', name: 'Plan.pdf' },
  ]);

  await priya.send('delete', `messages/${message.id}?for=everyone`).expect(200);
  expect(storage.remove).toHaveBeenCalledWith(publicId, 'raw');
});

it('needs a length and a waveform, which nothing else may have', async () => {
  const recording = await upload('voice', 'webm');
  const file = await upload('file', 'mp3');
  const refused = async (attachment) => {
    const res = await send([{ name: 'x', ...attachment }]).expect(400);
    return res.body.error.code;
  };
  expect(await refused({ publicId: recording.publicId })).toBe('UPLOAD_REJECTED');
  expect(await refused({ publicId: file.publicId, voice })).toBe('UPLOAD_REJECTED');
  for (const wrong of [
    { ...voice, duration: -1 },
    { ...voice, duration: 5000 },
    { ...voice, peaks: [] },
    { ...voice, peaks: [101] },
    { ...voice, peaks: Array(65).fill(1) },
  ]) {
    await refused({ publicId: recording.publicId, voice: wrong });
  }
  // None of this used up the recording.
  await send([{ publicId: recording.publicId, name: 'x', voice }]).expect(201);
});

it('refuses other formats and recordings that are too large', async () => {
  const sign = (body) => priya.send('post', 'uploads/signature', { kind: 'voice', ...body });
  await sign({ format: 'html', bytes: 10 }).expect(400);
  await sign({ format: 'm4a', bytes: 11 * 1024 * 1024 }).expect(400);
  const { publicId } = await upload('voice', 'ogg');
  files.set(publicId, { bytes: 11 * 1024 * 1024, version: 1 });
  await send([{ publicId, name: 'x', voice }]).expect(400);
  expect(storage.remove).toHaveBeenCalledWith(publicId, 'raw');
});
