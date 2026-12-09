import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { buildApp } from '../app.js';
// Mock prisma so tests don't need a real DB
import { vi } from 'vitest';
vi.mock('../db.js', () => {
    const users = new Map();
    return {
        prisma: {
            user: {
                findUnique: vi.fn(({ where }) => {
                    if (where.email)
                        return Promise.resolve(users.get(where.email) ?? null);
                    if (where.id) {
                        for (const u of users.values()) {
                            if (u.id === where.id)
                                return Promise.resolve(u);
                        }
                    }
                    return Promise.resolve(null);
                }),
                create: vi.fn(({ data }) => {
                    if (users.has(data.email)) {
                        const err = Object.assign(new Error('Unique constraint'), { code: 'P2002' });
                        return Promise.reject(err);
                    }
                    const user = {
                        id: `user-${Date.now()}`,
                        email: data.email,
                        passwordHash: data.passwordHash,
                        role: 'PARTICIPANT',
                        createdAt: new Date(),
                        updatedAt: new Date(),
                    };
                    users.set(data.email, user);
                    return Promise.resolve(user);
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
describe('Auth routes', () => {
    let app;
    beforeAll(async () => {
        app = await buildApp();
        await app.ready();
    });
    afterAll(async () => {
        await app.close();
    });
    // -------------------------------------------------------------------------
    // AC-1: Register
    // -------------------------------------------------------------------------
    describe('POST /auth/register', () => {
        it('AC-1: creates user with hashed password, returns 201', async () => {
            const res = await app.inject({
                method: 'POST',
                url: '/auth/register',
                payload: { email: 'test@example.com', password: 'secret123' },
            });
            expect(res.statusCode).toBe(201);
            const body = res.json();
            expect(body.email).toBe('test@example.com');
            // passwordHash must NOT be exposed
            expect(body.passwordHash).toBeUndefined();
        });
        it('AC-1: duplicate email returns 409', async () => {
            // First registration
            await app.inject({
                method: 'POST',
                url: '/auth/register',
                payload: { email: 'dup@example.com', password: 'secret123' },
            });
            // Second registration with same email
            const res = await app.inject({
                method: 'POST',
                url: '/auth/register',
                payload: { email: 'dup@example.com', password: 'other' },
            });
            expect(res.statusCode).toBe(409);
        });
    });
    // -------------------------------------------------------------------------
    // AC-2: Login
    // -------------------------------------------------------------------------
    describe('POST /auth/login', () => {
        beforeEach(async () => {
            // Ensure user exists for login tests
            await app.inject({
                method: 'POST',
                url: '/auth/register',
                payload: { email: 'login@example.com', password: 'correctpass' },
            });
        });
        it('AC-2: successful login returns 200 with httpOnly Set-Cookie', async () => {
            const res = await app.inject({
                method: 'POST',
                url: '/auth/login',
                payload: { email: 'login@example.com', password: 'correctpass' },
            });
            expect(res.statusCode).toBe(200);
            const setCookie = res.headers['set-cookie'];
            expect(setCookie).toBeDefined();
            const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
            expect(cookieStr.toLowerCase()).toContain('httponly');
        });
        it('AC-2: wrong password returns 401', async () => {
            const res = await app.inject({
                method: 'POST',
                url: '/auth/login',
                payload: { email: 'login@example.com', password: 'wrongpass' },
            });
            expect(res.statusCode).toBe(401);
        });
        it('AC-2: unknown email returns 401', async () => {
            const res = await app.inject({
                method: 'POST',
                url: '/auth/login',
                payload: { email: 'nobody@example.com', password: 'whatever' },
            });
            expect(res.statusCode).toBe(401);
        });
        it('AC-2: rate limit — 6th login attempt returns 429', async () => {
            const email = `ratetest-${Date.now()}@example.com`;
            const rateIp = `10.1.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
            // Register first
            await app.inject({
                method: 'POST',
                url: '/auth/register',
                payload: { email, password: 'pass' },
            });
            let lastStatus = 0;
            for (let i = 0; i < 6; i++) {
                const res = await app.inject({
                    method: 'POST',
                    url: '/auth/login',
                    payload: { email, password: 'wrongpass' },
                    headers: { 'x-forwarded-for': rateIp },
                });
                lastStatus = res.statusCode;
            }
            expect(lastStatus).toBe(429);
        });
    });
    // -------------------------------------------------------------------------
    // AC-3: Logout + protected endpoint
    // -------------------------------------------------------------------------
    describe('POST /auth/logout', () => {
        it('AC-3: logout returns 200', async () => {
            // Register + login to get a session cookie
            const email = `logout-${Date.now()}@example.com`;
            const uniqueIp = `10.2.1.1`;
            await app.inject({
                method: 'POST',
                url: '/auth/register',
                payload: { email, password: 'pass' },
            });
            const loginRes = await app.inject({
                method: 'POST',
                url: '/auth/login',
                payload: { email, password: 'pass' },
                headers: { 'x-forwarded-for': uniqueIp },
            });
            const cookie = loginRes.headers['set-cookie'];
            const cookieStr = Array.isArray(cookie) ? cookie[0] : cookie;
            const sessionCookie = cookieStr.split(';')[0];
            const logoutRes = await app.inject({
                method: 'POST',
                url: '/auth/logout',
                headers: { cookie: sessionCookie },
            });
            expect(logoutRes.statusCode).toBe(200);
        });
        it('AC-3: protected endpoint returns 401 without valid session cookie', async () => {
            const res = await app.inject({
                method: 'GET',
                url: '/protected',
            });
            expect(res.statusCode).toBe(401);
        });
        it('AC-3: protected endpoint returns 200 with valid session cookie', async () => {
            const email = `prot-${Date.now()}@example.com`;
            const uniqueIp = `10.3.1.1`;
            await app.inject({
                method: 'POST',
                url: '/auth/register',
                payload: { email, password: 'pass' },
            });
            const loginRes = await app.inject({
                method: 'POST',
                url: '/auth/login',
                payload: { email, password: 'pass' },
                headers: { 'x-forwarded-for': uniqueIp },
            });
            const cookie = loginRes.headers['set-cookie'];
            const cookieStr = Array.isArray(cookie) ? cookie[0] : cookie;
            const sessionCookie = cookieStr.split(';')[0];
            const res = await app.inject({
                method: 'GET',
                url: '/protected',
                headers: { cookie: sessionCookie },
            });
            expect(res.statusCode).toBe(200);
        });
    });
    // -------------------------------------------------------------------------
    // AC-4: CSRF protection
    // -------------------------------------------------------------------------
    describe('CSRF protection', () => {
        it('AC-4: POST to protected endpoint without CSRF token returns 403', async () => {
            // Create a team endpoint (non-auth, requires CSRF) — POST /teams needs CSRF
            const res = await app.inject({
                method: 'POST',
                url: '/teams',
                payload: { name: 'Test Team' },
            });
            expect(res.statusCode).toBe(403);
        });
        it('AC-4: POST with valid CSRF token succeeds', async () => {
            // Get a CSRF token
            const csrfRes = await app.inject({
                method: 'GET',
                url: '/auth/csrf-token',
            });
            expect(csrfRes.statusCode).toBe(200);
            const { csrfToken } = csrfRes.json();
            // Extract the _csrf cookie set by csrf-protection plugin
            const csrfCookie = csrfRes.headers['set-cookie'];
            const csrfCookieStr = Array.isArray(csrfCookie) ? csrfCookie[0] : csrfCookie;
            const cookieValue = csrfCookieStr?.split(';')[0] ?? '';
            const res = await app.inject({
                method: 'POST',
                url: '/teams',
                headers: {
                    'x-csrf-token': csrfToken,
                    cookie: cookieValue,
                },
                payload: { name: 'Test Team CSRF' },
            });
            // Should not be 403 (may be 201)
            expect(res.statusCode).not.toBe(403);
        });
    });
});
//# sourceMappingURL=auth.test.js.map