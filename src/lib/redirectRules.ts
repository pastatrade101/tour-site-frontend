/** Dates of a redirect, as the CMS shows and edits them. The API applies the same rule (redirects.service.ts). */
export type RedirectDates = { is_active?: boolean; starts_at?: string | null; ends_at?: string | null };
export type RedirectState = 'active' | 'scheduled' | 'ended' | 'inactive';

export const STATE_LABELS: Record<RedirectState, string> = { active: 'Active', scheduled: 'Scheduled', ended: 'Ended', inactive: 'Inactive' };

const at = (value: string | null | undefined): number | null => {
  const time = value ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? null : time;
};

export const stateOf = (rule: RedirectDates, now = Date.now()): RedirectState => {
  if (rule.is_active === false) return 'inactive';
  const starts = at(rule.starts_at);
  const ends = at(rule.ends_at);
  if (ends !== null && ends <= now) return 'ended';
  return starts !== null && starts > now ? 'scheduled' : 'active';
};

const two = (value: number) => String(value).padStart(2, '0');

/** A saved moment as a date-and-time field wants it: the editor's own clock, without seconds. */
export const toLocalInput = (value: string | null | undefined): string => {
  const time = at(value);
  if (time === null) return '';
  const d = new Date(time);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
};

/**
 * The moment to save for a date field: null when empty, undefined when it cannot
 * be a real date (a year typed with six digits), and the saved moment itself when
 * nobody changed the field, so its seconds are not lost.
 */
export const editedWhen = (text: string, saved: string | null | undefined): string | null | undefined => {
  if (!text) return null;
  if (saved && text === toLocalInput(saved)) return saved;
  return fromLocalInput(text) ?? undefined;
};

/** What was typed, as a moment with its time zone. Null when the field is empty. */
export const fromLocalInput = (value: string): string | null => {
  const time = at(value);
  return time === null ? null : new Date(time).toISOString();
};

/**
 * A date from a CSV cell: a moment, null for an empty cell, undefined when it
 * cannot be read. Only year-first dates: 03/04/2026 means two different days.
 */
export const readWhen = (cell: string): string | null | undefined => {
  const text = cell.trim();
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?$/.test(text)) return undefined;
  // The browser would quietly turn 31 June into 1 July.
  const [year, month, day] = text.slice(0, 10).split('-').map(Number);
  if (new Date(Date.UTC(year, month - 1, day)).getUTCDate() !== day) return undefined;
  // A plain day means midnight where the editor is, not in London.
  const time = at(text.length === 10 ? `${text}T00:00` : text);
  return time === null ? undefined : new Date(time).toISOString();
};

/** Why these dates cannot be saved, or null. */
export const datesProblem = (code: number, startsAt: string | null, endsAt: string | null): string | null => {
  const starts = at(startsAt);
  const ends = at(endsAt);
  if (ends === null) return null;
  if (starts !== null && ends <= starts) return 'The end must be after the start.';
  if (code === 301 || code === 308) return 'A redirect with an end date must be temporary (302 or 307).';
  return null;
};

export const showWhen = (value: string | null | undefined): string => {
  const time = at(value);
  return time === null ? '' : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(time);
};
