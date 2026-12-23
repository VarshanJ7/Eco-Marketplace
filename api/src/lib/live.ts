import type { Request, Response } from 'express';

/**
 * Pushes events to open browser tabs using Server-Sent Events.
 * Connections are kept in memory, so this expects a single API server.
 */
const connections = new Map<string, Set<Response>>();

export function openStream(req: Request, res: Response) {
  const userId = req.user!.id;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\nevent: ready\ndata: {}\n\n');
  const mine = connections.get(userId) ?? new Set();
  mine.add(res);
  connections.set(userId, mine);
  const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(heartbeat);
    mine.delete(res);
    if (mine.size === 0) connections.delete(userId);
  });
}

export function push(userId: string, event: 'notification' | 'message', data: unknown) {
  for (const res of connections.get(userId) ?? []) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }
}

export function closeStreams(userId?: string) {
  const targets = userId ? [connections.get(userId) ?? new Set<Response>()] : [...connections.values()];
  for (const set of targets) for (const res of set) res.end();
}
