export async function healthRouter(app) {
    app.get('/healthz', async (_request, reply) => {
        return reply.code(200).send({ status: 'ok' });
    });
}
//# sourceMappingURL=health.js.map