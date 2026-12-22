// The brief's "Facts to test", with the clock frozen at 16 December 2026, 12:00 UTC.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { dateTime, roughly, yearsBetween } from './dates';
import { FROZEN_NOW, catalogue } from './fixtures';
import { headline } from './headline';
import { arrival, starFacts } from './lookback';
import { passes } from './passes';
import { countWithin, nextNamed } from './stars';
import { AU, YR } from './units';
import { took } from './wording';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
});
afterAll(() => vi.useRealTimers());

const { stars, named } = catalogue();

describe('birthday 14 March 2002', () => {
  const birth = dateTime('2002-03-14');
  const marks = passes(birth, named);
  const after = (n: string) => took(marks.find((m) => m.n === n)!.r);
  const r = () => yearsBetween(birth, Date.now());

  it('passes the Moon, Sun, Mars and Jupiter after 1.4 seconds, 8, 17 and 41 minutes', () => {
    expect(after('the Moon')).toBe('1.4 seconds');
    expect(after('the Sun')).toBe('8 minutes');
    expect(after('Mars')).toBe('17 minutes');
    expect(after('Jupiter')).toBe('41 minutes');
  });

  it('passes Saturn, Uranus and Neptune after 1 h 16 min, 2 h 53 min and 4 h 16 min', () => {
    expect(after('Saturn')).toBe('1 hour 16 minutes');
    expect(after('Uranus')).toBe('2 hours 53 minutes');
    expect(after('Neptune')).toBe('4 hours 16 minutes');
  });

  it('passes Voyager 1, where it was in 2002, after 11 h 40 min', () => {
    expect(after('Voyager 1')).toBe('11 hours 40 minutes');
  });

  it('computes the passing order from the date', () => {
    expect(marks.filter((m) => m.r < 1e4).map((m) => m.n)).toEqual([
      'the Moon', 'the Sun', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Voyager 1', 'the edge of the Oort cloud',
      'Proxima Centauri', 'Sirius', 'Procyon', 'Altair', 'Vega', 'Arcturus', 'Capella', 'Aldebaran', 'Regulus',
    ]);
    // Then, far beyond where this light has got, the galaxies and clusters, nearest first.
    const beyond = marks.filter((m) => m.r >= 1e4);
    expect(beyond[0]!.n).toBe('the centre of the Milky Way');
    expect(beyond.map((m) => m.n)).toContain('the Andromeda Galaxy');
    expect(beyond.every((m, i) => !i || m.r >= beyond[i - 1]!.r)).toBe(true);
  });

  it('has passed 161 stars', () => {
    expect(countWithin(stars, r())).toBe(161);
  });

  it('says so in the stars view', () => {
    const h = headline({ D: 60, t: Date.now(), birth, marks, stars, named, voyager: 0 });
    expect(h.head).toBe('Your light has passed 161 stars');
    expect(h.sub.at(-1)).toContain('Next named star: Vega, around March 2027.');
  });

  it('reaches Vega next, around March 2027', () => {
    const vega = nextNamed(named, r())!;
    expect(vega.name).toBe('Vega');
    expect(roughly(birth + vega.d * YR, vega.d)).toBe('March 2027');
  });

  it('from Vega, Earth looks as it did in November 2001, 3 months before the light leaves', () => {
    const vega = named.find((s) => s.name === 'Vega')!;
    const f = starFacts(vega, Date.now(), true, [{ label: 'Your day', date: '2002-03-14' }]);
    expect(f.view).toBe('From Vega, Earth tonight looks as it did in November 2001. Your light won’t leave for another 3 months.');
    expect(f.seen).toBe('From Vega, Earth tonight looks as it did in November 2001.');
    expect(f.you).toBe('Your light won’t leave for another 3 months.');
    expect(f.facts[0]!.text).toBe(': this light gets here around March 2027.');
  });

  it('lists each star with whether the light has arrived', () => {
    const vega = named.find((s) => s.name === 'Vega')!, sirius = named.find((s) => s.name === 'Sirius')!;
    expect(arrival(vega.d, birth, Date.now())).toEqual({ arrived: false, text: 'Arrives around March 2027' });
    expect(arrival(sirius.d, birth, Date.now())).toEqual({ arrived: true, text: 'Reached around October 2010' });
    const far = named.find((s) => s.d > 30 && s.d < 40)!;
    expect(arrival(far.d, birth, Date.now()).text).toMatch(/^Arrives around \d{4}$/);
  });

  it('needs a fixed time of day: Saturn turns to 1 h 17 min at 17:32 UTC', () => {
    const at = (hour: number, n: string) => took(passes(birth + (hour - 12) * 3600e3, named).find((x) => x.n === n)!.r);
    for (const hour of [0, 6, 12, 18, 23.99]) {
      expect(at(hour, 'the Moon')).toBe('1.4 seconds');
      expect(at(hour, 'Mars')).toBe('17 minutes');
      expect(at(hour, 'Jupiter')).toBe('41 minutes');
    }
    expect(at(17.5, 'Saturn')).toBe('1 hour 16 minutes');
    expect(at(17.6, 'Saturn')).toBe('1 hour 17 minutes');
  });
});

describe('birthday 1 July 1990', () => {
  const birth = dateTime('1990-07-01');

  it('has passed 440 stars', () => {
    expect(countWithin(stars, yearsBetween(birth, Date.now()))).toBe(440);
  });

  it('passes star 441 about a day later, so the clock must be frozen to an instant', () => {
    const later = Date.UTC(2026, 11, 18, 2);
    expect(countWithin(stars, yearsBetween(birth, later))).toBe(441);
  });
});

it('the Oort cloud mark sits at 2,200 AU', () => {
  const m = passes(dateTime('2002-03-14'), named).find((x) => x.h === 'Into the Oort cloud')!;
  expect(m.r / AU).toBeCloseTo(2200);
});
