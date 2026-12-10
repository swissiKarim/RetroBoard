import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../db.js';

type CsrfApp = FastifyInstance & {
  csrfProtection: (req: unknown, rep: unknown, done: (err?: Error) => void) => void;
};

function getSessionUserId(request: FastifyRequest): string | null {
  return ((request.session as unknown as Record<string, unknown>)['userId'] as string) ?? null;
}

export async function teamsRouter(app: FastifyInstance): Promise<void> {
  const csrf = (app as unknown as CsrfApp).csrfProtection;

  // ---------------------------------------------------------------------------
  // POST /teams — create a team; creator becomes owner and first member
  // ---------------------------------------------------------------------------
  app.post<{ Body: { name: string } }>(
    '/teams',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { name } = request.body as { name: string };
      if (!name) {
        return reply.code(400).send({ error: 'name is required' });
      }

      const team = await prisma.team.create({
        data: {
          name,
          ownerId: userId,
          members: {
            create: { userId, role: 'FACILITATOR' },
          },
        },
      });

      return reply.code(201).send(team);
    },
  );

  // ---------------------------------------------------------------------------
  // GET /teams/:id — return team details; 403 for non-members
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>(
    '/teams/:id',
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { id } = request.params;
      const team = await prisma.team.findUnique({
        where: { id },
        include: { members: true },
      });

      if (!team) {
        return reply.code(404).send({ error: 'Team not found' });
      }

      const isMember = team.members.some((m) => m.userId === userId);
      if (!isMember) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      return reply.code(200).send(team);
    },
  );

  // ---------------------------------------------------------------------------
  // POST /teams/:id/invites — generate a 24h invite token (members only)
  // ---------------------------------------------------------------------------
  app.post<{ Params: { id: string } }>(
    '/teams/:id/invites',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { id } = request.params;
      const team = await prisma.team.findUnique({
        where: { id },
        include: { members: true },
      });

      if (!team) {
        return reply.code(404).send({ error: 'Team not found' });
      }

      const isMember = team.members.some((m) => m.userId === userId);
      if (!isMember) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h
      const invite = await prisma.invite.create({
        data: { teamId: id, expiresAt },
      });

      return reply.code(201).send({ token: invite.token, expiresAt: invite.expiresAt });
    },
  );

  // ---------------------------------------------------------------------------
  // GET /invites/:token/accept — add calling user to team; invalidate token
  // ---------------------------------------------------------------------------
  app.get<{ Params: { token: string } }>(
    '/invites/:token/accept',
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { token } = request.params;
      const invite = await prisma.invite.findUnique({ where: { token } });

      if (!invite) {
        return reply.code(404).send({ error: 'Invite not found' });
      }
      if (invite.usedAt !== null) {
        return reply.code(410).send({ error: 'Invite already used' });
      }
      if (invite.expiresAt < new Date()) {
        return reply.code(410).send({ error: 'Invite expired' });
      }

      // Add user to team (upsert in case already a member)
      await prisma.teamMember.upsert({
        where: { teamId_userId: { teamId: invite.teamId, userId } },
        create: { teamId: invite.teamId, userId, role: 'PARTICIPANT' },
        update: {},
      });

      // Invalidate the token
      await prisma.invite.update({
        where: { token },
        data: { usedAt: new Date() },
      });

      return reply.code(200).send({ joined: true, teamId: invite.teamId });
    },
  );

  // ---------------------------------------------------------------------------
  // DELETE /teams/:id — cascade delete; owner only
  // ---------------------------------------------------------------------------
  app.delete<{ Params: { id: string } }>(
    '/teams/:id',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { id } = request.params;
      const team = await prisma.team.findUnique({ where: { id } });

      if (!team) {
        return reply.code(404).send({ error: 'Team not found' });
      }

      if (team.ownerId !== userId) {
        return reply.code(403).send({ error: 'Forbidden: only the owner can delete this team' });
      }

      // onDelete: Cascade in schema handles Retros → Cards/Groups/Votes/Actions/Invites
      await prisma.team.delete({ where: { id } });

      return reply.code(204).send();
    },
  );

  // ---------------------------------------------------------------------------
  // GET /teams — list all teams the authenticated user is a member of
  // ---------------------------------------------------------------------------
  app.get('/teams', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const memberships = await prisma.teamMember.findMany({
      where: { userId },
      include: { team: true },
    });

    const teams = memberships.map((m) => ({ ...m.team, role: m.role }));
    return reply.code(200).send(teams);
  });

  // ---------------------------------------------------------------------------
  // GET /teams/:id/exists — lightweight existence check (kept for compatibility)
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>('/teams/:id/exists', async (request, reply) => {
    const { id } = request.params;
    const team = await prisma.team.findUnique({ where: { id } });
    return reply.code(200).send({ teamExists: team !== null });
  });
}
