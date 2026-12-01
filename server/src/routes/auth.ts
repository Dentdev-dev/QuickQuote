import { randomBytes } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ownerLoginSchema, ownerRegistrationSchema } from '@quickquote/shared';
import { prisma } from '../lib/prisma.js';
import { businessSlugBase, createBusinessUrl } from '../lib/businessUrl.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import {
  clearSessionCookie,
  createSessionToken,
  findCurrentOwner,
  hashSessionToken,
  SESSION_DURATION_MS,
  setSessionCookie,
} from '../lib/sessions.js';

export const authRouter = Router();

const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_request, response) => response.status(429).json({
    error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many account attempts. Please try again later.' },
  }),
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_request, response) => response.status(429).json({
    error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many sign-in attempts. Please try again later.' },
  }),
});

function requireSameOrigin(request: Request, response: Response, next: NextFunction) {
  const origin = request.get('origin');
  const expectedOrigin = new URL(process.env.CLIENT_URL ?? 'http://127.0.0.1:5173').origin;

  if (origin && origin !== expectedOrigin) {
    response.status(403).json({
      error: { code: 'ORIGIN_NOT_ALLOWED', message: 'This request did not come from the QuickQuote app.' },
    });
    return;
  }

  next();
}

function makeAccountPayload(user: {
  id: string;
  fullName: string;
  email: string;
  business: {
    id: string;
    name: string;
    slug: string;
    category: string;
    description: string;
    phone: string;
    showPhone: boolean;
    city: string;
    status: 'ACTIVE' | 'SUSPENDED';
  } | null;
}) {
  if (!user.business) throw new Error('A business is required for an owner account.');

  return {
    user: { id: user.id, fullName: user.fullName, email: user.email },
    business: {
      id: user.business.id,
      name: user.business.name,
      slug: user.business.slug,
      category: user.business.category,
      description: user.business.description,
      phone: user.business.phone,
      showPhone: user.business.showPhone,
      city: user.business.city,
      status: user.business.status,
    },
    businessUrl: createBusinessUrl(user.business.slug),
  };
}

function prismaErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  return typeof error.code === 'string' ? error.code : undefined;
}

function prismaUniqueTargets(error: unknown): string[] {
  const targets: string[] = [];
  if (typeof error !== 'object' || error === null) return targets;

  if ('message' in error && typeof error.message === 'string') {
    targets.push(error.message);
  }

  if ('meta' in error && typeof error.meta === 'object' && error.meta !== null) {
    const meta = error.meta as Record<string, unknown>;
    if (Array.isArray(meta.target)) {
      targets.push(...meta.target.filter((field): field is string => typeof field === 'string'));
    } else if (typeof meta.target === 'string') {
      targets.push(meta.target);
    }

    const driverError = meta.driverAdapterError;
    if (typeof driverError === 'object' && driverError !== null && 'cause' in driverError) {
      const cause = (driverError as Record<string, unknown>).cause;
      if (typeof cause === 'object' && cause !== null && 'constraint' in cause) {
        const constraint = (cause as Record<string, unknown>).constraint;
        if (typeof constraint === 'object' && constraint !== null && 'fields' in constraint) {
          const fields = (constraint as Record<string, unknown>).fields;
          if (Array.isArray(fields)) {
            targets.push(...fields.filter((field): field is string => typeof field === 'string'));
          }
        }
      }
    }
  }

  return targets;
}

authRouter.post('/register', registrationLimiter, requireSameOrigin, async (request, response, next) => {
  const parsed = ownerRegistrationSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Check the business and account details, then try again.',
        fields: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  const input = parsed.data;
  const email = input.email.toLowerCase();
  const passwordHash = await hashPassword(input.password);
  const slugBase = businessSlugBase(input.businessName);

  try {
    await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const slug = attempt === 0 ? slugBase : `${slugBase.slice(0, 39)}-${randomBytes(3).toString('hex')}`;
      const token = createSessionToken();
      const tokenHash = hashSessionToken(token);
      const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

      try {
        const account = await prisma.$transaction(async (transaction) => {
          const user = await transaction.user.create({
            data: {
              fullName: input.fullName,
              email,
              passwordHash,
              business: {
                create: {
                  name: input.businessName,
                  slug,
                  category: input.category,
                  description: input.description,
                  phone: input.phone,
                  showPhone: input.showPhone,
                  city: input.city,
                },
              },
            },
            include: { business: true },
          });

          await transaction.session.create({
            data: { userId: user.id, tokenHash, expiresAt },
          });

          return user;
        });

        setSessionCookie(response, token);
        response.status(201).json({ data: makeAccountPayload(account) });
        return;
      } catch (error) {
        if (prismaErrorCode(error) === 'P2002') {
          const targets = prismaUniqueTargets(error);
          if (targets.some((target) => target.toLowerCase().includes('email'))) {
            response.status(409).json({
              error: { code: 'EMAIL_IN_USE', message: 'An account already uses this email address.' },
            });
            return;
          }
          if (targets.some((target) => target.toLowerCase().includes('slug')) && attempt < 4) continue;
        }

        throw error;
      }
    }

    response.status(503).json({
      error: { code: 'BUSINESS_LINK_UNAVAILABLE', message: 'We could not create a unique business link. Please try again.' },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', loginLimiter, requireSameOrigin, async (request, response, next) => {
  const parsed = ownerLoginSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid email and password.',
        fields: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      include: { business: true },
    });

    if (!user || !user.business || user.business.status === 'SUSPENDED' || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      response.status(401).json({
        error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
      });
      return;
    }

    await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    const token = createSessionToken();
    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
      },
    });

    setSessionCookie(response, token);
    response.status(200).json({ data: makeAccountPayload(user) });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', async (request, response, next) => {
  try {
    const currentOwner = await findCurrentOwner(request);
    if (!currentOwner) {
      response.status(401).json({
        error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to open your business workspace.' },
      });
      return;
    }

    response.status(200).json({ data: makeAccountPayload(currentOwner.user) });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/logout', requireSameOrigin, async (request, response, next) => {
  try {
    const currentOwner = await findCurrentOwner(request);
    if (currentOwner) await prisma.session.delete({ where: { id: currentOwner.sessionId } });
    clearSessionCookie(response);
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});
