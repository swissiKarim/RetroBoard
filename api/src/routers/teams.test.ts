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
// Helpers: register + login, returning { sessionCookie, csrfToken, csrfCookie }
// ---------------------------------------------------------------------------
async function registerAndLogin(
  app: FastifyInstance,
  email: string,
  password = 'Secret123!',
): Promise<string> {
  await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password },
  });
  const loginRes = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password },
    headers: { 'x-forwarded-for': `10.9.${Math.floor(Math.random() * 255)}.1` },
  });
  const rawSession = loginRes.headers['set-cookie'];
  return (Array.isArray(rawSession) ? rawSession[0]! : (rawSession as string)).split(';')[0]!;
}

/** Fetch a fresh CSRF token+cookie pair tied to the given session. */
async function getCsrf(
  app: FastifyInstance,
  sessionCookie: string,
): Promise<{ csrfToken: string; csrfCookie: string }> {
  const csrfRes = await app.inject({
    method: 'GET',
    url: '/auth/csrf-token',
    headers: { cookie: sessionCookie },
  });
  const { csrfToken } = csrfRes.json() as { csrfToken: string };
  const rawCsrf = csrfRes.headers['set-cookie'];
  const csrfCookie = (Array.isArray(rawCsrf) ? rawCsrf[0]! : (rawCsrf as string)).split(';')[0]!;
  return { csrfToken, csrfCookie };
}

function authHeaders(sessionCookie: string, csrfToken: string, csrfCookie: string) {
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
describe('Teams routes (US-04)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // AC-1: POST /teams — creator becomes owner, GET /teams/:id member-only
  // -------------------------------------------------------------------------
  describe('POST /teams', () => {
    it('AC-1: 401 when not authenticated', async () => {
      // Get CSRF with no session
      const csrfRes = await app.inject({ method: 'GET', url: '/auth/csrf-token' });
      const { csrfToken } = csrfRes.json() as { csrfToken: string };
      const rawCsrf = csrfRes.headers['set-cookie'];
      const csrfCookie = (Array.isArray(rawCsrf) ? rawCsrf[0]! : (rawCsrf as string)).split(';')[0]!;

      const res = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: { 'x-csrf-token': csrfToken, cookie: csrfCookie },
        payload: { name: 'No Auth Team' },
      });
      expect(res.statusCode).toBe(401);
    });

    it('AC-1: 201 and creator is owner', async () => {
      const { sessionCookie, csrfToken, csrfCookie } = await loginWithCsrf(app, `owner1-${Date.now()}@test.com`);

      const res = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: authHeaders(sessionCookie, csrfToken, csrfCookie),
        payload: { name: 'Team Alpha' },
      });
      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.name).toBe('Team Alpha');
      expect(body.ownerId).toBeDefined();
    });
  });

  describe('GET /teams/:id', () => {
    it('AC-1: 403 for non-members', async () => {
      const owner = await loginWithCsrf(app, `owner2-${Date.now()}@test.com`);
      const createRes = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: authHeaders(owner.sessionCookie, owner.csrfToken, owner.csrfCookie),
        payload: { name: 'Private Team' },
      });
      const { id: teamId } = createRes.json() as { id: string };

      const stranger = await loginWithCsrf(app, `stranger-${Date.now()}@test.com`);
      const getRes = await app.inject({
        method: 'GET',
        url: `/teams/${teamId}`,
        headers: { cookie: stranger.sessionCookie },
      });
      expect(getRes.statusCode).toBe(403);
    });

    it('AC-1: 200 for members', async () => {
      const owner = await loginWithCsrf(app, `owner3-${Date.now()}@test.com`);
      const createRes = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: authHeaders(owner.sessionCookie, owner.csrfToken, owner.csrfCookie),
        payload: { name: 'Member Team' },
      });
      const { id: teamId } = createRes.json() as { id: string };

      const getRes = await app.inject({
        method: 'GET',
        url: `/teams/${teamId}`,
        headers: { cookie: owner.sessionCookie },
      });
      expect(getRes.statusCode).toBe(200);
      expect(getRes.json().name).toBe('Member Team');
    });
  });

  // -------------------------------------------------------------------------
  // AC-2: POST /teams/:id/invites + GET /invites/:token/accept
  // -------------------------------------------------------------------------
  describe('POST /teams/:id/invites', () => {
    it('AC-2: 201 with token for members', async () => {
      const owner = await loginWithCsrf(app, `owner4-${Date.now()}@test.com`);
      const createRes = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: authHeaders(owner.sessionCookie, owner.csrfToken, owner.csrfCookie),
        payload: { name: 'Invite Team' },
      });
      const { id: teamId } = createRes.json() as { id: string };

      // Fresh CSRF token from the same session
      const { csrfToken, csrfCookie } = await getCsrf(app, owner.sessionCookie);
      const invRes = await app.inject({
        method: 'POST',
        url: `/teams/${teamId}/invites`,
        headers: authHeaders(owner.sessionCookie, csrfToken, csrfCookie),
      });
      expect(invRes.statusCode).toBe(201);
      const body = invRes.json();
      expect(body.token).toBeDefined();
      expect(body.expiresAt).toBeDefined();
    });

    it('AC-2: 403 for non-members trying to generate invite', async () => {
      const owner = await loginWithCsrf(app, `owner5-${Date.now()}@test.com`);
      const createRes = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: authHeaders(owner.sessionCookie, owner.csrfToken, owner.csrfCookie),
        payload: { name: 'Secure Team' },
      });
      const { id: teamId } = createRes.json() as { id: string };

      const stranger = await loginWithCsrf(app, `stranger2-${Date.now()}@test.com`);
      const invRes = await app.inject({
        method: 'POST',
        url: `/teams/${teamId}/invites`,
        headers: authHeaders(stranger.sessionCookie, stranger.csrfToken, stranger.csrfCookie),
      });
      expect(invRes.statusCode).toBe(403);
    });
  });

  describe('GET /invites/:token/accept', () => {
    it('AC-2: adds user to team and invalidates token (joined=true)', async () => {
      const owner = await loginWithCsrf(app, `owner6-${Date.now()}@test.com`);
      const createRes = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: authHeaders(owner.sessionCookie, owner.csrfToken, owner.csrfCookie),
        payload: { name: 'Join Team' },
      });
      const { id: teamId } = createRes.json() as { id: string };

      // Generate invite — fresh CSRF from same session
      const { csrfToken: invCsrf, csrfCookie: invCsrfCookie } = await getCsrf(app, owner.sessionCookie);
      const invRes = await app.inject({
        method: 'POST',
        url: `/teams/${teamId}/invites`,
        headers: authHeaders(owner.sessionCookie, invCsrf, invCsrfCookie),
      });
      expect(invRes.statusCode).toBe(201);
      const { token } = invRes.json() as { token: string };

      // New user accepts invite
      const joiner = await loginWithCsrf(app, `joiner-${Date.now()}@test.com`);
      const acceptRes = await app.inject({
        method: 'GET',
        url: `/invites/${token}/accept`,
        headers: { cookie: joiner.sessionCookie },
      });
      expect(acceptRes.statusCode).toBe(200);
      expect(acceptRes.json().joined).toBe(true);

      // Token reuse must fail (410)
      const reuseRes = await app.inject({
        method: 'GET',
        url: `/invites/${token}/accept`,
        headers: { cookie: joiner.sessionCookie },
      });
      expect(reuseRes.statusCode).toBe(410);
    });
  });

  // -------------------------------------------------------------------------
  // AC-3: DELETE /teams/:id — owner only, cascade
  // -------------------------------------------------------------------------
  describe('DELETE /teams/:id', () => {
    it('AC-3: 403 for non-owner', async () => {
      const owner = await loginWithCsrf(app, `owner7-${Date.now()}@test.com`);
      const createRes = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: authHeaders(owner.sessionCookie, owner.csrfToken, owner.csrfCookie),
        payload: { name: 'Protected Team' },
      });
      const { id: teamId } = createRes.json() as { id: string };

      const stranger = await loginWithCsrf(app, `stranger3-${Date.now()}@test.com`);
      const delRes = await app.inject({
        method: 'DELETE',
        url: `/teams/${teamId}`,
        headers: authHeaders(stranger.sessionCookie, stranger.csrfToken, stranger.csrfCookie),
      });
      expect(delRes.statusCode).toBe(403);
    });

    it('AC-3: 204 for owner — cascades deletion', async () => {
      const owner = await loginWithCsrf(app, `owner8-${Date.now()}@test.com`);
      const createRes = await app.inject({
        method: 'POST',
        url: '/teams',
        headers: authHeaders(owner.sessionCookie, owner.csrfToken, owner.csrfCookie),
        payload: { name: 'Delete Me' },
      });
      const { id: teamId } = createRes.json() as { id: string };

      // Fresh CSRF token from the same session for delete
      const { csrfToken: delCsrf, csrfCookie: delCsrfCookie } = await getCsrf(app, owner.sessionCookie);
      const delRes = await app.inject({
        method: 'DELETE',
        url: `/teams/${teamId}`,
        headers: authHeaders(owner.sessionCookie, delCsrf, delCsrfCookie),
      });
      expect(delRes.statusCode).toBe(204);

      // Team should no longer be accessible
      const getRes = await app.inject({
        method: 'GET',
        url: `/teams/${teamId}`,
        headers: { cookie: owner.sessionCookie },
      });
      expect(getRes.statusCode).toBe(404);
    });
  });
});
