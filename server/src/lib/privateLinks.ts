import { createHash, createHmac } from 'node:crypto';

export type PrivateLinkKind = 'request' | 'estimate';

export function createPrivateLinkToken(kind: PrivateLinkKind, resourceId: string): string {
  const secret = process.env.PRIVATE_LINK_SECRET;
  if (!secret || secret.length < 32) throw new Error('PRIVATE_LINK_SECRET must contain at least 32 characters.');
  return createHmac('sha256', secret).update(`${kind}:${resourceId}`).digest('base64url');
}

export function hashPrivateLinkToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
