// The home screen's view: Earth's night side and its city lights, with the Sun just past its edge. Worked
// out from where the Sun really is, so the sky behind is the real one for the day.

export type Dir = { x: number; y: number; z: number };

/**
 * Where a direction appears from a camera at angles (th, ph) looking at the origin with +y up, as the rig
 * places it: how far from the middle of the view (radians), and which way on screen (0 right, π/2 up).
 */
export function seen(s: Dir, th: number, ph: number): { off: number; way: number } {
  // The camera's own axes, as three.js's lookAt makes them: z back towards the camera, x right, y up.
  const z = { x: Math.sin(ph) * Math.sin(th), y: Math.cos(ph), z: Math.sin(ph) * Math.cos(th) };
  const l = Math.hypot(z.z, z.x);
  const x = { x: z.z / l, y: 0, z: -z.x / l };
  const y = { x: z.y * x.z - z.z * x.y, y: z.z * x.x - z.x * x.z, z: z.x * x.y - z.y * x.x };
  const dot = (a: Dir, b: Dir) => a.x * b.x + a.y * b.y + a.z * b.z;
  const sx = dot(s, x), sy = dot(s, y), ahead = -dot(s, z);
  return { off: Math.atan2(Math.hypot(sx, sy), ahead), way: Math.atan2(sy, sx) };
}

/** The rig keeps the camera this far from the poles, where "up" stops meaning anything. */
const PH_EDGE = 0.08;

/**
 * Camera angles that put direction `sun` at `off` radians from the middle of the view, towards `way` on
 * screen. A coarse search over the sphere, then three closer looks around the best.
 */
export function pose(sun: Dir, off: number, way: number): { th: number; ph: number } {
  const goal = { x: off * Math.cos(way), y: off * Math.sin(way) };
  const miss = (th: number, ph: number) => {
    const p = seen(sun, th, ph);
    return (p.off * Math.cos(p.way) - goal.x) ** 2 + (p.off * Math.sin(p.way) - goal.y) ** 2;
  };
  const clampPh = (ph: number) => Math.min(Math.PI - PH_EDGE, Math.max(PH_EDGE, ph));
  let best = { th: 0, ph: Math.PI / 2, e: Infinity };
  const N = 96, M = 48;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j <= M; j++) {
      const th = (i / N) * 2 * Math.PI, ph = clampPh(PH_EDGE + (j / M) * (Math.PI - 2 * PH_EDGE)), e = miss(th, ph);
      if (e < best.e) best = { th, ph, e };
    }
  }
  let step = (2 * Math.PI) / N;
  for (let pass = 0; pass < 3; pass++) {
    const at = best;
    for (let i = -4; i <= 4; i++) {
      for (let j = -4; j <= 4; j++) {
        const th = at.th + (i * step) / 4, ph = clampPh(at.ph + (j * step) / 4), e = miss(th, ph);
        if (e < best.e) best = { th, ph, e };
      }
    }
    step /= 4;
  }
  return { th: best.th, ph: best.ph };
}
