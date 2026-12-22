import { Vector3 } from 'three';
import { GC } from '@/astro/frames';
import { MILKY_WAY } from '@/astro/beyond';
import { UNIVERSE_D, type Level } from '@/astro/headline';
import { lg, mix, ss } from '@/astro/math';
import { AU, RE } from '@/astro/units';
import { EARTH_ROOM, fitDistance } from '@/space';
import { V, v3, type World } from './world';

/**
 * The stars view frames the light, but comes no further out than this (light-years from the camera's target):
 * short of where the view starts turning towards the galaxy's centre, and of the Milky Way's scale.
 */
export const STARS_D = 5000;
/** Light still in the Milky Way: the universe view shows this far round (light-years), the galaxies near us out past the Coma Cluster. */
const LOCAL = 4e8;
/** Light that has left it is framed, but from no nearer than this, so the view is still the universe's (see `levelAt`). */
const UNIVERSE_NEAR = UNIVERSE_D * 1.6;

/** Where the camera looks: a target, a distance in light-years, and two angles. */
export type View = { base: Vector3; D: number; th: number; ph: number };
type Flight = {
  t0: number; ms: number; a: View; to: View; dth: number; way: number;
  /** Carry on if someone turns the camera meanwhile, leaving the angle to them. */
  steady: boolean;
  turned: boolean;
  /** Only the angle moves: the distance and target are left to whatever else is framing the view. */
  turnOnly?: boolean;
};

/** The shorter way round from angle a to angle b. */
const turnBy = (a: number, b: number): number => {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
};

/** How far along a flight is, eased at both ends: smootherstep. */
export const glide = (k: number): number => k * k * k * (k * (6 * k - 15) + 10);

/** The camera's angle when the galaxy is in view. */
export const GAL_TH = -0.62;
export const DMIN = 2.2 * RE;
const GC_V = v3(GC);

/** Between 6,000 and 60,000 ly the target slides from Earth to the galactic centre. */
export const shift = (D: number): number => ss(lg(6000), lg(60000), lg(D));

/** Where a person's hand has put the camera. The view follows it with damping; a flick carries on. */
type Hand = {
  /** Steering the view: a drag, a zoom, or the glide after one. */
  on: boolean;
  /** A pointer is down. */
  held: boolean;
  th: number;
  ph: number;
  /** Goal for log(D), or NaN while only turning (so other steering of D isn't fought). */
  lD: number;
  /** Turn rates, radians per second, kept going after release. */
  vth: number;
  vph: number;
  /** The rates that held keys ask for, or 0 for none. */
  kth: number;
  kph: number;
  last: number;
  /** Where the target is heading, if the hand moved it (leaving a star eases back home). */
  base: Vector3 | null;
};

/** How quickly the view closes on the hand's goal (per second), and how quickly a flick slows. */
const TURN_DAMP = 16, ZOOM_DAMP = 9, GLIDE_DRAG = 3.2;
/** A held arrow key turns this fast (radians a second), and gets there this quickly (per second). */
const KEY_RATE = 1.1, KEY_DAMP = 7;
/** A tap on one turns at least this much: the share of that speed it starts with, or with reduced motion a step (radians). */
const KEY_KICK = 0.35, KEY_STEP = 0.12;
const PH_MIN = 0.06, PH_MAX = 3.08;
const clampPh = (ph: number) => Math.max(PH_MIN, Math.min(PH_MAX, ph));

export class CameraRig {
  readonly view: View = { base: V(), D: 1e-8, th: -0.6, ph: 1.12 };
  fly: Flight | null = null;
  readonly hand: Hand = { on: false, held: false, th: 0, ph: 0, lD: NaN, vth: 0, vph: 0, kth: 0, kph: 0, last: 0, base: null };
  readonly want = { w: 1, h: 1, x: 0, y: 0 };
  private size = '';

  /** With reduced motion there are no flights: told just before the view jumps instead, to cover it with a fade. */
  onCut: (() => void) | null = null;

  constructor(private readonly w: World, private readonly calm: boolean) {}

  /** Camera distance that fits a sphere of radius r (light-years) in the free part of the screen. */
  fit(r: number): number {
    return fitDistance(r, this.w.free, this.w.H);
  }

  levelD(l: Level): number {
    if (l === 'earth') return this.fit(RE) * EARTH_ROOM;
    if (l === 'solar') return this.fit(31 * AU);
    if (l === 'stars') return Math.min(this.fit(this.w.maxR()), STARS_D);
    if (l === 'galaxy') return this.fit(50000);
    const r = this.w.maxR();
    return r > MILKY_WAY.edge ? Math.max(this.fit(r * 1.05), UNIVERSE_NEAR) : this.fit(LOCAL);
  }

  /** Recompute the scale and put the camera on its unit sphere. */
  place(): void {
    const { view, w } = this;
    w.inv = 1 / view.D;
    w.tgt.copy(view.base).lerp(GC_V, shift(view.D));
    const s = Math.sin(view.ph);
    w.cam.position.set(s * Math.sin(view.th), Math.cos(view.ph), s * Math.cos(view.th));
    w.cam.lookAt(0, 0, 0);
    w.cam.updateMatrixWorld();
  }

  // ---- the hand: drags and zooms move a goal; the view follows it, so motion has weight

  /** Take hold of the view, starting from wherever it is now. */
  private grab(): Hand {
    const h = this.hand, v = this.view;
    if (!h.on) Object.assign(h, { on: true, th: v.th, ph: v.ph, lD: NaN, vth: 0, vph: 0, kth: 0, kph: 0, base: null });
    return h;
  }

  /**
   * A pointer went down: stop any glide where it is. While something else is moving the camera
   * (a flight, or the trip's steering), nothing is taken over until the pointer moves.
   */
  press(now: number, steered = false): void {
    this.hand.held = true;
    this.hand.last = now;
    if (this.fly || steered) return;
    const h = this.grab();
    h.vth = h.vph = 0;
    h.th = this.view.th;
    h.ph = this.view.ph;
  }

  /** Turn by a drag, and keep a smoothed rate for the glide after release. */
  turn(dth: number, dph: number, now: number): void {
    const h = this.grab();
    const dt = Math.max(0.008, (now - h.last) / 1000);
    h.last = now;
    h.th += dth;
    const ph = clampPh(h.ph + dph);
    const k = Math.min(1, dt * 18);
    h.vth = mix(h.vth, dth / dt, k);
    h.vph = mix(h.vph, (ph - h.ph) / dt, k);
    h.ph = ph;
  }

  /** Turn for as long as arrow keys are held: which way on each axis, -1, 0 or 1. Letting go glides to a stop. */
  steer(x: number, y: number): void {
    const h = this.hand, kth = x * KEY_RATE, kph = y * KEY_RATE;
    if (kth === h.kth && kph === h.kph) return;
    const more = (kth && kth !== h.kth) || (kph && kph !== h.kph);
    if (more) this.grab();
    h.kth = kth;
    h.kph = kph;
    if (this.calm) {
      if (more) {
        h.th += x * KEY_STEP;
        h.ph = clampPh(h.ph + y * KEY_STEP);
      }
      h.vth = kth;
      h.vph = kph;
    } else if (more) {
      h.vth = mix(h.vth, kth, KEY_KICK);
      h.vph = mix(h.vph, kph, KEY_KICK);
    }
  }

  /** The pointer is up. A drag that had stopped before release doesn't glide. */
  release(now: number): void {
    const h = this.hand;
    h.held = false;
    if (now - h.last > 90 || this.calm) h.vth = h.vph = 0;
    const cap = 4;
    h.vth = Math.max(-cap, Math.min(cap, h.vth));
    h.vph = Math.max(-cap, Math.min(cap, h.vph));
  }

  /** Zoom by a factor, within [lo, hi]. Returns the distance it is heading for. */
  zoom(k: number, lo: number, hi: number): number {
    const h = this.grab();
    const from = Number.isNaN(h.lD) ? Math.log(this.view.D) : h.lD;
    h.lD = Math.log(Math.max(lo, Math.min(hi, Math.exp(from) * k)));
    return Math.exp(h.lD);
  }

  /** Ease the target to a new place while the hand has the view. */
  home(to: Vector3): void {
    this.grab().base = to.clone();
  }

  /** Let go: a flight, the trip or a jump is taking over the view. A pointer still down can take it back by moving. */
  drop(): void {
    Object.assign(this.hand, { on: false, lD: NaN, vth: 0, vph: 0, kth: 0, kph: 0, base: null });
  }

  /** Move the view towards the hand's goal. Called once a frame, before `place`. */
  follow(dt: number): void {
    const h = this.hand, v = this.view;
    if (!h.on) return;
    const keys = !!(h.kth || h.kph);
    if (keys && !this.calm) {
      const f = 1 - Math.exp(-dt * KEY_DAMP);
      h.vth = mix(h.vth, h.kth, f);
      h.vph = mix(h.vph, h.kph, f);
    }
    if (!h.held && (h.vth || h.vph)) {
      h.th += h.vth * dt;
      h.ph += h.vph * dt;
      if (h.ph < PH_MIN || h.ph > PH_MAX) {
        h.ph = clampPh(h.ph);
        h.vph = 0;
      }
      if (!keys) {
        const f = Math.exp(-dt * GLIDE_DRAG);
        h.vth *= f;
        h.vph *= f;
        if (Math.abs(h.vth) + Math.abs(h.vph) < 0.004) h.vth = h.vph = 0;
      }
    }
    const a = this.calm ? 1 : 1 - Math.exp(-dt * TURN_DAMP), z = this.calm ? 1 : 1 - Math.exp(-dt * ZOOM_DAMP);
    v.th += (h.th - v.th) * a;
    v.ph += (h.ph - v.ph) * a;
    if (!Number.isNaN(h.lD)) v.D = Math.exp(mix(Math.log(v.D), h.lD, z));
    if (h.base) v.base.lerp(h.base, z);
    const still = Math.abs(h.th - v.th) + Math.abs(h.ph - v.ph) < 1e-4 && (Number.isNaN(h.lD) || Math.abs(h.lD - Math.log(v.D)) < 1e-4)
      && (!h.base || h.base.distanceTo(v.base) < 1e-4 * v.D);
    if (!h.held && !keys && !h.vth && !h.vph && still) {
      v.th = h.th;
      v.ph = h.ph;
      if (!Number.isNaN(h.lD)) v.D = Math.exp(h.lD);
      if (h.base) v.base.copy(h.base);
      h.on = false;
      h.lD = NaN;
      h.base = null;
    }
  }

  /** Fly to a view. D is interpolated in log space; long moves lift the camera over the gap. */
  go(to: { base: Vector3; D: number; th: number; ph?: number }, ms?: number, steady = false): void {
    this.drop();
    const a: View = { ...this.view, base: this.view.base.clone() };
    const dth = turnBy(a.th, to.th);
    const dest: View = { ph: a.ph, ...to };
    if (this.calm) {
      this.onCut?.();
      Object.assign(this.view, dest, { base: dest.base.clone(), th: a.th + dth });
      return;
    }
    this.fly = { t0: performance.now(), ms: ms || 1500 + 330 * Math.abs(lg(dest.D / a.D)), a, to: dest, dth, way: a.base.distanceTo(dest.base), steady, turned: false };
  }

  /** Swing round to new angles, leaving the distance and target alone. Turning the camera meanwhile stops it there. */
  swing(to: { th: number; ph: number }, ms: number): void {
    this.drop();
    const a: View = { ...this.view, base: this.view.base.clone() };
    const dth = turnBy(a.th, to.th);
    if (this.calm) {
      this.onCut?.();
      this.view.th = a.th + dth;
      this.view.ph = to.ph;
      return;
    }
    this.fly = { t0: performance.now(), ms, a, to: { ...a, ph: to.ph }, dth, way: 0, steady: false, turned: false, turnOnly: true };
  }

  /** The trip's pull-back to the galaxy: a flight that starts after a pause. */
  flyFrom(t0: number, ms: number, to: View, dth: number): void {
    this.drop();
    this.fly = { t0, ms, a: { ...this.view, base: V() }, to, dth, way: 0, steady: true, turned: false };
  }

  /** Someone has turned the camera: a steady flight goes on without steering it, any other stops there. */
  turned(): void {
    if (this.fly?.steady) this.fly.turned = true;
    else this.fly = null;
  }

  step(now: number): void {
    const f = this.fly;
    if (!f) return;
    const k = Math.max(0, Math.min(1, (now - f.t0) / f.ms));
    const e = glide(k);
    const v = this.view;
    if (!f.turnOnly) {
      v.base.lerpVectors(f.a.base, f.to.base, e);
      v.D = Math.max(f.a.D * (f.to.D / f.a.D) ** e, Math.min(e, 1 - e) * f.way * 0.6);
    }
    if (!f.turned) {
      v.th = f.a.th + f.dth * e;
      v.ph = mix(f.a.ph, f.to.ph, e);
    }
    if (k >= 1) this.fly = null;
  }

  /** Jump to the end of the current flight. */
  land(): void {
    const f = this.fly;
    if (!f) return;
    this.fly = null;
    const { th, ph } = this.view;
    if (f.turnOnly) Object.assign(this.view, { th: f.a.th + f.dth, ph: f.to.ph }, f.turned && { th, ph });
    else Object.assign(this.view, f.to, { base: f.to.base.clone(), th: f.a.th + f.dth }, f.turned && { th, ph });
  }

  /** Set where the map should be centred. On a new screen size it jumps; otherwise it eases there. */
  setWant(want: { w: number; h: number; x: number; y: number }): void {
    Object.assign(this.want, want);
    const key = this.w.W + 'x' + this.w.H;
    if (key !== this.size) {
      this.size = key;
      Object.assign(this.w.free, want);
    }
    this.aim(1);
  }

  /** Ease the free area towards `want` by k (k = 1 only refreshes the projection). */
  aim(k: number): void {
    const { free, cam, W, H } = this.w;
    const step = k === 1 && this.calm ? 1 : k === 1 ? 0 : k;
    for (const i of ['w', 'h', 'x', 'y'] as const) free[i] += (this.want[i] - free[i]) * step;
    cam.aspect = W / H;
    cam.setViewOffset(W, H, -free.x, -free.y, W, H);
    cam.updateProjectionMatrix();
  }

  settle(): void {
    Object.assign(this.w.free, this.want);
    this.aim(1);
  }

  unsettled(): boolean {
    const { free } = this.w, w = this.want;
    return Math.abs(w.y - free.y) + Math.abs(w.x - free.x) + Math.abs(w.h - free.h) + Math.abs(w.w - free.w) > 0.3;
  }
}
