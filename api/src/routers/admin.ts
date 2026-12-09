import type { FastifyInstance } from 'fastify';
import { prisma } from '../db.js';

export async function adminRouter(app: FastifyInstance): Promise<void> {
  // PATCH /admin/users/:id — lock or unlock a user account (ADMIN only)
  app.patch<{ Params: { id: string }; Body: { locked: boolean } }>(
    '/admin/users/:id',
    async (request, reply) => {
      // Require an authenticated session
      const session = request.session as unknown as Record<string, unknown>;
      const userId = session['userId'] as string | undefined;
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      // Require ADMIN role
      const caller = await prisma.user.findUnique({ where: { id: userId } });
      if (!caller || caller.role !== 'ADMIN') {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const { id } = request.params;
      const body = request.body as { locked?: boolean };

      if (typeof body.locked !== 'boolean') {
        return reply.code(400).send({ error: 'locked (boolean) is required' });
      }

      const target = await prisma.user.findUnique({ where: { id } });
      if (!target) {
        return reply.code(404).send({ error: 'User not found' });
      }

      const updated = await prisma.user.update({
        where: { id },
        data: { locked: body.locked },
      });

      const { passwordHash: _omit, ...safeUser } = updated as typeof updated & { passwordHash: string };
      void _omit;
      return reply.code(200).send(safeUser);
    },
  );
}
