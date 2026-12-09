import type { FastifyInstance } from 'fastify';
import { prisma } from '../db.js';

export async function teamsRouter(app: FastifyInstance): Promise<void> {
  // DELETE /teams/:id — cascade deletes all dependent rows via Prisma schema
  app.delete<{ Params: { id: string } }>('/teams/:id', async (request, reply) => {
    const { id } = request.params;

    // Check team exists first
    const existing = await prisma.team.findUnique({ where: { id } });
    if (!existing) {
      return reply.code(404).send({ error: 'Team not found' });
    }

    // onDelete: Cascade in schema handles Retros → Cards/Groups/Votes/Actions
    await prisma.team.delete({ where: { id } });

    return reply.code(204).send();
  });

  // POST /teams — create a team (used by SC-3 setup)
  app.post<{ Body: { name: string } }>('/teams', async (request, reply) => {
    const { name } = request.body as { name: string };
    const team = await prisma.team.create({ data: { name } });
    return reply.code(201).send(team);
  });

  // GET /teams/:id/exists — check if a team exists (used by SC-3 verification)
  app.get<{ Params: { id: string } }>('/teams/:id/exists', async (request, reply) => {
    const { id } = request.params;
    const team = await prisma.team.findUnique({ where: { id } });
    return reply.code(200).send({ teamExists: team !== null });
  });
}
