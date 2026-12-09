export async function protectedRouter(app) {
    // GET /protected — requires valid session; returns 401 without cookie
    app.get('/protected', async (request, reply) => {
        const session = request.session;
        if (!session['userId']) {
            return reply.code(401).send({ error: 'Unauthorized' });
        }
        return reply.code(200).send({ ok: true, userId: session['userId'] });
    });
}
//# sourceMappingURL=protected.js.map