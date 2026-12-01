import { Router, type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { customerLoginSchema, customerRegistrationSchema } from '@quickquote/shared';
import { prisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import {
  clearCustomerSessionCookie,
  createCustomerSessionToken,
  CUSTOMER_SESSION_DURATION_MS,
  findCurrentCustomer,
  hashCustomerSessionToken,
  setCustomerSessionCookie,
} from '../lib/customerSessions.js';

export const customerAuthRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_request, response) => response.status(429).json({
    error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many account attempts. Please try again later.' },
  }),
});

function requireSameOrigin(request: Request, response: Response, next: NextFunction) {
  const origin = request.get('origin');
  const expectedOrigin = new URL(process.env.CLIENT_URL ?? 'http://127.0.0.1:5173').origin;
  if (origin && origin !== expectedOrigin) {
    response.status(403).json({ error: { code: 'ORIGIN_NOT_ALLOWED', message: 'This request did not come from QuickQuote.' } });
    return;
  }
  next();
}

function authFailure(response: Response) {
  response.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } });
}

customerAuthRouter.post('/register', authLimiter, requireSameOrigin, async (request, response, next) => {
  const parsed = customerRegistrationSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Check your account details and try again.',
        fields: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);
    const token = createCustomerSessionToken();
    const customer = await prisma.$transaction(async (transaction) => {
      const createdCustomer = await transaction.customer.create({
        data: { fullName: parsed.data.fullName, email, passwordHash },
      });
      await transaction.customerSession.create({
        data: {
          customerId: createdCustomer.id,
          tokenHash: hashCustomerSessionToken(token),
          expiresAt: new Date(Date.now() + CUSTOMER_SESSION_DURATION_MS),
        },
      });
      return createdCustomer;
    });
    setCustomerSessionCookie(response, token);
    response.status(201).json({ data: { id: customer.id, fullName: customer.fullName, email: customer.email } });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      response.status(409).json({ error: { code: 'EMAIL_IN_USE', message: 'An account already uses this email address.' } });
      return;
    }
    next(error);
  }
});

customerAuthRouter.post('/login', authLimiter, requireSameOrigin, async (request, response, next) => {
  const parsed = customerLoginSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a valid email and password.' } });
    return;
  }

  try {
    const customer = await prisma.customer.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
    if (!customer || !(await verifyPassword(parsed.data.password, customer.passwordHash))) {
      authFailure(response);
      return;
    }
    if (customer.status === 'SUSPENDED') {
      response.status(403).json({ error: { code: 'ACCOUNT_SUSPENDED', message: 'This customer account is suspended. Contact QuickQuote support for help.' } });
      return;
    }

    await prisma.customerSession.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    const token = createCustomerSessionToken();
    await prisma.customerSession.create({
      data: {
        customerId: customer.id,
        tokenHash: hashCustomerSessionToken(token),
        expiresAt: new Date(Date.now() + CUSTOMER_SESSION_DURATION_MS),
      },
    });
    setCustomerSessionCookie(response, token);
    response.status(200).json({ data: { id: customer.id, fullName: customer.fullName, email: customer.email } });
  } catch (error) {
    next(error);
  }
});

customerAuthRouter.get('/me', async (request, response, next) => {
  try {
    const current = await findCurrentCustomer(request);
    if (!current) {
      response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to open your customer account.' } });
      return;
    }
    response.status(200).json({ data: { id: current.customer.id, fullName: current.customer.fullName, email: current.customer.email } });
  } catch (error) {
    next(error);
  }
});

customerAuthRouter.post('/logout', requireSameOrigin, async (request, response, next) => {
  try {
    const current = await findCurrentCustomer(request);
    if (current) await prisma.customerSession.delete({ where: { id: current.sessionId } });
    clearCustomerSessionCookie(response);
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});
