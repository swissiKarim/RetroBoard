import fp from 'fastify-plugin';
import fastifyCsrfProtection from '@fastify/csrf-protection';
async function csrfPluginFn(app) {
    await app.register(fastifyCsrfProtection, {
        sessionPlugin: '@fastify/session',
        getToken: (req) => {
            return (req.headers['x-csrf-token'] ||
                (req.body?.['_csrf']) ||
                undefined);
        },
    });
    // Apply CSRF protection globally to all state-changing requests
    app.addHook('onRequest', (request, reply, done) => {
        const method = request.method.toUpperCase();
        if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
            return done();
        }
        // Allow routes that opt-out of CSRF via config
        const routeConfig = (request.routeOptions?.config ?? {});
        if (routeConfig['csrfProtection'] === false) {
            return done();
        }
        const csrfProtectionFn = app
            .csrfProtection;
        csrfProtectionFn(request, reply, done);
    });
}
export const csrfPlugin = fp(csrfPluginFn, {
    name: 'csrf-plugin',
    dependencies: ['session-plugin'],
});
//# sourceMappingURL=csrf.js.map