import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

describe('parseEnv', () => {
  it('parses valid environment variables with defaults', () => {
    const parsed = parseEnv({
      DATABASE_URL: 'postgresql://quickquote:quickquote@localhost:5432/quickquote',
    });

    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.PORT).toBe(3000);
    expect(parsed.CLIENT_URL).toBe('http://127.0.0.1:5173');
    expect(parsed.TRUST_PROXY).toBe(false);
    expect(parsed.SMTP_PORT).toBe(587);
  });

  it('rejects missing DATABASE_URL', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/i);
  });

  it('rejects short PRIVATE_LINK_SECRET', () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: 'postgresql://quickquote:quickquote@localhost:5432/quickquote',
        PRIVATE_LINK_SECRET: 'too-short',
      }),
    ).toThrow(/PRIVATE_LINK_SECRET/i);
  });
});
