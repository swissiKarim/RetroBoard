import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { vi } from 'vitest';
import { buildApp } from '../app.js';
import type { FastifyInstance } from 'fastify';

// ---------------------------------------------------------------------------
// In-memory user store shared across mock methods
// ---------------------------------------------------------------------------
type MockUser = {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
  locked: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const usersById = new Map<string, MockUser>();
const usersByEmail = new Map<string, MockUser>();

vi.mock('../db.js', () => {
  return {
    prisma: {
      user: {
        findUnique: vi.fn(({ where }: { where: { email?: string; id?: string } }) => {
          if (where.email) return Promise.resolve(usersByEmail.get(where.email) ?? null);
          if (where.id) return Promise.resolve(usersById.get(where.id) ?? null);
          return Promise.resolve(null);
        }),
        create: vi.fn(({ data }: { data: { email: string; passwordHash: string } }) => {
          if (usersByEmail.has(data.email)) {
            const err = Object.assign(new Error('Unique constraint'), { code: 'P2002' });
            return Promise.reject(err);
          }
          const user: MockUser = {
            id: `user-${Date.now()}-${Math.random()}`,
            email: data.email,
            passwordHash: data.passwordHash,
            role: 'PARTICIPANT',
            locked: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          usersById.set(user.id, user);
          usersByEmail.set(user.email, user);
          return Promise.resolve(user);
        }),
        update: vi.fn(({ where, data }: { where: { id: string }; data: Partial<MockUser> }) => {
          const user = usersById.get(where.id);
          if (!user) return Promise.resolve(null);
          Object.assign(user, data, { updatedAt: new Date() });
          return Promise.resolve({ ...user });
        }),
      },
      team: {
        findUnique: vi.fn(() => Promise.resolve(null)),
        create: vi.fn(),
        delete: vi.fn(),
      },
    },
  };
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let _counter = 0;
function uid(): string {
  return `${Date.now()}-${++_counter}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Register a user via the app, optionally elevate their role,
 * then login and return { id, sessionCookie }.
 */
async function createAndLogin(
  app: FastifyInstance,
  role: 'PARTICIPANT' | 'ADMIN' = 'PARTICIPANT',
  locked = false,
): Promise<{ id: string; sessionCookie: string }> {
  const email = `user-${uid()}@test.com`;
  const password = 'TestPass123!';

  const regRes = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password },
  });
  if (regRes.statusCode !== 201) {
    throw new Error(`Register failed (${regRes.statusCode}): ${regRes.body}`);
  }
  const { id } = regRes.json() as { id: string };

  // Patch role/locked directly in the in-memory store
  const stored = usersById.get(id);
  if (stored) {
    stored.role = role;
    stored.locked = locked;
  }
  const storedByEmail = usersByEmail.get(email);
  if (storedByEmail) {
    storedByEmail.role = role;
    storedByEmail.locked = locked;
  }

  const loginRes = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password },
    headers: { 'x-forwarded-for': `10.9.${(_counter % 254) + 1}.1` },
  });
  if (loginRes.statusCode !== 200) {
    throw new Error(`Login failed (${loginRes.statusCode}): ${loginRes.body}`);
  }

  const setCookie = loginRes.headers['set-cookie'];
  const cookieStr = Array.isArray(setCookie) ? setCookie[0] : (setCookie as string);
  const sessionCookie = cookieStr.split(';')[0]!;

  return { id, sessionCookie };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('Admin routes — US-05', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // AC-1: PATCH /admin/users/:id is ADMIN-only
  // -------------------------------------------------------------------------
  describe('PATCH /admin/users/:id', () => {
    it('AC-1: returns 403 for non-admin (PARTICIPANT) caller', async () => {
      const participant = await createAndLogin(app, 'PARTICIPANT');
      const target = await createAndLogin(app, 'PARTICIPANT');

      const res = await app.inject({
        method: 'PATCH',
        url: `/admin/users/${target.id}`,
        headers: { cookie: participant.sessionCookie },
        payload: { locked: true },
      });
      expect(res.statusCode).toBe(403);
    });

    it('AC-1: returns 401 when no session', async () => {
      const target = await createAndLogin(app, 'PARTICIPANT');
      const res = await app.inject({
        method: 'PATCH',
        url: `/admin/users/${target.id}`,
        payload: { locked: true },
      });
      expect(res.statusCode).toBe(401);
    });

    it('AC-1: ADMIN can lock a user (returns 200 with locked=true)', async () => {
      const admin = await createAndLogin(app, 'ADMIN');
      const target = await createAndLogin(app, 'PARTICIPANT');

      const res = await app.inject({
        method: 'PATCH',
        url: `/admin/users/${target.id}`,
        headers: { cookie: admin.sessionCookie },
        payload: { locked: true },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().locked).toBe(true);
    });

    it('AC-1: ADMIN can unlock a user (returns 200 with locked=false)', async () => {
      const admin = await createAndLogin(app, 'ADMIN');
      const target = await createAndLogin(app, 'PARTICIPANT', true); // start locked

      const res = await app.inject({
        method: 'PATCH',
        url: `/admin/users/${target.id}`,
        headers: { cookie: admin.sessionCookie },
        payload: { locked: false },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().locked).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // AC-2: Locked user session is rejected with 401
  // -------------------------------------------------------------------------
  describe('Locked user session rejection', () => {
    it('AC-2: locked user gets 401 on /protected even with valid session cookie', async () => {
      const admin = await createAndLogin(app, 'ADMIN');
      const target = await createAndLogin(app, 'PARTICIPANT');

      // Confirm target can access /protected before locking
      const beforeRes = await app.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: target.sessionCookie },
      });
      expect(beforeRes.statusCode).toBe(200);

      // Admin locks the target
      const lockRes = await app.inject({
        method: 'PATCH',
        url: `/admin/users/${target.id}`,
        headers: { cookie: admin.sessionCookie },
        payload: { locked: true },
      });
      expect(lockRes.statusCode).toBe(200);
      expect(lockRes.json().locked).toBe(true);

      // Locked user's existing session is now rejected
      const afterRes = await app.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: target.sessionCookie },
      });
      expect(afterRes.statusCode).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  // AC-3: Vitest confirms locked user cannot call protected endpoint
  // -------------------------------------------------------------------------
  describe('AC-3: locked user cannot access protected endpoint', () => {
    it('AC-3: after locking, protected endpoint returns 401', async () => {
      const admin = await createAndLogin(app, 'ADMIN');
      const user = await createAndLogin(app, 'PARTICIPANT');

      // Lock the user
      const lockRes = await app.inject({
        method: 'PATCH',
        url: `/admin/users/${user.id}`,
        headers: { cookie: admin.sessionCookie },
        payload: { locked: true },
      });
      expect(lockRes.statusCode).toBe(200);

      // Locked user cannot call /protected
      const res = await app.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: user.sessionCookie },
      });
      expect(res.statusCode).toBe(401);
    });
  });
});
