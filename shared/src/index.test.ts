import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './index.js';

describe('healthResponseSchema', () => {
  it('accepts valid health payloads', () => {
    const parsed = healthResponseSchema.parse({
      data: {
        status: 'ok',
        service: 'quickquote-api',
      },
    });

    expect(parsed.data.status).toBe('ok');
    expect(parsed.data.service).toBe('quickquote-api');
  });

  it('rejects invalid health payloads', () => {
    expect(() =>
      healthResponseSchema.parse({
        data: {
          status: 'down',
          service: 'quickquote-api',
        },
      }),
    ).toThrow();
  });
});
