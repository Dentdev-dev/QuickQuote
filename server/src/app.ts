import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { healthResponseSchema } from '@quickquote/shared';
import { ZodError } from 'zod';
import { getEnv } from './config/env.js';
import { authRouter } from './routes/auth.js';
import { customerAuthRouter } from './routes/customerAuth.js';
import { customerDataRouter } from './routes/customerData.js';
import { ownerWorkflowRouter } from './routes/ownerWorkflow.js';
import { adminRouter } from './routes/admin.js';
import { prisma } from './lib/prisma.js';

export const app = express();

const env = getEnv();
const allowedOrigin = env.CLIENT_URL;
const clientBuildPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../client/dist');

app.disable('x-powered-by');
if (env.TRUST_PROXY) app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));

app.use('/api/auth', authRouter);
app.use('/api/customer/auth', customerAuthRouter);
app.use('/api', customerDataRouter);
app.use('/api/owner', ownerWorkflowRouter);
app.use('/api/admin', adminRouter);

app.get('/api/health', (_request, response) => {
  const body = healthResponseSchema.parse({
    data: {
      status: 'ok',
      service: 'quickquote-api',
    },
  });

  response.status(200).json(body);
});

app.get('/api/ready', async (_request, response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    response.status(200).json({ data: { status: 'ready', database: 'ok' } });
  } catch (error) {
    console.error('QuickQuote readiness check failed.', error);
    response.status(503).json({
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Database connection is unavailable.' },
    });
  }
});

app.get('/api/businesses/:slug', async (request, response) => {
  const { slug } = request.params;
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) {
    response.status(404).json({ error: { code: 'BUSINESS_NOT_FOUND', message: 'Business page not found.' } });
    return;
  }

  const business = await prisma.business.findUnique({ where: { slug } });
  if (!business || business.status === 'SUSPENDED') {
    response.status(404).json({ error: { code: 'BUSINESS_NOT_FOUND', message: 'Business page not found.' } });
    return;
  }

  response.status(200).json({
    data: {
      id: business.id,
      name: business.name,
      slug: business.slug,
      category: business.category,
      description: business.description,
      city: business.city,
      phone: business.showPhone ? business.phone : null,
    },
  });
});

app.use('/api', (_request, response) => {
  response.status(404).json({
    error: { code: 'NOT_FOUND', message: 'API route not found.' },
  });
});

if (existsSync(clientBuildPath)) {
  app.use(express.static(clientBuildPath, { index: false }));
  app.get(/^(?!\/api(?:\/|$)).*/, (_request, response, next) => {
    response.sendFile(resolve(clientBuildPath, 'index.html'), (error) => { if (error) next(error); });
  });
}

app.use((error: unknown, _request: express.Request, response: express.Response, next: express.NextFunction) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: error.issues[0]?.message ?? 'Invalid request payload.',
      },
    });
    return;
  }
  console.error('QuickQuote API request failed.', error);
  response.status(500).json({
    error: { code: 'INTERNAL_SERVER_ERROR', message: 'Something went wrong. Please try again.' },
  });
});
