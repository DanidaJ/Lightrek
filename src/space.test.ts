import { describe, expect, it } from 'vitest';
import { EARTH_ROOM, earthRadius, fitDistance } from './space';

describe('framing Earth', () => {
  it('fills about four fifths of the shorter side', () => {
    const d = (2 * earthRadius({ w: 390, h: 480 }, 844)) / 390;
    expect(d).toBeGreaterThan(0.78);
    expect(d).toBeLessThan(0.84);
  });

  it('agrees with the camera: the silhouette of a unit sphere seen from that distance', () => {
    const free = { w: 900, h: 900 }, H = 900, D = fitDistance(1, free, H) * EARTH_ROOM;
    // Half the screen is tan(22.5°) at distance 1.
    const px = (Math.tan(Math.asin(1 / D)) / Math.tan(Math.PI / 8)) * (H / 2);
    expect(earthRadius(free, H)).toBeCloseTo(px, 0);
  });
});
