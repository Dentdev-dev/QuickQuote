import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from './prisma.js';

export const SESSION_COOKIE_NAME = 'quickquote_session';
export const SESSION_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

export type OwnerRecord = Prisma.UserGetPayload<{
  include: { business: true };
}>;

export type CurrentOwner = {
  user: OwnerRecord;
  sessionId: string;
  tokenHash: string;
};

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function setSessionCookie(response: Response, token: string): void {
  response.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DURATION_MS,
  });
}

export function clearSessionCookie(response: Response): void {
  response.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

function readSessionToken(request: Request): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;

  const prefix = `${SESSION_COOKIE_NAME}=`;
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : null;
}

export async function findCurrentOwner(request: Request): Promise<CurrentOwner | null> {
  const token = readSessionToken(request);
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: { include: { business: true } } },
  });

  if (!session || session.expiresAt.getTime() <= Date.now() || !session.user.business || session.user.business.status === 'SUSPENDED') {
    if (session) await prisma.session.delete({ where: { id: session.id } });
    return null;
  }

  return {
    user: session.user,
    sessionId: session.id,
    tokenHash,
  };
}
