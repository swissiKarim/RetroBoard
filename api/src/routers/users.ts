import type { FastifyInstance } from 'fastify';
import { prisma } from '../db.js';

function getSessionUserId(request: import('fastify').FastifyRequest): string | null {
  return ((request.session as unknown as Record<string, unknown>)['userId'] as string) ?? null;
}

export async function usersRouter(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // DELETE /users/me — DSGVO right to erasure: permanently delete calling
  // user's account and all associated personal data (AC-2).
  // -------------------------------------------------------------------------
  app.delete('/users/me', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    // Cascading deletes are handled via Prisma relations:
    // TeamMember (onDelete: Cascade), Card.author, Vote.user, Action.assignee
    // We delete in dependency order to avoid FK violations on fields without
    // cascade (Card.authorId, Vote.userId, Action.assigneeId have no cascade).
    await prisma.$transaction([
      // Nullify assignee on actions (no cascade on assigneeId)
      prisma.action.updateMany({ where: { assigneeId: userId }, data: { assigneeId: null } }),
      // Delete votes by this user
      prisma.vote.deleteMany({ where: { userId } }),
      // Delete cards authored by this user
      prisma.card.deleteMany({ where: { authorId: userId } }),
      // Delete retros facilitated by this user (cascades cards/groups/votes/actions within those retros)
      prisma.retro.deleteMany({ where: { facilitatorId: userId } }),
      // Transfer or delete teams owned by this user
      // (cascade: TeamMember rows are deleted by onDelete:Cascade on team)
      prisma.team.deleteMany({ where: { ownerId: userId } }),
      // Delete team memberships
      prisma.teamMember.deleteMany({ where: { userId } }),
      // Finally delete the user record itself
      prisma.user.delete({ where: { id: userId } }),
    ]);

    // Destroy session
    await request.session.destroy();

    return reply.code(200).send({ deleted: true });
  });
}
