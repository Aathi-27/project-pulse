export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** First instant of the day after `d`, in the viewer's local timezone. */
export function endOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
}

/** A due date is stored at 17:00 local on the chosen day (see dates.ts), so the
 *  day itself is the deadline: a task is overdue only once that local day has
 *  ended. Comparing the stored 17:00 instant with the clock marked a task due
 *  today as overdue from 17:01 today, hours before the day was over. */
export function isDueDatePast(dueDate: Date | null, status: string, now: Date): boolean {
  if (!dueDate || status === 'DONE') return false;
  if (Number.isNaN(dueDate.getTime())) return false;
  return now.getTime() >= endOfLocalDay(dueDate).getTime();
}

export function isOverdue(dueDate: string | null, status: string, now: Date = new Date()): boolean {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  return isDueDatePast(due, status, now);
}

export function initials(name: string): string {
  return name.split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
}
