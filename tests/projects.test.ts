import { describe, it, expect, beforeEach } from 'vitest';
import {
  createProject, listProjects, getProject, updateProject, addMember, removeMember,
} from '@/lib/services/projects';
import { createTask, listTasks, updateTask } from '@/lib/services/tasks';
import { getUserOverview } from '@/lib/services/dashboard';
import { listActivities } from '@/lib/services/activities';
import { resetDb, makeUser, makeProject } from './helpers';

describe('project management', () => {
  let alice: { id: string }, bob: { id: string }, project: { id: string };

  beforeEach(async () => {
    await resetDb();
    alice = await makeUser('Alice', 'alice@example.com');
    bob = await makeUser('Bob', 'bob@example.com');
    project = await makeProject(alice.id);
    await addMember(project.id, alice.id, { email: 'bob@example.com' });
  });

  it('removing a member unassigns their tasks and locks them out', async () => {
    const { project: full } = await getProject(project.id, alice.id);
    const bobMembership = full.members.find((m) => m.userId === bob.id)!;
    const task = await createTask(project.id, alice.id, { title: 'Write docs', assigneeId: bob.id });

    const removed = await removeMember(project.id, alice.id, bobMembership.id);
    expect(removed.userId).toBe(bob.id);

    // Nothing left pointing at a non-member.
    const tasks = await listTasks(project.id, alice.id);
    expect(tasks.find((t) => t.id === task.id)?.assigneeId).toBeNull();

    // Bob is treated like any other outsider now: 404, not 403.
    await expect(listTasks(project.id, bob.id)).rejects.toMatchObject({ status: 404 });

    const activity = await listActivities(project.id, alice.id);
    expect(activity.some((a) => a.type === 'MEMBER_REMOVED')).toBe(true);
  });

  it('moves a project up the list when work happens in it', async () => {
    // The list is ordered by "recently touched", and task work is the activity
    // that means touched. It used to only move on a rename, because Prisma
    // bumps updatedAt on the Project row alone.
    const older = await createProject(alice.id, { name: 'Older', description: '' });
    await new Promise((r) => setTimeout(r, 5));
    const newer = await createProject(alice.id, { name: 'Newer', description: '' });

    let order = (await listProjects(alice.id)).map((p) => p.id);
    expect(order.indexOf(newer.id)).toBeLessThan(order.indexOf(older.id));

    await new Promise((r) => setTimeout(r, 5));
    await createTask(older.id, alice.id, { title: 'New work' });

    order = (await listProjects(alice.id)).map((p) => p.id);
    expect(order.indexOf(older.id)).toBeLessThan(order.indexOf(newer.id));
  });

  it('refuses to remove the project owner', async () => {
    const { project: full } = await getProject(project.id, alice.id);
    const ownerMembership = full.members.find((m) => m.userId === alice.id)!;
    await expect(removeMember(project.id, alice.id, ownerMembership.id))
      .rejects.toMatchObject({ status: 400 });
  });

  it('lists projects with member, task and completion counts', async () => {
    const done = await createTask(project.id, alice.id, { title: 'Ship it' });
    await createTask(project.id, alice.id, { title: 'Polish' });
    await updateTask(project.id, done.id, alice.id, { status: 'DONE' });

    const [listed] = await listProjects(alice.id);
    expect(listed.memberCount).toBe(2);
    expect(listed.taskCount).toBe(2);
    expect(listed.doneCount).toBe(1);
    expect(listed.completion).toBe(50);
    expect(listed.role).toBe('OWNER');
  });

  it('updating project details records activity', async () => {
    await updateProject(project.id, alice.id, { name: 'Renamed Project' });
    const { project: renamed } = await getProject(project.id, alice.id);
    expect(renamed.name).toBe('Renamed Project');
    const activity = await listActivities(project.id, alice.id);
    expect(activity.some((a) => a.type === 'PROJECT_UPDATED')).toBe(true);
  });

  it('aggregates a user overview across every project they belong to', async () => {
    // Alice's own project: one done, one open overdue.
    const doneTask = await createTask(project.id, alice.id, { title: 'Done task' });
    await updateTask(project.id, doneTask.id, alice.id, { status: 'DONE' });
    await createTask(project.id, alice.id, {
      title: 'Overdue task',
      dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    });

    // Bob's project that Alice joins: one open task.
    const bobsProject = await makeProject(bob.id, 'Bob Project');
    await addMember(bobsProject.id, bob.id, { email: 'alice@example.com' });
    await createTask(bobsProject.id, bob.id, { title: 'Bob task', assigneeId: alice.id });

    const overview = await getUserOverview(alice.id);
    expect(overview.totalProjects).toBe(2);
    expect(overview.totalTasks).toBe(3);
    expect(overview.byStatus.DONE).toBe(1);
    expect(overview.completed).toBe(1);
    expect(overview.completionPct).toBe(33);
    expect(overview.overdue).toBe(1);
  });

  it('lists the most recently touched project first', async () => {
    // The list is a work surface: the project someone just worked in belongs on
    // top, not the one they happened to join first.
    const older = await createProject(alice.id, { name: 'Older' });
    const newer = await createProject(alice.id, { name: 'Newer' });
    const order = async () =>
      (await listProjects(alice.id)).map((p) => p.name).filter((n) => n.startsWith('Older') || n === 'Newer');

    expect(await order()).toEqual(['Newer', 'Older']);

    await updateProject(older.id, alice.id, { name: 'Older, edited' });
    expect(await order()).toEqual(['Older, edited', 'Newer']);

    await updateProject(newer.id, alice.id, { description: 'touched' });
    expect(await order()).toEqual(['Newer', 'Older, edited']);
  });
});
