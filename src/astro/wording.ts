import { LS } from './units';

/** Whole number with thousands separators: "234,255,953,484,087". */
export const nf = (n: number): string => Math.floor(n).toLocaleString('en-GB');

const UNITS = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']] as const;

/** A large number the way it's said: "234 trillion", "2.6 billion". */
export function big(n: number): string {
  const [size, name] = UNITS.find(([s]) => n >= s) ?? [1, ''];
  const v = n / size;
  return name ? `${v < 10 ? v.toFixed(1) : nf(Math.round(v))} ${name}` : nf(n);
}

/** Text as it should be read out: long numbers rounded, not recited digit by digit. */
export const aloud = (s: string): string => s.replace(/\d{1,3}(?:,\d{3}){2,}/g, (n) => 'about ' + big(Number(n.replaceAll(',', ''))));

export const plural = (n: number, word: string): string =>
  nf(n) + ' ' + word + (Math.floor(n) === 1 ? '' : 's');

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Millions and billions to three figures, the way they're said: "66 million", "201 million", "4.54 billion". */
export function said(n: number): string {
  const [size, name] = n >= 1e9 ? [1e9, 'billion'] : [1e6, 'million'];
  return `${Number((n / size).toPrecision(3))} ${name}`;
}

/** A number of years in words: "1 year", "4,600 years", "300,000 years", "66 million years". */
export function bigYears(years: number): string {
  const n = Math.round(Math.abs(years));
  return n < 1e6 ? plural(n, 'year') : said(n) + ' years';
}

/** A distance's number: "4.2", "960.3", "26,700", "2.45 million". Three figures from a thousand up. */
export function farness(r: number): string {
  if (r < 1000) return r.toFixed(1);
  return r < 1e6 ? nf(Number(r.toPrecision(3))) : said(r);
}

/** A distance in light-years: "4.2 light-years", "26,700 light-years", "5.39 billion light-years". */
export const lightYears = (r: number): string => (r < 0.1 ? 'less than a tenth of a light-year' : farness(r) + ' light-years');

/** A span of years in words: "3 years", "3 months", "a few weeks", "66 million years". Sign is ignored. */
export function span(years: number): string {
  const y = Math.abs(years);
  if (y >= 1e6) return bigYears(y);
  if (y >= 1) return plural(y, 'year');
  const m = Math.floor(y * 12);
  return m >= 1 ? plural(m, 'month') : 'a few weeks';
}

/** How long light takes to cross `ly` light-years: "1.4 seconds", "1 hour 16 minutes", "25 years". */
export function took(ly: number): string {
  const s = ly / LS;
  if (s < 60) return s.toFixed(1) + ' seconds';
  if (s < 3600) return plural(Math.round(s / 60), 'minute');
  if (s < 82800) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return plural(h, 'hour') + (m ? ' ' + plural(m, 'minute') : '');
  }
  if (s < 5e6) return plural(Math.round(s / 86400), 'day');
  return span(ly);
}
