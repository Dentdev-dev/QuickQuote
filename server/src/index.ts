import { app } from './app.js';
import { getEnv } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { startLifecycleTasks } from './services/lifecycle.js';

const env = getEnv();
const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.info(`QuickQuote API listening at http://127.0.0.1:${env.PORT}`);
});

const stopLifecycleTasks = startLifecycleTasks();

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`Received ${signal}. Shutting down QuickQuote API gracefully.`);
  stopLifecycleTasks();

  server.close(async (closeError) => {
    if (closeError) {
      console.error('Error closing HTTP server.', closeError);
    }
    try {
      await prisma.$disconnect();
    } catch (disconnectError) {
      console.error('Error disconnecting Prisma client.', disconnectError);
    } finally {
      process.exit(closeError ? 1 : 0);
    }
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
