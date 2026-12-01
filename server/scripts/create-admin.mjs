import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import console from 'node:console';
import { hashPassword } from '../dist/lib/passwords.js';
import { prisma } from '../dist/lib/prisma.js';

const [fullName, email, password] = [process.env.ADMIN_NAME, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD];
if (!fullName || !email || !password || password.length < 14) {
  console.error('Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (at least 14 characters) in server/.env before running admin:create.');
  process.exitCode = 1;
} else {
  try {
    const passwordHash = await hashPassword(password);
    await prisma.admin.upsert({ where: { email: email.toLowerCase() }, create: { id: randomUUID(), fullName, email: email.toLowerCase(), passwordHash }, update: { fullName, passwordHash, active: true } });
    console.info(`Administrator account ready for ${email.toLowerCase()}.`);
  } catch (error) {
    console.error('Could not provision administrator. Confirm DATABASE_URL is set and migrations are applied.', error);
    process.exitCode = 1;
  } finally { await prisma.$disconnect(); }
}
