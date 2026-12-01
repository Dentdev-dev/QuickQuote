import { createPrivateLinkToken } from '../lib/privateLinks.js';
import { createNotification, sendPendingNotificationEmails } from '../lib/notifications.js';
import { prisma } from '../lib/prisma.js';

const REMINDER_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

async function remindAboutNewRequests(now: Date) {
  const requests = await prisma.request.findMany({
    where: { status: 'NEW', reminderSentAt: null, archivedAt: null, expiresAt: { gt: now, lte: new Date(now.getTime() + REMINDER_WINDOW_MS) } },
    include: { business: { include: { owner: true } }, customer: true },
    take: 100,
  });

  for (const request of requests) {
    const claimed = await prisma.request.updateMany({
      where: { id: request.id, status: 'NEW', reminderSentAt: null, archivedAt: null },
      data: { reminderSentAt: now },
    });
    if (!claimed.count) continue;

    await prisma.$transaction(async (transaction) => {
      const href = request.customerId ? '/customer/requests' : `/request/${createPrivateLinkToken('request', request.id)}`;
      const message = `This request is approaching its 30-day limit. ${request.business.name} can still respond before it is archived.`;
      await createNotification({
        ownerId: request.business.ownerId,
        emailTo: request.business.owner.email,
        dedupeKey: `request:${request.id}:reminder:owner`,
        type: 'REQUEST_REMINDER',
        title: 'A request needs a response',
        message: `A request from ${request.contactName} is nearing its 30-day limit. Review it in your workspace.`,
        href: '/app/requests',
      }, transaction);
      await createNotification({
        customerId: request.customerId,
        emailTo: request.email,
        dedupeKey: `request:${request.id}:reminder:customer`,
        type: 'REQUEST_REMINDER',
        title: 'Your request is still open',
        message,
        href,
      }, transaction);
    });
  }
}

async function archiveUnansweredRequests(now: Date) {
  const requests = await prisma.request.findMany({
    where: { status: 'NEW', archivedAt: null, expiresAt: { lte: now } },
    include: { business: { include: { owner: true } }, customer: true },
    take: 100,
  });

  for (const request of requests) {
    const archived = await prisma.request.updateMany({
      where: { id: request.id, status: 'NEW', archivedAt: null },
      data: { status: 'EXPIRED', archivedAt: now },
    });
    if (!archived.count) continue;
    const href = request.customerId ? '/customer/requests' : `/request/${createPrivateLinkToken('request', request.id)}`;
    await prisma.$transaction(async (transaction) => {
      await createNotification({
        ownerId: request.business.ownerId,
        emailTo: request.business.owner.email,
        dedupeKey: `request:${request.id}:expired:owner`,
        type: 'REQUEST_EXPIRED',
        title: 'An unanswered request was archived',
        message: `${request.reference} passed its 30-day response window and moved to your archive.`,
        href: '/app/requests?view=archived',
      }, transaction);
      await createNotification({
        customerId: request.customerId,
        emailTo: request.email,
        dedupeKey: `request:${request.id}:expired:customer`,
        type: 'REQUEST_EXPIRED',
        title: 'Your request was archived',
        message: `Your request to ${request.business.name} reached its 30-day limit. You can start a new request whenever you’re ready.`,
        href,
      }, transaction);
    });
  }
}

async function remindAboutPendingEstimates(now: Date) {
  const estimates = await prisma.estimate.findMany({
    where: { status: 'SENT', reminderSentAt: null, archivedAt: null, expiresAt: { gt: now, lte: new Date(now.getTime() + REMINDER_WINDOW_MS) } },
    include: { request: { include: { business: { include: { owner: true } }, customer: true } } },
    take: 100,
  });

  for (const estimate of estimates) {
    const claimed = await prisma.estimate.updateMany({
      where: { id: estimate.id, status: 'SENT', reminderSentAt: null, archivedAt: null },
      data: { reminderSentAt: now },
    });
    if (!claimed.count) continue;
    const customerId = estimate.request.customerId;
    const href = customerId ? '/customer/estimates' : `/estimate/${createPrivateLinkToken('estimate', estimate.id)}`;
    await prisma.$transaction(async (transaction) => {
      await createNotification({
        customerId,
        emailTo: estimate.request.email,
        dedupeKey: `estimate:${estimate.id}:reminder:customer`,
        type: 'ESTIMATE_REMINDER',
        title: 'Your estimate is still available',
        message: `The estimate from ${estimate.request.business.name} expires soon. Review it before the 30-day window ends.`,
        href,
      }, transaction);
      await createNotification({
        ownerId: estimate.request.business.ownerId,
        emailTo: estimate.request.business.owner.email,
        dedupeKey: `estimate:${estimate.id}:reminder:owner`,
        type: 'ESTIMATE_REMINDER',
        title: 'An estimate is waiting for a decision',
        message: `${estimate.reference} is nearing its 30-day decision limit.`,
        href: '/app/requests',
      }, transaction);
    });
  }
}

async function archivePendingEstimates(now: Date) {
  const estimates = await prisma.estimate.findMany({
    where: { status: 'SENT', archivedAt: null, expiresAt: { lte: now } },
    include: { request: { include: { business: { include: { owner: true } }, customer: true } } },
    take: 100,
  });

  for (const estimate of estimates) {
    const archived = await prisma.estimate.updateMany({
      where: { id: estimate.id, status: 'SENT', archivedAt: null },
      data: { status: 'EXPIRED', archivedAt: now },
    });
    if (!archived.count) continue;
    await prisma.request.updateMany({ where: { id: estimate.requestId, status: 'ESTIMATE_SENT' }, data: { status: 'REVIEWING' } });
    const customerId = estimate.request.customerId;
    const href = customerId ? '/customer/estimates' : `/estimate/${createPrivateLinkToken('estimate', estimate.id)}`;
    await prisma.$transaction(async (transaction) => {
      await createNotification({
        customerId,
        emailTo: estimate.request.email,
        dedupeKey: `estimate:${estimate.id}:expired:customer`,
        type: 'ESTIMATE_EXPIRED',
        title: 'An estimate reached its 30-day limit',
        message: `The estimate from ${estimate.request.business.name} was archived. You can ask the business for a new estimate if you’re still interested.`,
        href,
      }, transaction);
      await createNotification({
        ownerId: estimate.request.business.ownerId,
        emailTo: estimate.request.business.owner.email,
        dedupeKey: `estimate:${estimate.id}:expired:owner`,
        type: 'ESTIMATE_EXPIRED',
        title: 'An estimate was archived',
        message: `${estimate.reference} reached its 30-day decision limit. You can prepare a new estimate from the request.`,
        href: '/app/requests',
      }, transaction);
    });
  }
}

let lifecycleRunActive = false;

export async function runLifecycleTasks() {
  if (lifecycleRunActive) return;
  lifecycleRunActive = true;
  try {
    const now = new Date();
    await remindAboutNewRequests(now);
    await archiveUnansweredRequests(now);
    await remindAboutPendingEstimates(now);
    await archivePendingEstimates(now);
    await sendPendingNotificationEmails();
  } catch (error) {
    console.error('QuickQuote lifecycle processing failed.', error);
  } finally {
    lifecycleRunActive = false;
  }
}

export function startLifecycleTasks() {
  void runLifecycleTasks();
  const interval = setInterval(() => void runLifecycleTasks(), 60_000);
  interval.unref();
  return () => clearInterval(interval);
}
