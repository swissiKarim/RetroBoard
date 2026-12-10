import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { healthRouter, teamsRouter } from './routers/index.js';
import { authRouter } from './routers/auth.js';
import { protectedRouter } from './routers/protected.js';
import { usersRouter } from './routers/users.js';
import { adminRouter } from './routers/admin.js';
import { internalRouter } from './routers/internal.js';
import { retrosRouter } from './routers/retros.js';
import { sessionPlugin } from './plugins/session.js';
import { csrfPlugin } from './plugins/csrf.js';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyHelmet from '@fastify/helmet';
import fastifyCors from '@fastify/cors';

export async function buildApp(opts: FastifyServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: true,
    ...opts,
  });

  // Security headers (OWASP Top 10 / AC-1)
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
    noSniff: true,
    hsts: {
      maxAge: 15552000, // 180 days
      includeSubDomains: true,
    },
  });

  // CORS — allow the web frontend origin (dev + verify sandbox)
  await app.register(fastifyCors, {
    origin: (origin, cb) => {
      // Allow requests with no origin (server-to-server, curl), or any localhost/127.0.0.1 origin
      if (!origin) return cb(null, true);
      const allowed =
        origin.startsWith('http://localhost') ||
        origin.startsWith('http://127.0.0.1') ||
        origin.startsWith('https://localhost') ||
        (process.env['CORS_ORIGIN'] ? origin === process.env['CORS_ORIGIN'] : false);
      cb(null, allowed);
    },
    credentials: true,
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
  await app.register(usersRouter);
  await app.register(adminRouter);
  await app.register(internalRouter);
  await app.register(retrosRouter);

  return app;
}
