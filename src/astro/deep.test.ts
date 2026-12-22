// Days long before records: light that has left the Milky Way, and the stretching of space on the way.
import { describe, expect, it } from 'vitest';
import { FAR_MARKS, MILKY_WAY } from './beyond';
import { AGE, EARTH_AGE, reach, travel } from './cosmos';
import { momentTime } from './dates';
import { DWELL, film } from './film';
import { FROZEN_NOW, catalogue } from './fixtures';
import { UNIVERSE_D, headline } from './headline';
import { passes } from './passes';
import { asText, summary } from './summary';
import { YR } from './units';

const { stars, named } = catalogue();
const JURASSIC = '201000000 years ago', HUMANS = '300000 years ago', FORMED = '4540000000 years ago';
const born = (date: string) => momentTime(date, FROZEN_NOW);
const marksOf = (date: string) => passes(born(date), named, true, FROZEN_NOW);
const filmOf = (date: string) => film((FROZEN_NOW - born(date)) / 1000, marksOf(date));

describe('how far light gets as space stretches', () => {
  it('is the years travelled while that makes no difference', () => {
    expect(reach(26_700)).toBe(26_700);
    expect(travel(87_000)).toBe(87_000);
  });

  it('matches the standard model for old light', () => {
    // Flat ΛCDM, Planck 2018: the universe is 13.8 billion years old, and light from Earth's formation
    // is now about 5.4 billion light-years out.
    expect(AGE / 1e9).toBeCloseTo(13.79, 1);
    expect(reach(EARTH_AGE) / 1e9).toBeCloseTo(5.39, 1);
    expect(reach(1e9)).toBeGreaterThan(1e9);
    for (const ly of [2e5, 5e7, 2e9, 2e10]) expect(reach(travel(ly)) / ly).toBeCloseTo(1, 4);
  });
});

describe('what light from long ago passes', () => {
  it('names no planet positions, nor stars where they were then', () => {
    const marks = marksOf(JURASSIC).map((m) => m.n);
    expect(marks.slice(0, 3)).toEqual(['the Moon', 'the Sun', 'the planets']);
    expect(marks).not.toContain('Neptune');
    expect(marks).not.toContain('Sirius');
    expect(marks).toContain('the Virgo Cluster');
  });

  it('passes no Moon or Oort cloud before they formed', () => {
    const marks = marksOf(FORMED).map((m) => m.n);
    expect(marks).not.toContain('the Moon');
    expect(marks).not.toContain('the edge of the Oort cloud');
    expect(marks[0]).toBe('the Sun');
  });

  it('keeps the landmarks beyond the Milky Way in order of distance', () => {
    const r = FAR_MARKS.map((m) => m.r);
    expect([...r].sort((a, b) => a - b)).toEqual(r);
    expect(FAR_MARKS[1]!.r).toBe(MILKY_WAY.edge);
  });
});

describe('the trip for light that has left the Milky Way', () => {
  it('goes from landmark to landmark, and never captions one much after the light has passed it', () => {
    for (const date of [HUMANS, '66000000 years ago', JURASSIC, FORMED]) {
      const f = filmOf(date);
      for (const b of f.beats.slice(1)) {
        const first = f.passes.find((p) => p.mark === b.marks[0])!;
        expect(b.at - first.at, `${date}: ${b.marks[0]!.n}`).toBeLessThanOrEqual(DWELL + 1e-9);
      }
      expect(f.end).toBeLessThan(70);
    }
  });

  it('reaches today, and every landmark within reach', () => {
    const f = filmOf(JURASSIC);
    expect((f.since(f.end) * 1000) / YR / 2.01e8).toBeCloseTo(1, 5);
    const passed = f.passes.map((p) => p.mark.n);
    expect(passed).toContain('the Andromeda Galaxy');
    expect(passed).toContain('the Hydra Cluster');
    expect(passed).not.toContain('the Coma Cluster');
  });

  it('says where the light is out among the galaxies', () => {
    const at = (date: string) => headline({ D: UNIVERSE_D * 2, t: FROZEN_NOW, birth: born(date), marks: marksOf(date), stars, named, voyager: 0 });
    expect(at(JURASSIC).head).toBe('Your light is 202 million light-years out');
    expect(at(JURASSIC).sub.join('')).toBe('It has passed the Hydra Cluster, about 190 million light-years from Earth.');
    expect(at(FORMED).sub.join('')).toContain('space has stretched while it went');
    expect(at(HUMANS).sub.join('')).toMatch(/^Your light has gone 300,000 light-years, past the Magellanic Clouds\./);
    expect(at('2002-03-14').sub.join('')).toMatch(/still inside the Milky Way\.$/);
  });
});

describe('long ago, in words', () => {
  it('tells how long the light took to each landmark, and what is next', () => {
    const s = asText(summary([{ label: 'The Jurassic period', date: JURASSIC }], stars, FROZEN_NOW));
    expect(s).toContain('Your light left Earth 201 million years ago.');
    expect(s).toContain('The Andromeda Galaxy, about 2.45 million light-years away: after about 2.45 million years');
    expect(s).toContain('Next, the Norma Cluster');
    expect(s).not.toMatch(/undefined|NaN|Neptune/);
  });
});
