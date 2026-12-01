import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from './prisma.js';

export const CUSTOMER_SESSION_COOKIE = 'quickquote_customer_session';
export const CUSTOMER_SESSION_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

export type CustomerRecord = Prisma.CustomerGetPayload<Record<string, never>>;

export function hashCustomerSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createCustomerSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function setCustomerSessionCookie(response: Response, token: string): void {
  response.cookie(CUSTOMER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api',
    maxAge: CUSTOMER_SESSION_DURATION_MS,
  });
}

export function clearCustomerSessionCookie(response: Response): void {
  response.clearCookie(CUSTOMER_SESSION_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api',
  });
}

function readCustomerToken(request: Request): string | null {
  const prefix = `${CUSTOMER_SESSION_COOKIE}=`;
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : null;
}

export async function findCurrentCustomer(request: Request) {
  const token = readCustomerToken(request);
  if (!token) return null;

  const tokenHash = hashCustomerSessionToken(token);
  const session = await prisma.customerSession.findUnique({
    where: { tokenHash },
    include: { customer: true },
  });

  if (!session || session.expiresAt.getTime() <= Date.now() || session.customer.status === 'SUSPENDED') {
    if (session) await prisma.customerSession.delete({ where: { id: session.id } });
    return null;
  }

  return { customer: session.customer, sessionId: session.id };
}
