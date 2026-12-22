import { describe, expect, it } from 'vitest';
import { GALAXIES } from './beyond';
import { FROZEN_NOW, sourceRows } from './fixtures';
import { C_KM, WAYMARKS, along, outward, sunKm } from './outward';
import { AU, KM, LS } from './units';
import { voyagerAU } from './voyager';

const au = (t: number) => sunKm(t) / (AU * KM);

describe('light leaving as the page opens', () => {
  it('travels 299,792 km a second', () => {
    expect(C_KM).toBeCloseTo(299_792.458, 2);
  });

  it('knows how far the Sun is through the year', () => {
    // Nearest in early January, furthest in early July.
    expect(au(Date.UTC(2027, 0, 3))).toBeCloseTo(0.9833, 3);
    expect(au(Date.UTC(2027, 6, 5))).toBeCloseTo(1.0167, 3);
    expect(au(FROZEN_NOW)).toBeGreaterThan(0.983);
    expect(au(FROZEN_NOW)).toBeLessThan(0.985);
  });

  it('passes the Moon, then counts down to the Sun', () => {
    expect(outward(0.5, FROZEN_NOW)).toBe('On its way to the Moon.');
    expect(outward(2, FROZEN_NOW)).toBe('Past the Moon. It reaches the Sun in 8 min 10 s.');
    expect(outward(470, FROZEN_NOW)).toBe('Past the Moon. It reaches the Sun in 22 s.');
    // On the minute, no "0 s".
    expect(outward(sunKm(FROZEN_NOW) / C_KM - 479.5, FROZEN_NOW)).toBe('Past the Moon. It reaches the Sun in 8 min.');
    expect(outward(600, FROZEN_NOW)).toBe('Past the Moon and the Sun, and still going.');
  });
});

describe('the ruler of light’s way out', () => {
  const mark = (name: string) => WAYMARKS.find((m) => m.name === name)!;

  it('says how long light takes to each place, as near as its words go', () => {
    expect(mark('Sun').s / 60).toBeCloseTo(8.3, 1);
    // Voyager 1 is a light-day from the Sun in February 2027, and it gains half a light-hour a year.
    expect((voyagerAU(Date.UTC(2027, 1, 4)) * AU) / LS).toBeCloseTo(mark('Voyager 1').s, -2);
    const [x, y, z] = sourceRows().find((r) => r[5] === 'Proxima Centauri')!;
    expect(Math.hypot(x, y, z)).toBeCloseTo(mark('Proxima Centauri').s * LS, 2);
    expect(GALAXIES.find((g) => g.name === 'Andromeda Galaxy')!.d).toBe(mark('Andromeda Galaxy').s * LS);
    expect(WAYMARKS.map((m) => m.took)).toEqual(['8 minutes', '1 day', '4.2 years', '2.5 million years']);
  });

  it('puts them in order, Andromeda four-fifths along, and stops at the end', () => {
    const at = WAYMARKS.map((m) => along(m.s));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[3]).toBeCloseTo(0.79, 2);
    expect(along(0.2)).toBe(0);
    expect(along(1e30)).toBe(1);
  });
});
