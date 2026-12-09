import Fastify, { type FastifyInstance } from 'fastify';
import { healthRouter, teamsRouter } from './routers/index.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
  });

  await app.register(healthRouter);
  await app.register(teamsRouter);

  return app;
}
