import { describe, expect, it } from 'vitest';
import { agoDate, agoOf, dateTime, dayText, isMomentDate, isRealDate, isoDate, momentTime, monthYear, roughly, shortMonthYear, todayLocal } from './dates';
import { YR } from './units';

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

  it('accepts only real dates from the year 1000 up to today, or up to 4.54 billion years ago', () => {
    const now = Date.UTC(2026, 11, 16, 12);
    expect(isRealDate('2002-02-29')).toBe(false);
    expect(isRealDate('2000-02-29')).toBe(true);
    expect(isMomentDate('0999-12-31', now)).toBe(false);
    expect(isMomentDate('1000-01-01', now)).toBe(true);
    expect(isMomentDate('1066-10-14', now)).toBe(true);
    expect(isMomentDate('300000 years ago', now)).toBe(true);
    expect(isMomentDate('4540000000 years ago', now)).toBe(true);
    expect(isMomentDate('4540000001 years ago', now)).toBe(false);
    expect(isMomentDate('0 years ago', now)).toBe(false);
    expect(isMomentDate(todayLocal(now), now)).toBe(true);
    expect(isMomentDate('2030-01-01', now)).toBe(false);
    expect(isMomentDate('14/03/2002', now)).toBe(false);
  });

  it('counts long ago back from now, and says it in words', () => {
    const now = Date.UTC(2026, 11, 16, 12);
    expect(agoOf('201000000 years ago')).toBe(201_000_000);
    expect(agoOf('2002-03-14')).toBeNull();
    expect(momentTime('300000 years ago', now)).toBe(now - 300_000 * YR);
    expect(momentTime('2002-03-14', now)).toBe(dateTime('2002-03-14'));
    expect(dayText('300000 years ago')).toBe('300,000 years ago');
    expect(dayText('201000000 years ago')).toBe('201 million years ago');
    expect(dayText('4540000000 years ago')).toBe('4.54 billion years ago');
    expect(dayText('1066-10-14')).toBe('14 October 1066');
    expect(agoDate(66e6)).toBe('66000000 years ago');
    // Before the year 1000, an instant is told in years before now.
    expect(monthYear(Date.now() - 66e6 * YR)).toBe('66 million years ago');
    expect(monthYear(dateTime('1066-10-14'))).toBe('October 1066');
  });
});
