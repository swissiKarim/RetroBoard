import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../db.js';
import { registerClient, broadcast } from '../sse.js';
// pdfkit is CommonJS; use createRequire for ESM compatibility
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PDFDocument = require('pdfkit') as typeof import('pdfkit');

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
  // GET /retros — list all retros for teams the authenticated user is a member of
  // ---------------------------------------------------------------------------
  app.get('/retros', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    // Find all teams the user belongs to
    const memberships = await prisma.teamMember.findMany({
      where: { userId },
      select: { teamId: true },
    });
    const teamIds = memberships.map((m) => m.teamId);

    const retros = await prisma.retro.findMany({
      where: { teamId: { in: teamIds } },
      orderBy: { createdAt: 'desc' },
    });

    return reply.code(200).send(retros);
  });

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

      // Broadcast SSE event
      broadcast(id, { type: 'card_created', data: { id: card.id, column: card.column } });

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
  // GET /retros/:id/groups — list groups with cards and vote counts
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>('/retros/:id/groups', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) return reply.code(401).send({ error: 'Unauthorized' });

    const { id } = request.params;
    const retro = await prisma.retro.findUnique({ where: { id } });
    if (!retro) return reply.code(404).send({ error: 'Retro not found' });

    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: retro.teamId, userId } },
    });
    if (!membership) return reply.code(403).send({ error: 'Forbidden' });

    const groups = await prisma.group.findMany({
      where: { retroId: id },
      include: {
        cards: true,
        voteRecords: { select: { id: true, groupId: true, userId: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Count votes per group and include per-user vote records (IDs only) for retraction
    const result = groups.map((g) => ({
      id: g.id,
      title: g.title,
      retroId: g.retroId,
      voteCount: g.voteRecords.length,
      userVoteIds: g.voteRecords
        .filter((v) => v.userId === userId)
        .map((v) => v.id),
      cards: g.cards.map(({ authorId: _a, ...rest }) => rest),
    }));

    return reply.code(200).send(result);
  });

  // ---------------------------------------------------------------------------
  // POST /retros/:id/groups — create a group; GROUP phase only
  // ---------------------------------------------------------------------------
  app.post<{ Params: { id: string }; Body: { title: string } }>(
    '/retros/:id/groups',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) return reply.code(401).send({ error: 'Unauthorized' });

      const { id } = request.params;
      const { title } = request.body as { title: string };

      if (!title) return reply.code(400).send({ error: 'title is required' });

      const retro = await prisma.retro.findUnique({ where: { id } });
      if (!retro) return reply.code(404).send({ error: 'Retro not found' });

      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: retro.teamId, userId } },
      });
      if (!membership) return reply.code(403).send({ error: 'Forbidden' });

      if (retro.phase !== 'GROUP') {
        return reply.code(422).send({ error: 'Group operations are only available in GROUP phase' });
      }

      const group = await prisma.group.create({
        data: { title, retroId: id },
      });

      return reply.code(201).send(group);
    },
  );

  // ---------------------------------------------------------------------------
  // PATCH /groups/:id — assign cards to a group; GROUP phase only
  // Optimistic locking: body must include updatedAt matching stored value
  // Conflict resolution strategy: Last-Write-Wins with optimistic locking (409 on mismatch)
  // ---------------------------------------------------------------------------
  app.patch<{ Params: { id: string }; Body: { cardIds?: string[]; updatedAt: string } }>(
    '/groups/:id',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) return reply.code(401).send({ error: 'Unauthorized' });

      const { id } = request.params;
      const { cardIds, updatedAt } = request.body as { cardIds?: string[]; updatedAt: string };

      if (!updatedAt) return reply.code(400).send({ error: 'updatedAt is required for optimistic locking' });

      const group = await prisma.group.findUnique({ where: { id }, include: { retro: true } });
      if (!group) return reply.code(404).send({ error: 'Group not found' });

      const retro = group.retro as { phase: string; teamId: string };

      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: retro.teamId, userId } },
      });
      if (!membership) return reply.code(403).send({ error: 'Forbidden' });

      if (retro.phase !== 'GROUP') {
        return reply.code(422).send({ error: 'Group operations are only available in GROUP phase' });
      }

      // Optimistic locking: compare updatedAt tokens
      const storedUpdatedAt = (group as unknown as { updatedAt: Date }).updatedAt;
      const clientTime = new Date(updatedAt);
      if (isNaN(clientTime.getTime()) || storedUpdatedAt.getTime() !== clientTime.getTime()) {
        return reply.code(409).send({ error: 'Conflict: updatedAt mismatch — please fetch the latest version and retry' });
      }

      // Assign cards to this group
      const updated = await prisma.group.update({
        where: { id },
        data: {
          ...(cardIds !== undefined
            ? {
                cards: {
                  set: cardIds.map((cid) => ({ id: cid })),
                },
              }
            : {}),
        },
        include: { cards: true },
      });

      const result = {
        id: updated.id,
        title: updated.title,
        retroId: updated.retroId,
        updatedAt: (updated as unknown as { updatedAt: Date }).updatedAt,
        createdAt: (updated as unknown as { createdAt: Date }).createdAt,
        cardIds: (updated.cards as Array<{ id: string }>).map((c) => c.id),
      };

      return reply.code(200).send(result);
    },
  );

  // ---------------------------------------------------------------------------
  // POST /retros/:id/votes — cast one vote on a group; VOTE phase only
  // Quota: max 5 votes per participant per retro (across all groups)
  // ---------------------------------------------------------------------------
  app.post<{ Params: { id: string }; Body: { groupId: string } }>(
    '/retros/:id/votes',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) return reply.code(401).send({ error: 'Unauthorized' });

      const { id } = request.params;
      const { groupId } = request.body as { groupId: string };

      if (!groupId) return reply.code(400).send({ error: 'groupId is required' });

      const retro = await prisma.retro.findUnique({ where: { id } });
      if (!retro) return reply.code(404).send({ error: 'Retro not found' });

      // Check team membership
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: retro.teamId, userId } },
      });
      if (!membership) return reply.code(403).send({ error: 'Forbidden' });

      // Only available in VOTE phase
      if (retro.phase !== 'VOTE') {
        return reply.code(422).send({ error: 'Voting is only available in VOTE phase' });
      }

      // Verify group belongs to this retro
      const group = await prisma.group.findUnique({ where: { id: groupId } });
      if (!group || group.retroId !== id) {
        return reply.code(404).send({ error: 'Group not found in this retro' });
      }

      // Count existing votes by this user in this retro (quota check)
      const existingCount = await prisma.voteRecord.count({
        where: { retroId: id, userId },
      });

      const VOTE_QUOTA = 5;
      if (existingCount >= VOTE_QUOTA) {
        return reply.code(422).send({
          error: `Vote quota exceeded: maximum ${VOTE_QUOTA} votes per participant per retro`,
          remaining: 0,
        });
      }

      const vote = await prisma.voteRecord.create({
        data: { retroId: id, groupId, userId },
      });

      const remaining = VOTE_QUOTA - (existingCount + 1);

      // Broadcast SSE event
      broadcast(id, { type: 'vote_cast', data: { voteId: vote.id, groupId, remaining } });

      return reply.code(201).send({ id: vote.id, groupId, retroId: id, remaining });
    },
  );

  // ---------------------------------------------------------------------------
  // DELETE /retros/:id/votes/:voteId — retract a vote belonging to the session user
  // ---------------------------------------------------------------------------
  app.delete<{ Params: { id: string; voteId: string } }>(
    '/retros/:id/votes/:voteId',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) return reply.code(401).send({ error: 'Unauthorized' });

      const { id, voteId } = request.params;

      const retro = await prisma.retro.findUnique({ where: { id } });
      if (!retro) return reply.code(404).send({ error: 'Retro not found' });

      // Check team membership
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: retro.teamId, userId } },
      });
      if (!membership) return reply.code(403).send({ error: 'Forbidden' });

      // Find the vote record — must belong to this user and retro
      const vote = await prisma.voteRecord.findUnique({ where: { id: voteId } });
      if (!vote || vote.retroId !== id) {
        return reply.code(404).send({ error: 'Vote not found' });
      }
      if (vote.userId !== userId) {
        return reply.code(403).send({ error: 'Forbidden: cannot retract another user\'s vote' });
      }

      await prisma.voteRecord.delete({ where: { id: voteId } });

      const remaining = await prisma.voteRecord.count({ where: { retroId: id, userId } });
      const VOTE_QUOTA = 5;

      // Broadcast SSE event
      broadcast(id, { type: 'vote_retracted', data: { voteId, groupId: vote.groupId, remaining: VOTE_QUOTA - remaining } });

      return reply.code(200).send({ id: voteId, groupId: vote.groupId, retroId: id, remaining: VOTE_QUOTA - remaining });
    },
  );

  // ---------------------------------------------------------------------------
  // POST /retros/:id/actions — create an action item; ACTIONS phase only
  // Body: { title, assigneeId?, dueDate? (ISO 8601) }
  // ---------------------------------------------------------------------------
  app.post<{ Params: { id: string }; Body: { title: string; assigneeId?: string; dueDate?: string } }>(
    '/retros/:id/actions',
    { onRequest: csrf },
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) return reply.code(401).send({ error: 'Unauthorized' });

      const { id } = request.params;
      const { title, assigneeId, dueDate } = request.body as {
        title: string;
        assigneeId?: string;
        dueDate?: string;
      };

      if (!title) return reply.code(400).send({ error: 'title is required' });

      const retro = await prisma.retro.findUnique({ where: { id } });
      if (!retro) return reply.code(404).send({ error: 'Retro not found' });

      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: retro.teamId, userId } },
      });
      if (!membership) return reply.code(403).send({ error: 'Forbidden' });

      if (retro.phase !== 'ACTIONS') {
        return reply.code(422).send({ error: 'Action items are only available in ACTIONS phase' });
      }

      let parsedDue: Date | null = null;
      if (dueDate) {
        parsedDue = new Date(dueDate);
        if (isNaN(parsedDue.getTime())) {
          return reply.code(400).send({ error: 'dueDate must be a valid ISO 8601 date' });
        }
      }

      const action = await prisma.action.create({
        data: {
          title,
          retroId: id,
          assigneeId: assigneeId ?? null,
          dueDate: parsedDue,
        },
      });

      // Broadcast SSE event
      broadcast(id, { type: 'action_created', data: { id: action.id, title: action.title } });

      return reply.code(201).send({
        id: action.id,
        title: action.title,
        assigneeId: action.assigneeId ?? null,
        dueDate: action.dueDate ? (action.dueDate as Date).toISOString() : null,
        done: action.done,
        retroId: action.retroId,
        createdAt: action.createdAt,
      });
    },
  );

  // ---------------------------------------------------------------------------
  // GET /retros/:id/actions — list actions for a retro.
  // Prepends open (non-done) actions from the team's immediately preceding retro,
  // flagged with { carriedOver: true }.
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>('/retros/:id/actions', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) return reply.code(401).send({ error: 'Unauthorized' });

    const { id } = request.params;
    const retro = await prisma.retro.findUnique({ where: { id } });
    if (!retro) return reply.code(404).send({ error: 'Retro not found' });

    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: retro.teamId, userId } },
    });
    if (!membership) return reply.code(403).send({ error: 'Forbidden' });

    // Find the immediately preceding retro for the same team
    const prevRetro = await prisma.retro.findFirst({
      where: {
        teamId: retro.teamId,
        id: { not: id },
        createdAt: { lt: retro.createdAt },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Gather carried-over open actions from the previous retro
    const carriedActions: Array<Record<string, unknown>> = [];
    if (prevRetro) {
      const prevActions = await prisma.action.findMany({
        where: { retroId: prevRetro.id, done: false },
        orderBy: { createdAt: 'asc' },
      });
      for (const a of prevActions) {
        carriedActions.push({
          id: a.id,
          title: a.title,
          assigneeId: a.assigneeId ?? null,
          dueDate: a.dueDate ? (a.dueDate as Date).toISOString() : null,
          done: a.done,
          retroId: a.retroId,
          createdAt: a.createdAt,
          carriedOver: true,
        });
      }
    }

    // Current retro's own actions
    const ownActions = await prisma.action.findMany({
      where: { retroId: id },
      orderBy: { createdAt: 'asc' },
    });

    const ownMapped = ownActions.map((a) => ({
      id: a.id,
      title: a.title,
      assigneeId: a.assigneeId ?? null,
      dueDate: a.dueDate ? (a.dueDate as Date).toISOString() : null,
      done: a.done,
      retroId: a.retroId,
      createdAt: a.createdAt,
      carriedOver: false,
    }));

    return reply.code(200).send([...carriedActions, ...ownMapped]);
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

      // Broadcast SSE phase_changed event
      broadcast(id, { type: 'phase_changed', data: { phase: next } });

      return reply.code(200).send(updated);
    },
  );

  // ---------------------------------------------------------------------------
  // GET /retros/:id/events — SSE endpoint for real-time updates
  // Requires authenticated session; returns 401 otherwise.
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>('/retros/:id/events', async (request, reply) => {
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

    // Set SSE headers
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    reply.raw.flushHeaders?.();

    // Send initial keep-alive comment
    reply.raw.write(': connected\n\n');

    const cleanup = registerClient(id, reply);

    // Keep-alive ping every 15s
    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(': ping\n\n');
      } catch {
        // ignore
      }
    }, 15000);

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      cleanup();
    });

    // Return a promise that never resolves — connection stays open until client disconnects
    return new Promise<void>((resolve) => {
      request.raw.on('close', resolve);
    });
  });

  // ---------------------------------------------------------------------------
  // GET /retros/:id/export/markdown — export retro as Markdown (DONE phase only)
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>('/retros/:id/export/markdown', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const { id } = request.params;
    const retro = await prisma.retro.findUnique({
      where: { id },
      include: {
        groups: {
          include: {
            votes: true,
            cards: true,
          },
        },
        actions: {
          include: { assignee: true },
        },
      },
    });

    if (!retro) {
      return reply.code(404).send({ error: 'Retro not found' });
    }

    // Only accessible in DONE phase
    if (retro.phase !== 'DONE') {
      return reply.code(422).send({ error: 'Export is only available after the retro reaches DONE phase' });
    }

    // Check team membership
    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: retro.teamId, userId } },
    });
    if (!membership) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    // Build markdown — groups sorted by vote count descending
    const sortedGroups = [...retro.groups].sort((a, b) => {
      const votesA = a.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
      const votesB = b.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
      return votesB - votesA;
    });

    const lines: string[] = [];
    lines.push(`# ${retro.title}`);
    lines.push('');
    lines.push(`**Template:** ${retro.template}`);
    lines.push('');
    lines.push('## Groups');
    lines.push('');

    for (const group of sortedGroups) {
      const totalVotes = group.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
      lines.push(`## ${group.title}`);
      lines.push('');
      lines.push(`**Votes:** ${totalVotes}`);
      lines.push('');
      for (const card of group.cards) {
        lines.push(`- ${card.content}`);
      }
      lines.push('');
    }

    if (retro.actions.length > 0) {
      lines.push('## Actions');
      lines.push('');
      for (const action of retro.actions) {
        const assignee = action.assignee ? action.assignee.email : 'Unassigned';
        const due = action.dueDate ? action.dueDate.toISOString().split('T')[0] : 'No due date';
        lines.push(`- **${action.title}** — ${assignee} (due: ${due})`);
      }
      lines.push('');
    }

    const markdown = lines.join('\n');

    reply.header('Content-Type', 'text/markdown; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="retro-${id}.md"`);
    return reply.code(200).send(markdown);
  });

  // ---------------------------------------------------------------------------
  // GET /retros/:id/export/pdf — export retro as PDF (DONE phase only)
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string } }>('/retros/:id/export/pdf', async (request, reply) => {
    const userId = getSessionUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const { id } = request.params;
    const retro = await prisma.retro.findUnique({
      where: { id },
      include: {
        groups: {
          include: {
            votes: true,
            cards: true,
          },
        },
        actions: {
          include: { assignee: true },
        },
      },
    });

    if (!retro) {
      return reply.code(404).send({ error: 'Retro not found' });
    }

    // Only accessible in DONE phase
    if (retro.phase !== 'DONE') {
      return reply.code(422).send({ error: 'Export is only available after the retro reaches DONE phase' });
    }

    // Check team membership
    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: retro.teamId, userId } },
    });
    if (!membership) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    // Build PDF using pdfkit
    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Title
      doc.fontSize(20).text(retro.title, { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Template: ${retro.template}`, { align: 'center' });
      doc.moveDown(2);

      // Groups sorted by vote count
      const sortedGroups = [...retro.groups].sort((a, b) => {
        const votesA = a.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
        const votesB = b.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
        return votesB - votesA;
      });

      doc.fontSize(16).text('Groups', { underline: true });
      doc.moveDown();

      for (const group of sortedGroups) {
        const totalVotes = group.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
        doc.fontSize(14).text(`${group.title} (${totalVotes} votes)`);
        doc.moveDown(0.5);
        for (const card of group.cards) {
          doc.fontSize(11).text(`  • ${card.content}`);
        }
        doc.moveDown();
      }

      if (retro.actions.length > 0) {
        doc.fontSize(16).text('Actions', { underline: true });
        doc.moveDown();
        for (const action of retro.actions) {
          const assignee = action.assignee ? action.assignee.email : 'Unassigned';
          const due = action.dueDate ? action.dueDate.toISOString().split('T')[0] : 'No due date';
          doc.fontSize(11).text(`• ${action.title} — ${assignee} (due: ${due})`);
        }
      }

      doc.end();
    });

    reply.header('Content-Type', 'application/pdf');
    reply.header('Content-Disposition', `attachment; filename="retro-${id}.pdf"`);
    reply.header('Content-Length', pdfBuffer.length.toString());
    return reply.code(200).send(pdfBuffer);
  });

  // ---------------------------------------------------------------------------
  // GET /retros/:id/export?format=markdown|pdf
  // Unified export endpoint (AC-1, AC-2 of US-12). Delegates to the same logic
  // as the path-based endpoints above. Accessible only to team members (AC-3).
  // ---------------------------------------------------------------------------
  app.get<{ Params: { id: string }; Querystring: { format?: string } }>(
    '/retros/:id/export',
    async (request, reply) => {
      const userId = getSessionUserId(request);
      if (!userId) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { id } = request.params;
      const format = (request.query as { format?: string }).format ?? '';

      if (format !== 'markdown' && format !== 'pdf') {
        return reply.code(400).send({ error: 'format must be "markdown" or "pdf"' });
      }

      const retro = await prisma.retro.findUnique({
        where: { id },
        include: {
          groups: {
            include: {
              votes: true,
              cards: true,
            },
          },
          actions: {
            include: { assignee: true },
          },
        },
      });

      if (!retro) {
        return reply.code(404).send({ error: 'Retro not found' });
      }

      if (retro.phase !== 'DONE') {
        return reply.code(422).send({ error: 'Export is only available after the retro reaches DONE phase' });
      }

      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: retro.teamId, userId } },
      });
      if (!membership) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      // Groups sorted by vote count descending
      const sortedGroups = [...retro.groups].sort((a, b) => {
        const votesA = a.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
        const votesB = b.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
        return votesB - votesA;
      });

      if (format === 'markdown') {
        const lines: string[] = [];
        lines.push(`# ${retro.title}`);
        lines.push('');
        lines.push(`**Template:** ${retro.template}`);
        lines.push('');
        lines.push('## Groups');
        lines.push('');

        for (const group of sortedGroups) {
          const totalVotes = group.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
          lines.push(`### ${group.title}`);
          lines.push('');
          lines.push(`**Votes:** ${totalVotes}`);
          lines.push('');
          for (const card of group.cards) {
            lines.push(`- ${card.content}`);
          }
          lines.push('');
        }

        if (retro.actions.length > 0) {
          lines.push('## Actions');
          lines.push('');
          for (const action of retro.actions) {
            const assignee = action.assignee ? action.assignee.email : 'Unassigned';
            const due = action.dueDate ? action.dueDate.toISOString().split('T')[0] : 'No due date';
            lines.push(`- **${action.title}** — ${assignee} (due: ${due})`);
          }
          lines.push('');
        }

        const markdown = lines.join('\n');
        reply.header('Content-Type', 'text/markdown; charset=utf-8');
        reply.header('Content-Disposition', `attachment; filename="retro-${id}.md"`);
        return reply.code(200).send(markdown);
      }

      // format === 'pdf'
      const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({ margin: 50 });
        const chunks: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        doc.fontSize(20).text(retro.title, { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Template: ${retro.template}`, { align: 'center' });
        doc.moveDown(2);

        doc.fontSize(16).text('Groups', { underline: true });
        doc.moveDown();

        for (const group of sortedGroups) {
          const totalVotes = group.votes.reduce((sum: number, v: { count: number }) => sum + v.count, 0);
          doc.fontSize(14).text(`${group.title} (${totalVotes} votes)`);
          doc.moveDown(0.5);
          for (const card of group.cards) {
            doc.fontSize(11).text(`  • ${card.content}`);
          }
          doc.moveDown();
        }

        if (retro.actions.length > 0) {
          doc.fontSize(16).text('Actions', { underline: true });
          doc.moveDown();
          for (const action of retro.actions) {
            const assignee = action.assignee ? action.assignee.email : 'Unassigned';
            const due = action.dueDate ? action.dueDate.toISOString().split('T')[0] : 'No due date';
            doc.fontSize(11).text(`• ${action.title} — ${assignee} (due: ${due})`);
          }
        }

        doc.end();
      });

      reply.header('Content-Type', 'application/pdf');
      reply.header('Content-Disposition', `attachment; filename="retro-${id}.pdf"`);
      reply.header('Content-Length', pdfBuffer.length.toString());
      return reply.code(200).send(pdfBuffer);
    },
  );
}
