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
        findUnique: vi.fn(({ where }: { where: { id: string } }) => {
          return Promise.resolve(retros.get(where.id) ?? null);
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
});
