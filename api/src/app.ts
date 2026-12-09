import Fastify, { type FastifyInstance } from 'fastify';
import { healthRouter, teamsRouter } from './routers/index.js';

export async function buildApp(opts?: { dbUrl?: string }): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: process.env['LOG_LEVEL'] ?? 'info',
    },
    genReqId: () => Math.random().toString(36).slice(2),
  });

  await app.register(healthRouter, { dbUrl: opts?.dbUrl });
  await app.register(teamsRouter);

  return app;
}
