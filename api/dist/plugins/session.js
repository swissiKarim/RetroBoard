import fp from 'fastify-plugin';
import fastifyCookie from '@fastify/cookie';
import fastifySession from '@fastify/session';
async function sessionPluginFn(app) {
    await app.register(fastifyCookie);
    await app.register(fastifySession, {
        secret: process.env['SESSION_SECRET'] ?? 'retroboard-session-secret-32chars!!',
        cookie: {
            httpOnly: true,
            secure: false,
            sameSite: 'lax',
            maxAge: 86400000, // 24h
        },
        saveUninitialized: false,
    });
}
export const sessionPlugin = fp(sessionPluginFn, {
    name: 'session-plugin',
});
//# sourceMappingURL=session.js.map