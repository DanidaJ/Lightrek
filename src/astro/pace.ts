/**
 * The trip's clock: seconds into the trip against seconds since birth. Interpolated as a
 * monotone cubic in log time (Fritsch–Carlson slopes), so it speeds up smoothly and never runs backwards.
 */
export const PACE: readonly (readonly [number, number])[] = [[0, 0.004], [2.6, 0.7], [4.4, 2.6], [6.6, 330], [13.8, 17500], [17.2, 9.5e7]];

/** Seconds into the trip at which the paced part ends. */
export const PACE_END = PACE[PACE.length - 1]![0];

const P = PACE.map(([x, y]) => [x, Math.log(y)] as const);
const n = P.length - 1;
const d = Array.from({ length: n }, (_, i) => (P[i + 1]![1] - P[i]![1]) / (P[i + 1]![0] - P[i]![0]));
const m = Array.from({ length: n + 1 }, (_, i) =>
  i === 0 ? d[0]! : i === n ? d[n - 1]! : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!),
);

/** Seconds since birth, `x` seconds into the paced part of the trip. */
export function pace(x: number): number {
  let i = 0;
  while (i < n - 1 && x > P[i + 1]![0]) i++;
  const [x0, y0] = P[i]!, [x1, y1] = P[i + 1]!;
  const h = x1 - x0, k = Math.min(1, (x - x0) / h), k2 = k * k, k3 = k2 * k;
  return Math.exp((2 * k3 - 3 * k2 + 1) * y0 + (k3 - 2 * k2 + k) * h * m[i]! + (3 * k2 - 2 * k3) * y1 + (k3 - k2) * h * m[i + 1]!);
}
