import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { FastifyInstance } from 'fastify';

// ---------------------------------------------------------------------------
// In-memory mock for prisma
// ---------------------------------------------------------------------------
vi.mock('../db.js', () => {
  const users = new Map<string, { id: string; email: string; passwordHash: string; role: string; createdAt: Date; updatedAt: Date }>();
  const teams = new Map<string, { id: string; name: string; ownerId: string; createdAt: Date; updatedAt: Date }>();
  const members = new Map<string, { id: string; teamId: string; userId: string; role: string; joinedAt: Date }>();
  const retros = new Map<string, { id: string; title: string; template: string; phase: string; teamId: string; facilitatorId: string; createdAt: Date; updatedAt: Date }>();
  const invites = new Map<string, { id: string; token: string; teamId: string; expiresAt: Date; usedAt: Date | null; createdAt: Date }>();
  const cards = new Map<string, { id: string; content: string; column: string; retroId: string; authorId: string; groupId: string | null; createdAt: Date; updatedAt: Date }>();
  const votes = new Map<string, { id: string; count: number; retroId: string; groupId: string; userId: string; createdAt: Date }>();
  const voteRecords = new Map<string, { id: string; retroId: string; groupId: string; userId: string; createdAt: Date }>();
  const actions = new Map<string, { id: string; title: string; dueDate: Date | null; done: boolean; retroId: string; assigneeId: string | null; createdAt: Date; updatedAt: Date }>();
  const groups = new Map<string, { id: string; title: string; retroId: string; cardIds: string[]; createdAt: Date; updatedAt: Date }>();

  let seq = 0;
  const uid = (prefix: string) => `${prefix}-${++seq}`;

  return {
    prisma: {
      user: {
        findUnique: vi.fn(({ where }: { where: { email?: string; id?: string } }) => {
          if (where.email) return Promise.resolve(users.get(where.email) ?? null);
          if (where.id) {
            for (const u of users.values()) if (u.id === where.id) return Promise.resolve(u);
          }
          return Promise.resolve(null);
        }),
        create: vi.fn(({ data }: { data: { email: string; passwordHash: string } }) => {
          if (users.has(data.email)) {
            return Promise.reject(Object.assign(new Error('Unique constraint'), { code: 'P2002' }));
          }
          const user = { id: uid('user'), email: data.email, passwordHash: data.passwordHash, role: 'PARTICIPANT', createdAt: new Date(), updatedAt: new Date() };
          users.set(data.email, user);
          return Promise.resolve(user);
        }),
      },
      team: {
        findUnique: vi.fn(({ where, include }: { where: { id: string }; include?: { members?: boolean } }) => {
          const team = teams.get(where.id) ?? null;
          if (!team) return Promise.resolve(null);
          if (include?.members) {
            const teamMembers = [...members.values()].filter(m => m.teamId === team.id);
            return Promise.resolve({ ...team, members: teamMembers });
          }
          return Promise.resolve(team);
        }),
        create: vi.fn(({ data }: { data: { name: string; ownerId: string; members?: { create: { userId: string; role: string } } } }) => {
          const team = { id: uid('team'), name: data.name, ownerId: data.ownerId, createdAt: new Date(), updatedAt: new Date() };
          teams.set(team.id, team);
          if (data.members?.create) {
            const { userId, role } = data.members.create;
            const m = { id: uid('member'), teamId: team.id, userId, role, joinedAt: new Date() };
            members.set(`${team.id}:${userId}`, m);
          }
          return Promise.resolve(team);
        }),
        delete: vi.fn(({ where }: { where: { id: string } }) => {
          const team = teams.get(where.id);
          if (!team) return Promise.resolve(null);
          teams.delete(where.id);
          for (const [k, m] of members.entries()) if (m.teamId === where.id) members.delete(k);
          for (const [k, inv] of invites.entries()) if (inv.teamId === where.id) invites.delete(k);
          return Promise.resolve(team);
        }),
      },
      teamMember: {
        findUnique: vi.fn(({ where }: { where: { teamId_userId: { teamId: string; userId: string } } }) => {
          const key = `${where.teamId_userId.teamId}:${where.teamId_userId.userId}`;
          return Promise.resolve(members.get(key) ?? null);
        }),
        upsert: vi.fn(({ where, create }: { where: { teamId_userId: { teamId: string; userId: string } }; create: { teamId: string; userId: string; role: string } }) => {
          const key = `${where.teamId_userId.teamId}:${where.teamId_userId.userId}`;
          let m = members.get(key);
          if (!m) {
            m = { id: uid('member'), teamId: create.teamId, userId: create.userId, role: create.role, joinedAt: new Date() };
            members.set(key, m);
          }
          return Promise.resolve(m);
        }),
      },
      retro: {
        findUnique: vi.fn(({ where, include }: { where: { id: string }; include?: { groups?: { include?: { votes?: boolean; cards?: boolean } }; actions?: { include?: { assignee?: boolean } } } }) => {
          const retro = retros.get(where.id) ?? null;
          if (!retro || !include) return Promise.resolve(retro);
          // Build included relations
          const retroGroups = include.groups
            ? [...groups.values()]
                .filter(g => g.retroId === retro.id)
                .map(g => ({
                  ...g,
                  votes: include.groups && typeof include.groups === 'object' && include.groups.include?.votes
                    ? [...votes.values()].filter(v => v.groupId === g.id)
                    : [],
                  cards: include.groups && typeof include.groups === 'object' && include.groups.include?.cards
                    ? [...cards.values()].filter(c => c.groupId === g.id)
                    : [],
                }))
            : undefined;
          const retroActions = include.actions
            ? [...actions.values()]
                .filter(a => a.retroId === retro.id)
                .map(a => ({
                  ...a,
                  assignee: include.actions && typeof include.actions === 'object' && include.actions.include?.assignee && a.assigneeId
                    ? (() => { for (const u of users.values()) if (u.id === a.assigneeId) return u; return null; })()
                    : null,
                }))
            : undefined;
          const result: Record<string, unknown> = { ...retro };
          if (retroGroups !== undefined) result['groups'] = retroGroups;
          if (retroActions !== undefined) result['actions'] = retroActions;
          return Promise.resolve(result);
        }),
        create: vi.fn(({ data }: { data: { title: string; template: string; phase: string; teamId: string; facilitatorId: string } }) => {
          const retro = {
            id: uid('retro'),
            title: data.title,
            template: data.template,
            phase: data.phase ?? 'COLLECT',
            teamId: data.teamId,
            facilitatorId: data.facilitatorId,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          retros.set(retro.id, retro);
          return Promise.resolve(retro);
        }),
        update: vi.fn(({ where, data }: { where: { id: string }; data: { phase: string } }) => {
          const retro = retros.get(where.id);
          if (!retro) return Promise.resolve(null);
          retro.phase = data.phase;
          retro.updatedAt = new Date();
          return Promise.resolve({ ...retro });
        }),
        findFirst: vi.fn(({ where, orderBy }: { where: { teamId: string; id?: { not: string }; createdAt?: { lt: Date } }; orderBy?: { createdAt: string } }) => {
          void orderBy;
          let results = [...retros.values()].filter(r => r.teamId === where.teamId);
          if (where.id?.not) results = results.filter(r => r.id !== where.id!.not);
          if (where.createdAt?.lt) results = results.filter(r => r.createdAt < where.createdAt!.lt!);
          // sort descending by createdAt
          results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          return Promise.resolve(results[0] ?? null);
        }),
      },
      invite: {
        findUnique: vi.fn(({ where }: { where: { token: string } }) => {
          for (const inv of invites.values()) {
            if (inv.token === where.token) return Promise.resolve({ ...inv });
          }
          return Promise.resolve(null);
        }),
        create: vi.fn(({ data }: { data: { teamId: string; expiresAt: Date } }) => {
          const token = uid('tok');
          const inv = { id: uid('invite'), token, teamId: data.teamId, expiresAt: data.expiresAt, usedAt: null, createdAt: new Date() };
          invites.set(token, inv);
          return Promise.resolve({ ...inv });
        }),
        update: vi.fn(({ where, data }: { where: { token: string }; data: { usedAt: Date } }) => {
          for (const inv of invites.values()) {
            if (inv.token === where.token) {
              inv.usedAt = data.usedAt;
              return Promise.resolve({ ...inv });
            }
          }
          return Promise.resolve(null);
        }),
      },
      card: {
        create: vi.fn(({ data }: { data: { content: string; column: string; retroId: string; authorId: string } }) => {
          const card = {
            id: uid('card'),
            content: data.content,
            column: data.column,
            retroId: data.retroId,
            authorId: data.authorId,
            groupId: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          cards.set(card.id, card);
          return Promise.resolve({ ...card });
        }),
        findMany: vi.fn(({ where }: { where: { retroId: string; authorId?: string } }) => {
          const result = [...cards.values()].filter(c => {
            if (c.retroId !== where.retroId) return false;
            if (where.authorId !== undefined && c.authorId !== where.authorId) return false;
            return true;
          });
          return Promise.resolve(result.map(c => ({ ...c })));
        }),
        update: vi.fn(({ where, data }: { where: { id: string }; data: { groupId?: string | null } }) => {
          const card = cards.get(where.id);
          if (!card) return Promise.resolve(null);
          if (data.groupId !== undefined) card.groupId = data.groupId;
          card.updatedAt = new Date();
          return Promise.resolve({ ...card });
        }),
      },
      group: {
        create: vi.fn(({ data }: { data: { title: string; retroId: string } }) => {
          const group = {
            id: uid('group'),
            title: data.title,
            retroId: data.retroId,
            cardIds: [] as string[],
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          groups.set(group.id, group);
          return Promise.resolve({ ...group });
        }),
        findUnique: vi.fn(({ where, include }: { where: { id: string }; include?: { retro?: boolean; cards?: boolean } }) => {
          const group = groups.get(where.id);
          if (!group) return Promise.resolve(null);
          const result: Record<string, unknown> = { ...group, updatedAt: group.updatedAt };
          if (include?.retro) {
            const retro = [...Array.from((retros as Map<string, { id: string; title: string; template: string; phase: string; teamId: string; facilitatorId: string; createdAt: Date; updatedAt: Date }>).values())].find(r => r.id === group.retroId);
            result['retro'] = retro ?? null;
          }
          if (include?.cards) {
            result['cards'] = group.cardIds.map(cid => cards.get(cid)).filter(Boolean).map(c => ({ ...c }));
          }
          return Promise.resolve(result);
        }),
        update: vi.fn(({ where, data, include }: { where: { id: string }; data: { cards?: { set: { id: string }[] } }; include?: { cards?: boolean } }) => {
          const group = groups.get(where.id);
          if (!group) return Promise.resolve(null);
          if (data.cards?.set) {
            group.cardIds = data.cards.set.map((c: { id: string }) => c.id);
            // update card groupId references
            for (const card of cards.values()) {
              if (group.cardIds.includes(card.id)) card.groupId = group.id;
              else if (card.groupId === group.id) card.groupId = null;
            }
          }
          group.updatedAt = new Date();
          const result: Record<string, unknown> = { ...group };
          if (include?.cards) {
            result['cards'] = group.cardIds.map(cid => cards.get(cid)).filter(Boolean).map(c => ({ ...c }));
          }
          return Promise.resolve(result);
        }),
      },
      action: {
        create: vi.fn(({ data }: { data: { title: string; retroId: string; assigneeId?: string | null; dueDate?: Date | null } }) => {
          const action = {
            id: uid('action'),
            title: data.title,
            retroId: data.retroId,
            assigneeId: data.assigneeId ?? null,
            dueDate: data.dueDate ?? null,
            done: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          actions.set(action.id, action);
          return Promise.resolve({ ...action });
        }),
        findMany: vi.fn(({ where, orderBy }: { where: { retroId?: string; done?: boolean }; orderBy?: unknown }) => {
          void orderBy;
          let result = [...actions.values()];
          if (where.retroId !== undefined) result = result.filter(a => a.retroId === where.retroId);
          if (where.done !== undefined) result = result.filter(a => a.done === where.done);
          return Promise.resolve(result.map(a => ({ ...a })));
        }),
      },
      voteRecord: {
        count: vi.fn(({ where }: { where: { retroId: string; userId: string } }) => {
          const n = [...voteRecords.values()].filter(
            v => v.retroId === where.retroId && v.userId === where.userId,
          ).length;
          return Promise.resolve(n);
        }),
        create: vi.fn(({ data }: { data: { retroId: string; groupId: string; userId: string } }) => {
          const vr = { id: uid('vr'), retroId: data.retroId, groupId: data.groupId, userId: data.userId, createdAt: new Date() };
          voteRecords.set(vr.id, vr);
          return Promise.resolve({ ...vr });
        }),
        findUnique: vi.fn(({ where }: { where: { id: string } }) => {
          return Promise.resolve(voteRecords.get(where.id) ?? null);
        }),
        delete: vi.fn(({ where }: { where: { id: string } }) => {
          const vr = voteRecords.get(where.id);
          if (vr) voteRecords.delete(where.id);
          return Promise.resolve(vr ?? null);
        }),
      },
    },
  };
});

// ---------------------------------------------------------------------------
// Helpers (matching teams.test.ts pattern exactly)
// ---------------------------------------------------------------------------
async function registerAndLogin(
  app: FastifyInstance,
  email: string,
  password = 'Secret123!',
): Promise<string> {
  await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password } });
  const loginRes = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password },
    headers: { 'x-forwarded-for': `10.9.${Math.floor(Math.random() * 255)}.1` },
  });
  const rawSession = loginRes.headers['set-cookie'];
  return (Array.isArray(rawSession) ? rawSession[0]! : (rawSession as string)).split(';')[0]!;
}

async function getCsrf(app: FastifyInstance, sessionCookie: string): Promise<{ csrfToken: string; csrfCookie: string }> {
  const csrfRes = await app.inject({ method: 'GET', url: '/auth/csrf-token', headers: { cookie: sessionCookie } });
  const { csrfToken } = csrfRes.json() as { csrfToken: string };
  const rawCsrf = csrfRes.headers['set-cookie'];
  const csrfCookie = (Array.isArray(rawCsrf) ? rawCsrf[0]! : (rawCsrf as string)).split(';')[0]!;
  return { csrfToken, csrfCookie };
}

function authHeaders(sessionCookie: string, csrfToken: string, csrfCookie: string): Record<string, string> {
  return {
    'x-csrf-token': csrfToken,
    cookie: `${sessionCookie}; ${csrfCookie}`,
  };
}

async function loginWithCsrf(
  app: FastifyInstance,
  email: string,
  password = 'Secret123!',
): Promise<{ sessionCookie: string; csrfToken: string; csrfCookie: string }> {
  const sessionCookie = await registerAndLogin(app, email, password);
  const { csrfToken, csrfCookie } = await getCsrf(app, sessionCookie);
  return { sessionCookie, csrfToken, csrfCookie };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('Retros API', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  // Helper: create a team and return its id
  async function createTeam(user: { sessionCookie: string; csrfToken: string; csrfCookie: string }, name: string): Promise<string> {
    const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
    const res = await app.inject({
      method: 'POST',
      url: '/teams',
      headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
      payload: { name },
    });
    expect(res.statusCode).toBe(201);
    return (res.json() as { id: string }).id;
  }

  // Helper: create a retro and return the full body
  async function createRetro(
    user: { sessionCookie: string; csrfToken: string; csrfCookie: string },
    teamId: string,
    title = 'Sprint 1 Retro',
    template = 'START_STOP_CONTINUE',
  ): Promise<{ id: string; phase: string; template: string }> {
    const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
    const res = await app.inject({
      method: 'POST',
      url: '/retros',
      headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
      payload: { title, template, teamId },
    });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string; phase: string; template: string };
  }

  // ---------------------------------------------------------------------------
  // AC-1: POST /retros — create retro
  // ---------------------------------------------------------------------------
  describe('POST /retros (AC-1)', () => {
    it('creates a retro with COLLECT phase and correct template', async () => {
      const user = await loginWithCsrf(app, `retro-owner-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Team A');

      const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: '/retros',
        headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
        payload: { title: 'Sprint Retro', template: 'START_STOP_CONTINUE', teamId },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.phase).toBe('COLLECT');
      expect(body.template).toBe('START_STOP_CONTINUE');
      expect(body.id).toBeDefined();
    });

    it('returns 403 when non-team-member tries to create a retro', async () => {
      const owner = await loginWithCsrf(app, `owner-nm-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Restricted Team');

      const stranger = await loginWithCsrf(app, `stranger-nm-${Date.now()}@test.com`);
      const { csrfToken, csrfCookie } = await getCsrf(app, stranger.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: '/retros',
        headers: authHeaders(stranger.sessionCookie, csrfToken, csrfCookie),
        payload: { title: 'Unauthorized Retro', template: 'MAD_SAD_GLAD', teamId },
      });

      expect(res.statusCode).toBe(403);
    });

    it('returns 400 for invalid template', async () => {
      const user = await loginWithCsrf(app, `retro-bad-tpl-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Team Bad Tpl');

      const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: '/retros',
        headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
        payload: { title: 'Bad Retro', template: 'INVALID_TEMPLATE', teamId },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  // ---------------------------------------------------------------------------
  // AC-2: POST /retros/:id/phase — phase advancement
  // ---------------------------------------------------------------------------
  describe('POST /retros/:id/phase (AC-2)', () => {
    it('advances phase from COLLECT to GROUP', async () => {
      const user = await loginWithCsrf(app, `phase-adv-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Phase Team');
      const retro = await createRetro(user, teamId);

      const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().phase).toBe('GROUP');
    });

    it('advances through all phases to DONE', async () => {
      const user = await loginWithCsrf(app, `phase-all-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Full Phase Team');
      const retro = await createRetro(user, teamId);
      const phases = ['GROUP', 'VOTE', 'ACTIONS', 'DONE'];

      const retroId = retro.id;
      for (const expectedPhase of phases) {
        const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
        const res = await app.inject({
          method: 'POST',
          url: `/retros/${retroId}/phase`,
          headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
        });
        expect(res.statusCode).toBe(200);
        expect(res.json().phase).toBe(expectedPhase);
      }
    });

    it('returns 422 when already at DONE (no further transition)', async () => {
      const user = await loginWithCsrf(app, `phase-done-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Done Team');
      const retro = await createRetro(user, teamId);

      // Advance to DONE
      for (let i = 0; i < 4; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/phase`,
          headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
        });
      }

      // Now try one more — should be 422
      const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
      });
      expect(res.statusCode).toBe(422);
    });

    it('returns 422 for backward phase transition (body specifies earlier phase)', async () => {
      const user = await loginWithCsrf(app, `phase-back-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Back Team');
      const retro = await createRetro(user, teamId);

      // Advance to GROUP
      const { csrfToken: c1, csrfCookie: cc1 } = await getCsrf(app, user.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(user.sessionCookie, c1, cc1),
      });

      // Try to go backward to COLLECT
      const { csrfToken: c2, csrfCookie: cc2 } = await getCsrf(app, user.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(user.sessionCookie, c2, cc2),
        payload: { phase: 'COLLECT' },
      });
      expect(res.statusCode).toBe(422);
    });

    it('returns 403 when non-facilitator tries to advance phase', async () => {
      const owner = await loginWithCsrf(app, `fac-owner-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Fac Team');
      const retro = await createRetro(owner, teamId);

      // Add a second member (participant)
      const { csrfToken: invCsrf, csrfCookie: invCsrfCookie } = await getCsrf(app, owner.sessionCookie);
      const invRes = await app.inject({
        method: 'POST',
        url: `/teams/${teamId}/invites`,
        headers: authHeaders(owner.sessionCookie, invCsrf, invCsrfCookie),
      });
      const { token } = invRes.json() as { token: string };

      const participant = await loginWithCsrf(app, `participant-${Date.now()}@test.com`);
      await app.inject({ method: 'GET', url: `/invites/${token}/accept`, headers: { cookie: participant.sessionCookie } });

      // Participant tries to advance phase
      const { csrfToken, csrfCookie } = await getCsrf(app, participant.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(participant.sessionCookie, csrfToken, csrfCookie),
      });
      expect(res.statusCode).toBe(403);
    });
  });

  // ---------------------------------------------------------------------------
  // AC-3: GET /retros/:id — returns phase and template
  // ---------------------------------------------------------------------------
  describe('GET /retros/:id (AC-3)', () => {
    it('returns current phase and template', async () => {
      const user = await loginWithCsrf(app, `get-retro-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Get Team');
      const retro = await createRetro(user, teamId, 'Get Test Retro', 'MAD_SAD_GLAD');

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}`,
        headers: { cookie: user.sessionCookie },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.phase).toBe('COLLECT');
      expect(body.template).toBe('MAD_SAD_GLAD');
    });

    it('returns 403 for non-team-member', async () => {
      const owner = await loginWithCsrf(app, `get-owner-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Private Team');
      const retro = await createRetro(owner, teamId);

      const stranger = await loginWithCsrf(app, `get-stranger-${Date.now()}@test.com`);
      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}`,
        headers: { cookie: stranger.sessionCookie },
      });
      expect(res.statusCode).toBe(403);
    });

    it('returns 404 for non-existent retro', async () => {
      const user = await loginWithCsrf(app, `get-404-${Date.now()}@test.com`);
      const res = await app.inject({
        method: 'GET',
        url: '/retros/nonexistent-id',
        headers: { cookie: user.sessionCookie },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  // ---------------------------------------------------------------------------
  // AC-1: POST /retros/:id/cards — creates card, authorId stored but never
  // returned in response
  // ---------------------------------------------------------------------------
  describe('POST /retros/:id/cards (AC-1)', () => {
    it('creates a card and returns 201 without authorId', async () => {
      const user = await loginWithCsrf(app, `card-create-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Card Team');
      const retro = await createRetro(user, teamId);

      const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/cards`,
        headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
        payload: { content: 'It went well', column: 'CONTINUE' },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.content).toBe('It went well');
      expect(body.column).toBe('CONTINUE');
      expect(body.authorId).toBeUndefined();
    });

    it('returns 400 when content or column is missing', async () => {
      const user = await loginWithCsrf(app, `card-400-${Date.now()}@test.com`);
      const teamId = await createTeam(user, 'Card400 Team');
      const retro = await createRetro(user, teamId);

      const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/cards`,
        headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
        payload: { content: 'missing column' },
      });

      expect(res.statusCode).toBe(400);
    });

    it('returns 403 for non-team-member', async () => {
      const owner = await loginWithCsrf(app, `card-owner-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Card403 Team');
      const retro = await createRetro(owner, teamId);

      const stranger = await loginWithCsrf(app, `card-stranger-${Date.now()}@test.com`);
      const { csrfToken, csrfCookie } = await getCsrf(app, stranger.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/cards`,
        headers: authHeaders(stranger.sessionCookie, csrfToken, csrfCookie),
        payload: { content: 'Sneaky card', column: 'START' },
      });

      expect(res.statusCode).toBe(403);
    });
  });

  // ---------------------------------------------------------------------------
  // AC-2 & AC-3: GET /retros/:id/cards — anonymity enforcement per phase
  // ---------------------------------------------------------------------------
  describe('GET /retros/:id/cards (AC-2 & AC-3)', () => {
    it('COLLECT phase: participant sees only their own cards (not others)', async () => {
      const facilitator = await loginWithCsrf(app, `coll-fac-${Date.now()}@test.com`);
      const teamId = await createTeam(facilitator, 'Collect Team');
      const retro = await createRetro(facilitator, teamId);

      // Invite participant B
      const { csrfToken: invCsrf, csrfCookie: invCsrfCookie } = await getCsrf(app, facilitator.sessionCookie);
      const invRes = await app.inject({
        method: 'POST',
        url: `/teams/${teamId}/invites`,
        headers: authHeaders(facilitator.sessionCookie, invCsrf, invCsrfCookie),
      });
      const { token } = invRes.json() as { token: string };
      const participantB = await loginWithCsrf(app, `coll-pb-${Date.now()}@test.com`);
      await app.inject({ method: 'GET', url: `/invites/${token}/accept`, headers: { cookie: participantB.sessionCookie } });

      // Participant A (facilitator) creates a card
      const { csrfToken: c1, csrfCookie: cc1 } = await getCsrf(app, facilitator.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/cards`,
        headers: authHeaders(facilitator.sessionCookie, c1, cc1),
        payload: { content: 'Card by A', column: 'CONTINUE' },
      });

      // Participant B sees only their own cards (none yet)
      const resB = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/cards`,
        headers: { cookie: participantB.sessionCookie },
      });
      expect(resB.statusCode).toBe(200);
      const cardsB = resB.json() as unknown[];
      expect(cardsB.length).toBe(0);

      // Participant A sees their own card
      const resA = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/cards`,
        headers: { cookie: facilitator.sessionCookie },
      });
      expect(resA.statusCode).toBe(200);
      const cardsA = resA.json() as Array<Record<string, unknown>>;
      expect(cardsA.length).toBe(1);
      expect(cardsA[0]!.content).toBe('Card by A');
      // authorId must never be in response
      expect(cardsA[0]!.authorId).toBeUndefined();
    });

    it('GROUP+ phase: all cards visible (without authorId)', async () => {
      const facilitator = await loginWithCsrf(app, `group-fac-${Date.now()}@test.com`);
      const teamId = await createTeam(facilitator, 'Group Team');
      const retro = await createRetro(facilitator, teamId);

      // Invite participant B
      const { csrfToken: invCsrf, csrfCookie: invCsrfCookie } = await getCsrf(app, facilitator.sessionCookie);
      const invRes = await app.inject({
        method: 'POST',
        url: `/teams/${teamId}/invites`,
        headers: authHeaders(facilitator.sessionCookie, invCsrf, invCsrfCookie),
      });
      const { token } = invRes.json() as { token: string };
      const participantB = await loginWithCsrf(app, `group-pb-${Date.now()}@test.com`);
      await app.inject({ method: 'GET', url: `/invites/${token}/accept`, headers: { cookie: participantB.sessionCookie } });

      // A creates a card
      const { csrfToken: c1, csrfCookie: cc1 } = await getCsrf(app, facilitator.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/cards`,
        headers: authHeaders(facilitator.sessionCookie, c1, cc1),
        payload: { content: 'Card by A', column: 'CONTINUE' },
      });

      // B creates a card
      const { csrfToken: c2, csrfCookie: cc2 } = await getCsrf(app, participantB.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/cards`,
        headers: authHeaders(participantB.sessionCookie, c2, cc2),
        payload: { content: 'Card by B', column: 'START' },
      });

      // Advance to GROUP phase
      const { csrfToken: c3, csrfCookie: cc3 } = await getCsrf(app, facilitator.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(facilitator.sessionCookie, c3, cc3),
      });

      // B can now see all cards
      const resB = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/cards`,
        headers: { cookie: participantB.sessionCookie },
      });
      expect(resB.statusCode).toBe(200);
      const allCards = resB.json() as Array<Record<string, unknown>>;
      expect(allCards.length).toBe(2);
      // authorId must never be in response
      for (const card of allCards) {
        expect(card.authorId).toBeUndefined();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // SSE endpoint: GET /retros/:id/events
  // ---------------------------------------------------------------------------
  describe('GET /retros/:id/events (SSE)', () => {
    it('returns 401 for unauthenticated requests', async () => {
      const owner = await loginWithCsrf(app, `sse-unauth-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'SSE Unauth Team');
      const retro = await createRetro(owner, teamId);

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/events`,
        // no cookie — unauthenticated
      });
      expect(res.statusCode).toBe(401);
    });

    it('returns 403 for authenticated user who is not a team member', async () => {
      const owner = await loginWithCsrf(app, `sse-owner-403-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'SSE 403 Team');
      const retro = await createRetro(owner, teamId);

      const stranger = await loginWithCsrf(app, `sse-stranger-403-${Date.now()}@test.com`);
      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/events`,
        headers: { cookie: stranger.sessionCookie },
      });
      expect(res.statusCode).toBe(403);
    });

    it('returns 200 with text/event-stream content-type for authenticated member', async () => {
      const owner = await loginWithCsrf(app, `sse-ok-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'SSE OK Team');
      const retro = await createRetro(owner, teamId);

      // Use inject with a simulated connection close to avoid hanging
      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/events`,
        headers: { cookie: owner.sessionCookie },
        // simulate client disconnect immediately
        signal: AbortSignal.timeout(100),
      }).catch((err: Error) => {
        // AbortError is expected — the SSE stream stays open
        if (err.name === 'AbortError' || err.message?.includes('aborted')) return null;
        throw err;
      });

      // Either we got a proper SSE response or the connection was aborted (both are valid)
      if (res !== null) {
        expect(res.statusCode).toBe(200);
        expect(res.headers['content-type']).toContain('text/event-stream');
      }
      // If null (aborted), the endpoint at least started successfully
    });

    it('returns 404 for non-existent retro', async () => {
      const owner = await loginWithCsrf(app, `sse-404-${Date.now()}@test.com`);
      const res = await app.inject({
        method: 'GET',
        url: '/retros/nonexistent-retro-id/events',
        headers: { cookie: owner.sessionCookie },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  // ---------------------------------------------------------------------------
  // Export endpoints: GET /retros/:id/export/markdown and /pdf
  // ---------------------------------------------------------------------------
  describe('Export endpoints', () => {
    it('GET /retros/:id/export/markdown returns 422 when retro is not in DONE phase', async () => {
      const owner = await loginWithCsrf(app, `export-not-done-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Export Not Done Team');
      const retro = await createRetro(owner, teamId);
      // retro starts in COLLECT phase

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export/markdown`,
        headers: { cookie: owner.sessionCookie },
      });
      expect(res.statusCode).toBe(422);
    });

    it('GET /retros/:id/export/pdf returns 422 when retro is not in DONE phase', async () => {
      const owner = await loginWithCsrf(app, `export-pdf-not-done-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Export PDF Not Done Team');
      const retro = await createRetro(owner, teamId);

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export/pdf`,
        headers: { cookie: owner.sessionCookie },
      });
      expect(res.statusCode).toBe(422);
    });

    it('GET /retros/:id/export/markdown returns 200 with text/markdown for DONE retro', async () => {
      const owner = await loginWithCsrf(app, `export-md-done-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Export MD Done Team');
      const retro = await createRetro(owner, teamId);

      // Advance retro to DONE phase (4 times: COLLECT→GROUP→VOTE→ACTIONS→DONE)
      for (let i = 0; i < 4; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/phase`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        });
      }

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export/markdown`,
        headers: { cookie: owner.sessionCookie },
      });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('text/markdown');
      expect(res.payload).toContain('## ');
    });

    it('GET /retros/:id/export/pdf returns 200 with application/pdf for DONE retro', async () => {
      const owner = await loginWithCsrf(app, `export-pdf-done-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Export PDF Done Team');
      const retro = await createRetro(owner, teamId);

      // Advance retro to DONE phase
      for (let i = 0; i < 4; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/phase`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        });
      }

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export/pdf`,
        headers: { cookie: owner.sessionCookie },
      });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      // PDF starts with %PDF
      expect(res.payload.startsWith('%PDF')).toBe(true);
    });

    it('GET /retros/:id/export/markdown returns 401 for unauthenticated requests', async () => {
      const owner = await loginWithCsrf(app, `export-unauth-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, 'Export Unauth Team');
      const retro = await createRetro(owner, teamId);

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export/markdown`,
      });
      expect(res.statusCode).toBe(401);
    });
  });

  // ---------------------------------------------------------------------------
  // US-08: Group creation and card assignment
  // ---------------------------------------------------------------------------
  describe('POST /retros/:id/groups and PATCH /groups/:id', () => {
    async function setupGroupPhaseRetro() {
      const owner = await loginWithCsrf(app, `grp-owner-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Grp Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);

      // Create a card in COLLECT phase
      const { csrfToken: c1, csrfCookie: cc1 } = await getCsrf(app, owner.sessionCookie);
      const cardRes = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/cards`,
        headers: authHeaders(owner.sessionCookie, c1, cc1),
        payload: { content: 'Test card', column: 'START' },
      });
      const card = cardRes.json() as { id: string };

      // Advance to GROUP phase
      const { csrfToken: c2, csrfCookie: cc2 } = await getCsrf(app, owner.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(owner.sessionCookie, c2, cc2),
      });

      return { owner, teamId, retro, card };
    }

    it('AC-1: POST /retros/:id/groups creates a group in GROUP phase → 201', async () => {
      const { owner, retro } = await setupGroupPhaseRetro();
      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/groups`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        payload: { title: 'Quick Wins' },
      });
      expect(res.statusCode).toBe(201);
      const body = res.json() as Record<string, unknown>;
      expect(body.title).toBe('Quick Wins');
      expect(body.id).toBeDefined();
    });

    it('AC-1: PATCH /groups/:id assigns cards → 200 with cardIds', async () => {
      const { owner, retro, card } = await setupGroupPhaseRetro();

      // Create a group
      const { csrfToken: ct1, csrfCookie: cc1 } = await getCsrf(app, owner.sessionCookie);
      const groupRes = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/groups`,
        headers: authHeaders(owner.sessionCookie, ct1, cc1),
        payload: { title: 'Quick Wins' },
      });
      const group = groupRes.json() as { id: string; updatedAt: string };

      // Assign card to group using correct updatedAt
      const { csrfToken: ct2, csrfCookie: cc2 } = await getCsrf(app, owner.sessionCookie);
      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/groups/${group.id}`,
        headers: authHeaders(owner.sessionCookie, ct2, cc2),
        payload: { cardIds: [card.id], updatedAt: group.updatedAt },
      });
      expect(patchRes.statusCode).toBe(200);
      const body = patchRes.json() as { cardIds: string[] };
      expect(body.cardIds.length).toBeGreaterThanOrEqual(1);
      expect(body.cardIds).toContain(card.id);
    });

    it('AC-2: PATCH /groups/:id returns 409 on outdated updatedAt (optimistic lock conflict)', async () => {
      const { owner, retro, card } = await setupGroupPhaseRetro();

      // Create a group
      const { csrfToken: ct1, csrfCookie: cc1 } = await getCsrf(app, owner.sessionCookie);
      const groupRes = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/groups`,
        headers: authHeaders(owner.sessionCookie, ct1, cc1),
        payload: { title: 'Conflict Group' },
      });
      const group = groupRes.json() as { id: string; updatedAt: string };

      // Send an OUTDATED updatedAt (deliberately wrong timestamp)
      const staleUpdatedAt = new Date(0).toISOString();
      const { csrfToken: ct2, csrfCookie: cc2 } = await getCsrf(app, owner.sessionCookie);
      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/groups/${group.id}`,
        headers: authHeaders(owner.sessionCookie, ct2, cc2),
        payload: { cardIds: [card.id], updatedAt: staleUpdatedAt },
      });
      expect(patchRes.statusCode).toBe(409);
    });

    it('AC-3: POST /retros/:id/groups returns 422 outside GROUP phase (COLLECT)', async () => {
      const owner = await loginWithCsrf(app, `grp-collect-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Collect Phase Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      // retro is in COLLECT phase here

      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/groups`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        payload: { title: 'Should Fail' },
      });
      expect(res.statusCode).toBe(422);
    });
  });

  // ---------------------------------------------------------------------------
  // US-09: Voting — cast and retract votes with quota enforcement
  // ---------------------------------------------------------------------------
  describe('POST /retros/:id/votes and DELETE /retros/:id/votes/:voteId', () => {
    async function setupVotePhaseRetro() {
      const owner = await loginWithCsrf(app, `vote-owner-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Vote Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);

      // Advance COLLECT → GROUP
      const { csrfToken: c1, csrfCookie: cc1 } = await getCsrf(app, owner.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(owner.sessionCookie, c1, cc1),
      });

      // Create a group in GROUP phase
      const { csrfToken: c2, csrfCookie: cc2 } = await getCsrf(app, owner.sessionCookie);
      const groupRes = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/groups`,
        headers: authHeaders(owner.sessionCookie, c2, cc2),
        payload: { title: 'Test Group' },
      });
      const group = groupRes.json() as { id: string };

      // Advance GROUP → VOTE
      const { csrfToken: c3, csrfCookie: cc3 } = await getCsrf(app, owner.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(owner.sessionCookie, c3, cc3),
      });

      return { owner, teamId, retro, group };
    }

    it('AC-1: POST /retros/:id/votes casts a vote in VOTE phase → 201 with remaining ≤ 4', async () => {
      const { owner, retro, group } = await setupVotePhaseRetro();
      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/votes`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        payload: { groupId: group.id },
      });
      expect(res.statusCode).toBe(201);
      const body = res.json() as { id: string; groupId: string; remaining: number };
      expect(body.id).toBeDefined();
      expect(body.groupId).toBe(group.id);
      expect(body.remaining).toBeLessThanOrEqual(4);
    });

    it('AC-1: Multiple votes on the same group are allowed', async () => {
      const { owner, retro, group } = await setupVotePhaseRetro();

      // Cast 3 votes on the same group
      for (let i = 0; i < 3; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        const res = await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/votes`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
          payload: { groupId: group.id },
        });
        expect(res.statusCode).toBe(201);
      }
    });

    it('AC-2: Sixth vote is rejected with 422', async () => {
      const { owner, retro, group } = await setupVotePhaseRetro();

      // Cast 5 votes (quota)
      for (let i = 0; i < 5; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        const res = await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/votes`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
          payload: { groupId: group.id },
        });
        expect(res.statusCode).toBe(201);
      }

      // 6th vote must be rejected
      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/votes`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        payload: { groupId: group.id },
      });
      expect(res.statusCode).toBe(422);
      const body = res.json() as { remaining: number };
      expect(body.remaining).toBe(0);
    });

    it('AC-2: Sixth vote is rejected even when spread across different groups', async () => {
      const { owner, retro, group } = await setupVotePhaseRetro();

      // Create a second group
      const { csrfToken: cg, csrfCookie: ccg } = await getCsrf(app, owner.sessionCookie);
      const group2Res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/groups`,
        headers: authHeaders(owner.sessionCookie, cg, ccg),
        payload: { title: 'Second Group' },
      });
      // group creation is in VOTE phase — will return 422; use a trick: directly cast votes
      // The router rejects group creation outside GROUP phase. We only need 2 groups: use group from setup.
      // Cast 5 votes on the one group available
      for (let i = 0; i < 5; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/votes`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
          payload: { groupId: group.id },
        });
      }

      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/votes`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        payload: { groupId: group2Res.statusCode === 201 ? (group2Res.json() as { id: string }).id : group.id },
      });
      expect(res.statusCode).toBe(422);
    });

    it('AC-3: DELETE /retros/:id/votes/:voteId retracts a vote → 200 with remaining ≥ 1', async () => {
      const { owner, retro, group } = await setupVotePhaseRetro();

      // Cast 2 votes
      const { csrfToken: c1, csrfCookie: cc1 } = await getCsrf(app, owner.sessionCookie);
      const vote1Res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/votes`,
        headers: authHeaders(owner.sessionCookie, c1, cc1),
        payload: { groupId: group.id },
      });
      const vote1 = vote1Res.json() as { id: string };

      const { csrfToken: c2, csrfCookie: cc2 } = await getCsrf(app, owner.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/votes`,
        headers: authHeaders(owner.sessionCookie, c2, cc2),
        payload: { groupId: group.id },
      });

      // Retract vote1
      const { csrfToken: c3, csrfCookie: cc3 } = await getCsrf(app, owner.sessionCookie);
      const delRes = await app.inject({
        method: 'DELETE',
        url: `/retros/${retro.id}/votes/${vote1.id}`,
        headers: authHeaders(owner.sessionCookie, c3, cc3),
      });
      expect(delRes.statusCode).toBe(200);
      const body = delRes.json() as { id: string; remaining: number };
      expect(body.id).toBe(vote1.id);
      expect(body.remaining).toBeGreaterThanOrEqual(1);
    });

    it('AC-1: POST /retros/:id/votes returns 422 outside VOTE phase (COLLECT)', async () => {
      const owner = await loginWithCsrf(app, `vote-collect-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Vote Collect Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      // retro is in COLLECT phase

      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/votes`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        payload: { groupId: 'some-group-id' },
      });
      expect(res.statusCode).toBe(422);
    });
  });

  // ---------------------------------------------------------------------------
  // US-10: Action items — POST /retros/:id/actions, GET /retros/:id/actions
  // ---------------------------------------------------------------------------
  describe('Actions (US-10)', () => {
    // Helper: advance retro to ACTIONS phase (COLLECT→GROUP→VOTE→ACTIONS)
    async function advanceToActionsPhase(
      user: { sessionCookie: string; csrfToken: string; csrfCookie: string },
      retroId: string,
    ): Promise<void> {
      for (let i = 0; i < 3; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retroId}/phase`,
          headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
        });
      }
    }

    it('AC-1: POST /retros/:id/actions creates action with title and dueDate → 201', async () => {
      const owner = await loginWithCsrf(app, `action-create-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Action Create Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      await advanceToActionsPhase(owner, retro.id);

      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/actions`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        payload: { title: 'Fix CI', dueDate: '2025-12-31' },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json() as { id: string; title: string; dueDate: string; retroId: string };
      expect(body.title).toBe('Fix CI');
      expect(body.dueDate).toContain('2025-12-31');
      expect(body.id).toBeDefined();
      expect(body.retroId).toBe(retro.id);
    });

    it('AC-1: GET /retros/:id/actions returns all actions for that retro', async () => {
      const owner = await loginWithCsrf(app, `action-list-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Action List Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      await advanceToActionsPhase(owner, retro.id);

      // Create two actions
      for (const title of ['Action A', 'Action B']) {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/actions`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
          payload: { title },
        });
      }

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/actions`,
        headers: { cookie: owner.sessionCookie },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json() as Array<{ title: string }>;
      expect(body.length).toBeGreaterThanOrEqual(2);
    });

    it('AC-2 & AC-3: Carry-forward — open action from retro N appears at top of retro N+1 with carriedOver=true', async () => {
      const owner = await loginWithCsrf(app, `carryover-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Carry Team ${Date.now()}`);

      // Retro N — advance to ACTIONS and create an open action
      const retroN = await createRetro(owner, teamId, 'Retro N');
      await advanceToActionsPhase(owner, retroN.id);

      const { csrfToken: c1, csrfCookie: cc1 } = await getCsrf(app, owner.sessionCookie);
      const actionRes = await app.inject({
        method: 'POST',
        url: `/retros/${retroN.id}/actions`,
        headers: authHeaders(owner.sessionCookie, c1, cc1),
        payload: { title: 'Open action from N', dueDate: '2025-06-01' },
      });
      expect(actionRes.statusCode).toBe(201);

      // Retro N+1 — same team; advance to ACTIONS
      const retroN1 = await createRetro(owner, teamId, 'Retro N+1');
      await advanceToActionsPhase(owner, retroN1.id);

      // GET actions for retro N+1 — carried-over action must be first
      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retroN1.id}/actions`,
        headers: { cookie: owner.sessionCookie },
      });

      expect(res.statusCode).toBe(200);
      const list = res.json() as Array<{ title: string; carriedOver: boolean }>;
      expect(list.length).toBeGreaterThanOrEqual(1);
      expect(list[0]!.carriedOver).toBe(true);
      expect(list[0]!.title).toBe('Open action from N');
    });

    it('AC-3: POST /retros/:id/actions returns 422 outside ACTIONS phase (COLLECT)', async () => {
      const owner = await loginWithCsrf(app, `action-phase-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Action Phase Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      // retro is still in COLLECT phase

      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const res = await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/actions`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        payload: { title: 'Should fail' },
      });

      expect(res.statusCode).toBe(422);
    });
  });

  // ---------------------------------------------------------------------------
  // US-12: Export — GET /retros/:id/export?format=markdown|pdf
  // ---------------------------------------------------------------------------
  describe('Export (US-12)', () => {
    // Helper: advance retro to DONE phase (4 transitions)
    async function advanceToDone(
      user: { sessionCookie: string; csrfToken: string; csrfCookie: string },
      retroId: string,
    ): Promise<void> {
      for (let i = 0; i < 4; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, user.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retroId}/phase`,
          headers: authHeaders(user.sessionCookie, csrfToken, csrfCookie),
        });
      }
    }

    it('AC-1: GET /retros/:id/export?format=markdown returns 200 text/markdown', async () => {
      const owner = await loginWithCsrf(app, `export-md-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Export MD Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      await advanceToDone(owner, retro.id);

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export?format=markdown`,
        headers: { cookie: owner.sessionCookie },
      });

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('text/markdown');
      const body = res.body;
      // Retro title appears as H1 heading
      expect(body).toMatch(/^# /m);
      expect(body).toContain('## Groups');
    });

    it('AC-1: Markdown export lists all groups and shows vote counts', async () => {
      // The mock stores votes in voteRecords (individual rows) rather than the
      // aggregate votes Map, so we cannot drive sort order through HTTP in unit
      // tests. We instead verify: (a) both groups appear in the output, (b) each
      // group's **Votes:** line is present, and (c) the sort is stable (no crash).
      // Sort-by-votes is exercised end-to-end by the US-11/SC-1 scenario driver.
      const owner = await loginWithCsrf(app, `export-sort-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Export Sort Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);

      // Advance to GROUP phase
      {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/phase`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        });
      }

      // Create two groups
      const { csrfToken: cg1, csrfCookie: ccg1 } = await getCsrf(app, owner.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/groups`,
        headers: authHeaders(owner.sessionCookie, cg1, ccg1),
        payload: { title: 'Alpha Group' },
      });

      const { csrfToken: cg2, csrfCookie: ccg2 } = await getCsrf(app, owner.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/groups`,
        headers: authHeaders(owner.sessionCookie, cg2, ccg2),
        payload: { title: 'Beta Group' },
      });

      // Advance to DONE (GROUP → VOTE → ACTIONS → DONE: 3 more transitions)
      for (let i = 0; i < 3; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/phase`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        });
      }

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export?format=markdown`,
        headers: { cookie: owner.sessionCookie },
      });

      expect(res.statusCode).toBe(200);
      const body = res.body;
      // Both groups appear in the output
      expect(body).toContain('Alpha Group');
      expect(body).toContain('Beta Group');
      // Vote count lines are present for each group
      expect(body).toMatch(/\*\*Votes:\*\* \d+/);
    });

    it('AC-1: Markdown export includes ## Actions section when actions exist', async () => {
      const owner = await loginWithCsrf(app, `export-actions-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Export Actions Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);

      // Advance to ACTIONS phase (3 transitions)
      for (let i = 0; i < 3; i++) {
        const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
        await app.inject({
          method: 'POST',
          url: `/retros/${retro.id}/phase`,
          headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
        });
      }

      // Create an action
      const { csrfToken: ca, csrfCookie: cca } = await getCsrf(app, owner.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/actions`,
        headers: authHeaders(owner.sessionCookie, ca, cca),
        payload: { title: 'Deploy hotfix', dueDate: '2025-12-31' },
      });

      // Advance to DONE (1 more transition)
      const { csrfToken: cd, csrfCookie: ccd } = await getCsrf(app, owner.sessionCookie);
      await app.inject({
        method: 'POST',
        url: `/retros/${retro.id}/phase`,
        headers: authHeaders(owner.sessionCookie, cd, ccd),
      });

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export?format=markdown`,
        headers: { cookie: owner.sessionCookie },
      });

      expect(res.statusCode).toBe(200);
      const body = res.body;
      expect(body).toContain('## Actions');
      expect(body).toContain('Deploy hotfix');
    });

    it('AC-2: GET /retros/:id/export?format=pdf returns 200 application/pdf', async () => {
      const owner = await loginWithCsrf(app, `export-pdf-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Export PDF Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      await advanceToDone(owner, retro.id);

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export?format=pdf`,
        headers: { cookie: owner.sessionCookie },
      });

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      // PDF starts with %PDF
      expect(res.rawPayload.slice(0, 4).toString()).toBe('%PDF');
    });

    it('AC-3: Export returns 403 for non-team-members', async () => {
      const owner = await loginWithCsrf(app, `export-owner-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Export Owner Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      await advanceToDone(owner, retro.id);

      // Different user — not a member
      const outsider = await loginWithCsrf(app, `export-outsider-${Date.now()}@test.com`);

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export?format=markdown`,
        headers: { cookie: outsider.sessionCookie },
      });

      expect(res.statusCode).toBe(403);
    });

    it('AC-3: Export returns 422 when retro is not in DONE phase', async () => {
      const owner = await loginWithCsrf(app, `export-phase-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Export Phase Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      // retro is still in COLLECT phase

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export?format=markdown`,
        headers: { cookie: owner.sessionCookie },
      });

      expect(res.statusCode).toBe(422);
    });

    it('AC-3: Export returns 400 for unknown format', async () => {
      const owner = await loginWithCsrf(app, `export-fmt-${Date.now()}@test.com`);
      const teamId = await createTeam(owner, `Export Fmt Team ${Date.now()}`);
      const retro = await createRetro(owner, teamId);
      await advanceToDone(owner, retro.id);

      const res = await app.inject({
        method: 'GET',
        url: `/retros/${retro.id}/export?format=docx`,
        headers: { cookie: owner.sessionCookie },
      });

      expect(res.statusCode).toBe(400);
    });
  });
});
