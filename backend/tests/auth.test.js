import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { REUSE_GRACE_MS } from '../src/modules/auth/services/session.service.js';
import { connectTestDatabase, createTestApp, dropTestDatabase, testEnv } from './helpers.js';

const priya = {
  name: 'Priya Nair',
  username: 'priya',
  email: 'priya@example.com',
  password: 'correct horse',
};

let app;
const post = (path, body) => request(app).post(`/api/auth/${path}`).send(body);
const cookieOf = (res) => res.headers['set-cookie'][0].split(';')[0];
const refresh = (cookie) => request(app).post('/api/auth/refresh').set('Cookie', cookie);
const me = (token) => request(app).get('/api/users/me').set('Authorization', `Bearer ${token}`);
const collection = (name) => mongoose.connection.collection(name);

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
// A new app also starts with fresh rate limits.
beforeEach(() => {
  app = createTestApp();
});
afterEach(async () => {
  vi.useRealTimers();
  await Promise.all([collection('users').deleteMany({}), collection('sessions').deleteMany({})]);
});

describe('register', () => {
  it('creates an account and signs in', async () => {
    const res = await post('register', {
      ...priya,
      username: ' Priya ',
      email: 'Priya@Example.com',
    }).expect(201);
    expect(res.body.data.user).toEqual({
      id: expect.any(String),
      name: 'Priya Nair',
      username: 'priya',
      email: 'priya@example.com',
      about: '',
      avatarUrl: null,
    });
    await me(res.body.data.accessToken).expect(200);
  });

  it('protects the refresh cookie', async () => {
    app = createTestApp({ NODE_ENV: 'production' });
    const [cookie] = (await post('register', priya)).headers['set-cookie'];
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/auth']) {
      expect(cookie).toContain(part);
    }
  });

  it('stores neither the password nor the refresh token', async () => {
    const res = await post('register', priya);
    const stored = JSON.stringify([
      await collection('users').findOne(),
      await collection('sessions').findOne(),
    ]);
    expect(stored).not.toContain(priya.password);
    expect(stored).not.toContain(cookieOf(res).split('=')[1]);
  });

  it('reports every invalid field', async () => {
    const res = await post('register', { username: 'a b', email: 'x', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toEqual([
      'name',
      'username',
      'email',
      'password',
    ]);
  });

  it('rejects passwords that bcrypt would cut off', async () => {
    await post('register', { ...priya, password: 'é'.repeat(37) }).expect(400);
  });

  it('lets only one of two simultaneous sign-ups have a username', async () => {
    const [a, b] = await Promise.all([
      post('register', priya),
      post('register', { ...priya, email: 'other@example.com' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const loser = a.status === 409 ? a : b;
    expect(loser.body.error.details[0].field).toBe('username');
  });

  it('names the email when that is taken', async () => {
    await post('register', priya);
    const res = await post('register', { ...priya, username: 'priya2' }).expect(409);
    expect(res.body.error.details[0].field).toBe('email');
  });
});

describe('username check', () => {
  it('ignores upper and lower case', async () => {
    await post('register', priya);
    const check = (name) => request(app).get(`/api/auth/username-available?username=${name}`);
    expect((await check('PRIYA')).body.data.available).toBe(false);
    expect((await check('omar')).body.data.available).toBe(true);
    await check('no').expect(400);
  });
});

describe('login', () => {
  beforeEach(() => post('register', priya));

  it('accepts the right password', async () => {
    const res = await post('login', { email: 'PRIYA@example.com', password: priya.password });
    expect(res.status).toBe(200);
    expect(res.body.data.user.username).toBe('priya');
  });

  it('answers the same for a wrong password and an unknown email', async () => {
    const wrong = await post('login', { email: priya.email, password: 'nope' }).expect(401);
    const unknown = await post('login', { email: 'x@example.com', password: 'nope' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('does not accept database operators as input', async () => {
    await post('login', { email: { $ne: '' }, password: { $ne: '' } }).expect(400);
  });

  it('limits failures per account without locking other people out', async () => {
    const attempts = Array.from({ length: 10 }, () =>
      post('login', { email: priya.email, password: 'nope' }),
    );
    await Promise.all(attempts);
    const res = await post('login', { email: priya.email, password: priya.password }).expect(429);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
    await post('login', { email: 'x@example.com', password: 'nope' }).expect(401);
  });
});

describe('access tokens', () => {
  it.each([
    ['missing', () => ''],
    ['made up', () => 'abc.def.ghi'],
    ['signed by someone else', () => jwt.sign({ sid: 's' }, 'x'.repeat(40), { subject: '1' })],
    ['unsigned', () => jwt.sign({ sid: 's' }, '', { subject: '1', algorithm: 'none' })],
    [
      'expired',
      () => jwt.sign({ sid: 's' }, testEnv.JWT_ACCESS_SECRET, { subject: '1', expiresIn: -1 }),
    ],
  ])('rejects a token that is %s', async (_name, token) => {
    const res = await me(token()).expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('refresh', () => {
  let first;
  beforeEach(async () => {
    first = cookieOf(await post('register', priya));
  });
  const later = (ms) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });

  it('returns a new token each time', async () => {
    const res = await refresh(first).expect(200);
    expect(cookieOf(res)).not.toBe(first);
    expect(res.body.data.user.username).toBe('priya');
    await me(res.body.data.accessToken).expect(200);
    await refresh(cookieOf(res)).expect(200);
  });

  it('lets two tabs refresh at the same moment', async () => {
    const results = await Promise.all([refresh(first), refresh(first)]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    for (const res of results) await refresh(cookieOf(res)).expect(200);
  });

  it('ends the whole session when an old token comes back', async () => {
    const second = cookieOf(await refresh(first));
    const elsewhere = cookieOf(await post('login', priya));
    later(REUSE_GRACE_MS + 1_000);

    await refresh(first).expect(401);
    const res = await refresh(second).expect(401);
    expect(res.body.error.code).toBe('SESSION_ENDED');
    await refresh(elsewhere).expect(200);
  });

  it('expires after 30 days', async () => {
    later(31 * 24 * 60 * 60 * 1000);
    await refresh(first).expect(401);
  });

  it('needs a known cookie', async () => {
    await post('refresh').expect(401);
    await refresh('chatterly_refresh=unknown').expect(401);
  });
});

describe('logout', () => {
  it('ends this session only, and is safe to repeat', async () => {
    const here = cookieOf(await post('register', priya));
    const elsewhere = cookieOf(await post('login', priya));

    const res = await request(app).post('/api/auth/logout').set('Cookie', here).expect(200);
    expect(res.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970');
    await request(app).post('/api/auth/logout').set('Cookie', here).expect(200);

    // Inside the grace period too.
    await refresh(here).expect(401);
    await refresh(elsewhere).expect(200);
  });

  it('can end every session', async () => {
    const registered = await post('register', priya);
    const elsewhere = cookieOf(await post('login', priya));
    await post('logout-all').expect(401);
    await request(app)
      .post('/api/auth/logout-all')
      .set('Authorization', `Bearer ${registered.body.data.accessToken}`)
      .expect(200);
    await refresh(cookieOf(registered)).expect(401);
    await refresh(elsewhere).expect(401);
  });
});
