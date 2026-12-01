import { createHash, randomBytes } from 'node:crypto';
import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { verifyPassword } from '../lib/passwords.js';
import { prisma } from '../lib/prisma.js';
import { createNotification } from '../lib/notifications.js';

export const adminRouter = Router();
const cookieName = 'quickquote_admin_session';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false });

async function currentAdmin(request: Request) {
  const token = request.headers.cookie?.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!token) return null;
  const session = await prisma.adminSession.findUnique({ where: { tokenHash: hash(token) }, include: { admin: true } });
  if (!session || session.expiresAt <= new Date() || !session.admin.active) return null;
  return session.admin;
}

adminRouter.post('/login', loginLimiter, async (request, response, next) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1).max(128) }).safeParse(request.body);
  if (!parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter your admin email and password.' } }); return; }
  try {
    const admin = await prisma.admin.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
    if (!admin || !admin.active || !(await verifyPassword(parsed.data.password, admin.passwordHash))) { response.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } }); return; }
    const token = randomBytes(32).toString('base64url');
    await prisma.adminSession.create({ data: { adminId: admin.id, tokenHash: hash(token), expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000) } });
    response.cookie(cookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/admin', maxAge: 8 * 60 * 60 * 1000 });
    response.json({ data: { id: admin.id, fullName: admin.fullName, email: admin.email } });
  } catch (error) { next(error); }
});

adminRouter.get('/overview', async (request, response, next) => {
  if (!(await currentAdmin(request))) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in as an administrator.' } }); return; }
  try {
    const [businesses, customers, requests, complaints, reviews, recent] = await Promise.all([
      prisma.business.findMany({ orderBy: { createdAt: 'desc' }, include: { owner: { select: { fullName: true, email: true } }, _count: { select: { requests: true, complaints: true, reviews: true } } } }),
      prisma.customer.findMany({ orderBy: { createdAt: 'desc' }, select: { id: true, fullName: true, email: true, status: true, suspensionReason: true, createdAt: true, _count: { select: { requests: true, complaints: true, reviews: true } } } }),
      prisma.request.count(), prisma.complaint.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }), prisma.review.count(),
      prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 12, include: { admin: { select: { fullName: true } } } }),
    ]);
    response.json({ data: { metrics: { businesses: businesses.length, customers: customers.length, requests, openComplaints: complaints, reviews }, businesses: businesses.map((b) => ({ id: b.id, name: b.name, slug: b.slug, status: b.status, suspensionReason: b.suspensionReason, createdAt: b.createdAt.toISOString(), owner: b.owner, activity: b._count })), customers: customers.map((customer) => ({ ...customer, createdAt: customer.createdAt.toISOString(), activity: customer._count })), complaints: await prisma.complaint.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { business: { select: { id: true, name: true } }, request: { select: { reference: true } } } }), audit: recent.map((a) => ({ action: a.action, targetType: a.targetType, reason: a.reason, createdAt: a.createdAt.toISOString(), admin: a.admin.fullName })) } });
  } catch (error) { next(error); }
});

adminRouter.patch('/customers/:id/status', async (request, response, next) => {
  const admin = await currentAdmin(request);
  if (!admin) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in as an administrator.' } }); return; }
  const parsed = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']), reason: z.string().trim().min(8).max(1000) }).safeParse(request.body);
  const id = request.params.id;
  if (!id || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a status and record an investigation reason.' } }); return; }
  try {
    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer) { response.status(404).json({ error: { code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found.' } }); return; }
    await prisma.$transaction(async (tx) => {
      await tx.customer.update({ where: { id }, data: { status: parsed.data.status, suspensionReason: parsed.data.status === 'SUSPENDED' ? parsed.data.reason : null, suspendedAt: parsed.data.status === 'SUSPENDED' ? new Date() : null } });
      if (parsed.data.status === 'SUSPENDED') await tx.customerSession.deleteMany({ where: { customerId: id } });
      await tx.auditLog.create({ data: { adminId: admin.id, action: parsed.data.status === 'SUSPENDED' ? 'CUSTOMER_SUSPENDED' : 'CUSTOMER_REINSTATED', targetType: 'Customer', targetId: id, reason: parsed.data.reason } });
      await createNotification({ customerId: id, emailTo: customer.email, dedupeKey: `customer:${id}:status:${parsed.data.status}:${Date.now()}`, type: 'BUSINESS_STATUS', title: parsed.data.status === 'SUSPENDED' ? 'QuickQuote account access paused' : 'QuickQuote account access restored', message: parsed.data.status === 'SUSPENDED' ? 'Your account has been suspended. Please contact QuickQuote support if you believe this was a mistake.' : 'Your account access has been restored. You can sign in to QuickQuote again.', href: '/customer/sign-in' }, tx);
    });
    response.json({ data: { status: parsed.data.status } });
  } catch (error) { next(error); }
});

adminRouter.patch('/businesses/:id/status', async (request, response, next) => {
  const admin = await currentAdmin(request);
  if (!admin) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in as an administrator.' } }); return; }
  const parsed = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']), reason: z.string().trim().min(8).max(1000) }).safeParse(request.body);
  const id = request.params.id;
  if (!id || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a status and record an investigation reason.' } }); return; }
  try {
    const business = await prisma.business.findUnique({ where: { id } });
    if (!business) { response.status(404).json({ error: { code: 'BUSINESS_NOT_FOUND', message: 'Business not found.' } }); return; }
    await prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id }, data: { status: parsed.data.status, suspensionReason: parsed.data.status === 'SUSPENDED' ? parsed.data.reason : null, suspendedAt: parsed.data.status === 'SUSPENDED' ? new Date() : null } });
      await tx.auditLog.create({ data: { adminId: admin.id, action: parsed.data.status === 'SUSPENDED' ? 'BUSINESS_SUSPENDED' : 'BUSINESS_REINSTATED', targetType: 'Business', targetId: id, reason: parsed.data.reason } });
    });
    response.json({ data: { status: parsed.data.status } });
  } catch (error) { next(error); }
});

adminRouter.patch('/complaints/:id', async (request, response, next) => {
  const admin = await currentAdmin(request);
  if (!admin) { response.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in as an administrator.' } }); return; }
  const parsed = z.object({ status: z.enum(['OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED']), internalNotes: z.string().trim().max(5000).default('') }).safeParse(request.body);
  const id = request.params.id;
  if (!id || !parsed.success) { response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Check the investigation update.' } }); return; }
  try {
    const updated = await prisma.complaint.update({ where: { id }, data: { status: parsed.data.status, internalNotes: parsed.data.internalNotes, assignedAdminId: admin.id, resolvedAt: ['RESOLVED', 'DISMISSED'].includes(parsed.data.status) ? new Date() : null } });
    await prisma.auditLog.create({ data: { adminId: admin.id, action: 'COMPLAINT_UPDATED', targetType: 'Complaint', targetId: id, reason: `${parsed.data.status}: ${parsed.data.internalNotes}` } });
    response.json({ data: { id: updated.id, status: updated.status } });
  } catch (error) { next(error); }
});
