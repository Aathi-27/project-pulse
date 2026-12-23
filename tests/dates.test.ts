import { describe, it, expect } from 'vitest';
import { toDateInputValue, fromDateInputValue } from '@/lib/dates';

describe('due-date conversion', () => {
  it('shows the same calendar day it was saved with, whatever the timezone', () => {
    // 17:00 local is what the picker stores, so the UTC instant can fall on a
    // different calendar day. Reading the date back must not drift.
    const days = ['2026-01-01', '2026-03-29', '2026-06-15', '2026-12-20', '2026-12-31'];
    for (const day of days) {
      const stored = fromDateInputValue(day);
      expect(stored).toBeTruthy();
      expect(toDateInputValue(stored)).toBe(day);
    }
  });

  it('survives repeated open-and-save cycles without drifting a day', () => {
    let day = '2026-12-20';
    for (let i = 0; i < 10; i += 1) {
      const stored = fromDateInputValue(day);
      const reopened = toDateInputValue(stored);
      expect(reopened).toBe(day);
      day = reopened;
    }
  });

  it('stores the due date as 17:00 local on that day', () => {
    const stored = fromDateInputValue('2026-12-20');
    const d = new Date(stored as string);
    expect(d.getHours()).toBe(17);
    expect(d.getMinutes()).toBe(0);
    expect(d.getDate()).toBe(20);
    expect(d.getMonth()).toBe(11);
    expect(d.getFullYear()).toBe(2026);
  });

  it('rejects a day that does not exist instead of rolling it forward', () => {
    // new Date('2026-02-30T17:00:00') is March 2 and '2027-02-29' is March 1,
    // so these would have stored a due date a day or two off the one chosen.
    expect(fromDateInputValue('2026-02-30')).toBeNull();
    expect(fromDateInputValue('2026-04-31')).toBeNull();
    expect(fromDateInputValue('2027-02-29')).toBeNull();
    expect(fromDateInputValue('2026-13-01')).toBeNull();
    expect(fromDateInputValue('2026-00-10')).toBeNull();
    // A real leap day is still a valid due date.
    expect(toDateInputValue(fromDateInputValue('2028-02-29'))).toBe('2028-02-29');
  });

  it('treats a cleared or malformed date as no due date', () => {
    expect(fromDateInputValue('')).toBeNull();
    expect(fromDateInputValue(null)).toBeNull();
    expect(fromDateInputValue(undefined)).toBeNull();
    expect(fromDateInputValue('not-a-date')).toBeNull();
    expect(toDateInputValue(null)).toBe('');
    expect(toDateInputValue('')).toBe('');
    expect(toDateInputValue('not-a-date')).toBe('');
  });
});
