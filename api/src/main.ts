// Construct DATABASE_URL from individual env vars if not already set
if (!process.env['DATABASE_URL']) {
  const host = process.env['DB_HOST'] ?? 'pg';
  const port = process.env['DB_PORT'] ?? '5432';
  const user = process.env['DB_USER'] ?? 'retroboard';
  const pass = process.env['DB_PASSWORD'] ?? 'retroboard';
  const name = process.env['DB_NAME'] ?? 'retroboard';
  process.env['DATABASE_URL'] = `postgresql://${user}:${pass}@${host}:${port}/${name}`;
}

import Fastify from 'fastify';
import { healthRouter, teamsRouter } from './routers/index.js';

const app = Fastify({
  logger: {
    level: process.env['LOG_LEVEL'] ?? 'info',
    // pino serializers ensure consistent structured fields
    serializers: {
      req(req) {
        return {
          method: req.method,
          url: req.url,
          hostname: req.hostname,
          remoteAddress: req.ip,
        };
      },
    },
  },
  // generate a unique requestId for each request; also stored as reqId by pino
  genReqId: (req) => {
    return (
      (req.headers['x-request-id'] as string | undefined) ??
      Math.random().toString(36).slice(2, 10)
    );
  },
});

// Add requestId as an explicit field alongside pino's native reqId
app.addHook('onResponse', async (request, reply) => {
  request.log.info(
    {
      requestId: request.id,
      method: request.method,
      url: request.url,
      statusCode: reply.statusCode,
      responseTime: Math.round(reply.elapsedTime),
    },
    'request completed',
  );
});

// Register routers
await app.register(healthRouter);
await app.register(teamsRouter);

const port = parseInt(process.env['PORT'] ?? '3000', 10);
const host = process.env['HOST'] ?? '0.0.0.0';

try {
  await app.listen({ port, host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
