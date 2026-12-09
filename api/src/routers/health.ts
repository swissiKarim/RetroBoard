import type { FastifyInstance } from 'fastify';
import { prisma } from '../db.js';

interface HealthPluginOptions {
  dbUrl?: string;
}

export async function healthRouter(
  app: FastifyInstance,
  opts: HealthPluginOptions = {},
): Promise<void> {
  // Allow tests to inject a custom db checker via opts
  const checkDb: () => Promise<boolean> = opts.dbUrl === 'skip'
    ? async () => true
    : async () => {
        try {
          await prisma.$queryRaw`SELECT 1`;
          return true;
        } catch {
          return false;
        }
      };

  app.get('/healthz', async (_request, reply) => {
    const dbOk = await checkDb();
    if (dbOk) {
      return reply.code(200).send({ status: 'ok', db: 'ok' });
    } else {
      return reply.code(503).send({ status: 'degraded', db: 'error' });
    }
  });
}
