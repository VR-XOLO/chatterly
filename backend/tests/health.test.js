import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectTestDatabase, createTestApp, dropTestDatabase } from './helpers.js';

describe('GET /api/health without a database', () => {
  it('still answers, so Render does not restart a healthy process', async () => {
    const res = await request(createTestApp()).get('/api/health').expect(200);
    expect(res.body.data).toMatchObject({ status: 'degraded', database: 'down' });
  });
});

describe('GET /api/health with a database', () => {
  beforeAll(connectTestDatabase);
  afterAll(dropTestDatabase);

  it('reports that everything works', async () => {
    const res = await request(createTestApp()).get('/api/health').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      data: { status: 'ok', database: 'up', version: 'local' },
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('shows the short commit when deployed', async () => {
    const app = createTestApp({ RENDER_GIT_COMMIT: '0123456789abcdef' });
    const res = await request(app).get('/api/health');
    expect(res.body.data.version).toBe('0123456');
  });

  // Sending messages in F4 depends on this. A plain MongoDB server would fail here.
  it('has a test database that supports transactions', async () => {
    const notes = mongoose.connection.collection('notes');
    await notes.insertOne({ text: 'before' });

    await expect(
      mongoose.connection.transaction(async (session) => {
        await notes.insertOne({ text: 'inside' }, { session });
        throw new Error('undo');
      }),
    ).rejects.toThrow('undo');

    expect(await notes.countDocuments()).toBe(1);
  });
});
