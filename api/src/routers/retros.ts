import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../db.js';

type CsrfApp = FastifyInstance & {
  csrfProtection: (req: unknown, rep: unknown, done: (err?: Error) => void) => void;
};

function getSessionUserId(request: FastifyRequest): string | null {
  return ((request.session as unknown as Record<string, unknown>)['userId'] as string) ?? null;
}

// Phase order for forward-only transitions
const PHASE_ORDER = ['COLLECT', 'GROUP', 'VOTE', 'ACTIONS', 'DONE'] as const;
type RetroPhase = (typeof PHASE_ORDER)[number];

function nextPhase(current: RetroPhase): RetroPhase | null {
  const idx = PHASE_ORDER.indexOf(current);
  if (idx < 0 || idx >= PHASE_ORDER.length - 1) return null;
  return PHASE_ORDER[idx + 1];
}

export async function retrosRouter(app: FastifyInstance): Promise<void> {
  const csrf = (app as unknown as CsrfApp).csrfProtection;

  // ---------------------------------------------------------------------------
  // POST /retros — create a retro; creator becomes facilitator
  // Only team members may create a retro for their team
  // ---------------------------------------------------------------------------
  app.post<{ Body: { title: string; template: string; teamId: string } }>(
    '/retros',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { title, template, teamId } = request.body as {
        title: string;
        template: string;
        teamId: string;
      };

      if (!title || !template || !teamId) {
        return reply.code(400).send({ error: 'title, template and teamId are required' });
      }

      const validTemplates = ['START_STOP_CONTINUE', 'MAD_SAD_GLAD', 'FOUR_LS'];
      if (!validTemplates.includes(template)) {
        return reply.code(400).send({ error: 'Invalid template' });
      }

      // Check team membership
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId, userId } },
      });
      if (!membership) {
        return reply.code(403).send({ error: 'Forbidden: not a team member' });
      }

      const retro = await prisma.retro.create({
        data: {
          title,
          template: template as 'START_STOP_CONTINUE' | 'MAD_SAD_GLAD' | 'FOUR_LS',
          phase: 'COLLECT',
          teamId,
          facilitatorId: userId,
        },
      });

      return reply.code(201).send(retro);
    },
  );

  // ---------------------------------------------------------------------------
  // GET /retros/:id — return current phase and template
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>('/retros/:id', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const { id } = request.params;
    const retro = await prisma.retro.findUnique({ where: { id } });

    if (!retro) {
      return reply.code(404).send({ error: 'Retro not found' });
    }

    // Check team membership
    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: retro.teamId, userId } },
    });
    if (!membership) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    return reply.code(200).send(retro);
  });

  // ---------------------------------------------------------------------------
  // POST /retros/:id/cards — create a card; stored with authorId but never
  // returned with authorId (author-anonymous responses)
  // ---------------------------------------------------------------------------
  app.post<{ Params: { id: string }; Body: { content: string; column: string } }>(
    '/retros/:id/cards',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { id } = request.params;
      const { content, column } = request.body as { content: string; column: string };

      if (!content || !column) {
        return reply.code(400).send({ error: 'content and column are required' });
      }

      const retro = await prisma.retro.findUnique({ where: { id } });
      if (!retro) {
        return reply.code(404).send({ error: 'Retro not found' });
      }

      // Check team membership
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: retro.teamId, userId } },
      });
      if (!membership) {
        return reply.code(403).send({ error: 'Forbidden: not a team member' });
      }

      const card = await prisma.card.create({
        data: { content, column, retroId: id, authorId: userId },
      });

      // Never expose authorId in response
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { authorId: _a, ...cardWithoutAuthor } = card as typeof card & { authorId: string };
      return reply.code(201).send(cardWithoutAuthor);
    },
  );

  // ---------------------------------------------------------------------------
  // GET /retros/:id/cards — return cards; in COLLECT phase only own cards,
  // in GROUP+ phase all cards. Never include authorId in response.
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>('/retros/:id/cards', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const { id } = request.params;
    const retro = await prisma.retro.findUnique({ where: { id } });
    if (!retro) {
      return reply.code(404).send({ error: 'Retro not found' });
    }

    // Check team membership
    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: retro.teamId, userId } },
    });
    if (!membership) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    // In COLLECT phase only return the calling user's own cards
    const where =
      retro.phase === 'COLLECT'
        ? { retroId: id, authorId: userId }
        : { retroId: id };

    const cards = await prisma.card.findMany({ where });

    // Strip authorId from every card
    const sanitized = cards.map(({ authorId: _a, ...rest }) => rest);
    return reply.code(200).send(sanitized);
  });

  // ---------------------------------------------------------------------------
  // POST /retros/:id/phase — advance phase strictly forward; facilitator only
  // ---------------------------------------------------------------------------
  app.post<{ Params: { id: string } }>(
    '/retros/:id/phase',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { id } = request.params;
      const retro = await prisma.retro.findUnique({ where: { id } });

      if (!retro) {
        return reply.code(404).send({ error: 'Retro not found' });
      }

      // Only the facilitator may advance the phase
      if (retro.facilitatorId !== userId) {
        return reply.code(403).send({ error: 'Forbidden: only the facilitator may advance phases' });
      }

      const next = nextPhase(retro.phase as RetroPhase);
      if (!next) {
        return reply.code(422).send({ error: 'No further phase transition possible (already DONE)' });
      }

      // Check if body requests a specific target phase (for backward transition detection)
      const body = request.body as { phase?: string } | undefined;
      if (body?.phase) {
        const targetIdx = PHASE_ORDER.indexOf(body.phase as RetroPhase);
        const currentIdx = PHASE_ORDER.indexOf(retro.phase as RetroPhase);
        if (targetIdx <= currentIdx) {
          return reply.code(422).send({ error: 'Backward phase transition is not allowed' });
        }
        // Target must be exactly the next phase
        if (targetIdx !== currentIdx + 1) {
          return reply.code(422).send({ error: 'Only forward by one phase is allowed' });
        }
      }

      const updated = await prisma.retro.update({
        where: { id },
        data: { phase: next },
      });

      return reply.code(200).send(updated);
    },
  );
}
