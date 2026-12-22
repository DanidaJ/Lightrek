import { describe, expect, it } from 'vitest';
import { pose, seen } from './dawn';

const deg = Math.PI / 180;
const unit = (x: number, y: number, z: number) => {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
};

describe('the home screen’s view', () => {
  it('sees straight ahead what the camera looks at', () => {
    // A camera at th = 0, ph = π/2 sits on +z and looks back along -z.
    expect(seen({ x: 0, y: 0, z: -1 }, 0, Math.PI / 2).off).toBeCloseTo(0, 6);
    const right = seen({ x: 1, y: 0, z: -1 }, 0, Math.PI / 2);
    expect(right.off).toBeCloseTo(45 * deg, 6);
    expect(right.way).toBeCloseTo(0, 6);
    expect(seen({ x: 0, y: 1, z: -1 }, 0, Math.PI / 2).way).toBeCloseTo(90 * deg, 6);
  });

  // The Sun in December, June and at the equinoxes, in the scene's equatorial frame.
  for (const sun of [unit(0.02, -0.4, -0.92), unit(0.03, 0.4, 0.92), unit(1, 0.01, 0.02), unit(-0.3, 0.2, 0.93)]) {
    it(`puts the Sun where it was asked for (${sun.x.toFixed(2)}, ${sun.y.toFixed(2)}, ${sun.z.toFixed(2)})`, () => {
      for (const [off, way] of [[16, 35], [11, 58], [24, 150]] as const) {
        const p = pose(sun, off * deg, way * deg), got = seen(sun, p.th, p.ph);
        expect(Math.abs(got.off - off * deg), `off ${off}`).toBeLessThan(0.25 * deg);
        expect(Math.abs(got.way - way * deg), `way ${way}`).toBeLessThan(1 * deg);
        expect(p.ph).toBeGreaterThan(0.06);
        expect(p.ph).toBeLessThan(3.08);
      }
    });
  }
});
