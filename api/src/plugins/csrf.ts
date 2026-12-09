import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import fastifyCsrfProtection from '@fastify/csrf-protection';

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
}

export const csrfPlugin = fp(csrfPluginFn, {
  name: 'csrf-plugin',
  dependencies: ['session-plugin'],
});
