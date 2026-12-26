import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorage } from '../src/config/cloudinary.js';
import { connectTestDatabase, createTestApp, dropTestDatabase } from './helpers.js';

const password = 'correct horse';
let app;
let storage;
let files;
let priya;

const createFakeStorage = () => ({
  signUpload: (params) => ({ url: 'https://upload.example', fields: params }),
  inspect: async (id) => files.get(id) ?? null,
  remove: vi.fn(async (id) => files.delete(id)),
  avatarUrl: (id, version) => `https://img.example/${version}/${id}`,
});

async function register(username) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Priya Nair', username, email: `${username}@example.com`, password });
  const token = res.body.data.accessToken;
  return {
    id: res.body.data.user.id,
    cookie: res.headers['set-cookie'][0].split(';')[0],
    send: (method, path, body) =>
      request(app)[method](`/api/${path}`).set('Authorization', `Bearer ${token}`).send(body),
  };
}

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  files = new Map();
  storage = createFakeStorage();
  app = createTestApp({}, storage);
  priya = await register('priya');
});
afterEach(() =>
  Promise.all(
    ['users', 'sessions'].map((name) => mongoose.connection.collection(name).deleteMany({})),
  ),
);

describe('PATCH /api/users/me', () => {
  it('changes only what was sent', async () => {
    const res = await priya.send('patch', 'users/me', { about: ' At work ' }).expect(200);
    expect(res.body.data.user).toMatchObject({ about: 'At work', username: 'priya' });
    const cleared = await priya.send('patch', 'users/me', { about: '' });
    expect(cleared.body.data.user.about).toBe('');
  });

  it('refuses a username someone else has, but accepts your own', async () => {
    await register('omar');
    const res = await priya.send('patch', 'users/me', { username: 'OMAR' }).expect(409);
    expect(res.body.error.details[0].field).toBe('username');
    await priya.send('patch', 'users/me', { username: 'priya' }).expect(200);
  });

  it('ignores fields that are not part of the profile', async () => {
    await priya.send('patch', 'users/me', { email: 'x@example.com', passwordHash: 'x' });
    const res = await priya.send('get', 'users/me');
    expect(res.body.data.user.email).toBe('priya@example.com');
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'priya@example.com', password })
      .expect(200);
  });

  it('needs a session', () => request(app).patch('/api/users/me').send({}).expect(401));
});

describe('POST /api/users/me/password', () => {
  const change = (currentPassword) =>
    priya.send('post', 'users/me/password', { currentPassword, newPassword: 'battery staple' });
  const login = (pass) =>
    request(app).post('/api/auth/login').send({ email: 'priya@example.com', password: pass });
  const refresh = (cookie) => request(app).post('/api/auth/refresh').set('Cookie', cookie);

  it('needs the current password', async () => {
    const res = await change('wrong').expect(400);
    expect(res.body.error.details[0].field).toBe('currentPassword');
    await login(password).expect(200);
  });

  it('changes it and signs out every other session', async () => {
    const other = (await login(password)).headers['set-cookie'][0].split(';')[0];
    await change(password).expect(200);
    await refresh(other).expect(401);
    await refresh(priya.cookie).expect(200);
    await login(password).expect(401);
    await login('battery staple').expect(200);
  });

  it('limits guessing', async () => {
    await Promise.all(Array.from({ length: 10 }, () => change('wrong')));
    await change(password).expect(429);
  });
});

describe('avatars', () => {
  const sign = (body) =>
    priya.send('post', 'uploads/signature', {
      kind: 'avatar',
      format: 'jpg',
      bytes: 1000,
      ...body,
    });
  const save = (publicId) => priya.send('put', 'users/me/avatar', { publicId });
  const upload = async (file) => {
    const { public_id: id } = (await sign()).body.data.fields;
    files.set(id, { bytes: 1000, format: 'jpg', version: 7, ...file });
    return id;
  };

  it('signs an upload into the own folder only', async () => {
    const res = await sign().expect(200);
    expect(res.body.data.fields).toMatchObject({
      public_id: expect.stringContaining(`chatterly/avatars/${priya.id}/`),
      allowed_formats: 'jpg,png,webp',
    });
  });

  it.each([{ format: 'svg' }, { bytes: 3_000_000 }, { kind: 'other' }])(
    'does not sign %o',
    async (body) => {
      await sign(body).expect(400);
    },
  );

  it('saves a photo and deletes the one it replaces', async () => {
    const first = await upload();
    const res = await save(first).expect(200);
    expect(res.body.data.user.avatarUrl).toBe(`https://img.example/7/${first}`);

    const second = await upload();
    await save(second).expect(200);
    expect([...files.keys()]).toEqual([second]);

    const removed = await priya.send('delete', 'users/me/avatar').expect(200);
    expect(removed.body.data.user.avatarUrl).toBeNull();
    expect(files.size).toBe(0);
  });

  it('checks the size of what arrived, and deletes it when too large', async () => {
    await save(await upload({ bytes: 9_000_000 })).expect(400);
    expect(files.size).toBe(0);
  });

  it("does not accept someone else's file, or one that never arrived", async () => {
    files.set('chatterly/avatars/someone/1', { bytes: 1, format: 'jpg', version: 1 });
    await save('chatterly/avatars/someone/1').expect(400);
    await save(`chatterly/avatars/${priya.id}/missing`).expect(400);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('says so when uploads are not set up', async () => {
    app = createTestApp();
    const res = await sign().expect(503);
    expect(res.body.error.code).toBe('UPLOADS_NOT_SET_UP');
  });
});

describe('Cloudinary signature', () => {
  it('covers every setting and never contains the secret', () => {
    const real = createStorage({
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: '123',
      CLOUDINARY_API_SECRET: 'top-secret',
    });
    const sign = (id) => real.signUpload({ public_id: id });
    expect(sign('a').fields.signature).not.toBe(sign('b').fields.signature);
    expect(JSON.stringify(sign('a'))).not.toContain('top-secret');
    expect(real.avatarUrl('chatterly/avatars/1/a', 7)).toMatch(/^https:.*w_256.*\/v7\/chatterly/);
  });
});
