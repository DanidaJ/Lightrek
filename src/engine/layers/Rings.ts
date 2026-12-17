import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Quaternion, Vector3 } from 'three';
import { ECLIPTIC_N, GZ } from '@/astro/frames';
import { lg, ss } from '@/astro/math';
import { LS, RE } from '@/astro/units';
import { ORIGIN, v3, type World } from '../world';

/** Rings of light-travel distance: the same ruler at every scale. */
const STEPS: readonly [number, string, number?][] = [
  [LS, 'light-second'], [60 * LS, 'light-minute'], [3600 * LS, 'light-hour'], [86400 * LS, 'light-day'], [1 / 12, 'light-month'],
  [1, 'light-year'], [10, 'light-years', 10], [100, 'light-years', 100], [1000, 'light-years', 1000], [10000, 'light-years', 10000],
];

export type Ring = { l: LineSegments; s: number; n: string; k?: number; op: number };

const UP = new Vector3(0, 1, 0);

export class Rings {
  readonly rings: Ring[];
  /** Rings lie in the ecliptic near home and tilt into the galactic plane further out. */
  readonly q = new Quaternion();
  private readonly qE = new Quaternion().setFromUnitVectors(UP, v3(ECLIPTIC_N));
  private readonly qG = new Quaternion().setFromUnitVectors(UP, v3(GZ));

  constructor(private readonly w: World) {
    const p: number[] = [];
    for (let r = 1; r <= 9; r++)
      for (let i = 0; i < 144; i++)
        for (const j of [i, i + 1]) {
          const a = (j / 144) * Math.PI * 2;
          p.push(Math.cos(a) * r, 0, Math.sin(a) * r);
        }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(p, 3));
    this.rings = STEPS.map(([s, n, k]) => {
      const l = new LineSegments(geo, new LineBasicMaterial({ color: '#3b6a73', transparent: true, depthWrite: false }));
      l.frustumCulled = false;
      w.scene.add(l);
      return { l, s, n, k, op: 0 };
    });
  }

  update(): void {
    const w = this.w;
    this.q.copy(this.qE).slerp(this.qG, ss(lg(400), lg(9000), w.L));
    w.ringN.copy(UP).applyQuaternion(this.q);
    for (const r of this.rings) {
      const c = w.L - lg(r.s);
      const o = ss(0.05, 0.45, c) * (1 - ss(0.95, 1.5, c));
      r.op = o;
      r.l.visible = o > 0.01 && !w.visiting && w.D > 30 * RE;
      if (!r.l.visible) {
        r.op = 0;
        continue;
      }
      w.at(ORIGIN, r.l.position);
      r.l.quaternion.copy(this.q);
      r.l.scale.setScalar(r.s * w.inv);
      (r.l.material as LineBasicMaterial).opacity = 0.62 * o * (w.D > 9000 ? 0.55 : 1) * (1 - 0.62 * w.orb);
    }
  }
}
