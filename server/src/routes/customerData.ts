import { randomBytes, randomUUID } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { complaintSchema, customerRequestSchema, estimateItemSchema, requestReviewSchema } from '@quickquote/shared';
import { findCurrentCustomer } from '../lib/customerSessions.js';
import { findCurrentOwner } from '../lib/sessions.js';
import { createPrivateLinkToken, hashPrivateLinkToken } from '../lib/privateLinks.js';
import { createNotification } from '../lib/notifications.js';
import { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';

export const customerDataRouter = Router();
const paramString = (value: string | string[] | undefined) => typeof value === 'string' ? value : null;

const requestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_request, response) => response.status(429).json({
    error: { code: 'REQUEST_LIMIT_REACHED', message: 'You’ve sent several requests recently. Please try again later.' },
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

function estimatePayload(estimate: {
  id: string;
  reference: string;
  total: { toFixed(digits: number): string };
  currency: string;
  notes: string;
  items: unknown;
  status: 'SENT' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
  expiresAt: Date;
  request: {
    id: string;
    reference: string;
    serviceName: string;
    business: { name: string; slug: string; category: string; city: string };
  };
}) {
  return {
    id: estimate.id,
    reference: estimate.reference,
    total: estimate.total.toFixed(2),
    currency: estimate.currency,
    notes: estimate.notes,
    items: estimateItemSchema.array().parse(estimate.items),
    status: estimate.status,
    expiresAt: estimate.expiresAt.toISOString(),
    business: estimate.request.business,
    request: {
      id: estimate.request.id,
      reference: estimate.request.reference,
      serviceName: estimate.request.serviceName,
    },
  };
}

customerDataRouter.post('/businesses/:slug/requests', requestLimiter, requireSameOrigin, async (request, response, next) => {
  const parsed = customerRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Check the request details and try again.', fields: parsed.error.flatten().fieldErrors },
    });
    return;
  }

  try {
    const slug = request.params.slug;
    if (typeof slug !== 'string') {
      response.status(404).json({ error: { code: 'BUSINESS_NOT_FOUND', message: 'Business page not found.' } });
      return;
    }
    const business = await prisma.business.findUnique({ where: { slug }, include: { owner: true } });
    if (!business || business.status === 'SUSPENDED') {
      response.status(404).json({ error: { code: 'BUSINESS_NOT_FOUND', message: 'Business page not found.' } });
      return;
    }

    const currentCustomer = await findCurrentCustomer(request);
    const requestId = randomUUID();
    const guestToken = createPrivateLinkToken('request', requestId);
    const created = await prisma.request.create({
      data: {
        id: requestId,
        reference: `QQ-${randomBytes(6).toString('hex').toUpperCase()}`,
        businessId: business.id,
        customerId: currentCustomer?.customer.id,
        contactName: parsed.data.contactName,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone,
        serviceName: parsed.data.serviceName,
        details: parsed.data.details,
        locationAddress: parsed.data.locationAddress || null,
        preferredDate: parsed.data.preferredDate ? new Date(`${parsed.data.preferredDate}T00:00:00.000Z`) : null,
        guestTokenHash: currentCustomer ? null : hashPrivateLinkToken(guestToken),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    await createNotification({
      ownerId: business.ownerId,
      emailTo: business.owner.email,
      dedupeKey: `request:${created.id}:new:owner`,
      type: 'NEW_REQUEST',
      title: 'A new customer request arrived',
      message: `${created.contactName} requested ${created.serviceName}. Review it within 30 days.`,
      href: '/app/requests',
    });

    response.status(201).json({
      data: {
        id: created.id,
        reference: created.reference,
        businessName: business.name,
        createdAt: created.createdAt.toISOString(),
        guestRequestUrl: currentCustomer ? null : new URL(`/request/${guestToken}`, process.env.PUBLIC_APP_URL ?? process.env.CLIENT_URL ?? 'http://127.0.0.1:5173').toString(),
      },
    });
  } catch (error) {
    next(error);
  }
});

customerDataRouter.get('/customer/requests', async (request, response, next) => {
  try {
    const current = await findCurrentCustomer(request);
    if (!current) {
      response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to see your request history.' } });
      return;
    }

    const requests = await prisma.request.findMany({
      where: { customerId: current.customer.id },
      orderBy: { createdAt: 'desc' },
      include: { business: { select: { name: true, slug: true, category: true } }, estimates: { orderBy: { createdAt: 'desc' }, take: 1 }, review: true },
    });

    response.status(200).json({
      data: requests.map((item) => ({
        id: item.id,
        reference: item.reference,
        serviceName: item.serviceName,
        details: item.details,
        status: item.status,
        createdAt: item.createdAt.toISOString(),
        preferredDate: item.preferredDate?.toISOString() ?? null,
        locationAddress: item.locationAddress,
        archivedAt: item.archivedAt?.toISOString() ?? null,
        business: item.business,
        estimate: item.estimates[0] ? {
          id: item.estimates[0].id,
          reference: item.estimates[0].reference,
          total: item.estimates[0].total.toFixed(2),
          currency: item.estimates[0].currency,
          status: item.estimates[0].status,
        } : null,
        review: item.review ? { rating: item.review.rating, body: item.review.body } : null,
      })),
    });
  } catch (error) {
    next(error);
  }
});

customerDataRouter.get('/customer/estimates', async (request, response, next) => {
  try {
    const current = await findCurrentCustomer(request);
    if (!current) {
      response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to open estimates sent to your account.' } });
      return;
    }

    const estimates = await prisma.estimate.findMany({
      where: { request: { customerId: current.customer.id } },
      orderBy: { createdAt: 'desc' },
      include: { request: { include: { business: { select: { name: true, slug: true, category: true, city: true } } } } },
    });
    response.status(200).json({ data: estimates.map(estimatePayload) });
  } catch (error) {
    next(error);
  }
});

customerDataRouter.get('/estimates/guest/:token', async (request, response, next) => {
    const token = paramString(request.params.token) ?? '';
  if (token.length < 40 || token.length > 100 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    response.status(404).json({ error: { code: 'ESTIMATE_NOT_FOUND', message: 'This private estimate link is not available.' } });
    return;
  }

  try {
    const tokenHash = hashPrivateLinkToken(token);
    const estimate = await prisma.estimate.findUnique({
      where: { guestTokenHash: tokenHash },
      include: { request: { include: { business: { select: { name: true, slug: true, category: true, city: true } } } } },
    });
    if (!estimate || estimate.expiresAt.getTime() <= Date.now()) {
      response.status(404).json({ error: { code: 'ESTIMATE_NOT_FOUND', message: 'This private estimate link has expired or is not available.' } });
      return;
    }
    response.status(200).json({ data: estimatePayload(estimate) });
  } catch (error) {
    next(error);
  }
});

customerDataRouter.post('/estimates/:id/decision', requireSameOrigin, async (request, response, next) => {
  const current = await findCurrentCustomer(request);
  if (!current) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to respond to this estimate.' } }); return; }
  const id = paramString(request.params.id);
  const parsed = z.object({ decision: z.enum(['ACCEPTED', 'DECLINED']) }).safeParse(request.body);
  if (!id || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose accept or decline.' } }); return; }
  try {
    const estimate = await prisma.estimate.findFirst({ where: { id, request: { customerId: current.customer.id } }, include: { request: { include: { business: { include: { owner: true } } } } } });
    if (!estimate || estimate.status !== 'SENT' || estimate.expiresAt <= new Date()) { response.status(409).json({ error: { code: 'ESTIMATE_CLOSED', message: 'This estimate is no longer awaiting a response.' } }); return; }
    await prisma.$transaction(async (tx) => {
      await tx.estimate.update({ where: { id: id! }, data: { status: parsed.data.decision } });
      await tx.request.update({ where: { id: estimate.requestId }, data: { status: parsed.data.decision } });
      await createNotification({ ownerId: estimate.request.business.ownerId, emailTo: estimate.request.business.owner.email, dedupeKey: `estimate:${id}:decision`, type: 'ESTIMATE_DECISION', title: `Estimate ${parsed.data.decision.toLowerCase()}`, message: `${estimate.reference} was ${parsed.data.decision.toLowerCase()} by the customer.`, href: '/app/requests' }, tx);
    });
    response.json({ data: { status: parsed.data.decision } });
  } catch (error) { next(error); }
});

customerDataRouter.post('/estimates/guest/:token/decision', requireSameOrigin, async (request, response, next) => {
  const token = paramString(request.params.token);
  const parsed = z.object({ decision: z.enum(['ACCEPTED', 'DECLINED']) }).safeParse(request.body);
  if (!token || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose accept or decline.' } }); return; }
  try {
    const estimate = await prisma.estimate.findUnique({ where: { guestTokenHash: hashPrivateLinkToken(token) }, include: { request: { include: { business: { include: { owner: true } } } } } });
    if (!estimate || estimate.status !== 'SENT' || estimate.expiresAt <= new Date()) { response.status(409).json({ error: { code: 'ESTIMATE_CLOSED', message: 'This private estimate is no longer awaiting a response.' } }); return; }
    await prisma.$transaction(async (tx) => {
      await tx.estimate.update({ where: { id: estimate.id }, data: { status: parsed.data.decision } });
      await tx.request.update({ where: { id: estimate.requestId }, data: { status: parsed.data.decision } });
      await createNotification({ ownerId: estimate.request.business.ownerId, emailTo: estimate.request.business.owner.email, dedupeKey: `estimate:${estimate.id}:decision`, type: 'ESTIMATE_DECISION', title: `Estimate ${parsed.data.decision.toLowerCase()}`, message: `${estimate.reference} was ${parsed.data.decision.toLowerCase()} by the customer.`, href: '/app/requests' }, tx);
    });
    response.json({ data: { status: parsed.data.decision } });
  } catch (error) { next(error); }
});

customerDataRouter.post('/requests/:id/review', requireSameOrigin, async (request, response, next) => {
  const current = await findCurrentCustomer(request);
  if (!current) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to leave a review.' } }); return; }
  const id = paramString(request.params.id);
  const parsed = requestReviewSchema.safeParse(request.body);
  if (!id || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Check your rating and review.' } }); return; }
  try {
    const item = await prisma.request.findFirst({ where: { id, customerId: current.customer.id, status: 'COMPLETED' } });
    if (!item) { response.status(409).json({ error: { code: 'REVIEW_NOT_AVAILABLE', message: 'Reviews are available after a job is complete.' } }); return; }
    const review = await prisma.review.create({ data: { requestId: item.id, businessId: item.businessId, customerId: current.customer.id, rating: parsed.data.rating, body: parsed.data.body } });
    response.status(201).json({ data: { rating: review.rating, body: review.body } });
  } catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') { response.status(409).json({ error: { code: 'REVIEW_ALREADY_EXISTS', message: 'A review has already been submitted for this job.' } }); return; } next(error); }
});

customerDataRouter.post('/requests/:id/complaints', requireSameOrigin, async (request, response, next) => {
  const current = await findCurrentCustomer(request);
  if (!current) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to submit a complaint.' } }); return; }
  const id = paramString(request.params.id);
  const parsed = complaintSchema.safeParse(request.body);
  if (!id || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Check the complaint details.' } }); return; }
  try {
    const item = await prisma.request.findFirst({ where: { id, customerId: current.customer.id }, include: { business: true } });
    if (!item) { response.status(404).json({ error: { code: 'REQUEST_NOT_FOUND', message: 'Request not found.' } }); return; }
    const complaint = await prisma.complaint.create({ data: { reference: `CMP-${randomBytes(5).toString('hex').toUpperCase()}`, businessId: item.businessId, requestId: item.id, customerId: current.customer.id, contactName: current.customer.fullName, email: current.customer.email, ...parsed.data } });
    response.status(201).json({ data: { reference: complaint.reference, status: complaint.status } });
  } catch (error) { next(error); }
});

customerDataRouter.get('/requests/guest/:token', async (request, response, next) => {
  const token = paramString(request.params.token) ?? '';
  if (!token || token.length > 100) { response.status(404).json({ error: { code: 'REQUEST_NOT_FOUND', message: 'This private request link is not available.' } }); return; }
  try {
    const item = await prisma.request.findUnique({ where: { guestTokenHash: hashPrivateLinkToken(token) }, include: { business: { select: { name: true, slug: true, phone: true, showPhone: true } }, estimates: { orderBy: { createdAt: 'desc' }, take: 1 }, review: true } });
    if (!item) { response.status(404).json({ error: { code: 'REQUEST_NOT_FOUND', message: 'This private request link is not available.' } }); return; }
    response.json({ data: { reference: item.reference, serviceName: item.serviceName, status: item.status, createdAt: item.createdAt.toISOString(), expiresAt: item.expiresAt?.toISOString() ?? null, business: { name: item.business.name, slug: item.business.slug, phone: item.business.showPhone ? item.business.phone : null }, estimate: item.estimates[0] ? { reference: item.estimates[0].reference, total: item.estimates[0].total.toFixed(2), currency: item.estimates[0].currency, status: item.estimates[0].status, url: `/estimate/${createPrivateLinkToken('estimate', item.estimates[0].id)}` } : null, review: item.review ? { rating: item.review.rating, body: item.review.body } : null } });
  } catch (error) { next(error); }
});

customerDataRouter.post('/requests/guest/:token/complaints', requireSameOrigin, async (request, response, next) => {
  const token = paramString(request.params.token);
  const parsed = z.object({ ...complaintSchema.shape, contactName: z.string().trim().min(2).max(80), email: z.string().trim().email() }).safeParse(request.body);
  if (!token || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Check the complaint details.' } }); return; }
  try {
    const item = await prisma.request.findUnique({ where: { guestTokenHash: hashPrivateLinkToken(token) } });
    if (!item || item.customerId) { response.status(404).json({ error: { code: 'REQUEST_NOT_FOUND', message: 'Guest request not found.' } }); return; }
    const complaint = await prisma.complaint.create({ data: { reference: `CMP-${randomBytes(5).toString('hex').toUpperCase()}`, businessId: item.businessId, requestId: item.id, contactName: parsed.data.contactName, email: parsed.data.email.toLowerCase(), category: parsed.data.category, description: parsed.data.description } });
    response.status(201).json({ data: { reference: complaint.reference } });
  } catch (error) { next(error); }
});

customerDataRouter.post('/requests/guest/:token/review', requireSameOrigin, async (request, response, next) => {
  const token = paramString(request.params.token);
  const parsed = z.object({ ...requestReviewSchema.shape, contactName: z.string().trim().min(2).max(80), email: z.string().trim().email() }).safeParse(request.body);
  if (!token || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Check the review details.' } }); return; }
  try {
    const item = await prisma.request.findUnique({ where: { guestTokenHash: hashPrivateLinkToken(token) } });
    if (!item || item.customerId || item.status !== 'COMPLETED' || item.email.toLowerCase() !== parsed.data.email.toLowerCase()) { response.status(409).json({ error: { code: 'REVIEW_NOT_AVAILABLE', message: 'This request cannot accept a guest review.' } }); return; }
    const review = await prisma.review.create({ data: { requestId: item.id, businessId: item.businessId, rating: parsed.data.rating, body: parsed.data.body } });
    response.status(201).json({ data: { rating: review.rating, body: review.body } });
  } catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') { response.status(409).json({ error: { code: 'REVIEW_ALREADY_EXISTS', message: 'A review has already been submitted.' } }); return; } next(error); }
});

customerDataRouter.get('/notifications', async (request, response, next) => {
  try {
    const customer = await findCurrentCustomer(request);
    const owner = await findCurrentOwner(request);
    if (!customer && !owner) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to view notifications.' } }); return; }
    const records = await prisma.notification.findMany({ where: customer ? { customerId: customer.customer.id } : { ownerId: owner!.user.id }, orderBy: { createdAt: 'desc' }, take: 30 });
    response.json({ data: records.map((item) => ({ id: item.id, type: item.type, title: item.title, message: item.message, href: item.href, readAt: item.readAt?.toISOString() ?? null, createdAt: item.createdAt.toISOString() })) });
  } catch (error) { next(error); }
});

customerDataRouter.patch('/notifications/:id/read', requireSameOrigin, async (request, response, next) => {
  try {
    const customer = await findCurrentCustomer(request);
    const owner = await findCurrentOwner(request);
    if (!customer && !owner) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in first.' } }); return; }
    const id = paramString(request.params.id);
    if (!id) { response.status(400).json({ error: { code: 'INVALID_ID', message: 'Notification not found.' } }); return; }
    const result = await prisma.notification.updateMany({ where: { id, ...(customer ? { customerId: customer.customer.id } : { ownerId: owner!.user.id }) }, data: { readAt: new Date() } });
    response.json({ data: { read: result.count > 0 } });
  } catch (error) { next(error); }
});
