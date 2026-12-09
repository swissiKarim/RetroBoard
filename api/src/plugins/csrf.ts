import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fastifyCsrfProtection from '@fastify/csrf-protection';

type CsrfProtectionFn = (
  req: FastifyRequest,
  reply: FastifyReply,
  next: (err?: Error) => void,
) => void;

async function csrfPluginFn(app: FastifyInstance): Promise<void> {
  await app.register(fastifyCsrfProtection, {
    sessionPlugin: '@fastify/session',
    getToken: (req) => {
      return (
        (req.headers['x-csrf-token'] as string | undefined) ||
        ((req.body as Record<string, string> | undefined)?.['_csrf']) ||
        undefined
      );
    },
  });

  // Apply CSRF protection globally to all state-changing requests
  app.addHook('onRequest', (request, reply, done) => {
    const method = request.method.toUpperCase();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return done();
    }

    // Allow routes that opt-out of CSRF via config
    const routeConfig = (request.routeOptions?.config ?? {}) as unknown as Record<string, unknown>;
    if (routeConfig['csrfProtection'] === false) {
      return done();
    }

    const csrfProtectionFn = (app as unknown as { csrfProtection: CsrfProtectionFn })
      .csrfProtection;
    csrfProtectionFn(request, reply, done);
  });
}

export const csrfPlugin = fp(csrfPluginFn, {
  name: 'csrf-plugin',
  dependencies: ['session-plugin'],
});
