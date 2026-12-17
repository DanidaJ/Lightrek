export const lg = Math.log10;

/** Hermite smoothstep of x between a and b, clamped to 0..1. */
export function ss(a: number, b: number, x: number): number {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

/** Shortest signed angle from a to b, in radians. */
export const turn = (a: number, b: number): number => ((b - a + 9.4248) % 6.2832) - 3.1416;
