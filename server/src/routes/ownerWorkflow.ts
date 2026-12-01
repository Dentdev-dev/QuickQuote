import { randomUUID } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { ownerEstimateSchema } from '@quickquote/shared';
import { createPrivateLinkToken, hashPrivateLinkToken } from '../lib/privateLinks.js';
import { createNotification } from '../lib/notifications.js';
import { prisma } from '../lib/prisma.js';
import { findCurrentOwner } from '../lib/sessions.js';
import { Prisma } from '../generated/prisma/client.js';

export const ownerWorkflowRouter = Router();

const writeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: 'draft-8', legacyHeaders: false });

function requireSameOrigin(request: Request, response: Response, next: NextFunction) {
  const origin = request.get('origin');
  const expectedOrigin = new URL(process.env.CLIENT_URL ?? 'http://127.0.0.1:5173').origin;
  if (origin && origin !== expectedOrigin) {
    response.status(403).json({ error: { code: 'ORIGIN_NOT_ALLOWED', message: 'This request did not come from QuickQuote.' } });
    return;
  }
  next();
}

function routeId(value: string | string[] | undefined) {
  return typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

const lagosMonthParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit' });

ownerWorkflowRouter.get('/analytics', async (request, response, next) => {
  try {
    const current = await findCurrentOwner(request);
    if (!current) {
      response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to view your business analytics.' } });
      return;
    }
    const now = new Date();
    const parts = Object.fromEntries(lagosMonthParts.formatToParts(now).map((part) => [part.type, part.value]));
    const currentYear = Number(parts.year);
    const currentMonth = Number(parts.month);
    const monthKeys = Array.from({ length: 6 }, (_, index) => {
      const monthDate = new Date(Date.UTC(currentYear, currentMonth - 1 - (5 - index), 1));
      return { key: `${monthDate.getUTCFullYear()}-${String(monthDate.getUTCMonth() + 1).padStart(2, '0')}`, start: new Date(monthDate.getTime() - 60 * 60 * 1000) };
    });
    const start = monthKeys[0]!.start;
    const businessId = current.user.business!.id;
    const [requestCounts, completedCounts, income] = await Promise.all([
      prisma.$queryRaw<Array<{ month: string; count: number }>>(Prisma.sql`SELECT TO_CHAR(date_trunc('month', "createdAt" AT TIME ZONE 'Africa/Lagos'), 'YYYY-MM') AS month, COUNT(*)::int AS count FROM "Request" WHERE "businessId" = ${businessId}::uuid AND "createdAt" >= ${start} GROUP BY 1`),
      prisma.$queryRaw<Array<{ month: string; count: number }>>(Prisma.sql`SELECT TO_CHAR(date_trunc('month', "completedAt" AT TIME ZONE 'Africa/Lagos'), 'YYYY-MM') AS month, COUNT(*)::int AS count FROM "Request" WHERE "businessId" = ${businessId}::uuid AND "completedAt" >= ${start} GROUP BY 1`),
      prisma.$queryRaw<Array<{ month: string; total: Prisma.Decimal | null }>>(Prisma.sql`SELECT TO_CHAR(date_trunc('month', "receivedAt" AT TIME ZONE 'Africa/Lagos'), 'YYYY-MM') AS month, COALESCE(SUM("amount"), 0)::numeric(14,2) AS total FROM "Payment" WHERE "businessId" = ${businessId}::uuid AND "receivedAt" >= ${start} GROUP BY 1`),
    ]);
    const requestsByMonth = new Map(requestCounts.map((row) => [row.month, row.count]));
    const jobsByMonth = new Map(completedCounts.map((row) => [row.month, row.count]));
    const incomeByMonth = new Map(income.map((row) => [row.month, row.total?.toFixed(2) ?? '0.00']));
    const months = monthKeys.map(({ key }) => ({ month: key, requests: requestsByMonth.get(key) ?? 0, completedJobs: jobsByMonth.get(key) ?? 0, moneyReceived: incomeByMonth.get(key) ?? '0.00' }));
    const currentTotals = months[months.length - 1]!;
    const recentPayments = await prisma.payment.findMany({
      where: { businessId }, orderBy: { receivedAt: 'desc' }, take: 6,
      include: { request: { select: { reference: true, serviceName: true, contactName: true } } },
    });
    response.json({ data: {
      currency: 'NGN', currentMonth: currentTotals, months,
      recentPayments: recentPayments.map((payment) => ({ id: payment.id, amount: payment.amount.toFixed(2), currency: payment.currency, method: payment.method, note: payment.note, receivedAt: payment.receivedAt.toISOString(), request: payment.request })),
    } });
  } catch (error) { next(error); }
});

ownerWorkflowRouter.post('/requests/:id/payments', writeLimiter, requireSameOrigin, async (request, response, next) => {
  const current = await findCurrentOwner(request);
  if (!current) {
    response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to record a payment.' } });
    return;
  }
  const id = routeId(request.params.id);
  const parsed = z.object({ amount: z.number().finite().positive().max(9999999999).refine((amount) => Number.isInteger(amount * 100), 'Use no more than two decimal places.'), method: z.enum(['CASH', 'BANK_TRANSFER', 'CARD', 'OTHER']), note: z.string().trim().max(500).default(''), receivedAt: z.string().datetime().optional() }).safeParse(request.body);
  if (!id || !parsed.success) {
    response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a valid amount, payment method, and optional note.' } });
    return;
  }
  try {
    const item = await prisma.request.findFirst({ where: { id, businessId: current.user.business!.id }, include: { business: true, customer: true, estimates: { where: { status: { in: ['ACCEPTED', 'SENT'] } }, orderBy: { createdAt: 'desc' }, take: 1 } } });
    if (!item) {
      response.status(404).json({ error: { code: 'REQUEST_NOT_FOUND', message: 'Request not found.' } });
      return;
    }
    if (!['ACCEPTED', 'COMPLETED'].includes(item.status)) {
      response.status(409).json({ error: { code: 'PAYMENT_NOT_AVAILABLE', message: 'Record payments after the customer accepts the estimate.' } });
      return;
    }
    const receivedAt = parsed.data.receivedAt ? new Date(parsed.data.receivedAt) : new Date();
    if (receivedAt.getTime() > Date.now() + 2 * 60_000) {
      response.status(400).json({ error: { code: 'INVALID_RECEIVED_DATE', message: 'A received payment cannot be dated in the future.' } });
      return;
    }
    const currency = item.estimates[0]?.currency ?? 'NGN';
    const payment = await prisma.$transaction(async (transaction) => {
      const created = await transaction.payment.create({ data: { businessId: item.businessId, requestId: item.id, amount: new Prisma.Decimal(parsed.data.amount.toFixed(2)), currency, method: parsed.data.method, note: parsed.data.note, receivedAt } });
      if (item.customerId) {
        await createNotification({ customerId: item.customerId, emailTo: item.email, dedupeKey: `payment:${created.id}:recorded`, type: 'PAYMENT_RECORDED', title: 'Payment recorded by the business', message: `${item.business.name} recorded a ${currency} ${created.amount.toFixed(2)} payment for ${item.serviceName}. QuickQuote did not process this payment.`, href: '/customer/requests' }, transaction);
      }
      return created;
    });
    response.status(201).json({ data: { id: payment.id, amount: payment.amount.toFixed(2), currency: payment.currency, method: payment.method, note: payment.note, receivedAt: payment.receivedAt.toISOString() } });
  } catch (error) { next(error); }
});

ownerWorkflowRouter.get('/requests', async (request, response, next) => {
  try {
    const current = await findCurrentOwner(request);
    if (!current) {
      response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to open your business requests.' } });
      return;
    }
    const archived = request.query.view === 'archived';
    const requests = await prisma.request.findMany({
      where: { businessId: current.user.business!.id, archivedAt: archived ? { not: null } : null },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { fullName: true, email: true } },
        estimates: { orderBy: { createdAt: 'desc' }, take: 1 },
        payments: { orderBy: { receivedAt: 'desc' } },
        review: { select: { rating: true, body: true, createdAt: true } },
      },
    });

    response.status(200).json({ data: requests.map((item) => {
      const estimate = item.estimates[0] ?? null;
      return {
        id: item.id,
        reference: item.reference,
        contactName: item.customer?.fullName ?? item.contactName,
        email: item.customer?.email ?? item.email,
        phone: item.phone,
        serviceName: item.serviceName,
        details: item.details,
        locationAddress: item.locationAddress,
        preferredDate: item.preferredDate?.toISOString() ?? null,
        status: item.status,
        createdAt: item.createdAt.toISOString(),
        expiresAt: item.expiresAt?.toISOString() ?? null,
        archivedAt: item.archivedAt?.toISOString() ?? null,
        customerAccount: Boolean(item.customerId),
        estimate: estimate ? {
          id: estimate.id,
          reference: estimate.reference,
          total: estimate.total.toFixed(2),
          currency: estimate.currency,
          status: estimate.status,
          expiresAt: estimate.expiresAt.toISOString(),
        } : null,
        review: item.review,
        payments: item.payments.map((payment) => ({ id: payment.id, amount: payment.amount.toFixed(2), currency: payment.currency, method: payment.method, note: payment.note, receivedAt: payment.receivedAt.toISOString() })),
      };
    }) });
  } catch (error) { next(error); }
});

ownerWorkflowRouter.patch('/requests/:id/status', writeLimiter, requireSameOrigin, async (request, response, next) => {
  const current = await findCurrentOwner(request);
  if (!current) {
    response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to update this request.' } });
    return;
  }
  const id = routeId(request.params.id);
  const parsed = z.object({ status: z.enum(['REVIEWING', 'COMPLETED']) }).safeParse(request.body);
  if (!id || !parsed.success) {
    response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a valid next step.' } });
    return;
  }

  try {
    const item = await prisma.request.findFirst({
      where: { id, businessId: current.user.business!.id },
      include: { business: true, customer: true },
    });
    if (!item) {
      response.status(404).json({ error: { code: 'REQUEST_NOT_FOUND', message: 'Request not found.' } });
      return;
    }

    if (parsed.data.status === 'REVIEWING' && !['NEW', 'DECLINED', 'ESTIMATE_SENT'].includes(item.status)) {
      response.status(409).json({ error: { code: 'INVALID_REQUEST_TRANSITION', message: 'This request cannot be moved to review from its current state.' } });
      return;
    }
    if (parsed.data.status === 'COMPLETED' && item.status !== 'ACCEPTED') {
      response.status(409).json({ error: { code: 'JOB_NOT_ACCEPTED', message: 'A request can be completed after the customer accepts an estimate.' } });
      return;
    }

    const updated = await prisma.request.update({
      where: { id },
      data: parsed.data.status === 'REVIEWING'
        ? { status: 'REVIEWING', expiresAt: null, reminderSentAt: null, completedAt: null }
        : { status: 'COMPLETED', completedAt: new Date() },
    });

    if (parsed.data.status === 'COMPLETED') {
      const guestLink = item.customerId ? '/customer/requests' : `/request/${createPrivateLinkToken('request', item.id)}`;
      await createNotification({
        customerId: item.customerId,
        emailTo: item.email,
        dedupeKey: `request:${item.id}:job-completed`,
        type: 'JOB_COMPLETED',
        title: 'Your job is complete',
        message: `${item.business.name} marked your job complete. You can leave a rating or review if you’d like.`,
        href: guestLink,
      });
    }

    response.status(200).json({ data: { id: updated.id, status: updated.status } });
  } catch (error) { next(error); }
});

ownerWorkflowRouter.post('/requests/:id/estimates', writeLimiter, requireSameOrigin, async (request, response, next) => {
  const current = await findCurrentOwner(request);
  if (!current) {
    response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to create an estimate.' } });
    return;
  }
  const id = routeId(request.params.id);
  const parsed = ownerEstimateSchema.safeParse(request.body);
  if (!id || !parsed.success) {
    response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Check the estimate line items and try again.', fields: parsed.success ? undefined : parsed.error.flatten().fieldErrors } });
    return;
  }

  try {
    const requestRecord = await prisma.request.findFirst({
      where: { id, businessId: current.user.business!.id },
      include: { business: true, customer: true, estimates: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!requestRecord) {
      response.status(404).json({ error: { code: 'REQUEST_NOT_FOUND', message: 'Request not found.' } });
      return;
    }
    const latestEstimate = requestRecord.estimates[0];
    if (['COMPLETED', 'EXPIRED'].includes(requestRecord.status) || latestEstimate?.status === 'SENT') {
      response.status(409).json({ error: { code: 'ESTIMATE_NOT_AVAILABLE', message: 'This request is closed or already has an estimate awaiting a decision.' } });
      return;
    }

    const estimateId = randomUUID();
    const token = createPrivateLinkToken('estimate', estimateId);
    const normalizedItems = parsed.data.items.map((item) => {
      const unitPrice = new Prisma.Decimal(item.unitPrice.toString());
      const amount = unitPrice.mul(item.quantity).toDecimalPlaces(2);
      return { description: item.description, quantity: item.quantity, unitPrice: unitPrice.toFixed(2), amount: amount.toFixed(2) };
    });
    const total = normalizedItems.reduce((sum, item) => sum.plus(item.amount), new Prisma.Decimal(0));
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const estimate = await prisma.$transaction(async (transaction) => {
      const created = await transaction.estimate.create({
        data: {
          id: estimateId,
          requestId: requestRecord.id,
          reference: `EST-${randomUUID().slice(0, 8).toUpperCase()}`,
          total,
          currency: 'NGN',
          notes: parsed.data.notes,
          items: normalizedItems as Prisma.InputJsonValue,
          guestTokenHash: hashPrivateLinkToken(token),
          expiresAt,
        },
      });
      await transaction.request.update({ where: { id: requestRecord.id }, data: { status: 'ESTIMATE_SENT', expiresAt: null, reminderSentAt: null } });
      const customerHref = requestRecord.customerId ? '/customer/estimates' : `/estimate/${token}`;
      await createNotification({
        customerId: requestRecord.customerId,
        emailTo: requestRecord.email,
        dedupeKey: `estimate:${created.id}:shared:customer`,
        type: 'ESTIMATE_RECEIVED',
        title: `A new estimate from ${requestRecord.business.name}`,
        message: `Estimate ${created.reference} is ready to review. You have 30 days to respond.`,
        href: customerHref,
      }, transaction);
      return created;
    });

    response.status(201).json({
      data: {
        id: estimate.id,
        reference: estimate.reference,
        total: estimate.total.toFixed(2),
        currency: estimate.currency,
        status: estimate.status,
        expiresAt: estimate.expiresAt.toISOString(),
        customerEstimateUrl: requestRecord.customerId ? null : new URL(`/estimate/${token}`, process.env.PUBLIC_APP_URL ?? process.env.CLIENT_URL ?? 'http://127.0.0.1:5173').toString(),
      },
    });
  } catch (error) { next(error); }
});
