import { describe, expect, it } from 'vitest';
import { YR } from '@/astro/units';
import { World } from './world';

const NOW = Date.UTC(2026, 11, 16, 12);
/** Light-seconds, from light-years. */
const ls = (ly: number) => (ly * YR) / 1000;

describe('the light’s first seconds', () => {
  it('grows smoothly for a day billions of years ago, not in jumps', () => {
    const w = new World();
    w.times = [NOW - 4.54e9 * YR, Date.UTC(2002, 2, 14)];
    // On the trip, the instant is set from the time since the light left: 0.2 s apart is 0.2 light-seconds apart.
    const out = [0.2, 0.4, 1.3, 2.6].map((s) => {
      w.since(s * 1000);
      return ls(w.R(0));
    });
    expect(out[0]).toBeCloseTo(0.2, 6);
    expect(out[1]).toBeCloseTo(0.4, 6);
    expect(out[2]).toBeCloseTo(1.3, 6);
    expect(out[3]).toBeCloseTo(2.6, 6);
    expect(w.elapsed()).toBe(2600);
    // A later moment's light hasn't left yet.
    expect(w.R(1)).toBeLessThan(0);
  });

  it('measures from the instant itself once that is set directly', () => {
    const w = new World();
    w.times = [Date.UTC(2002, 2, 14)];
    w.since(5000);
    w.t = NOW;
    expect(w.R(0)).toBeCloseTo((NOW - Date.UTC(2002, 2, 14)) / YR, 9);
    expect(w.elapsed()).toBe(NOW - Date.UTC(2002, 2, 14));
  });
});
