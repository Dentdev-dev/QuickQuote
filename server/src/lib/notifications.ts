import { createTransport } from 'nodemailer';
import type { NotificationType, Prisma, PrismaClient } from '../generated/prisma/client.js';
import { prisma } from './prisma.js';

type NotificationDb = PrismaClient | Prisma.TransactionClient;

export type NotificationInput = {
  ownerId?: string | null;
  customerId?: string | null;
  emailTo?: string | null;
  dedupeKey: string;
  type: NotificationType;
  title: string;
  message: string;
  href: string;
};

export async function createNotification(input: NotificationInput, db: NotificationDb = prisma) {
  try {
    return await db.notification.create({
      data: {
        ownerId: input.ownerId ?? null,
        customerId: input.customerId ?? null,
        emailTo: input.emailTo?.trim().toLowerCase() || null,
        dedupeKey: input.dedupeKey,
        type: input.type,
        title: input.title,
        message: input.message,
        href: input.href,
      },
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') return null;
    throw error;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
}

export async function sendPendingNotificationEmails() {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  const port = Number(process.env.SMTP_PORT ?? 587);
  if (!host || !from || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) return 0;

  const transport = createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });

  type QueuedEmail = { id: string; emailTo: string; title: string; message: string; href: string; emailAttempts: number };
  const queued = await prisma.$queryRaw<QueuedEmail[]>`
    WITH next_batch AS (
      SELECT "id"
      FROM "Notification"
      WHERE "emailTo" IS NOT NULL
        AND (
          "emailStatus" = 'PENDING'
          OR ("emailStatus" = 'FAILED' AND "emailAttempts" < 5 AND "emailNextAttemptAt" <= NOW())
          OR ("emailStatus" = 'SENDING' AND "lastEmailAttemptAt" < NOW() - INTERVAL '10 minutes')
        )
      ORDER BY "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 10
    )
    UPDATE "Notification" AS notification
    SET "emailStatus" = 'SENDING',
        "emailAttempts" = notification."emailAttempts" + 1,
        "lastEmailAttemptAt" = NOW()
    FROM next_batch
    WHERE notification."id" = next_batch."id"
    RETURNING notification."id", notification."emailTo", notification."title", notification."message", notification."href", notification."emailAttempts"
  `;

  for (const email of queued) {
    try {
      const appUrl = process.env.PUBLIC_APP_URL ?? process.env.CLIENT_URL ?? 'http://127.0.0.1:5173';
      const link = new URL(email.href, appUrl).toString();
      const title = escapeHtml(email.title);
      const message = escapeHtml(email.message);
      await transport.sendMail({
        from,
        to: email.emailTo,
        subject: `QuickQuote · ${email.title}`,
        text: `${email.message}\n\nOpen QuickQuote: ${link}`,
        html: `<main style="font-family:Arial,sans-serif;max-width:560px;margin:24px auto;padding:28px;border:1px solid #e1e5ef;border-radius:18px;color:#182238"><p style="color:#5748df;font-weight:bold">quickquote.</p><h1 style="font-size:22px">${title}</h1><p style="line-height:1.7;color:#65718a">${message}</p><p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 18px;border-radius:10px;color:#fff;background:#5748df;text-decoration:none">Open QuickQuote</a></p><p style="font-size:12px;color:#65718a">If you did not expect this update, you can safely ignore this email.</p></main>`,
      });
      await prisma.notification.update({ where: { id: email.id }, data: { emailStatus: 'SENT', emailedAt: new Date(), emailNextAttemptAt: null, lastEmailError: null } });
    } catch (error) {
      const retryMinutes = Math.min(60, 2 ** email.emailAttempts * 2);
      await prisma.notification.update({
        where: { id: email.id },
        data: {
          emailStatus: 'FAILED',
          lastEmailError: error instanceof Error ? error.message.slice(0, 500) : 'Email delivery failed.',
          emailNextAttemptAt: new Date(Date.now() + retryMinutes * 60_000),
        },
      });
    }
  }

  return queued.length;
}
