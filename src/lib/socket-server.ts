// Socket.IO wiring, kept out of server.ts so the handshake and the
// membership-checked room join can be tested without booting Next.js.
import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import { SESSION_COOKIE, verifySessionToken } from './session';

declare global {
  var __io: SocketIOServer | undefined;
}

/** Pull one cookie value out of a raw Cookie header. */
function readCookie(header: string, name: string): string | null {
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null; // malformed percent-encoding: treat as no cookie at all
  }
}

export function attachRealtime(server: HttpServer, prisma: PrismaClient = new PrismaClient()) {
  const io = new SocketIOServer(server, { path: '/socket.io' });
  globalThis.__io = io;

  io.use(async (socket, nextMw) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie || '', SESSION_COOKIE);
      if (!token) return nextMw(new Error('unauthorized'));
      const session = await verifySessionToken(token);
      if (!session) return nextMw(new Error('unauthorized'));
      socket.data.userId = session.userId;
      nextMw();
    } catch {
      nextMw(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
    // Client asks to join a project room; membership is verified server-side.
    socket.on('project:join', async (projectId: string, ack?: (ok: boolean) => void) => {
      try {
        const member = await prisma.projectMember.findUnique({
          where: { projectId_userId: { projectId, userId: socket.data.userId } },
        });
        if (member) {
          socket.join(`project:${projectId}`);
          ack?.(true);
        } else {
          ack?.(false);
        }
      } catch {
        ack?.(false);
      }
    });
    socket.on('project:leave', (projectId: string) => {
      socket.leave(`project:${projectId}`);
    });
  });

  return io;
}
