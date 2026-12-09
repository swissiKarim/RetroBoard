import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { FastifyInstance } from 'fastify';

// ---------------------------------------------------------------------------
// Minimal in-memory mock for prisma (no real DB needed for unit tests)
// ---------------------------------------------------------------------------
const mockUsers = new Map<string, { id: string; email: string; passwordHash: string; role: string; createdAt: Date; updatedAt: Date }>();
const mockTeams: Array<{ id: string; ownerId: string }> = [];

vi.mock('../db.js', () => {
  return {
    prisma: {
      user: {
        findUnique: vi.fn(({ where }: { where: { email?: string; id?: string } }) => {
          if (where.email) return Promise.resolve(mockUsers.get(where.email) ?? null);
          if (where.id) {
            for (const u of mockUsers.values()) {
              if (u.id === where.id) return Promise.resolve(u);
            }
          }
          return Promise.resolve(null);
        }),
        create: vi.fn(({ data }: { data: { email: string; passwordHash: string } }) => {
          const user = {
            id: `user-${Date.now()}-${Math.random()}`,
            email: data.email,
            passwordHash: data.passwordHash,
            role: 'PARTICIPANT',
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          mockUsers.set(data.email, user);
          return Promise.resolve(user);
        }),
        delete: vi.fn(({ where }: { where: { id: string } }) => {
          for (const [email, u] of mockUsers.entries()) {
            if (u.id === where.id) {
              mockUsers.delete(email);
              return Promise.resolve(u);
            }
          }
          return Promise.resolve(null);
        }),
      },
      team: {
        findUnique: vi.fn(() => Promise.resolve(null)),
        create: vi.fn(),
        delete: vi.fn(),
        deleteMany: vi.fn(({ where }: { where: { ownerId?: string } }) => {
          if (where.ownerId) {
            const idx = mockTeams.findIndex(t => t.ownerId === where.ownerId);
            if (idx !== -1) mockTeams.splice(idx, 1);
          }
          return Promise.resolve({ count: 0 });
        }),
      },
      teamMember: {
        upsert: vi.fn(),
        deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
      },
      invite: {
        findUnique: vi.fn(() => Promise.resolve(null)),
        create: vi.fn(),
        update: vi.fn(),
      },
      card: {
        deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
      },
      vote: {
        deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
      },
      action: {
        updateMany: vi.fn(() => Promise.resolve({ count: 0 })),
      },
      retro: {
        deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
      },
      $transaction: vi.fn(async (ops: Promise<unknown>[]) => {
        return Promise.all(ops);
      }),
    },
  };
});

describe('Users routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // AC-1: Security headers present on all API responses
  // -------------------------------------------------------------------------
  describe('Security headers (AC-1)', () => {
    it('GET /healthz includes X-Content-Type-Options: nosniff', async () => {
      const res = await app.inject({ method: 'GET', url: '/healthz' });
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it('GET /healthz includes X-Frame-Options: DENY', async () => {
      const res = await app.inject({ method: 'GET', url: '/healthz' });
      expect(res.headers['x-frame-options']).toBe('DENY');
    });

    it('GET /healthz includes Strict-Transport-Security', async () => {
      const res = await app.inject({ method: 'GET', url: '/healthz' });
      expect(res.headers['strict-transport-security']).toBeDefined();
    });

    it('GET /healthz includes Content-Security-Policy', async () => {
      const res = await app.inject({ method: 'GET', url: '/healthz' });
      expect(res.headers['content-security-policy']).toBeDefined();
    });
  });

  // -------------------------------------------------------------------------
  // AC-2: DELETE /users/me — DSGVO right to erasure
  // -------------------------------------------------------------------------
  describe('DELETE /users/me (AC-2)', () => {
    it('returns 401 without a session', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/users/me' });
      expect(res.statusCode).toBe(401);
    });

    it('returns 200 with deleted=true and removes the user record', async () => {
      const email = `delete-me-${Date.now()}@example.com`;

      // Register the user
      await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: { email, password: 'pass123' },
      });

      // Login to establish session
      const loginRes = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email, password: 'pass123' },
        headers: { 'x-forwarded-for': '10.9.1.1' },
      });
      expect(loginRes.statusCode).toBe(200);

      const setCookie = loginRes.headers['set-cookie'];
      const cookieStr = Array.isArray(setCookie) ? setCookie[0] : (setCookie as string);
      const sessionCookie = cookieStr.split(';')[0];

      // Delete the account
      const deleteRes = await app.inject({
        method: 'DELETE',
        url: '/users/me',
        headers: { cookie: sessionCookie },
      });
      expect(deleteRes.statusCode).toBe(200);
      const body = deleteRes.json();
      expect(body.deleted).toBe(true);

      // Verify the user is gone: login should now return 401
      const loginAgain = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email, password: 'pass123' },
        headers: { 'x-forwarded-for': '10.9.1.2' },
      });
      expect(loginAgain.statusCode).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  // AC-3: No secrets in repo — verified by SC-3 CLI scenario
  // This unit test just verifies .env.example exists and contains expected keys
  // -------------------------------------------------------------------------
  describe('AC-3: .env.example documents required env vars', () => {
    it('.env.example file exists and documents SESSION_SECRET', async () => {
      const { readFileSync } = await import('fs');
      const { resolve } = await import('path');
      // vitest runs with cwd = api/; .env.example is one level up at repo root
      const envExamplePath = resolve(process.cwd(), '../.env.example');
      const content = readFileSync(envExamplePath, 'utf-8');
      expect(content).toContain('SESSION_SECRET');
    });

    it('.env.example documents DATABASE_URL', async () => {
      const { readFileSync } = await import('fs');
      const { resolve } = await import('path');
      const envExamplePath = resolve(process.cwd(), '../.env.example');
      const content = readFileSync(envExamplePath, 'utf-8');
      expect(content).toContain('DATABASE_URL');
    });
  });
});
