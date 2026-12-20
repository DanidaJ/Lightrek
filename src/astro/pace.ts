export type Knot = readonly [x: number, y: number];

/**
 * A smooth curve through `knots`, never turning back between them: a monotone cubic in log(y), with
 * Fritsch–Carlson slopes. With `settle` it arrives at the last knot at rest. Past the last knot it stays there.
 */
export function curve(knots: readonly Knot[], settle = false): (x: number) => number {
  const P = knots.map(([x, y]) => [x, Math.log(y)] as const);
  const n = P.length - 1;
  const d = Array.from({ length: n }, (_, i) => (P[i + 1]![1] - P[i]![1]) / (P[i + 1]![0] - P[i]![0]));
  const m = Array.from({ length: n + 1 }, (_, i) =>
    i === 0 ? d[0]! : i === n ? (settle ? 0 : d[n - 1]!) : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!),
  );
  return (x) => {
    let i = 0;
    while (i < n - 1 && x > P[i + 1]![0]) i++;
    const [x0, y0] = P[i]!, [x1, y1] = P[i + 1]!;
    const h = x1 - x0, k = Math.min(1, (x - x0) / h), k2 = k * k, k3 = k2 * k;
    return Math.exp((2 * k3 - 3 * k2 + 1) * y0 + (k3 - 2 * k2 + k) * h * m[i]! + (3 * k2 - 2 * k3) * y1 + (k3 - k2) * h * m[i + 1]!);
  };
}

/**
 * The trip's clock as far as the nearest stars: seconds under way against seconds since birth. The light
 * reaches the Oort cloud near the second last of these, so its caption goes up while it's still in view.
 */
export const PACE: readonly Knot[] = [[0, 0.004], [2.6, 0.7], [4.4, 2.6], [6.6, 330], [13.8, 17500], [16.4, 1.2e6], [18, 9.5e7]];

/** Seconds under way at which that part ends, three light-years out. */
export const PACE_END = PACE[PACE.length - 1]![0];

/** Seconds since birth, `x` seconds under way. */
export const pace = curve(PACE);

/** The x at which a rising function `f` reaches `y`, between 0 and `hi`. */
export function reach(f: (x: number) => number, y: number, hi: number): number {
  let a = 0, b = hi;
  for (let i = 0; i < 48; i++) {
    const c = (a + b) / 2;
    if (f(c) < y) a = c;
    else b = c;
  }
  return b;
}
