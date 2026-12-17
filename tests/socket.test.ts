// The Socket.IO handshake and the membership-checked room join, tested over a
// real HTTP server: this is the live-updates security boundary.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createServer, type Server as HttpServer } from 'http';
import { AddressInfo } from 'net';
import { io as connect, type Socket } from 'socket.io-client';
import { PrismaClient } from '@prisma/client';
import { attachRealtime } from '@/lib/socket-server';
import { SESSION_COOKIE, signSessionToken } from '@/lib/session';
import { resetDb, makeUser, makeProject } from './helpers';

describe('live updates', () => {
  let server: HttpServer;
  let url: string;
  const prisma = new PrismaClient();
  const open: Socket[] = [];

  beforeAll(async () => {
    server = createServer();
    attachRealtime(server, prisma);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    open.forEach((s) => s.close());
    await prisma.$disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(async () => {
    await resetDb();
  });

  function client(token?: string): Socket {
    const socket = connect(url, {
      path: '/socket.io',
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: token ? { Cookie: `${SESSION_COOKIE}=${token}` } : {},
    });
    open.push(socket);
    return socket;
  }

  async function joined(socket: Socket, projectId: string): Promise<boolean> {
    return new Promise((resolve) => socket.emit('project:join', projectId, resolve));
  }

  it('refuses a connection with no session cookie', async () => {
    const socket = client();
    const err = await new Promise<Error>((resolve) => socket.on('connect_error', resolve));
    expect(err.message).toBe('unauthorized');
    expect(socket.connected).toBe(false);
  });

  it('refuses a connection whose token is not signed by us', async () => {
    const socket = client('forged-token');
    const err = await new Promise<Error>((resolve) => socket.on('connect_error', resolve));
    expect(err.message).toBe('unauthorized');
  });

  it('lets a member join the project room and refuses an outsider', async () => {
    const alice = await makeUser('Alice', 'alice@example.com');
    const bob = await makeUser('Bob', 'bob@example.com');
    const project = await makeProject(alice.id);

    const memberToken = await signSessionToken({ userId: alice.id, email: alice.email });
    const outsiderToken = await signSessionToken({ userId: bob.id, email: bob.email });

    const member = client(memberToken);
    await new Promise<void>((resolve) => member.on('connect', () => resolve()));
    expect(await joined(member, project.id)).toBe(true);

    const outsider = client(outsiderToken);
    await new Promise<void>((resolve) => outsider.on('connect', () => resolve()));
    expect(await joined(outsider, project.id)).toBe(false);
  });

  it('delivers a broadcast only to sockets that joined the project', async () => {
    const alice = await makeUser('Alice', 'alice@example.com');
    const bob = await makeUser('Bob', 'bob@example.com');
    const project = await makeProject(alice.id);

    const member = client(await signSessionToken({ userId: alice.id, email: alice.email }));
    const outsider = client(await signSessionToken({ userId: bob.id, email: bob.email }));
    await Promise.all([
      new Promise<void>((resolve) => member.on('connect', () => resolve())),
      new Promise<void>((resolve) => outsider.on('connect', () => resolve())),
    ]);
    expect(await joined(member, project.id)).toBe(true);

    const seen: string[] = [];
    member.on('task:created', (payload: { id: string }) => seen.push(`member:${payload.id}`));
    outsider.on('task:created', (payload: { id: string }) => seen.push(`outsider:${payload.id}`));

    globalThis.__io?.to(`project:${project.id}`).emit('task:created', { id: 'task-1' });
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(seen).toEqual(['member:task-1']);
  });
});
