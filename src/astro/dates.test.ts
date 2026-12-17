import { describe, expect, it } from 'vitest';
import { dateTime, isMomentDate, isRealDate, isoDate, monthYear, roughly, shortMonthYear, todayLocal } from './dates';

describe('dates', () => {
  it('runs in the time zone the runner asked for', () => {
    if (process.env.TZ) expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(process.env.TZ);
  });

  it('reads a date as 12:00 UTC that day, in every time zone', () => {
    expect(new Date(dateTime('2002-03-14')).toISOString()).toBe('2002-03-14T12:00:00.000Z');
    expect(isoDate(dateTime('1971-11-20'))).toBe('1971-11-20');
  });

  it('formats in UTC, so a birthday never shifts', () => {
    expect(monthYear(dateTime('2002-03-01'))).toBe('March 2002');
    expect(monthYear(dateTime('2002-03-31'))).toBe('March 2002');
    expect(shortMonthYear(dateTime('2002-03-14'))).toBe('Mar 2002');
  });

  it('gives only the year beyond 30 light-years', () => {
    const t = dateTime('2027-03-31');
    expect(roughly(t, 25)).toBe('March 2027');
    expect(roughly(t, 30)).toBe('2027');
  });

  it('accepts only real dates from 1916 up to today', () => {
    const now = Date.UTC(2026, 11, 16, 12);
    expect(isRealDate('2002-02-29')).toBe(false);
    expect(isRealDate('2000-02-29')).toBe(true);
    expect(isMomentDate('1915-12-31', now)).toBe(false);
    expect(isMomentDate('1916-01-01', now)).toBe(true);
    expect(isMomentDate(todayLocal(now), now)).toBe(true);
    expect(isMomentDate('2030-01-01', now)).toBe(false);
    expect(isMomentDate('14/03/2002', now)).toBe(false);
  });
});
