// The dashboard refreshes from live events; these tests pin which events must
// invalidate it. Before this helper existed the check was event.startsWith('task:'),
// so a member joining or leaving left the workload table stale.
import { describe, it, expect } from 'vitest';
import { affectsDashboard, shouldLeaveProject } from '@/lib/events';

describe('dashboard refresh events', () => {
  it('refreshes on every task event', () => {
    for (const e of ['task:created', 'task:updated', 'task:deleted']) {
      expect(affectsDashboard(e)).toBe(true);
    }
  });

  it('refreshes when a member joins or leaves, because workload changes', () => {
    expect(affectsDashboard('member:added')).toBe(true);
    expect(affectsDashboard('member:removed')).toBe(true);
  });

  it('refreshes when the project itself is renamed', () => {
    expect(affectsDashboard('project:updated')).toBe(true);
  });

  it('ignores events that cannot change the numbers', () => {
    expect(affectsDashboard('comment:added')).toBe(false);
    expect(affectsDashboard('project:access-revoked')).toBe(false);
    expect(affectsDashboard('task')).toBe(false);
  });
});

describe('leaving a project page', () => {
  it('leaves when the open project is deleted', () => {
    expect(shouldLeaveProject('project:deleted', { id: 'p1' }, 'p1')).toBe(true);
    expect(shouldLeaveProject('project:deleted', { id: 'p2' }, 'p1')).toBe(false);
  });

  it('leaves when this membership is revoked', () => {
    expect(shouldLeaveProject('project:access-revoked', { projectId: 'p1' }, 'p1')).toBe(true);
    expect(shouldLeaveProject('project:access-revoked', { projectId: 'p2' }, 'p1')).toBe(false);
  });

  it('stays for unrelated events or an empty payload', () => {
    expect(shouldLeaveProject('task:deleted', { id: 'p1' }, 'p1')).toBe(false);
    expect(shouldLeaveProject('project:deleted', null, 'p1')).toBe(false);
  });
});
