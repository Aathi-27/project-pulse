// Which live events change what a page shows. Kept as plain functions so the
// wiring is testable without rendering a component.

/** The dashboard shows task numbers, per-member workload and the project name,
 *  so a membership change or a rename invalidates it just as a task edit does.
 *  Refreshing only on task events left the workload table showing a member who
 *  had already been removed, or missing one who had just joined. */
export function affectsDashboard(event: string): boolean {
  return event.startsWith('task:') || event.startsWith('member:') || event === 'project:updated';
}

/** Whether a live event means the open project is gone or no longer ours, so
 *  the page should leave instead of sitting on data it can no longer act on.
 *  A deleted project used to leave every other member's board open, and every
 *  action on it then failed with a 404 until they navigated away themselves. */
export function shouldLeaveProject(event: string, payload: unknown, projectId: string): boolean {
  const data = (payload ?? {}) as { id?: unknown; projectId?: unknown };
  if (event === 'project:deleted') return data.id === projectId;
  if (event === 'project:access-revoked') return data.projectId === projectId;
  return false;
}
