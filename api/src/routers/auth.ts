import type { FastifyInstance } from 'fastify';
import { hash, verify as verifyHash } from '@node-rs/argon2';
import { prisma } from '../db.js';

export async function authRouter(app: FastifyInstance): Promise<void> {
  // GET /auth/csrf-token — issue a CSRF token (clients call this before POST/PUT/PATCH/DELETE)
  app.get('/auth/csrf-token', async (request, reply) => {
    const token = reply.generateCsrf();
    return reply.send({ csrfToken: token });
  });

  // POST /auth/register — create user with Argon2-hashed password
  app.post<{ Body: { email: string; password: string } }>(
    '/auth/register',
    {
      config: { csrfProtection: false },
    },
    async (request, reply) => {
      const { email, password } = request.body as { email: string; password: string };

      if (!email || !password) {
        return reply.code(400).send({ error: 'email and password are required' });
      }

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        return reply.code(409).send({ error: 'Email already registered' });
      }

      const passwordHash = await hash(password);
      const user = await prisma.user.create({
        data: { email, passwordHash },
      });

      const { passwordHash: _omit, ...safeUser } = user as typeof user & { passwordHash: string };
      void _omit;
      return reply.code(201).send(safeUser);
    },
  );

  // POST /auth/login — authenticate and set httpOnly session cookie
  app.post<{ Body: { email: string; password: string } }>(
    '/auth/login',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '1 minute',
          keyGenerator: (req) => req.ip,
          errorResponseBuilder: (_req, context) => ({
            statusCode: 429,
            error: 'Too Many Requests',
            message: `Rate limit exceeded, retry in ${context.after}`,
          }),
        },
        csrfProtection: false,
      },
    },
    async (request, reply) => {
      const { email, password } = request.body as { email: string; password: string };

      if (!email || !password) {
        return reply.code(401).send({ error: 'Invalid credentials' });
      }

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        return reply.code(401).send({ error: 'Invalid credentials' });
      }

      const valid = await verifyHash(user.passwordHash, password);
      if (!valid) {
        return reply.code(401).send({ error: 'Invalid credentials' });
      }

      // Store userId in session
      (request.session as unknown as Record<string, unknown>).userId = user.id;
      await request.session.save();

      return reply.code(200).send({ ok: true, email: user.email });
    },
  );

  // POST /auth/logout — destroy the session (CSRF exempt: logout is low-risk cross-site)
  app.post(
    '/auth/logout',
    { config: { csrfProtection: false } },
    async (request, reply) => {
      await request.session.destroy();
      return reply.code(200).send({ ok: true });
    },
  );
}
