// The dashboard refreshes from live events; these tests pin which events must
// invalidate it. Before this helper existed the check was event.startsWith('task:'),
// so a member joining or leaving left the workload table stale.
import { describe, it, expect } from 'vitest';
import { affectsDashboard } from '@/lib/events';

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
