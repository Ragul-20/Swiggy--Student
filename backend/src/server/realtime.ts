import type { Request, Response } from 'express';

interface SseClient {
  id: string;
  res: Response;
  campusId?: string;
}

const clients = new Map<string, SseClient>();

export function getRealtimeStatus(): { transport: 'SSE'; activeClients: number } {
  return {
    transport: 'SSE',
    activeClients: clients.size,
  };
}

export function registerRealtimeClient(
  req: Request,
  res: Response,
  campusId?: string
): void {
  const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, clientId })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(keepAlive);
    }
  }, 25_000);

  clients.set(clientId, { id: clientId, res, campusId });

  req.on('close', () => {
    clearInterval(keepAlive);
    clients.delete(clientId);
  });
}

export function broadcastRealtimeEvent(
  eventType:
    | 'ecosystem:update'
    | 'crave:update'
    | 'order:update'
    | 'notification:new'
    | 'community:update',
  payload: Record<string, unknown> = {}
): void {
  const targetCampusId = typeof payload.campusId === 'string' ? payload.campusId : undefined;
  const serialized = `event: ${eventType}\ndata: ${JSON.stringify({
    type: eventType,
    timestamp: new Date().toISOString(),
    ...payload,
  })}\n\n`;

  for (const [id, client] of clients.entries()) {
    if (targetCampusId && client.campusId && client.campusId !== targetCampusId && client.campusId !== 'ALL') {
      continue;
    }
    try {
      client.res.write(serialized);
    } catch {
      clients.delete(id);
    }
  }
}
