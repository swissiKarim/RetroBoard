import '@fastify/session';

declare module 'fastify' {
  interface FastifyContextConfig {
    csrfProtection?: boolean;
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
