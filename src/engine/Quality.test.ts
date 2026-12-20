import { describe, expect, it } from 'vitest';
import { TIERS, fitTier, heaviest, settleTier } from './Quality';

const { high, medium, low } = TIERS;

describe('the tier a device gets', () => {
  // Times are ms per million pixels of cloud: a recent MacBook Pro takes about 2.
  it('is the best one when the device is quick', () => {
    expect(fitTier(high, 2, 1512, 982, 2)).toBe(high);
    expect(fitTier(medium, 10, 393, 852, 3)).toBe(medium);
  });
  it('is lower when the best would run slow', () => {
    expect(fitTier(high, 45, 1920, 1080, 1)).toBe(low);
    expect(fitTier(medium, 70, 393, 852, 2.75)).toBe(low);
  });
  it('depends on the screen as well as the device', () => {
    expect(fitTier(high, 15, 1366, 768, 1)).toBe(high);
    expect(fitTier(high, 15, 2560, 1440, 2)).not.toBe(high);
  });
  it('is the lowest, not none, when even that is slow', () => expect(fitTier(high, 5000, 1920, 1080, 1)).toBe(low));
  it('stays at the best when the clock is too coarse to tell', () => expect(fitTier(medium, 0, 393, 852, 3)).toBe(medium));
  it('never counts a lower tier as heavier', () => {
    for (const dpr of [1, 1.5, 2, 3]) {
      const ms = [high, medium, low].map((t) => heaviest(t, 10, 1440, 900, dpr));
      expect(ms[1]).toBeLessThan(ms[0]!);
      expect(ms[2]).toBeLessThan(ms[1]!);
    }
  });
});

describe('settling the tier by timing', () => {
  const fit = (speed: number) => fitTier(high, speed, 1512, 860, 2);
  /** Times the device with these readings in turn, the last one repeating. */
  const settle = async (...readings: number[]) => {
    let n = 0;
    const r = await settleTier(high, async () => readings[Math.min(n++, readings.length - 1)]!, fit, async () => {});
    return { tier: r.tier.name, tries: n };
  };
  it('takes one quick reading as enough', async () => expect(await settle(2)).toEqual({ tier: 'high', tries: 1 }));
  it('is not fooled by another tab keeping the graphics busy', async () => {
    // Readings from a MacBook Pro beside a busy tab.
    expect(await settle(41.6, 22.5, 46.9, 6.2)).toEqual({ tier: 'high', tries: 4 });
  });
  it('accepts a lower tier once every try agrees', async () => expect(await settle(48, 45, 46)).toEqual({ tier: 'low', tries: 8 }));
});
