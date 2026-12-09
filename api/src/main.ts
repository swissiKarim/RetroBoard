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
  },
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
