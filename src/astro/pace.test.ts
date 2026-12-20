import { describe, expect, it } from 'vitest';
import { PACE, PACE_END, pace } from './pace';

describe('trip pacing', () => {
  it('passes through every knot', () => {
    for (const [x, y] of PACE) expect(pace(x) / y).toBeCloseTo(1, 9);
  });

  it('never runs backwards', () => {
    let prev = 0;
    for (let x = 0; x <= PACE_END; x += 0.01) {
      const v = pace(x);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});
