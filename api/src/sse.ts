/**
 * SSE (Server-Sent Events) hub for real-time retro updates.
 *
 * ADR: We chose SSE over WebSockets because:
 * - Updates are server→client only (no need for bidirectional protocol)
 * - SSE works over plain HTTP/1.1; no upgrade handshake
 * - Native browser EventSource API, no extra client library
 * - Simpler server implementation; automatic reconnection built into browsers
 * WebSockets would add complexity for no functional gain given our read-only
 * broadcast pattern.
 */

import type { FastifyReply } from 'fastify';

export type SseEventType =
  | 'card_created'
  | 'group_updated'
  | 'vote_cast'
  | 'vote_retracted'
  | 'action_created'
  | 'phase_changed';

export interface SseEvent {
  type: SseEventType;
  data: unknown;
}

// Map from retroId → Set of active SSE reply objects
const clients = new Map<string, Set<FastifyReply>>();

/**
 * Register a new SSE client for a retro. Returns a cleanup function.
 */
export function registerClient(retroId: string, reply: FastifyReply): () => void {
  if (!clients.has(retroId)) {
    clients.set(retroId, new Set());
  }
  const set = clients.get(retroId)!;
  set.add(reply);

  return () => {
    set.delete(reply);
    if (set.size === 0) {
      clients.delete(retroId);
    }
  };
}

/**
 * Broadcast an SSE event to all clients connected to a retro.
 */
export function broadcast(retroId: string, event: SseEvent): void {
  const set = clients.get(retroId);
  if (!set || set.size === 0) return;

  const payload = `event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
  for (const reply of set) {
    try {
      reply.raw.write(payload);
    } catch {
      // Client disconnected; cleanup handled by the close listener
    }
  }
}
