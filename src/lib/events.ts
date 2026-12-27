// Which live events change what a page shows. Kept as plain functions so the
// wiring is testable without rendering a component.

/** The dashboard shows task numbers, per-member workload and the project name,
 *  so a membership change or a rename invalidates it just as a task edit does.
 *  Refreshing only on task events left the workload table showing a member who
 *  had already been removed, or missing one who had just joined. */
export function affectsDashboard(event: string): boolean {
  return event.startsWith('task:') || event.startsWith('member:') || event === 'project:updated';
}
