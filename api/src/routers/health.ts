import type { FastifyInstance } from 'fastify';

export async function healthRouter(app: FastifyInstance): Promise<void> {
  app.get('/healthz', async (_request, reply) => {
    return reply.code(200).send({ status: 'ok' });
  });
}
