// The trip must read well for anyone, not just the sample birthday, so most of this runs over a century of them.
import { describe, expect, it } from 'vitest';
import { dateTime } from './dates';
import { DWELL, HOLD, ageAt, beatAt, film } from './film';
import { FROZEN_NOW, catalogue } from './fixtures';
import { tripHeadline } from './headline';
import { passes } from './passes';
import { LS, YR } from './units';

const { named } = catalogue();
const ageOf = (date: string) => Math.max(86400, (FROZEN_NOW - dateTime(date)) / 1000);
const of = (date: string) => film(ageOf(date), passes(dateTime(date), named));
const when = (date: string, n: string) => of(date).passes.find((p) => p.mark.n === n)!.at;

const BIRTHDAYS = ['2026-12-16', '2026-12-09', '2026-11-20', '2025-03-03'];
for (let y = 1917; y < 2026; y++) BIRTHDAYS.push(`${y}-0${(y % 9) + 1}-1${y % 10}`);

describe('the trip, born 14 March 2002', () => {
  it('keeps the brief’s timings', () => {
    const at = (n: string) => when('2002-03-14', n);
    expect(at('the Moon')).toBeCloseTo(5, 0);
    expect(at('the Sun')).toBeGreaterThan(8.5);
    expect(at('Neptune')).toBeLessThan(15.5);
    expect(at('Voyager 1')).toBeGreaterThan(15.5);
    expect(at('the edge of the Oort cloud')).toBeLessThan(19);
    expect(at('Proxima Centauri')).toBeGreaterThan(19);
    expect(at('Altair')).toBeLessThan(27);
    // The picture is still at the Oort cloud when its caption goes up, not out among the stars.
    const oort = of('2002-03-14').beats.find((b) => b.marks[0]?.h)!;
    expect((of('2002-03-14').since(oort.at) * 1000) / YR).toBeLessThan(0.5);
    const f = of('2002-03-14');
    expect(f.pullBack).toBeCloseTo(27.6, 5);
    expect(f.end).toBeCloseTo(38.1, 5);
  });

  it('captions each thing in turn', () => {
    const heads = of('2002-03-14').beats.map((b) => tripHeadline(dateTime('2002-03-14'), b.marks).head);
    expect(heads).toEqual([
      'Your light leaves Earth', 'Past the Moon', 'Past the Sun', 'Past Mars', 'Past Jupiter', 'Past Saturn',
      'Past Uranus', 'Past Neptune and Voyager 1', 'Into the Oort cloud', 'Past Proxima Centauri', 'Past Sirius',
      'Past Procyon', 'Past Altair',
    ]);
  });
});

describe('the trip, for birthdays from 1917 to today', () => {
  it('runs the clock forwards from birth to today, and stops there', () => {
    for (const b of BIRTHDAYS) {
      const f = of(b), A = ageOf(b);
      let prev = 0;
      for (let e = 0; e <= f.end; e += 0.05) {
        const s = f.since(e);
        expect(s, `${b} at ${e}`).toBeGreaterThanOrEqual(prev);
        prev = s;
      }
      expect(f.since(HOLD)).toBe(0);
      expect(f.since(f.pullBack) / A, b).toBeCloseTo(1, 6);
      // At rest by then: the last fiftieth of a second moves the light by next to nothing.
      expect((A - f.since(f.pullBack - 0.02)) / A, b).toBeLessThan(5e-4);
    }
  });

  it('gives every caption time to be read, and announces nothing early or twice', () => {
    for (const b of BIRTHDAYS) {
      const f = of(b);
      const said: string[] = [];
      f.beats.forEach((beat, i) => {
        const next = f.beats[i + 1]?.at ?? f.pullBack;
        expect(next - beat.at, `${b} caption ${i}`).toBeGreaterThanOrEqual(DWELL - 1e-9);
        for (const m of beat.marks) {
          const at = f.passes.find((p) => p.mark === m)!.at;
          expect(beat.at, `${b} ${m.n}`).toBeGreaterThanOrEqual(at - 1e-9);
          expect(beat.at - at, `${b} ${m.n} is late`).toBeLessThan(2);
          said.push(m.n);
        }
        expect(beat.marks.length, `${b} caption ${i}`).toBeLessThanOrEqual(3);
      });
      expect(said).toEqual(f.passes.map((p) => p.mark.n));
    }
  });

  it('only passes what the light has reached', () => {
    for (const b of BIRTHDAYS) {
      const r = (ageOf(b) * 1000) / YR;
      for (const p of of(b).passes) {
        expect(p.mark.r).toBeLessThanOrEqual(r + 1e-9);
        expect(of(b).since(p.at) * LS / p.mark.r).toBeCloseTo(1, 6);
      }
    }
  });

  it('is about 40 seconds long, and shorter for a young child', () => {
    for (const b of BIRTHDAYS) {
      expect(of(b).end).toBeGreaterThan(26);
      expect(of(b).end).toBeLessThan(41.5);
    }
    expect(of('2026-12-09').end).toBeLessThan(of('2002-03-14').end - 4);
  });

  it('counts the age up among the stars, to today’s', () => {
    const run = (b: string) => {
      const f = of(b), out: number[] = [];
      for (let e = 0; e < f.end; e += 0.02) {
        const a = ageAt(f, e);
        if (a !== null && a !== out.at(-1)) out.push(a);
        if (a !== null) expect(beatAt(f, e).marks[0]?.h && e < beatAt(f, e).at + DWELL, `${b} at ${e}`).toBeFalsy();
      }
      return out;
    };
    for (const b of BIRTHDAYS) {
      const ages = run(b), now = Math.floor((ageOf(b) * 1000) / YR);
      ages.forEach((a, i) => i && expect(a).toBeGreaterThan(ages[i - 1]!));
      expect(ages.at(-1) ?? 0, b).toBe(now);
    }
    expect(run('2002-03-14')[0]).toBeLessThan(7);
    expect(run('2024-01-01').at(-1)).toBe(2);
  });

  it('finds the caption for any instant', () => {
    const f = of('2002-03-14');
    expect(beatAt(f, 0).marks).toEqual([]);
    expect(beatAt(f, 8.9).marks.map((m) => m.n)).toEqual(['the Sun']);
    expect(beatAt(f, 99)).toBe(f.beats.at(-1));
  });
});
