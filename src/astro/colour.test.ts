import { describe, expect, it } from 'vitest';
import { planckXY, starColour, temperature } from './colour';

describe('star colour', () => {
  it('gives the Sun (B−V 0.65) about 5,800 K', () => {
    expect(temperature(0.65)).toBeGreaterThan(5600);
    expect(temperature(0.65)).toBeLessThan(6000);
  });

  it('puts 6,500 K close to the D65 white point', () => {
    const [x, y] = planckXY(6500);
    expect(x).toBeCloseTo(0.3135, 2);
    expect(y).toBeCloseTo(0.3236, 2);
  });

  it('makes hot stars blue and cool stars orange, brightest channel 1', () => {
    const rigel = starColour(-0.03, 1), betelgeuse = starColour(1.85, 1), sun = starColour(0.65, 1);
    expect(rigel[2]).toBe(1);
    expect(rigel[0]).toBeLessThan(rigel[2]);
    expect(betelgeuse[0]).toBe(1);
    expect(betelgeuse[2]).toBeLessThan(0.3);
    expect(sun[0]).toBe(1);
    expect(sun[2]).toBeGreaterThan(0.6);
  });

  it('pales colours towards white with lower saturation', () => {
    expect(starColour(1.85, 0)).toEqual([1, 1, 1]);
    expect(Math.min(...starColour(1.85, 0.5))).toBeGreaterThanOrEqual(0.5);
  });
});
