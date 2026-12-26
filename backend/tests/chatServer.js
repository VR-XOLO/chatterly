import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { io } from 'socket.io-client';
import request from 'supertest';
import { createTestApp, createTestRealtime } from './helpers.js';

/** A listening server with sockets, and people who can use it. */
export async function startChatServer({ storage = null, model = null, ...options } = {}) {
  const realtime = createTestRealtime(options);
  const app = createTestApp({}, storage, realtime, model);
  const server = createServer(app);
  const sockets = [];
  realtime.attach(server);
  await new Promise((resolve) => server.listen(0, resolve));

  async function register(username) {
    const res = await request(server)
      .post('/api/auth/register')
      .send({
        name: username,
        username,
        email: `${username}@example.com`,
        password: 'long enough',
      });
    const { accessToken, user } = res.body.data;
    const send = (method, path, body) =>
      request(server)
        [method](`/api/${path}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send(body);
    return {
      ...user,
      token: accessToken,
      send,
      write: (person, text = 'Hello', clientId = randomUUID()) =>
        send('post', 'conversations/direct', { userId: person.id, text, clientId }),
      say: (id, text = 'Hello', clientId = randomUUID()) =>
        send('post', `conversations/${id}/messages`, { text, clientId }),
      list: async (filter = 'chats') =>
        (await send('get', `conversations?filter=${filter}`)).body.data.conversations,
      search: async (q) =>
        (await send('get', `users/search?q=${encodeURIComponent(q)}`)).body.data?.users,
    };
  }

  /** Connects and records everything that arrives. */
  async function connect(token) {
    const socket = io(`http://localhost:${server.address().port}`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    sockets.push(socket);
    const events = [];
    socket.onAny((name, payload) => events.push([name, payload]));
    await new Promise((resolve, reject) => {
      socket.on('ready', resolve);
      socket.on('connect_error', reject);
    });
    return {
      socket,
      events,
      names: () => events.map(([name]) => name).filter((name) => name !== 'ready'),
    };
  }

  async function stop() {
    sockets.forEach((socket) => socket.close());
    await app.locals.stopAnswers();
    await realtime.close();
    const names = [
      'users',
      'sessions',
      'conversations',
      'members',
      'messages',
      'uploads',
      'aiusages',
      'assistantchats',
      'assistantturns',
    ];
    await Promise.all(names.map((name) => mongoose.connection.collection(name).deleteMany({})));
  }

  return { app, server, realtime, register, connect, stop };
}
