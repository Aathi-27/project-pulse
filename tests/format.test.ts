// Overdue is a calendar-day question, not an instant one: a due date is stored
// at 17:00 local on the chosen day, so a task due today is not late at 17:01
// today. These tests pin that boundary in the viewer's own timezone.
import { describe, it, expect } from 'vitest';
import { isOverdue, endOfLocalDay, formatDateTime } from '@/lib/format';

// Local-time constructors keep these assertions true in any timezone.
const dueToday = () => new Date(2026, 11, 24, 17, 0, 0).toISOString();

describe('overdue', () => {
  it('does not call a task overdue earlier on its own due day', () => {
    const lateAfternoon = new Date(2026, 11, 24, 18, 30);
    expect(isOverdue(dueToday(), 'TODO', lateAfternoon)).toBe(false);
    const lastMinute = new Date(2026, 11, 24, 23, 59, 59);
    expect(isOverdue(dueToday(), 'IN_PROGRESS', lastMinute)).toBe(false);
  });

  it('calls it overdue once the local day has ended', () => {
    const justAfterMidnight = new Date(2026, 11, 25, 0, 0, 1);
    expect(isOverdue(dueToday(), 'TODO', justAfterMidnight)).toBe(true);
    const nextWeek = new Date(2027, 0, 2, 9, 0);
    expect(isOverdue(dueToday(), 'IN_PROGRESS', nextWeek)).toBe(true);
  });

  it('never marks a done task overdue', () => {
    expect(isOverdue(dueToday(), 'DONE', new Date(2027, 0, 2, 9, 0))).toBe(false);
  });

  it('treats a missing or unreadable due date as not overdue', () => {
    expect(isOverdue(null, 'TODO', new Date(2027, 0, 2))).toBe(false);
    expect(isOverdue('not a date', 'TODO', new Date(2027, 0, 2))).toBe(false);
  });

  it('ends the day at the next local midnight', () => {
    const end = endOfLocalDay(new Date(2026, 11, 24, 17, 0));
    expect(end.getFullYear()).toBe(2026);
    expect(end.getMonth()).toBe(11);
    expect(end.getDate()).toBe(25);
    expect(end.getHours()).toBe(0);
    expect(end.getMinutes()).toBe(0);
  });
});

describe('timestamps in the feed', () => {
  it('shows the year for anything that is not the current year', () => {
    const now = new Date(2026, 11, 26, 10, 0);
    const lastYear = new Date(2025, 0, 4, 9, 12).toISOString();
    expect(formatDateTime(lastYear, now)).toContain('2025');
  });

  it('leaves the year out inside the current year, to keep the feed narrow', () => {
    const now = new Date(2026, 11, 26, 10, 0);
    const earlierThisYear = new Date(2026, 0, 4, 9, 12).toISOString();
    const shown = formatDateTime(earlierThisYear, now);
    expect(shown).not.toContain('2026');
    expect(shown).toMatch(/4/);
  });

  it('renders nothing for an unreadable timestamp instead of Invalid Date', () => {
    expect(formatDateTime('not a date', new Date(2026, 11, 26))).toBe('');
  });
});
