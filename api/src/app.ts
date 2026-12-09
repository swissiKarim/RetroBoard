import Fastify, { type FastifyInstance } from 'fastify';
import { healthRouter, teamsRouter } from './routers/index.js';
import { authRouter } from './routers/auth.js';
import { protectedRouter } from './routers/protected.js';
import { sessionPlugin } from './plugins/session.js';
import { csrfPlugin } from './plugins/csrf.js';
import fastifyRateLimit from '@fastify/rate-limit';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
    trustProxy: true,
  });

  // Rate limiting (global, per-route config overrides possible)
  await app.register(fastifyRateLimit, {
    global: false, // only apply where config.rateLimit is set
  });

  // Session + CSRF (order matters: session before CSRF)
  await app.register(sessionPlugin);
  await app.register(csrfPlugin);

  // Routers
  await app.register(healthRouter);
  await app.register(teamsRouter);
  await app.register(authRouter);
  await app.register(protectedRouter);

  return app;
}
