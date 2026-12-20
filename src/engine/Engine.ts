import { Color, RepeatWrapping, SRGBColorSpace, TextureLoader, WebGLRenderer, type Texture } from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { FULL, Pace, due, nap } from './Pace';
import { Pipeline } from './Pipeline';
import { FrameMonitor, bestTier, fitTier, forcedTier, lowerTier, settleTier, type Tier } from './Quality';
import { dateTime, shortMonthYear } from '@/astro/dates';
import { ageAt, film } from '@/astro/film';
import { headline, levelAt, lineKey, tripHeadline, type Level } from '@/astro/headline';
import { starFacts } from '@/astro/lookback';
import { clamp, lg, turn } from '@/astro/math';
import { passes, type Mark } from '@/astro/passes';
import { decodeStars } from '@/astro/starfile';
import { nearStars } from '@/astro/stars';
import { YR } from '@/astro/units';
import { lightMapProblem, type LightMap, type Moment } from '@/lightmap';
import type { Live } from '@/live';
import type { Kind } from '@/sound/score';
import type { AppStore } from '@/store';
import { CameraRig, DMIN, GAL_TH, glide, shift } from './CameraRig';
import { elapsed, heading, passed, ride, type TripState } from './Trip';
import { Earth } from './layers/Earth';
import { Galaxy } from './layers/Galaxy';
import { Labels } from './layers/Labels';
import { LookBack, Markers } from './layers/Markers';
import { Rings } from './layers/Rings';
import { Shells } from './layers/Shells';
import { SolarSystem, type BodyName } from './layers/SolarSystem';
import { Stars } from './layers/Stars';
import { image } from './textures';
import { V, v3, World, type Star } from './world';

/** The DOM the engine writes to directly, so React never re-renders per frame. */
export type EngineDom = {
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  /** The caption, time readouts and interface blocks, wherever React has mounted them. */
  live: Live;
  /** Told as the trip starts, passes something, pulls back and ends, for the sound. */
  cue?: (c: Cue) => void;
};

/** A point in the trip that can be heard. `n` counts the things of that kind passed, from 0; `quick` is a trip cut short. */
export type Cue = { on: 'start' } | { on: 'pass'; kind: Kind; n: number } | { on: 'out' } | { on: 'end'; quick: boolean };

/** How much faster than real time Earth turns on the opening screen: once round in about two and a half minutes. */
const LAPSE = 600;
/** The map dims for this long (ms) before the trip begins, to cover the cut to the birthday's sky. Matches --transition-duration-calm. */
const DIM = 320;
/** Leaving the trip early by zooming: the light runs on to today over this long (ms). */
const RUN_ON = 1200;
/** A gap between frames longer than this (ms) means the page was hidden: the trip waits rather than skipping ahead. */
const GAP = 250;
/** While the map is still, the caption goes on counting this often (ms). */
const COUNT = 100;
/** Near home the real sky turns, very slowly: a still map is drawn afresh this often (ms) so it keeps up. */
const REFRESH = 2000;
/** Further out than this (light-years) everything drawn has soft edges of its own, so smoothing the whole screen adds nothing. */
const SMOOTH = 4000;

export class NoWebGLError extends Error {}

const ASSETS = {
  stars: '/data/stars.bin',
  /** Earth's day colour + water, and its clouds + night lights, at 2K or 4K. */
  earthA: (k: '2k' | '4k') => `/textures/earth-a-${k}.ktx2`,
  earthB: (k: '2k' | '4k') => `/textures/earth-b-${k}.ktx2`,
  body: (n: BodyName) => `/textures/${n.toLowerCase()}.ktx2`,
  ring: '/textures/saturn-ring.png',
  /** The Milky Way's face-on light and dust, and a small picture of it to scatter stars by. */
  galaxy: (k: '2k' | '4k') => `/textures/galaxy-${k}.ktx2`,
  galaxyPoints: '/textures/galaxy-points.jpg',
  transcoder: '/basis/',
};
/** Where an interface block sits, from its CSS --dock: the map centres in the space the blocks leave. */
type Dock = 'top' | 'bottom' | 'left' | 'right';
const DOCKS = new Set(['top', 'bottom', 'left', 'right']);

const BODY_MAPS: BodyName[] = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];

export class Engine {
  readonly w = new World();
  readonly rig: CameraRig;
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly gl: WebGLRenderer;
  private readonly pipeline: Pipeline;
  private tier: Tier;
  /** What the device took to draw the cloud, in ms per million pixels; 0 until it has been timed. */
  timed = 0;
  /** Share of the tier's pixel ratio in use; the frame monitor lowers it if frames run slow. */
  private dprScale = 1;
  private readonly monitor = new FrameMonitor();
  private readonly ktx: KTX2Loader;
  private readonly owned: Texture[] = [];
  private readonly shells: Shells;
  private readonly rings: Rings;
  private readonly lookBack: LookBack;
  private readonly markers: Markers;
  private readonly earth: Earth;
  private readonly solar: SolarSystem;
  private readonly stars: Stars;
  private readonly galaxy: Galaxy;
  private readonly labels: Labels;

  trip: TripState | null = null;
  /** The map is dimming before the trip: the timer that starts it. */
  private dim = 0;
  /** The light running on to today after the trip was cut short: from `s` seconds since birth to `A`. */
  private run: { t0: number; ms: number; s: number; A: number } | null = null;
  marks: Mark[] = [];
  /** Keep the stars view framed on the largest shell. */
  private auto = true;
  /** Turn towards the galaxy's angle when far out. */
  private steer = true;
  /** Slow idle turn. */
  private spin: number;
  /** When the last frame was drawn, and the view it drew. */
  private prev = 0;
  private readonly was = { D: 1, th: 0, ph: 0, base: V() };
  /** How fast the view is moving: radians, or powers of e in scale, a second. */
  private speed = 0;
  private readonly pace = new Pace();
  /** The loop is running: not before the first picture, and never in tests that draw each frame themselves. */
  private running = false;
  /** The next frame asked for, or the timer that will ask for it, or neither while the page is hidden. */
  private raf = 0;
  private timer = 0;
  /** Nothing is being drawn: the picture on screen is still right. */
  private resting = false;
  /** Draw at the next chance, whatever the pace. */
  private fresh = false;
  /** The last refresh of the screen had a frame drawn for it, so the time since then says how long a frame takes. */
  private drew = false;
  private said = '';
  private shown = '';
  private galaxyQueued = false;
  /** The opening screen: Earth turning, nothing else. */
  private intro = false;
  private disposed = false;
  private readonly cleanup: (() => void)[] = [];

  private constructor(private readonly dom: EngineDom, private readonly store: AppStore) {
    try {
      this.gl = new WebGLRenderer({ canvas: dom.canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
    } catch {
      throw new NoWebGLError('This map needs WebGL 2, which this browser has switched off or doesn’t support.');
    }
    this.ktx = new KTX2Loader().setTranscoderPath(ASSETS.transcoder).detectSupport(this.gl);
    const w = this.w;
    this.tier = forcedTier() ?? bestTier();
    w.tier = this.tier;
    this.pipeline = new Pipeline(this.gl, w.scene, w.cam, this.tier);
    w.scene.background = new Color('#050f13');
    this.rig = new CameraRig(w, this.calm);
    this.spin = this.calm ? 0 : 1;
    // Created in the prototype's order: three.js breaks ties between transparent objects by creation order.
    this.shells = new Shells(w);
    this.rings = new Rings(w);
    this.lookBack = new LookBack(w);
    this.markers = new Markers(w);
    this.earth = new Earth(w);
    this.solar = new SolarSystem(w);
    this.stars = new Stars(w);
    this.galaxy = new Galaxy(w, this.stars);
    this.labels = new Labels(w, dom.labels, this.rings, this.solar.positions, {
      boxes: () => {
        const out: [number, number, number, number][] = [];
        for (const e of dom.live.occluders) {
          const b = e.getBoundingClientRect();
          if (b.width && b.height) out.push([b.left, b.top, b.right, b.bottom]);
        }
        return out;
      },
      earthD: () => this.rig.levelD('earth'),
      riding: () => !!this.trip && !this.trip.out,
      starCard: () => this.store.get().panel === 'star',
    });
  }

  /**
   * Start the map from one LightMap, or from none on a first visit. Resolves once Earth and the stars
   * are loaded. While the store says `opening`, Earth turns and waits for `begin()`; otherwise the trip starts.
   */
  static async create(dom: EngineDom, store: AppStore, map: LightMap | null, opts: { debug?: boolean; signal?: AbortSignal } = {}): Promise<Engine> {
    const problem = map && lightMapProblem(map);
    if (problem) throw new Error(`Unusable LightMap: ${problem}`);
    const e = new Engine(dom, store);
    try {
      if (opts.debug) (await import('./debug')).attachDebug(e);
      await e.load(map, opts.signal);
    } catch (err) {
      e.dispose();
      throw err;
    }
    return e;
  }

  private async load(map: LightMap | null, signal?: AbortSignal): Promise<void> {
    const w = this.w;
    const [bin, dayA] = await Promise.all([
      fetch(ASSETS.stars).then((r) => {
        if (!r.ok) throw new Error(`${ASSETS.stars}: ${r.status}`);
        return r.arrayBuffer();
      }),
      this.texture(ASSETS.earthA('2k'), true),
    ]);
    signal?.throwIfAborted();
    const cat = decodeStars(bin);
    this.stars.build(cat);
    w.stars = nearStars(cat).map((s) => ({ ...s, p: v3(s.p) }));
    w.named = w.stars.filter((s) => s.name);
    this.earth.setTextures(dayA, null);
    // Clouds and city lights follow at once; they aren't needed for the very first frame.
    this.earthB = this.texture(ASSETS.earthB('2k'), true).then((b) => {
      this.earth.setTextures(dayA, b);
      this.wake();
    });
    // Both halves of a few binaries share a name (p Eridani); the finder lists each name once, the nearer.
    const names = new Map<string, number>();
    for (const s of w.named) if (!names.has(s.name)) names.set(s.name, s.d);
    this.store.set({ stars: [...names].map(([name, d]) => ({ name, d })).sort((a, b) => a.d - b.d) });
    this.setMoments(map?.moments ?? []);
    // Lay out again whenever the window or an interface block changes size, or a block comes or goes.
    const ro = new ResizeObserver(() => this.refit());
    const watch = () => {
      ro.disconnect();
      ro.observe(document.body);
      for (const e of this.dom.live.occluders) ro.observe(e);
      this.refit();
    };
    this.dom.live.onOccluders = watch;
    watch();
    this.cleanup.push(() => {
      ro.disconnect();
      this.dom.live.onOccluders = null;
    });
    document.fonts?.ready.then(() => {
      if (this.disposed) return;
      this.labels.remeasure();
      this.refit();
    });
    this.bindInput();
    this.bindPace();
    this.rig.view.D = this.rig.levelD('earth');
    this.store.set({ status: 'ready' });
    if (this.store.get().opening || !w.moments.length) this.opening();
    else this.start();
    this.running = !(window as { __hold?: boolean }).__hold;
    this.wake();
  }

  private earthB: Promise<void> = Promise.resolve();

  /** A KTX2 texture, owned by the engine and freed with it. Earth's maps wrap around the globe. */
  private async texture(url: string, wrap = false): Promise<Texture> {
    const t = await this.ktx.loadAsync(url);
    if (wrap) t.wrapS = RepeatWrapping;
    t.anisotropy = Math.min(8, this.gl.capabilities.getMaxAnisotropy());
    this.owned.push(t);
    return t;
  }

  /**
   * The galaxy is the heaviest thing on the page, so it loads only once Earth is on screen, and the
   * device has been timed to see which version it should have. Then the planets' maps, then (on capable devices) Earth at 4K, swapped in when ready.
   */
  private loadGalaxy(): void {
    if (this.galaxyQueued) return;
    this.galaxyQueued = true;
    const go = async () => {
      try {
        await this.tune();
        if (this.disposed) return;
        const [map, img] = await Promise.all([this.texture(ASSETS.galaxy(this.tier.galaxy)), image(ASSETS.galaxyPoints)]);
        if (this.disposed) return;
        this.galaxy.build(map, img);
        this.wake();
        (window as { __gal?: number }).__gal = 1;
        await this.loadDetail();
      } catch (err) {
        if (!this.disposed) console.info('Lightrek: some textures did not load', err);
      }
    };
    if ('requestIdleCallback' in window) requestIdleCallback(() => void go(), { timeout: 500 });
    else setTimeout(() => void go(), 0);
  }

  /** Time the device and settle its tier, which only ever goes down from the first guess. */
  private async tune(): Promise<void> {
    if (forcedTier()) return;
    const best = this.tier, { W, H } = this.w;
    const { tier, speed } = await settleTier(best, async () => (this.disposed ? 0 : this.galaxy.time(this.gl)), (s) => fitTier(best, s, W, H, devicePixelRatio || 1));
    if (this.disposed) return;
    this.timed = speed;
    this.setTier(tier);
  }

  private setTier(t: Tier): void {
    if (t === this.tier) return;
    this.tier = t;
    this.w.tier = t;
    if (!t.msaa) this.pipeline.plain();
    this.refit();
  }

  private async loadDetail(): Promise<void> {
    const maps = await Promise.all(BODY_MAPS.map((n) => this.texture(ASSETS.body(n))));
    if (this.disposed) return;
    maps.forEach((t, i) => this.solar.setMap(BODY_MAPS[i]!, t));
    const ring = await new TextureLoader().loadAsync(ASSETS.ring);
    ring.colorSpace = SRGBColorSpace;
    this.owned.push(ring);
    this.solar.setRingMap(ring);
    this.wake();
    if (this.tier.earth === '4k') {
      await this.earthB;
      const [a, b] = await Promise.all([this.texture(ASSETS.earthA('4k'), true), this.texture(ASSETS.earthB('4k'), true)]);
      if (this.disposed) return;
      this.earth.setTextures(a, b);
      this.wake();
    }
    (window as { __tex?: number }).__tex = 1;
  }

  // ---------------------------------------------------------------- state

  private setTrip(t: TripState | null): void {
    this.trip = t;
    this.store.set({ trip: !!t });
  }

  private setTime(t: number, live: boolean): void {
    this.run = null;
    this.w.t = t;
    this.w.live = live;
    this.store.set({ live });
    this.wake();
  }

  setMoments(moments: readonly Moment[]): void {
    const w = this.w;
    w.moments = moments.map((m) => ({ ...m }));
    w.times = w.moments.map((m) => dateTime(m.date));
    this.labels.build();
    this.marks = w.times.length ? passes(w.times[0]!, w.named) : [];
    this.shown = '';
    this.said = '';
    this.wake();
  }

  /**
   * Measure the interface and centre the map in the space it leaves. Each block says which edge it
   * sits against with its CSS --dock, so the rules live with the layout, per breakpoint. A block that
   * is sliding in counts where it will come to rest, so the map eases there alongside it.
   * Returns true if the canvas changed size, which clears it.
   */
  layout(): boolean {
    const w = this.w, cv = this.dom.canvas, was = cv.width + 'x' + cv.height;
    w.W = innerWidth;
    w.H = innerHeight;
    w.dpr = Math.max(1, Math.min(devicePixelRatio || 1, this.tier.dprMax) * this.dprScale);
    if (this.gl.getPixelRatio() !== w.dpr) this.gl.setPixelRatio(w.dpr);
    this.pipeline.setSize(w.W, w.H);
    this.galaxy.setSize(w.W * w.dpr, w.H * w.dpr);
    // Drawn at fewer pixels than the screen has, a star is spread wider and its middle dims: make up for it.
    this.stars.gain = (Math.min(devicePixelRatio || 1, 2) / w.dpr) ** 0.8;
    this.stars.u.uP.value = w.dpr * Math.max(0.85, Math.min(1.15, w.H / 800));
    let l = 0, t = 0, r = w.W, b = w.H;
    for (const e of this.dom.live.occluders) {
      const cs = getComputedStyle(e);
      const dock = cs.getPropertyValue('--dock').trim();
      if (!DOCKS.has(dock) || cs.display === 'none') continue;
      const box = e.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      // Undo the block's own slide, if any: Motion moves panels with a translate.
      const m = cs.transform === 'none' ? null : new DOMMatrixReadOnly(cs.transform);
      const x0 = box.left - (m?.m41 ?? 0), y0 = box.top - (m?.m42 ?? 0);
      switch (dock as Dock) {
        case 'top': t = Math.max(t, y0 + box.height); break;
        case 'bottom': b = Math.min(b, y0); break;
        case 'left': l = Math.max(l, x0 + box.width); break;
        case 'right': r = Math.min(r, x0); break;
      }
    }
    r = Math.max(r, l + 120);
    this.rig.setWant({ w: r - l, h: Math.max(120, b - t), x: (l + r) / 2 - w.W / 2, y: (t + b) / 2 - w.H / 2 });
    return cv.width + 'x' + cv.height !== was;
  }

  /** Lay out again, and draw whatever that changed. */
  private refit(): void {
    const { x, y, w, h } = this.rig.want, cleared = this.layout(), to = this.rig.want;
    // Resizing the canvas cleared it: draw again before the screen shows it empty.
    if (cleared && this.running) this.frame(performance.now());
    // A caption growing by a digit moves nothing; only its labels need another look.
    if (cleared || x !== to.x || y !== to.y || w !== to.w || h !== to.h) this.wake();
    else this.look();
  }

  private sky(): void {
    this.solar.compute(this.rig.view.D);
  }

  private sunny(): { th: number; ph: number } {
    const s = Math.atan2(this.w.sunD.x, this.w.sunD.z);
    return { th: s + 0.95, ph: 1.2 };
  }

  /** Fly to one of the four scales. A `steady` flight carries on if the camera is turned on the way. */
  level(l: Level, ms?: number, steady = false): void {
    const w = this.w;
    w.visiting = false;
    this.auto = l === 'stars';
    this.steer = true;
    this.sky();
    const angle = l === 'earth' ? this.sunny() : l === 'solar' ? { th: GAL_TH, ph: 1 } : { th: GAL_TH, ph: 1.12 };
    this.rig.go({ base: V(), D: this.rig.levelD(l), ...angle }, ms, steady);
    this.wake();
  }

  /** The opening screen: Earth turning slowly in sunlight, waiting for a birthday. */
  private opening(): void {
    const w = this.w, v = this.rig.view;
    this.intro = true;
    this.setTrip(null);
    w.picked = null;
    w.visiting = false;
    this.setTime(Date.now(), false);
    this.rig.fly = null;
    this.rig.drop();
    this.spin = 0;
    this.steer = false;
    this.auto = false;
    this.sky();
    const s = this.sunny();
    v.base.set(0, 0, 0);
    v.D = this.rig.levelD('earth');
    v.th = s.th;
    v.ph = s.ph;
  }

  /** Leave the opening with these moments and ride the birthday's light out. */
  begin(moments: readonly Moment[]): void {
    this.setMoments(moments);
    this.play();
  }

  private leaveOpening(): void {
    this.intro = false;
    this.store.set({ opening: false });
  }

  /** Play the trip. The map dims first: the sky of the birthday isn't the sky of today, and Earth faces another way. */
  play(): void {
    if (!this.w.times.length || this.dim) return;
    if (this.calm) {
      this.start();
      return;
    }
    if (this.trip) this.trip = null;
    this.w.visiting = false;
    this.store.set({ opening: false, panel: null, star: null, trip: true });
    this.dom.canvas.toggleAttribute('data-dim', true);
    this.dim = window.setTimeout(() => this.start(), DIM);
  }

  private undim(): void {
    clearTimeout(this.dim);
    this.dim = 0;
    this.dom.canvas.removeAttribute('data-dim');
  }

  /** Ride the birthday's light out from Earth, at once. */
  start(): void {
    const w = this.w;
    if (!w.times.length) return;
    this.undim();
    this.leaveOpening();
    this.prev = performance.now();
    w.picked = null;
    w.visiting = false;
    this.store.set({ panel: null, star: null });
    this.marks = passes(w.times[0]!, w.named);
    if (this.calm) {
      this.setTime(Date.now(), true);
      this.level('stars');
      return;
    }
    this.setTime(w.times[0]!, false);
    this.sky();
    this.rig.fly = null;
    this.rig.drop();
    this.auto = false;
    const s = this.sunny();
    const v = this.rig.view;
    v.base.set(0, 0, 0);
    v.D = this.rig.levelD('earth');
    v.ph = s.ph;
    v.th = s.th;
    this.steer = true;
    this.spin = 1;
    const age = Math.max(86400, (Date.now() - w.t) / 1000);
    this.setTrip({ t0: performance.now(), th: s.th, film: film(age, this.marks), out: false, heard: 0 });
    this.dom.cue?.({ on: 'start' });
  }

  /** Go straight to `s` seconds into the trip, for tests and screenshots. */
  seek(s: number): void {
    this.start();
    const trip = this.trip;
    if (!trip) return;
    trip.t0 = this.prev - s * 1000;
    trip.heard = trip.film.passes.filter((p) => p.at <= s).length;
    this.rig.view.th = heading(trip, Math.min(s, trip.film.pullBack));
    // Past the pull-back, take the view it leaves from and queue the flight, as the ride would have.
    const out = trip.t0 + trip.film.pullBack * 1000;
    if (this.prev > out) for (const t of [out - 1, out]) ride(trip, t, 0, this.w, this.rig, false);
  }

  /**
   * Leave the trip, for the nearby stars unless told to `stay`. If the light was still on its way it
   * runs on to today rather than jumping: with the flight out, so it stays in view, or briefly if staying.
   */
  endTrip(stay = false): void {
    const { w, trip } = this;
    const s = trip && !trip.out ? Math.max(0.05, (w.t - w.times[0]!) / 1000) : 0;
    const over = !!trip && elapsed(trip, performance.now()) >= trip.film.end;
    this.undim();
    if (this.intro) this.start(); // cut short while still dimming: there is no view to leave yet
    this.setTrip(null);
    this.setTime(Date.now(), true);
    this.dom.cue?.({ on: 'end', quick: !over });
    if (!stay) this.level('stars', undefined, true);
    const A = (w.t - w.times[0]!) / 1000;
    if (s && s < A && !this.calm) this.run = { t0: performance.now(), ms: (!stay && this.rig.fly?.ms) || RUN_ON, s, A };
  }

  /** Carry the light on to today, at the pace of the flight out. */
  private runOn(now: number): void {
    const { run, w } = this;
    if (!run) return;
    const k = Math.min(1, (now - run.t0) / run.ms);
    if (k >= 1) this.run = null;
    else w.t = w.times[0]! + run.s * (run.A / run.s) ** glide(Math.max(0, k)) * 1000;
  }

  /** A rail button: leave the trip and any card, and fly to that scale. */
  goLevel(l: Level): void {
    if (this.trip) this.endTrip(true);
    this.w.picked = null;
    this.store.set({ panel: null, star: null });
    this.level(l);
  }

  now(): void {
    this.setTime(Date.now(), true);
  }

  /** The time slider, 0..1000. */
  scrub(v: number): void {
    if (this.trip) this.endTrip(true);
    const t = this.first() + ((this.last() - this.first()) * v) / 1000;
    const live = Math.abs(t - Date.now()) < 0.12 * YR;
    this.setTime(live ? Date.now() : t, live);
  }

  private first(): number {
    return Math.min(...this.w.times);
  }

  private last(): number {
    return Date.now() + 25 * YR;
  }

  /** Open a star's card. */
  choose(s: Star): void {
    if (this.trip) this.endTrip(true);
    this.w.picked = s;
    this.store.set({ panel: 'star' });
    this.facts(true);
    if (this.w.visiting) this.stand(s);
  }

  /** Stand on a star and look back at Earth. */
  stand(s: Star): void {
    const w = this.w;
    if (this.trip) this.endTrip();
    w.visiting = true;
    this.auto = false;
    const d = s.p.clone().normalize();
    this.lookBack.set(s.p);
    this.facts(true);
    // Aim a quarter of the way back towards Earth, so the star, the line home and Earth all sit in frame.
    // The camera ends up where it always did, a fifth of the star's distance beyond it.
    const k = 0.25;
    this.rig.go({
      base: s.p.clone().multiplyScalar(1 - k),
      D: Math.max(1.6, s.d * (0.2 + k)),
      th: Math.atan2(d.x, d.z) + 0.2 * Math.min(1, w.free.w / 560),
      ph: Math.max(0.25, Math.min(2.9, Math.acos(d.y) - 0.16)),
    });
    this.wake();
  }

  gotoStar(name: string): void {
    const s = this.w.named.find((x) => x.name === name);
    if (!s) return;
    this.choose(s);
    this.stand(s);
  }

  /** The star card's main button. */
  toggleVisit(): void {
    if (this.w.visiting) this.shut();
    else if (this.w.picked) this.stand(this.w.picked);
  }

  /** Close every card. */
  shut(): void {
    this.w.picked = null;
    this.store.set({ panel: null, star: null });
    if (this.w.visiting) this.level('stars');
  }

  openAbout(): void {
    if (this.trip) this.endTrip();
    this.store.set({ panel: 'about', star: null });
  }

  openEdit(i: number): void {
    if (this.trip) this.endTrip();
    this.store.set({ panel: 'edit', editing: i, star: null });
  }

  private facts(force = false): void {
    const w = this.w, s = w.picked;
    if (!s || !w.moments.length) return;
    const key = Math.floor((w.t / YR) * 12) + s.name + s.d + w.live + w.visiting + w.moments.map((m) => m.date + m.label).join();
    if (key === this.shown && !force) return;
    this.shown = key;
    this.store.set({ star: { ...starFacts(s, w.t, w.live, w.moments), visiting: w.visiting } });
  }

  // ---------------------------------------------------------------- input: drag turns, wheel and pinch zoom, tap picks

  private bindInput(): void {
    const sky = this.dom.canvas, pts = new Map<number, [number, number]>();
    let moved = 0, pinch = 0;
    const on = <K extends keyof HTMLElementEventMap>(type: K, act: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => {
      const f = (e: HTMLElementEventMap[K]) => {
        act(e);
        if (this.rig.hand.on) this.go();
      };
      sky.addEventListener(type, f, o);
      this.cleanup.push(() => sky.removeEventListener(type, f, o));
    };
    const rig = this.rig;
    on('pointerdown', (e) => {
      sky.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) moved = 0;
      pinch = 0;
      rig.press(e.timeStamp, !!this.trip && this.steer);
    });
    on('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      moved += Math.abs(dx) + Math.abs(dy);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) {
        if (moved > 5) {
          rig.turned();
          this.spin = 0;
          this.steer = false;
          rig.turn(-dx * 0.006, -dy * 0.006, e.timeStamp);
        }
      } else {
        const [a, b] = [...pts.values()] as [[number, number], [number, number]];
        const q = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoom((pinch / q) ** 2.2);
        pinch = q;
        moved = 99;
      }
    });
    const up = (e: PointerEvent) => {
      if (pts.delete(e.pointerId) && e.type === 'pointerup' && moved <= 5) this.tap(e.clientX, e.clientY);
      pinch = 0;
      if (!pts.size) rig.release(e.timeStamp);
      else rig.press(e.timeStamp); // one finger left after a pinch: hold still, don't jump
    };
    on('pointerup', up);
    on('pointercancel', up);
    on('wheel', (e) => {
      e.preventDefault();
      // Lines (Firefox) and pages become pixels. A trackpad pinch arrives as ctrl + wheel with small
      // steps, so it gets a stronger factor; a mouse notch (~100 px) zooms about 1.5×, eased.
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      this.zoom(Math.exp(Math.max(-120, Math.min(120, px)) * (e.ctrlKey ? 0.012 : 0.0042)));
    }, { passive: false });
  }

  private zoom(k: number): void {
    const w = this.w, v = this.rig.view;
    if (this.intro) return;
    if (this.trip) this.endTrip(true);
    this.auto = false;
    this.rig.fly = null;
    const goal = Number.isNaN(this.rig.hand.lD) ? v.D : Math.exp(this.rig.hand.lD);
    if (w.visiting && goal * k > 400) {
      w.visiting = false;
      this.rig.home(V());
      w.picked = null;
      this.store.set({ panel: null, star: null });
    }
    this.rig.zoom(k, w.visiting ? 0.4 : DMIN, this.rig.fit(62000));
  }

  private readonly tapV = V();
  private tap(x: number, y: number): void {
    const w = this.w, D = this.rig.view.D;
    if (this.trip || this.intro || D < 1.5 || D > 1500) return;
    let best: Star | null = null, bs = 30;
    for (const s of w.stars) {
      if (s === w.picked && w.visiting) continue;
      const q = w.at(s.p, this.tapV).project(w.cam);
      if (!(q.z < 1 && q.z > -1)) continue;
      const d = Math.hypot(((q.x + 1) / 2) * w.W - x, ((1 - q.y) / 2) * w.H - y) + (s.name ? 0 : 9) + Math.max(0, s.mag - 3) * 0.7;
      if (d < bs) {
        bs = d;
        best = s;
      }
    }
    if (best) this.choose(best);
  }

  // ---------------------------------------------------------------- the frame

  /** Notice people coming and going: the idle motion runs while someone is there, and nothing runs while the page is hidden. */
  private bindPace(): void {
    const on = (t: EventTarget, type: string, f: () => void) => {
      t.addEventListener(type, f, { passive: true, capture: true });
      this.cleanup.push(() => t.removeEventListener(type, f, { capture: true }));
    };
    const here = () => {
      this.pace.attend();
      if (this.pace.drift < 1) this.look(); // the idle motion had stopped: start it again
    };
    for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focus']) on(window, type, here);
    on(document, 'visibilitychange', () => {
      if (document.hidden) this.sleep();
      else this.wake();
    });
    this.cleanup.push(this.store.subscribe(() => this.wake()));
  }

  /** Something changed: draw at the full rate for a moment, starting with the next refresh. */
  private wake(): void {
    this.pace.wake(performance.now());
    this.go();
  }

  /** Ask for the next frame now rather than when the pace would have. */
  private go(): void {
    if (!this.running || this.raf || this.disposed || document.hidden) return;
    clearTimeout(this.timer);
    this.timer = 0;
    this.resting = false;
    this.raf = requestAnimationFrame(this.loop);
  }

  /** If the map is resting, draw it once, to see whether anything moves now. */
  private look(): void {
    if (!this.resting) return;
    this.fresh = true;
    this.go();
  }

  private sleep(): void {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    this.raf = this.timer = 0;
    this.drew = false;
  }

  /** Frames a second the map needs just now. */
  private fps(now: number): number {
    const { rig } = this;
    return this.pace.fps(now, {
      busy: !!this.trip || !!this.run || !!rig.fly || rig.hand.on || rig.unsettled() || this.galaxy.refining,
      speed: this.speed,
      turning: this.intro,
      shimmer: this.shells.film || this.w.sol,
    });
  }

  private readonly loop = (now: number): void => {
    this.raf = 0;
    if (this.disposed) return;
    const draw = this.fresh || due(now - this.prev, this.fps(now));
    if (draw) {
      if (this.drew && this.monitor.tick(now - this.prev)) this.cheaper();
      this.fresh = false;
      this.frame(now);
    }
    this.drew = draw;
    const fps = this.fps(now);
    if (fps === 0) this.rest();
    else {
      const ms = nap(performance.now() - this.prev, fps);
      if (ms < 4) this.go();
      else this.later(() => this.go(), ms);
    }
  };

  /** A timer instead of a frame: the screen isn't asked to refresh meanwhile. */
  private later(f: () => void, ms: number): void {
    this.drew = false;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      f();
    }, ms);
  }

  /** The map is a still picture: leave it on screen, and only keep the caption counting. */
  private rest(): void {
    this.pace.rest();
    this.resting = true;
    this.later(() => {
      const { w } = this, now = performance.now();
      if (w.live) w.t = Date.now();
      const moved = this.rig.view.D !== this.was.D || this.rig.view.th !== this.was.th || this.rig.view.ph !== this.was.ph;
      if (moved || (w.live && w.sol && now - this.prev > REFRESH)) this.look();
      else this.words(now);
      if (!this.raf) this.rest();
    }, COUNT);
  }

  /** Frames are running slow: lower the pixel ratio, then the tier. */
  private cheaper(): void {
    const floor = Math.min(1, (devicePixelRatio || 1) * 0.6);
    if (Math.min(devicePixelRatio || 1, this.tier.dprMax) * this.dprScale > Math.max(1, floor) + 0.01) {
      this.dprScale = Math.max(0.6, this.dprScale - 0.15);
    } else {
      const t = lowerTier(this.tier);
      if (t) this.setTier(t);
      return;
    }
    this.layout();
  }

  frame(now: number): void {
    const { w, rig, pace } = this;
    const v = rig.view;
    const gap = now - this.prev;
    const dt = Math.max(0, Math.min(0.05, gap / 1000));
    this.prev = now;
    const shown = Math.max(0, Math.min(0.1, gap / 1000)); // the slowest pace is 10 a second
    w.clock += shown;
    pace.step(shown);
    if (gap > GAP) {
      if (this.trip) this.trip.t0 += gap;
      if (rig.fly && this.trip) rig.fly.t0 += gap;
    }
    if (rig.unsettled()) rig.aim(Math.min(1, dt * 3.2));
    if (this.trip) {
      if (!ride(this.trip, now, dt, w, rig, this.steer)) this.endTrip();
      else this.cues(this.trip, now);
    } else if (this.intro) w.t += dt * 1000 * LAPSE * pace.drift;
    else if (w.live) w.t = Date.now();
    this.runOn(now);
    if (rig.fly) rig.step(now);
    else if (this.auto && !this.trip) v.D *= (rig.fit(w.maxR()) / v.D) ** Math.min(1, dt * 4);
    // The opening keeps Earth framed as the question and the date field settle into place.
    else if (this.intro && !rig.hand.on) v.D *= (rig.levelD('earth') / v.D) ** Math.min(1, dt * 4);
    rig.follow(dt);
    if (!rig.fly && !this.trip && !w.visiting && !rig.hand.on) {
      const k = dt * pace.drift;
      if (this.spin && v.D < 6000) v.th += k * 0.018;
      if (this.steer && v.D > 6000) {
        v.th += turn(v.th, GAL_TH) * k * 0.5 * shift(v.D);
        v.ph += (1.12 - v.ph) * k * 0.5;
      }
    }
    const { was } = this;
    if (dt) this.speed = (Math.abs(v.th - was.th) + Math.abs(v.ph - was.ph) + Math.abs(Math.log(v.D / was.D)) + v.base.distanceTo(was.base) / v.D) / dt;
    was.D = v.D;
    was.th = v.th;
    was.ph = v.ph;
    was.base.copy(v.base);
    rig.place();
    w.D = v.D;
    w.L = lg(v.D);
    w.sol = v.D < 0.3;
    w.px = 0.8284 / w.H;
    if (w.sol) this.sky();

    this.solar.update();
    this.earth.update();
    this.rings.update();
    this.shells.update();
    this.markers.update();
    this.lookBack.update();
    this.stars.update();
    this.galaxy.update();
    this.galaxy.render(this.gl);
    this.pipeline.smooth(v.D < SMOOTH);
    this.pipeline.render(dt);
    this.labels.draw();
    this.words(now);
    if (!this.galaxyQueued) this.loadGalaxy();
  }

  /** Tell the sound what has just been passed, and when the view pulls back. */
  private cues(trip: TripState, now: number): void {
    const { passes } = trip.film;
    const kind = (m: Mark): Kind => (m.h ? 'edge' : m.r > 1 ? 'star' : 'world');
    for (let p = passes[trip.heard]; p && p.at <= elapsed(trip, now); p = passes[trip.heard]) {
      const k = kind(p.mark);
      this.dom.cue?.({ on: 'pass', kind: k, n: passes.slice(0, trip.heard).filter((q) => kind(q.mark) === k).length });
      trip.heard++;
    }
    if (trip.out && trip.heard <= passes.length) {
      this.dom.cue?.({ on: 'out' });
      trip.heard = passes.length + 1;
    }
  }

  private words(now: number): void {
    const { w, trip } = this;
    const live = this.dom.live;
    if (this.intro || this.dim || !w.times.length) return;
    const birth = w.times[0]!;
    // On a flight, say where it's going rather than everything it passes on the way.
    const D = (!trip && this.rig.fly?.to.D) || this.rig.view.D;
    const h = trip && !trip.out
      ? tripHeadline(birth, passed(trip, now))
      : headline({ D, t: this.run ? Date.now() : w.t, birth, marks: this.marks, stars: w.stars, named: w.named, voyager: w.voy.length() });
    const key = lineKey(h);
    if (key !== this.said) {
      this.said = key;
      live.caption(h);
    }
    live.setAge(trip && ageAt(trip.film, elapsed(trip, now)));
    live.setWhen(w.live || trip?.out ? 'Today' : shortMonthYear(w.t));
    live.setScrub(clamp(((w.t - this.first()) / (this.last() - this.first())) * 1000, 0, 1000), w.live || !!trip);
    this.store.set({ level: levelAt(this.rig.view.D) });
    if (w.picked && this.store.get().panel === 'star') this.facts();
  }

  // ---------------------------------------------------------------- debug and teardown

  /** Jump straight to a scale, for screenshots and tests. */
  jump(l: Level, o: { t?: number; D?: number } = {}): void {
    if (!this.w.times.length) return;
    this.undim();
    this.leaveOpening();
    this.setTrip(null);
    this.rig.fly = null;
    this.rig.drop();
    this.setTime(o.t || Date.now(), !o.t);
    this.spin = 0;
    this.level(l);
    this.rig.land();
    if (o.D) {
      this.rig.view.D = o.D;
      this.auto = false;
    }
  }

  /** Finish easing the framing at once, for screenshots: any flight, the free area, and the scale that follows it. */
  settle(): void {
    this.wake();
    const v = this.rig.view;
    if (!this.trip) this.rig.land();
    this.rig.settle();
    if (this.trip || this.rig.hand.on) return;
    if (this.intro) v.D = this.rig.levelD('earth');
    else if (this.auto) v.D = this.rig.fit(this.w.maxR());
  }

  /** Centre the view on a planet or the Moon, for close looks from the console. */
  focusBody(name: string, D: number): void {
    const b = this.solar.positions.find((x) => x.name === name);
    if (!b) return;
    this.rig.fly = null;
    this.rig.view.base.copy(b.p);
    this.rig.view.D = D;
    this.hold();
  }

  /** Stop the idle turn and steering, so a view set from the console stays put. */
  hold(): void {
    this.rig.drop();
    this.spin = 0;
    this.steer = false;
    this.auto = false;
    this.wake();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sleep();
    clearTimeout(this.dim);
    for (const f of this.cleanup) f();
    this.w.scene.traverse((o) => {
      const m = o as { geometry?: { dispose(): void }; material?: { dispose(): void; map?: { dispose(): void } | null } };
      m.geometry?.dispose();
      m.material?.map?.dispose();
      m.material?.dispose();
    });
    this.pipeline.dispose();
    this.galaxy.dispose();
    this.ktx.dispose();
    for (const t of this.owned) t.dispose();
    this.gl.dispose();
    this.labels.clear();
  }
}
