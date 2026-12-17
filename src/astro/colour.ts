// Star colour from its B−V colour index, as linear-light RGB.

/** Surface temperature in kelvin from B−V (Ballesteros 2012). */
export function temperature(bv: number): number {
  const b = Math.min(2, Math.max(-0.4, bv));
  return 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
}

/** Chromaticity (CIE 1931 xy) of a blackbody at T kelvin (Kim et al. 2002 fit, 1667 K to 25,000 K). */
export function planckXY(T: number): [number, number] {
  const t = Math.min(25000, Math.max(1667, T));
  const x =
    t <= 4000
      ? -0.2661239e9 / t ** 3 - 0.2343589e6 / t ** 2 + 0.8776956e3 / t + 0.17991
      : -3.0258469e9 / t ** 3 + 2.1070379e6 / t ** 2 + 0.2226347e3 / t + 0.24039;
  const y =
    t <= 2222
      ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683
      : t <= 4000
        ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867
        : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
  return [x, y];
}

/**
 * Linear sRGB colour of a star with this B−V, brightest channel 1. Real star colours are pale,
 * so `sat` (0..1) keeps that much of the blackbody's saturation and mixes the rest towards white.
 */
export function starColour(bv: number, sat = 0.8): [number, number, number] {
  const [x, y] = planckXY(temperature(bv));
  const X = x / y, Z = (1 - x - y) / y;
  const rgb = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z].map((v) => Math.max(0, v));
  const m = Math.max(...rgb);
  return rgb.map((v) => 1 - sat + (sat * v) / m) as [number, number, number];
}
