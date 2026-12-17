import { dateTime } from '@/astro/dates';

const LONG = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "14 March 2002", for a stored date. */
export const longDate = (date: string): string => LONG.format(dateTime(date));

/** "25.0 ly", or "310 ly" once the decimal stops meaning anything. */
export const ly = (d: number): string => (d < 100 ? d.toFixed(1) : d.toFixed(0)) + ' ly';
