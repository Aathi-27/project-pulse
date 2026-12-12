// HTTP-level tests: the route handlers are the app's real boundary, so these
// check the status codes and bodies a browser actually receives.
import { describe, it, expect, beforeEach, vi } from 'vitest';

const jar = vi.hoisted(() => new Map<string, string>());

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => { jar.set(name, value); },
    delete: (name: string) => { jar.delete(name); },
  }),
}));

import { GET as listProjectsRoute, POST as createProjectRoute } from '@/app/api/projects/route';
import { GET as getProjectRoute, DELETE as deleteProjectRoute } from '@/app/api/projects/[id]/route';
import { GET as listTasksRoute, POST as createTaskRoute } from '@/app/api/projects/[id]/tasks/route';
import { POST as loginRoute } from '@/app/api/auth/login/route';
import { SESSION_COOKIE, signSessionToken } from '@/lib/session';
import { resetDb, makeUser, makeProject } from './helpers';

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function params<T extends Record<string, string>>(value: T) {
  return { params: Promise.resolve(value) };
}

async function signIn(user: { id: string; email: string }) {
  jar.set(SESSION_COOKIE, await signSessionToken({ userId: user.id, email: user.email }));
}

describe('API routes', () => {
  let alice: { id: string; email: string }, bob: { id: string; email: string }, project: { id: string };

  beforeEach(async () => {
    jar.clear();
    await resetDb();
    alice = await makeUser('Alice', 'alice@example.com');
    bob = await makeUser('Bob', 'bob@example.com');
    project = await makeProject(alice.id);
  });

  it('rejects anonymous requests with 401', async () => {
    const res = await listProjectsRoute();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'You must be logged in.' });
  });

  it('rejects a request whose session token was tampered with', async () => {
    jar.set(SESSION_COOKIE, 'not-a-real-token');
    const res = await createProjectRoute(jsonRequest('http://localhost/api/projects', { name: 'X' }));
    expect(res.status).toBe(401);
  });

  it('creates a project for the signed-in user and lists it back', async () => {
    await signIn(alice);
    const created = await createProjectRoute(
      jsonRequest('http://localhost/api/projects', { name: 'Product Launch', description: 'Q1' }),
    );
    expect(created.status).toBe(201);
    const body = await created.json();
    expect(body.data).toMatchObject({ name: 'Product Launch', role: 'OWNER', ownerId: alice.id });

    const listed = await listProjectsRoute();
    expect(listed.status).toBe(200);
    const list = (await listed.json()).data;
    expect(list).toHaveLength(2);
    expect(list.map((p: { name: string }) => p.name)).toContain('Product Launch');
  });

  it('answers 400 with the validation message for a bad body', async () => {
    await signIn(alice);
    const res = await createProjectRoute(jsonRequest('http://localhost/api/projects', { name: '   ' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Project name is required.');
  });

  it('hides another user\'s project behind 404, not 403', async () => {
    await signIn(bob);
    const res = await getProjectRoute(new Request(`http://localhost/api/projects/${project.id}`), params({ id: project.id }));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('Project not found.');
  });

  it('refuses a member deleting the project, and lets the owner delete it', async () => {
    await signIn(alice);
    const { addMember } = await import('@/lib/services/projects');
    await addMember(project.id, alice.id, { email: 'bob@example.com' });

    await signIn(bob);
    const denied = await deleteProjectRoute(new Request('http://localhost', { method: 'DELETE' }), params({ id: project.id }));
    expect(denied.status).toBe(403);

    await signIn(alice);
    const deleted = await deleteProjectRoute(new Request('http://localhost', { method: 'DELETE' }), params({ id: project.id }));
    expect(deleted.status).toBe(200);
    const gone = await getProjectRoute(new Request('http://localhost'), params({ id: project.id }));
    expect(gone.status).toBe(404);
  });

  it('validates task creation through the route', async () => {
    await signIn(alice);
    const bad = await createTaskRoute(
      jsonRequest(`http://localhost/api/projects/${project.id}/tasks`, { title: '' }),
      params({ id: project.id }),
    );
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe('Task title is required.');

    const good = await createTaskRoute(
      jsonRequest(`http://localhost/api/projects/${project.id}/tasks`, { title: 'Write docs' }),
      params({ id: project.id }),
    );
    expect(good.status).toBe(201);
    const task = (await good.json()).data;
    expect(task).toMatchObject({ title: 'Write docs', status: 'TODO', priority: 'MEDIUM' });

    const listed = await listTasksRoute(new Request('http://localhost'), params({ id: project.id }));
    expect((await listed.json()).data).toHaveLength(1);
  });

  it('logs in and sets the session cookie, without leaking the password hash', async () => {
    const res = await loginRoute(
      jsonRequest('http://localhost/api/auth/login', { email: 'alice@example.com', password: 'password123' }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual({ id: alice.id, name: 'Alice', email: 'alice@example.com' });
    expect(JSON.stringify(body)).not.toContain('passwordHash');
    const cookie = res.cookies.get(SESSION_COOKIE);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.httpOnly).toBe(true);
  });

  it('answers the same 401 for a wrong password and an unknown email', async () => {
    const wrongPassword = await loginRoute(
      jsonRequest('http://localhost/api/auth/login', { email: 'alice@example.com', password: 'wrong-password' }),
    );
    const unknownEmail = await loginRoute(
      jsonRequest('http://localhost/api/auth/login', { email: 'nobody@example.com', password: 'password123' }),
    );
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(await wrongPassword.json()).toEqual(await unknownEmail.json());
  });
});
