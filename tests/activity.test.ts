// What lands in the activity feed: every real edit once, and nothing for a
// save that changed nothing.
import { describe, it, expect, beforeEach } from 'vitest';
import { createTask, updateTask } from '@/lib/services/tasks';
import { addMember, updateProject } from '@/lib/services/projects';
import { listActivities } from '@/lib/services/activities';
import { resetDb, makeUser, makeProject } from './helpers';

describe('activity feed', () => {
  let alice: { id: string }, project: { id: string };

  beforeEach(async () => {
    await resetDb();
    alice = await makeUser('Alice', 'alice@example.com');
    await makeUser('Bob', 'bob@example.com');
    project = await makeProject(alice.id);
    await addMember(project.id, alice.id, { email: 'bob@example.com' });
  });

  it('records a description edit, which the feed used to miss entirely', async () => {
    const task = await createTask(project.id, alice.id, { title: 'Write docs' });
    await updateTask(project.id, task.id, alice.id, { description: 'Cover the API' });

    const entries = (await listActivities(project.id, alice.id, task.id)).filter((a) => a.type === 'TASK_UPDATED');
    expect(entries).toHaveLength(1);
    expect(entries[0].detail).toContain('updated the description');
  });

  it('does not report the same due date written two ways as a change', async () => {
    const task = await createTask(project.id, alice.id, {
      title: 'Ship it',
      dueDate: '2026-12-20T11:30:00.000Z',
    });

    // Same instant, different but equally valid ISO spelling.
    await updateTask(project.id, task.id, alice.id, { dueDate: '2026-12-20T11:30:00Z' });

    const entries = (await listActivities(project.id, alice.id, task.id)).filter((a) => a.type === 'TASK_UPDATED');
    expect(entries).toHaveLength(0);

    // A real change is still recorded.
    await updateTask(project.id, task.id, alice.id, { dueDate: '2026-12-21T11:30:00.000Z' });
    const after = (await listActivities(project.id, alice.id, task.id)).filter((a) => a.type === 'TASK_UPDATED');
    expect(after).toHaveLength(1);
    expect(after[0].detail).toContain('set the due date');
  });

  it('leaves the feed alone when the project is saved with no edits', async () => {
    await updateProject(project.id, alice.id, { name: 'Product Launch', description: '' });
    const entries = await listActivities(project.id, alice.id);
    expect(entries.filter((a) => a.type === 'PROJECT_UPDATED')).toHaveLength(0);
  });

  it('records one project update that says what changed', async () => {
    await updateProject(project.id, alice.id, { name: 'Renamed Project' });
    const entries = (await listActivities(project.id, alice.id)).filter((a) => a.type === 'PROJECT_UPDATED');
    expect(entries).toHaveLength(1);
    expect(entries[0].detail).toContain('Renamed Project');
  });
});
