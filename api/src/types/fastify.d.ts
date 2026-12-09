import '@fastify/session';

declare module 'fastify' {
  interface FastifyContextConfig {
    rateLimit?: {
      max?: number;
      timeWindow?: string | number;
      keyGenerator?: (req: import('fastify').FastifyRequest) => string;
      errorResponseBuilder?: (
        req: import('fastify').FastifyRequest,
        context: { after: string; max: number; ttl: number },
      ) => object;
    };
  }
}
