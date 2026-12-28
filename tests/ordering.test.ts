// Column ordering: a card that changes column must land somewhere sane, and
// no two cards in a column may share a position.
import { describe, it, expect, beforeEach } from 'vitest';
import { createTask, listTasks, updateTask } from '@/lib/services/tasks';
import { resetDb, makeUser, makeProject } from './helpers';

describe('column ordering', () => {
  let alice: { id: string }, project: { id: string };

  beforeEach(async () => {
    await resetDb();
    alice = await makeUser('Alice', 'alice@example.com');
    project = await makeProject(alice.id);
  });

  it('appends a card that moves column through the task dialog', async () => {
    // Two cards already in Done, one of them created first (low position).
    const first = await createTask(project.id, alice.id, { title: 'First done' });
    await updateTask(project.id, first.id, alice.id, { status: 'DONE' });
    const second = await createTask(project.id, alice.id, { title: 'Second done' });
    await updateTask(project.id, second.id, alice.id, { status: 'DONE' });

    // A To Do card with a low position moves across without a drag position.
    const moved = await createTask(project.id, alice.id, { title: 'Moved from To Do' });
    expect(moved.position).toBe(1024);
    const after = await updateTask(project.id, moved.id, alice.id, { status: 'DONE' });

    const done = (await listTasks(project.id, alice.id)).filter((t) => t.status === 'DONE');
    expect(done.map((t) => t.title)).toEqual(['First done', 'Second done', 'Moved from To Do']);
    expect(after.position).toBeGreaterThan(second.position);
    expect(new Set(done.map((t) => t.position)).size).toBe(done.length);
  });

  it('keeps an explicit drag position when one is sent', async () => {
    const top = await createTask(project.id, alice.id, { title: 'Top' });
    const bottom = await createTask(project.id, alice.id, { title: 'Bottom' });
    const middle = await createTask(project.id, alice.id, { title: 'Middle' });

    const dragged = await updateTask(project.id, middle.id, alice.id, {
      status: 'IN_PROGRESS',
      position: 512,
    });
    expect(dragged.position).toBe(512);

    // A second card dragged between two cards keeps the midpoint it was given.
    const between = await updateTask(project.id, bottom.id, alice.id, { status: 'IN_PROGRESS', position: 256 });
    expect(between.position).toBe(256);
    const column = (await listTasks(project.id, alice.id)).filter((t) => t.status === 'IN_PROGRESS');
    expect(column.map((t) => t.title)).toEqual(['Bottom', 'Middle']);
    expect(top.status).toBe('TODO');
  });

  it('leaves the position alone when a task is edited without a column change', async () => {
    const task = await createTask(project.id, alice.id, { title: 'Stay put' });
    const edited = await updateTask(project.id, task.id, alice.id, { title: 'Renamed', priority: 'HIGH' });
    expect(edited.position).toBe(task.position);
  });

  it('renumbers a column instead of letting two cards share a position', async () => {
    // The board sends a midpoint computed from the last state the client saw, so
    // a stale tab can send a position another card already holds. Two cards
    // sharing a position have no defined order and can swap between loads.
    const first = await createTask(project.id, alice.id, { title: 'First' });
    await createTask(project.id, alice.id, { title: 'Second' });
    const third = await createTask(project.id, alice.id, { title: 'Third' });

    const moved = await updateTask(project.id, third.id, alice.id, { position: first.position });
    expect(moved.position).not.toBe(first.position);

    const column = (await listTasks(project.id, alice.id)).filter((t) => t.status === 'TODO');
    const positions = column.map((t) => t.position);
    expect(new Set(positions).size).toBe(column.length);
    // It kept the place the requested position pointed at: after First.
    expect(column.map((t) => t.title)).toEqual(['First', 'Third', 'Second']);

    // Renumbering is stable: reading the column again gives the same order.
    const again = (await listTasks(project.id, alice.id)).filter((t) => t.status === 'TODO');
    expect(again.map((t) => t.id)).toEqual(column.map((t) => t.id));
  });
});
