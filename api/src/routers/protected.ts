import type { FastifyInstance } from 'fastify';

export async function protectedRouter(app: FastifyInstance): Promise<void> {
  // GET /protected — requires valid session; returns 401 without cookie
  app.get('/protected', async (request, reply) => {
    const session = request.session as unknown as Record<string, unknown>;
    if (!session['userId']) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    return reply.code(200).send({ ok: true, userId: session['userId'] });
  });
}
