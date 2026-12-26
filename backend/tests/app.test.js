import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../src/middleware/error.middleware.js';
import { AppError } from '../src/utils/AppError.js';
import { createTestApp } from './helpers.js';

const app = createTestApp();

describe('error responses', () => {
  it('answers unknown routes with the standard error shape', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'No route for GET /api/nope' },
    });
  });

  it('rejects broken JSON', async () => {
    const res = await request(app).post('/api/nope').type('json').send('{"name": ').expect(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('rejects oversized bodies', async () => {
    const res = await request(app)
      .post('/api/nope')
      .send({ text: 'x'.repeat(110_000) })
      .expect(413);
    expect(res.body.error.code).toBe('BODY_TOO_LARGE');
  });

  it('shows expected errors and hides unexpected ones', async () => {
    const broken = express();
    broken.use(pinoHttp({ level: 'silent' }));
    broken.get('/expected', async () => {
      throw new AppError(409, 'TAKEN', 'That username is taken', [{ field: 'username' }]);
    });
    broken.get('/unexpected', async () => {
      throw new Error('password is hunter2');
    });
    broken.use(errorHandler);

    const expected = await request(broken).get('/expected').expect(409);
    expect(expected.body.error).toEqual({
      code: 'TAKEN',
      message: 'That username is taken',
      details: [{ field: 'username' }],
    });

    const unexpected = await request(broken).get('/unexpected').expect(500);
    expect(unexpected.body.error.code).toBe('INTERNAL_ERROR');
    expect(unexpected.text).not.toContain('hunter2');
  });
});

describe('browser access', () => {
  it('allows the configured frontend, with cookies', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5180');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5180');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not allow other sites', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not reveal that it runs on Express', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
