import Fastify, { type FastifyInstance } from 'fastify';
import { healthRouter } from './routers/index.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
  });

  await app.register(healthRouter);

  return app;
}
