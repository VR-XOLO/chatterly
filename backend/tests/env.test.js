import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from '../src/config/env.js';

const valid = { MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/chatterly' };

describe('parseEnv', () => {
  it('fills in defaults for everything except the database address', () => {
    expect(parseEnv(valid)).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4100,
      CLIENT_ORIGIN: ['http://localhost:5180'],
      LOG_LEVEL: 'info',
    });
  });

  it('treats an empty value as not set', () => {
    expect(parseEnv({ ...valid, PORT: '' }).PORT).toBe(4100);
  });

  it('accepts several origins', () => {
    const env = parseEnv({ ...valid, CLIENT_ORIGIN: 'https://a.example, https://b.example' });
    expect(env.CLIENT_ORIGIN).toEqual(['https://a.example', 'https://b.example']);
  });

  it('lists every problem at once', () => {
    const parse = () => parseEnv({ PORT: 'abc', MONGODB_URI: '', LOG_LEVEL: 'loud' });
    expect(parse).toThrow(EnvError);
    expect(parse).toThrow(/PORT[\s\S]*MONGODB_URI: is missing[\s\S]*LOG_LEVEL/);
  });

  it('does not repeat the database password in the error', () => {
    const parse = () => parseEnv({ MONGODB_URI: 'postgres://user:hunter2@host' });
    expect(parse).toThrow(/must start with mongodb/);
    expect(parse).not.toThrow(/hunter2/);
  });
});
