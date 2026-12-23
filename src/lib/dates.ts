// Due-date helpers.
// A due date is stored as an instant (17:00 local on the chosen day), so the
// calendar day has to be read back in the user's own timezone. Slicing the
// ISO string would take the UTC date: west of UTC-7 that turns 17:00 local
// into the next UTC day, which shifts the due date by a day on every reopen
// and pushes it one more day on every save.

/** Calendar date for an <input type="date">, in the user's local timezone. */
export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** The instant stored for a calendar date: 17:00 local on that day. */
export function fromDateInputValue(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(`${value}T17:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  // The Date constructor rolls an impossible day forward instead of rejecting
  // it: 2026-02-30 becomes March 2 and 2027-02-29 becomes March 1. Storing that
  // would silently move the due date to a day nobody picked, so a day only
  // counts if it survives the round trip.
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d.toISOString();
}
