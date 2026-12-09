import type { FastifyInstance } from 'fastify';
import { prisma } from '../db.js';

export async function protectedRouter(app: FastifyInstance): Promise<void> {
  // GET /protected — requires valid session and non-locked user; returns 401 otherwise
  app.get('/protected', async (request, reply) => {
    const session = request.session as unknown as Record<string, unknown>;
    const userId = session['userId'] as string | undefined;
    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    // Reject locked users
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.locked) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    return reply.code(200).send({ ok: true, userId });
  });
}
