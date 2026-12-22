// Reading a date typed or pasted as day, month and year. Pure, so the field's rules are tested.
import { EARTH_AGE } from './cosmos';
import { MIN_DATE, isRealDate, todayLocal } from './dates';

export type Parts = { d: string; m: string; y: string };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A month from a number or the start of its English name: "3", "03", "Mar", "march". */
export function monthNumber(s: string): number | null {
  const t = s.trim().toLowerCase();
  if (/^\d{1,2}$/.test(t)) {
    const n = Number(t);
    return n >= 1 && n <= 12 ? n : null;
  }
  if (t.length < 3) return null;
  const i = MONTHS.findIndex((m) => t.startsWith(m));
  return i < 0 ? null : i + 1;
}

const pad = (n: number) => String(n).padStart(2, '0');
const parts = (d: number, m: number, y: number): Parts => ({ d: pad(d), m: pad(m), y: String(y) });

/** The order the reader's locale writes dates in, which is the order the fields are laid out in. */
export type Order = 'dmy' | 'mdy' | 'ymd';

export function localeOrder(locale?: string): Order {
  const p = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(0);
  const o = p.filter((x) => x.type === 'day' || x.type === 'month' || x.type === 'year').map((x) => x.type[0]).join('');
  return o === 'mdy' || o === 'ymd' ? o : 'dmy';
}

/**
 * A whole date pasted into any of the three fields: "2002-03-14", "14/03/2002", "14.3.2002",
 * "14 March 2002", "March 14, 2002", "20020314". Numbers are read in the fields' order (day first
 * unless the locale puts the month first), unless that can't be a date and the other order can
 * (03/14/2002 in a day-first locale). Years need four digits.
 */
export function parseDate(text: string, order: Order = 'dmy'): Parts | null {
  const s = text.trim().replace(/(\d)(st|nd|rd|th)\b/gi, '$1');
  let r: RegExpMatchArray | null;
  if ((r = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return parts(+r[3]!, +r[2]!, +r[1]!);
  if ((r = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return parts(+r[3]!, +r[2]!, +r[1]!);
  if ((r = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/))) {
    const a = +r[1]!, b = +r[2]!, y = +r[3]!;
    const [d, m] = order === 'mdy' ? [b, a] : [a, b];
    if (m <= 12) return parts(d, m, y);
    if (d <= 12) return parts(m, d, y);
    return null;
  }
  if ((r = s.match(/^(\d{1,2})[\s-]+([a-z]+)\.?,?[\s-]+(\d{4})$/i))) {
    const m = monthNumber(r[2]!);
    return m ? parts(+r[1]!, m, +r[3]!) : null;
  }
  if ((r = s.match(/^([a-z]+)\.?[\s-]+(\d{1,2}),?[\s-]+(\d{4})$/i))) {
    const m = monthNumber(r[1]!);
    return m ? parts(+r[2]!, m, +r[3]!) : null;
  }
  return null;
}

/** The stored form, `YYYY-MM-DD`, if the three parts make a real calendar date. */
export function toDate(p: Parts): string | null {
  const d = Number(p.d), m = monthNumber(p.m), y = Number(p.y);
  if (!/^\d{1,2}$/.test(p.d.trim()) || !m || !/^\d{4}$/.test(p.y.trim())) return null;
  const s = `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;
  return isRealDate(s) ? s : null;
}

/** Split a stored date back into the fields. */
export const fromDate = (s: string): Parts => {
  const [y = '', m = '', d = ''] = s.split('-');
  return { d, m, y };
};

/** What's wrong with the parts, in words, or null when they make a date someone may enter. */
export function dateProblem(p: Parts, now: number = Date.now()): string | null {
  if (!p.d.trim() || !p.m.trim() || !p.y.trim()) return 'Enter a day, month and year.';
  if (!/^\d{4}$/.test(p.y.trim())) return 'Enter the year in full, like 1985.';
  if (!monthNumber(p.m)) return 'The month should be 1 to 12.';
  const s = toDate(p);
  if (!s) return 'That day doesn’t exist.';
  if (s < MIN_DATE) return 'Before the year 1000, count back in years ago instead.';
  if (s > todayLocal(now)) return 'That’s still to come.';
  return null;
}

/** How long ago, as typed: a number and what it counts. */
export type Ago = { n: string; unit: AgoUnit };
export type AgoUnit = 'years' | 'thousand' | 'million' | 'billion';
export const AGO_UNITS: Readonly<Record<AgoUnit, number>> = { years: 1, thousand: 1e3, million: 1e6, billion: 1e9 };

/** The years an entry means, or null if it isn't a number of them. Commas and a decimal point are fine: "4.54", "300,000". */
export function agoYears(a: Ago): number | null {
  const t = a.n.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(t)) return null;
  return Math.round(Number(t) * AGO_UNITS[a.unit]);
}

/** An entry for a stored number of years, in the largest unit that keeps it a plain number. */
export function toAgo(years: number): Ago {
  const unit: AgoUnit = years >= 1e9 ? 'billion' : years >= 1e6 ? 'million' : years >= 1e5 ? 'thousand' : 'years';
  return { n: String(Number((years / AGO_UNITS[unit]).toPrecision(9))), unit };
}

/** What's wrong with how long ago, in words, or null when light from then can be followed. */
export function agoProblem(a: Ago): string | null {
  if (!a.n.trim()) return 'Enter how long ago.';
  const y = agoYears(a);
  if (y === null) return 'Enter a number, like 300.';
  if (y < 1) return 'Enter at least a year.';
  if (y > EARTH_AGE) return 'Earth is 4.54 billion years old: no light left it before then.';
  return null;
}
