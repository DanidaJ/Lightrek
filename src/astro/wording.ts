import { LS } from './units';

/** Whole number with thousands separators: "234,255,953,484,087". */
export const nf = (n: number): string => Math.floor(n).toLocaleString('en-GB');

export const plural = (n: number, word: string): string =>
  nf(n) + ' ' + word + (Math.floor(n) === 1 ? '' : 's');

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** A span of years in words: "3 years", "3 months", "a few weeks". Sign is ignored. */
export function span(years: number): string {
  const y = Math.abs(years);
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
