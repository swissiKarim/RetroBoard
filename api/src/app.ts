import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { healthRouter, teamsRouter } from './routers/index.js';
import { authRouter } from './routers/auth.js';
import { protectedRouter } from './routers/protected.js';
import { sessionPlugin } from './plugins/session.js';
import { csrfPlugin } from './plugins/csrf.js';
import fastifyRateLimit from '@fastify/rate-limit';

export async function buildApp(opts: FastifyServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: true,
    ...opts,
  });

  // Rate limiting (global: false — only apply where config.rateLimit is set)
  await app.register(fastifyRateLimit, {
    global: false,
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
