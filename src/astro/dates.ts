import { YR } from './units';

/**
 * Dates are stored as plain `YYYY-MM-DD` strings. A date stands for 12:00 UTC on that day:
 * every real moment on that calendar day falls within 14 hours of it, and the birthday
 * never shifts with the reader's time zone. Everything shown is formatted in UTC as well.
 */
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MIN_DATE = '1916-01-01';

export function dateTime(date: string): number {
  const [y = NaN, m = NaN, d = NaN] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12);
}

/** The UTC calendar date of an instant. */
export const isoDate = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** True for a real calendar date in `YYYY-MM-DD` form. */
export const isRealDate = (s: string): boolean => DATE_RE.test(s) && isoDate(dateTime(s)) === s;

/** Today's date where the reader is: the latest date a moment may have. */
export function todayLocal(now: number = Date.now()): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A date someone may enter: real, not before 1916 and not after today. */
export const isMomentDate = (s: string, now: number = Date.now()): boolean =>
  isRealDate(s) && s >= MIN_DATE && s <= todayLocal(now);

const LONG = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "14 March 2002", for a stored date. */
export const longDate = (date: string): string => LONG.format(dateTime(date));

const MONTH_YEAR = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "March 2002" */
export const monthYear = (t: number): string => MONTH_YEAR.format(t);
/** "2002" */
export const yearOf = (t: number): string => String(new Date(t).getUTCFullYear());
/** "Mar 2002" */
export const shortMonthYear = (t: number): string => monthYear(t).replace(/^(\w{3})\w*/, '$1');

/**
 * How precisely to state a date reached by light over a star's distance `d` (light-years).
 * Distances are uncertain, so beyond 30 light-years only the year is given.
 */
export const roughly = (t: number, d: number): string => (d < 30 ? monthYear(t) : yearOf(t));

/** Years from instant `from` to instant `to`. */
export const yearsBetween = (from: number, to: number): number => (to - from) / YR;
