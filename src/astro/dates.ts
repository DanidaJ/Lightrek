import { EARTH_AGE } from './cosmos';
import { YR } from './units';
import { bigYears } from './wording';

/**
 * Dates are stored as plain `YYYY-MM-DD` strings. A date stands for 12:00 UTC on that day:
 * every real moment on that calendar day falls within 14 hours of it, and the birthday
 * never shifts with the reader's time zone. Everything shown is formatted in UTC as well.
 * Dates before 1582 are on the same (Gregorian) calendar, as if it had always been in use.
 *
 * A moment longer ago than any calendar is stored as so many years before today: "300000 years ago".
 */
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** The earliest day that may be typed as a date. Anything earlier is counted in years ago. */
export const MIN_DATE = '1000-01-01';
export const AGO_RE = /^([1-9]\d{0,9}) years ago$/;

/** The years of a moment counted back from today, or null for a dated one. */
export function agoOf(date: string): number | null {
  const m = AGO_RE.exec(date);
  return m ? Number(m[1]) : null;
}

/** The stored form of a moment so many years ago. */
export const agoDate = (years: number): string => `${Math.round(years)} years ago`;

/** "4,600 years ago", "66 million years ago". */
export const agoText = (years: number): string => bigYears(years) + ' ago';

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

/** A moment someone may enter: a real day from the year 1000 to today, or between 1 and 4.54 billion years ago, when Earth formed. */
export function isMomentDate(s: string, now: number = Date.now()): boolean {
  const n = agoOf(s);
  return n === null ? isRealDate(s) && s >= MIN_DATE && s <= todayLocal(now) : n <= EARTH_AGE;
}

/** When a moment's light left: noon UTC on its day, or so many years before `now`. */
export function momentTime(date: string, now: number = Date.now()): number {
  const n = agoOf(date);
  return n === null ? dateTime(date) : now - n * YR;
}

/** The earliest instant told as a date. Anything before it is told in years before now. */
export const EARLY = Date.UTC(1000, 0, 1);
const ago = (t: number): string => agoText((Date.now() - t) / YR);

const LONG = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "14 March 2002", for a stored date. */
export const longDate = (date: string): string => LONG.format(dateTime(date));

/** A moment's day in words: "14 March 2002", or "300,000 years ago". */
export function dayText(date: string): string {
  const n = agoOf(date);
  return n === null ? longDate(date) : agoText(n);
}

const MONTH_YEAR = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "March 2002", or for long ago "66 million years ago". */
export const monthYear = (t: number): string => (t < EARLY ? ago(t) : MONTH_YEAR.format(t));
/** "2002" */
export const yearOf = (t: number): string => (t < EARLY ? ago(t) : String(new Date(t).getUTCFullYear()));
/** "Mar 2002" */
export const shortMonthYear = (t: number): string => (t < EARLY ? ago(t) : monthYear(t).replace(/^(\w{3})\w*/, '$1'));

/**
 * How precisely to state a date reached by light over a star's distance `d` (light-years).
 * Distances are uncertain, so beyond 30 light-years only the year is given.
 */
export const roughly = (t: number, d: number): string => (d < 30 ? monthYear(t) : yearOf(t));

/** Years from instant `from` to instant `to`. */
export const yearsBetween = (from: number, to: number): number => (to - from) / YR;
