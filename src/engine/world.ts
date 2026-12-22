import { Color, PerspectiveCamera, Scene, Vector3, AdditiveBlending } from 'three';
import { reach } from '@/astro/cosmos';
import type { Vec3 } from '@/astro/frames';
import type { NearStar } from '@/astro/stars';
import { MOMENT_COLOURS, YR } from '@/astro/units';
import { TIERS, type Tier } from './Quality';

export const V = (x = 0, y = 0, z = 0): Vector3 => new Vector3(x, y, z);
export const v3 = (p: Vec3): Vector3 => new Vector3(p.x, p.y, p.z);
/** Earth sits at the origin of the scene frame. Never mutated. */
export const ORIGIN: Readonly<Vec3> = Object.freeze({ x: 0, y: 0, z: 0 });

export const ADD = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const;

export type Moment = { label: string; date: string; photoUrl?: string };
export type Star = Omit<NearStar, 'p'> & { p: Vector3 };

/**
 * State shared by every layer. The camera sits 1 unit from `tgt`; every object is drawn at
 * (position − tgt) × inv, where inv = 1 / D and D is the camera distance in light-years.
 */
export class World {
  readonly scene = new Scene();
  readonly cam = new PerspectiveCamera(45, 1, 0.0005, 4000);
  readonly tgt = V();
  inv = 1;

  /** This frame's camera distance, its log10, and the shared fades derived from it. */
  D = 1;
  L = 0;
  sol = false;
  body = 1;
  orb = 0;
  grow = 1;
  px = 1;

  W = 1;
  H = 1;
  dpr = 1;
  tier: Tier = TIERS.high;
  /** The part of the screen the map is centred in, beside the header, dock and cards. Damped. */
  readonly free = { w: 1, h: 1, x: 0, y: 0 };

  /** The instant shown, and whether it follows the real clock. */
  get t(): number {
    return this.instant;
  }
  set t(v: number) {
    this.instant = v;
    this.lead = null;
  }
  live = true;
  private instant = Date.now();
  /**
   * How long after the first moment the instant shown is (ms), when it was set that way by `since`. An instant
   * billions of years back is only exact to the nearest 16 seconds or so, so its light, measured from it, would
   * grow in jumps rather than by the light-second.
   */
  private lead: number | null = null;
  /** Seconds of picture drawn so far: the clock the shimmer of the light runs on. It waits while nothing is drawn. */
  clock = 0;
  moments: Moment[] = [];
  /** When each moment's light left, as instants. */
  get times(): number[] {
    return this.left;
  }
  set times(v: number[]) {
    this.left = v;
    this.lead = null;
  }
  private left: number[] = [];
  /** Shell radii in light-years, read by the star shader; −9 for no shell. */
  readonly rad = new Float32Array(5).fill(-9);
  readonly colours = MOMENT_COLOURS.map((c) => new Color(c));

  /** The sky at `t`, in light-years from Earth. */
  readonly sunP = V();
  readonly sunD = V(1, 0, 0);
  readonly voy = V();
  turn = 0;
  cloudDrift = 0;
  /** Normal of the plane the distance rings lie in: the ecliptic near home, the galaxy far out. */
  readonly ringN = V(0, 1, 0);
  /** Largest radius Earth may be drawn at this frame, so it never covers its neighbours. */
  earthCap = Infinity;

  stars: Star[] = [];
  named: Star[] = [];
  picked: Star | null = null;
  visiting = false;

  at(p: Vec3, out: Vector3): Vector3 {
    return out.copy(p).sub(this.tgt).multiplyScalar(this.inv);
  }

  /** Show the instant `ms` after the first moment's light left, kept exact however long ago that was. */
  since(ms: number): void {
    this.instant = this.left[0]! + ms;
    this.lead = ms;
  }

  /** How long after the first moment's light left the instant shown is, in ms. */
  elapsed(): number {
    return this.lead ?? this.instant - this.left[0]!;
  }

  /**
   * How far moment i's light is from Earth at instant t (by default the one shown), in light-years: further
   * than it has travelled, once space has stretched.
   */
  R(i: number, t?: number): number {
    const ms = t !== undefined ? t - this.left[i]! : this.lead !== null ? this.lead + (this.left[0]! - this.left[i]!) : this.instant - this.left[i]!;
    return reach(ms / YR);
  }

  maxR(): number {
    return Math.max(5.5, ...this.times.map((_, i) => this.R(i)));
  }

  /** How much room the map has, 0.4..1, for things that should thin out on small screens. */
  room(): number {
    return Math.max(0.4, Math.min(1, Math.min(this.free.w, this.free.h) / 560));
  }
}
