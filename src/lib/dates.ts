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
  const d = new Date(`${value}T17:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}
