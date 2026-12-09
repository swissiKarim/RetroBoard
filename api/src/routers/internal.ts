import type { FastifyInstance } from 'fastify';
import { prisma } from '../db.js';

// Internal endpoint for seeding only — protected by a shared secret.
// Only active when INTERNAL_SEED_SECRET env var is set.
export async function internalRouter(app: FastifyInstance): Promise<void> {
  const seedSecret = process.env['INTERNAL_SEED_SECRET'];
  if (!seedSecret) return; // disabled in production when env var is absent

  // POST /internal/promote-admin
  // Body: { email: string, secret: string }
  // Promotes the user with the given email to ADMIN role.
  app.post<{ Body: { email: string; secret: string } }>(
    '/internal/promote-admin',
    async (request, reply) => {
      const { email, secret } = request.body as { email?: string; secret?: string };

      if (!secret || secret !== seedSecret) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      if (!email) {
        return reply.code(400).send({ error: 'email is required' });
      }

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        return reply.code(404).send({ error: 'User not found' });
      }

      const updated = await prisma.user.update({
        where: { email },
        data: { role: 'ADMIN' },
      });

      return reply.code(200).send({ id: updated.id, email: updated.email, role: updated.role });
    },
  );
}
