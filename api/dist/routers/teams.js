import { prisma } from '../db.js';
export async function teamsRouter(app) {
    // DELETE /teams/:id — cascade deletes all dependent rows via Prisma schema
    app.delete('/teams/:id', async (request, reply) => {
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
    app.post('/teams', async (request, reply) => {
        const { name } = request.body;
        const team = await prisma.team.create({ data: { name } });
        return reply.code(201).send(team);
    });
    // GET /teams/:id/exists — check if a team exists (used by SC-3 verification)
    app.get('/teams/:id/exists', async (request, reply) => {
        const { id } = request.params;
        const team = await prisma.team.findUnique({ where: { id } });
        return reply.code(200).send({ teamExists: team !== null });
    });
}
//# sourceMappingURL=teams.js.map