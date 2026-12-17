import { describe, expect, it } from 'vitest';
import { dateProblem, fromDate, localeOrder, monthNumber, parseDate, toDate } from './dateEntry';
import { FROZEN_NOW } from './fixtures';

describe('date entry', () => {
  it('reads months as numbers or names', () => {
    expect(monthNumber('3')).toBe(3);
    expect(monthNumber('03')).toBe(3);
    expect(monthNumber('Mar')).toBe(3);
    expect(monthNumber('september')).toBe(9);
    expect(monthNumber('13')).toBeNull();
    expect(monthNumber('ma')).toBeNull();
  });

  it('reads pasted dates in the common forms', () => {
    const march14 = { d: '14', m: '03', y: '2002' };
    for (const s of ['2002-03-14', '2002/3/14', '14/03/2002', '14.3.2002', '14-03-2002', '14 March 2002', '14th Mar 2002', 'March 14, 2002', 'Mar 14 2002', '20020314', ' 14/3/2002 '])
      expect(parseDate(s), s).toEqual(march14);
  });

  it('reads numbers day first, unless only month first makes sense', () => {
    expect(parseDate('03/04/2002')).toEqual({ d: '03', m: '04', y: '2002' });
    expect(parseDate('03/14/2002')).toEqual({ d: '14', m: '03', y: '2002' });
    expect(parseDate('13/14/2002')).toBeNull();
    expect(parseDate('14/3/02')).toBeNull();
    expect(parseDate('hello')).toBeNull();
  });

  it('follows the locale: month first where the fields are laid out that way', () => {
    expect(localeOrder('en-GB')).toBe('dmy');
    expect(localeOrder('en-US')).toBe('mdy');
    expect(localeOrder('ja-JP')).toBe('ymd');
    expect(parseDate('03/04/2002', 'mdy')).toEqual({ d: '04', m: '03', y: '2002' });
    expect(parseDate('14/03/2002', 'mdy')).toEqual({ d: '14', m: '03', y: '2002' });
  });

  it('turns the fields into a stored date, and back', () => {
    expect(toDate({ d: '1', m: '7', y: '1990' })).toBe('1990-07-01');
    expect(toDate({ d: '29', m: '2', y: '2001' })).toBeNull();
    expect(toDate({ d: '14', m: 'mar', y: '2002' })).toBe('2002-03-14');
    expect(fromDate('1971-11-20')).toEqual({ d: '20', m: '11', y: '1971' });
  });

  it('says what is wrong, in words', () => {
    expect(dateProblem({ d: '', m: '3', y: '2002' }, FROZEN_NOW)).toMatch(/day, month and year/);
    expect(dateProblem({ d: '14', m: '3', y: '02' }, FROZEN_NOW)).toMatch(/in full/);
    expect(dateProblem({ d: '14', m: '13', y: '2002' }, FROZEN_NOW)).toMatch(/1 to 12/);
    expect(dateProblem({ d: '31', m: '4', y: '2002' }, FROZEN_NOW)).toMatch(/doesn’t exist/);
    expect(dateProblem({ d: '1', m: '1', y: '1900' }, FROZEN_NOW)).toMatch(/1916/);
    expect(dateProblem({ d: '1', m: '1', y: '2027' }, FROZEN_NOW)).toMatch(/still to come/);
    expect(dateProblem({ d: '14', m: '3', y: '2002' }, FROZEN_NOW)).toBeNull();
  });
});
