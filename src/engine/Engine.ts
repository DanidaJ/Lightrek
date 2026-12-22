import { Color, RepeatWrapping, SRGBColorSpace, TextureLoader, WebGLRenderer, type Texture } from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { FULL, Pace, due, nap } from './Pace';
import { Pipeline } from './Pipeline';
import { FrameMonitor, bestTier, fitTier, forcedTier, lowerTier, settleTier, type Tier } from './Quality';
import { EDGE, MILKY_WAY } from '@/astro/beyond';
import { agoOf, momentTime, shortMonthYear } from '@/astro/dates';
import { ageAt, film, stills } from '@/astro/film';
import { headline, levelAt, lineKey, tripHeadline, type Level } from '@/astro/headline';
import { starFacts } from '@/astro/lookback';
import { clamp, lg, turn } from '@/astro/math';
import { passes, type Mark } from '@/astro/passes';
import { decodeStars } from '@/astro/starfile';
import { nearStars } from '@/astro/stars';
import { summary, type Summary } from '@/astro/summary';
import { RE, YR } from '@/astro/units';
import { lightMapProblem, type LightMap, type Moment } from '@/lightmap';
import type { Move } from '@/keys';
import type { Live } from '@/live';
import { FIRST, type First, type Part } from '@/loading';
import type { Kind } from '@/sound/score';
import { EARTH_ROOM, fitDistance, freeSpace } from '@/space';
import type { AppStore } from '@/store';
import { CameraRig, DMIN, GAL_TH, STARS_D, glide, shift } from './CameraRig';
import { pose } from './dawn';
import { elapsed, heading, passed, ride, type TripState } from './Trip';
import { Cosmos } from './layers/Cosmos';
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
  /** Lies over the map. With reduced motion, the last view fades out on it as the next one takes its place. */
  fade: HTMLCanvasElement;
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
/**
 * The home screen's view: the Sun this many times Earth's own radius (as seen) from its centre, just past its
 * edge, up and to the right (radians from the right on screen). Higher on narrow screens, which crop the side.
 */
const DAWN = { wide: { off: 1.4, way: 0.61 }, tall: { off: 1.28, way: 1.01 } } as const;
/** Going between the home screen and the question, the camera swings round Earth over this long (ms). */
const SWING = 2400;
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
/** With reduced motion, one view fades into the next over this long (ms). Matches --transition-duration-calm. */
const CUT = 320;
/** A zoom key zooms by this factor at once, then by this many powers of e a second while it's held. */
const KEY_ZOOM = 1.35, KEY_ZOOMING = 2.2;
/** Slow frames lower the pixel ratio to this share of the tier's, and then the tier. */
const LEAST = 0.6;
/** Without its graphics for this long (ms) while someone is looking, the map won't be coming back by itself. */
const LOST = 4000;
/** Zooming out stops once the whole observable universe is in view. */
const FARTHEST = EDGE * 1.12;
/** A time slider spanning more years than this counts back in powers of ten, so recent years keep their room. */
const LOG_SPAN = 5000;

export class NoWebGLError extends Error {}

type CreateOptions = {
  debug?: boolean;
  signal?: AbortSignal;
  /** Told as each part of what Earth needs is ready. */
  progress?: (part: Part) => void;
};

/** What comes after the first picture (FIRST, in loading.ts, is what comes before it). */
const ASSETS = {
  /** Earth's day colour + water, and its clouds + night lights, at 2K or 4K. */
  earthA: (k: '2k' | '4k') => `/textures/earth-a-${k}.ktx2`,
  earthB: (k: '2k' | '4k') => `/textures/earth-b-${k}.ktx2`,
  body: (n: BodyName) => `/textures/${n.toLowerCase()}.ktx2`,
  ring: '/textures/saturn-ring.png',
  /** The Milky Way's face-on light and dust, and a small picture of it to scatter stars by. */
  galaxy: (k: '2k' | '4k') => `/textures/galaxy-${k}.ktx2`,
  galaxyPoints: '/textures/galaxy-points.jpg',
};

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
  private readonly cosmos: Cosmos;
  private readonly labels: Labels;

  trip: TripState | null = null;
  /** The map is dimming before the trip: the timer that starts it. */
  private dim = 0;
  /** The light running on to today after the trip was cut short: from `s` seconds since birth to `A`. */
  private run: { t0: number; ms: number; s: number; A: number } | null = null;
  marks: Mark[] = [];
  /** Keep the view framed on the largest shell: the stars view, or the universe's. */
  private auto = true;
  private autoLevel: Level = 'stars';
  /** Turn towards the galaxy's angle when far out. */
  private steer = true;
  /** Slow idle turn. */
  private spin: number;
  /** Zoom keys held down: 1 for out, -1 for in. */
  private zooming = 0;
  private readonly keys = new Set<Move>();
  /** The last view fading out over the new one, and whether that has been set up since the last frame. */
  private fading: Animation | null = null;
  private cutting = false;
  /** The browser has taken the graphics away: the timer that gives up on getting them back. */
  private lost = 0;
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
  /** Which opening screen it is: home looks at the night side with the Sun past Earth's edge; the question, in daylight. */
  private stage: 'home' | 'ask' = 'home';
  /** The camera is where the opening put it, and nobody has turned it since. */
  private posed = false;
  private disposed = false;
  private readonly cleanup: (() => void)[] = [];

  private constructor(private readonly dom: EngineDom, private readonly store: AppStore) {
    try {
      this.gl = new WebGLRenderer({ canvas: dom.canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
    } catch {
      throw new NoWebGLError('This map needs WebGL 2, which this browser has switched off or doesn’t support.');
    }
    this.ktx = new KTX2Loader().setTranscoderPath(FIRST.decoder).detectSupport(this.gl);
    const w = this.w;
    this.tier = forcedTier() ?? bestTier();
    w.tier = this.tier;
    this.pipeline = new Pipeline(this.gl, w.scene, w.cam, this.tier);
    w.scene.background = new Color('#050f13');
    this.rig = new CameraRig(w, this.calm);
    this.rig.onCut = () => this.cut();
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
    this.cosmos = new Cosmos(w);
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
      opening: () => this.intro,
      starCard: () => this.store.get().panel === 'star',
    });
  }

  /**
   * Start the map from one LightMap, or from none on a first visit, with the files in `first` already on
   * their way. Resolves once Earth and the stars are loaded. While the store says `opening`, Earth turns and
   * waits for `begin()`; otherwise the trip starts.
   */
  static async create(dom: EngineDom, store: AppStore, map: LightMap | null, first: First, opts: CreateOptions = {}): Promise<Engine> {
    const problem = map && lightMapProblem(map);
    if (problem) throw new Error(`Unusable LightMap: ${problem}`);
    const e = new Engine(dom, store);
    try {
      if (opts.debug) (await import('./debug')).attachDebug(e);
      await e.load(map, first, opts);
    } catch (err) {
      e.dispose();
      throw err;
    }
    return e;
  }

  private async load(map: LightMap | null, first: First, { signal, progress }: CreateOptions): Promise<void> {
    const w = this.w;
    // The decoder is fetched alongside the first texture rather than after it.
    void this.ktx.init().then(() => progress?.('decoder'), () => {});
    const [bin, dayA] = await Promise.all([first.stars, first.earth.then((b) => this.unpack(b, true))]);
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
    watch();
    this.cleanup.push(this.dom.live.watch(watch), () => ro.disconnect());
    // Fonts arrive when they're first used, the labels' italics after everything else: measure again.
    const fonts = () => {
      this.labels.remeasure();
      this.refit();
    };
    document.fonts.addEventListener('loadingdone', fonts);
    this.cleanup.push(() => document.fonts.removeEventListener('loadingdone', fonts));
    this.bindInput();
    this.bindPace();
    this.bindLoss();
    this.rig.view.D = this.rig.levelD('earth');
    this.stage = this.store.get().opening === 'ask' ? 'ask' : 'home';
    if (this.store.get().opening || !w.moments.length) this.opening();
    else this.start();
    this.running = !(window as { __hold?: boolean }).__hold;
    // The first picture is on the canvas before anyone is told it's there.
    if (this.running) this.frame(performance.now());
    progress?.('picture');
    this.store.set({ status: 'ready' });
    this.wake();
  }

  private earthB: Promise<void> = Promise.resolve();

  /** A KTX2 texture, owned by the engine and freed with it. Earth's maps wrap around the globe. */
  private async texture(url: string, wrap = false): Promise<Texture> {
    return this.own(await this.ktx.loadAsync(url), wrap);
  }

  /** The same, from a file already downloaded. */
  private async unpack(file: ArrayBuffer, wrap: boolean): Promise<Texture> {
    return this.own(await new Promise<Texture>((ok, fail) => this.ktx.parse(file, ok, fail)), wrap);
  }

  private own(t: Texture, wrap: boolean): Texture {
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
        this.buildCosmos();
        await this.loadDetail();
      } catch (err) {
        if (!this.disposed) console.info('Lightrek: some textures did not load', err);
      }
    };
    if ('requestIdleCallback' in window) requestIdleCallback(() => void go(), { timeout: 500 });
    else setTimeout(() => void go(), 0);
  }

  /** Make the universe beyond the Milky Way a piece at a time, whenever the page is idle. */
  private buildCosmos(): void {
    const next = () => {
      if (this.disposed) return;
      const done = this.cosmos.build();
      this.wake();
      if (done) (window as { __cosmos?: number }).__cosmos = 1;
      else if ('requestIdleCallback' in window) requestIdleCallback(next, { timeout: 400 });
      else setTimeout(next, 0);
    };
    next();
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
    this.galaxy.thin();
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
    this.store.set({ trip: !!t, step: null });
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
    w.times = w.moments.map((m) => momentTime(m.date));
    this.labels.build();
    this.marks = w.times.length ? this.passes() : [];
    this.shown = '';
    this.said = '';
    this.wake();
  }

  /** What the first moment's light passes. A moment counted in years ago passes the planets wherever they were. */
  private passes(): Mark[] {
    const w = this.w;
    return passes(w.times[0]!, w.named, agoOf(w.moments[0]!.date) !== null);
  }

  /** Where the map settles after the trip: among the nearby stars if the whole shell fits there, or as far out as the light has gone. */
  private home(): Level {
    const r = this.w.maxR();
    return r > MILKY_WAY.edge ? 'universe' : this.rig.fit(r) > STARS_D ? 'galaxy' : 'stars';
  }

  /**
   * Measure the interface and centre the map in the space it leaves. Returns true if the canvas changed
   * size, which clears it.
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
    this.rig.setWant(freeSpace(this.dom.live.occluders, w.W, w.H));
    return cv.width + 'x' + cv.height !== was;
  }

  /** Lay out again, and draw whatever that changed. */
  private refit(): void {
    const { x, y, w, h } = this.rig.want, cleared = this.layout(), to = this.rig.want;
    // A new window size changes how large Earth looks, so where the Sun must be to sit just past its edge.
    if (cleared && this.intro && this.posed && !this.rig.fly && !this.rig.hand.on) Object.assign(this.rig.view, this.openingView());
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
    this.cut();
    w.visiting = false;
    this.auto = l === 'stars' || l === 'universe';
    this.autoLevel = l;
    this.steer = true;
    this.sky();
    const angle = l === 'earth' ? this.sunny() : l === 'solar' ? { th: GAL_TH, ph: 1 } : { th: GAL_TH, ph: 1.12 };
    this.rig.go({ base: V(), D: this.rig.levelD(l), ...angle }, ms, steady);
    this.wake();
  }

  /** Where the opening screen's camera stands: see `stage`. Worked out for the layout the screen is settling into. */
  private openingView(): { th: number; ph: number } {
    if (this.stage === 'ask') return this.sunny();
    const want = this.rig.want, D = fitDistance(RE, want, this.w.H) * EARTH_ROOM;
    const k = want.h > want.w ? DAWN.tall : DAWN.wide;
    return pose(this.w.sunD, Math.asin(Math.min(1, RE / D)) * k.off, k.way);
  }

  /** The opening has moved to the other screen: swing round to its view. */
  setOpening(stage: 'home' | 'ask'): void {
    if (stage === this.stage) return;
    this.stage = stage;
    if (!this.intro) return;
    this.posed = true;
    this.sky();
    this.rig.swing(this.openingView(), SWING);
    this.wake();
  }

  /** The opening screen: Earth turning slowly, waiting for a day to follow. */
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
    const s = this.openingView();
    this.posed = true;
    v.base.set(0, 0, 0);
    v.D = this.rig.levelD('earth');
    v.th = s.th;
    v.ph = s.ph;
  }

  /**
   * Back to the home screen from the map, a star or the trip: the map fades out and comes back as Earth at
   * dawn, waiting for a day. The moments are kept, so the question starts from the last one.
   */
  goHome(): void {
    if (this.intro) return;
    if (this.trip) this.dom.cue?.({ on: 'end', quick: true });
    this.cut();
    this.undim();
    this.run = null;
    this.setTrip(null);
    this.stage = 'home';
    this.store.set({ opening: 'home', panel: null, star: null });
    const arrive = () => {
      this.undim();
      this.opening();
      this.wake();
    };
    // Calm: the old picture cross-fades into the new one. Otherwise the map dims, as it does before a trip.
    if (this.calm || !this.running) return arrive();
    this.dom.canvas.toggleAttribute('data-dim', true);
    this.dim = window.setTimeout(arrive, DIM);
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
    this.cut();
    this.undim();
    this.leaveOpening();
    this.prev = performance.now();
    w.picked = null;
    w.visiting = false;
    this.store.set({ panel: null, star: null });
    this.marks = this.passes();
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
    this.setTrip({ t0: performance.now(), th: s.th, film: film(age, this.marks), out: false, heard: 0, held: null });
    this.dom.cue?.({ on: 'start' });
    if (this.calm) this.step(0);
  }

  /**
   * Show one still of the trip, for those who'd rather it didn't move: they go through it at their own
   * speed, and each still fades into the next. Going on from the last one ends the trip.
   */
  step(i: number): void {
    const { trip } = this;
    if (!trip || i < 0) return;
    const at = stills(trip.film);
    if (i >= at.length) {
      this.endTrip();
      return;
    }
    this.cut();
    // Going back is silent: what was passed has been heard.
    if (trip.held !== null && at[i]! < trip.held) trip.heard = trip.film.passes.filter((p) => p.at <= at[i]!).length;
    trip.held = at[i]!;
    trip.out = trip.held >= trip.film.pullBack;
    this.steer = true;
    this.rig.drop();
    this.store.set({ step: { at: i, of: at.length } });
    this.wake();
  }

  /** Go straight to `s` seconds into the trip, for tests and screenshots. */
  seek(s: number): void {
    this.start();
    const trip = this.trip;
    if (!trip) return;
    if (trip.held !== null) {
      trip.held = s;
      return;
    }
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
    this.cut();
    const s = trip && !trip.out ? Math.max(0.05, w.elapsed() / 1000) : 0;
    const over = !!trip && elapsed(trip, performance.now()) >= trip.film.end - 1e-6;
    this.undim();
    if (this.intro) this.start(); // cut short while still dimming: there is no view to leave yet
    this.setTrip(null);
    this.setTime(Date.now(), true);
    this.dom.cue?.({ on: 'end', quick: !over });
    if (!stay) this.level(this.home(), undefined, true);
    const A = w.elapsed() / 1000;
    if (s && s < A && !this.calm) this.run = { t0: performance.now(), ms: (!stay && this.rig.fly?.ms) || RUN_ON, s, A };
  }

  /** Carry the light on to today, at the pace of the flight out. */
  private runOn(now: number): void {
    const { run, w } = this;
    if (!run) return;
    const k = Math.min(1, (now - run.t0) / run.ms);
    if (k >= 1) this.run = null;
    else w.since(run.s * (run.A / run.s) ** glide(Math.max(0, k)) * 1000);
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
    const t = this.slid(v);
    const live = Math.abs(t - Date.now()) < 0.12 * YR;
    this.setTime(live ? Date.now() : t, live);
  }

  private first(): number {
    return Math.min(...this.w.times);
  }

  private last(): number {
    return Date.now() + 25 * YR;
  }

  /** The instant at slider position v (0..1000): even steps of time, or for a long span, of years back from the end in powers of ten. */
  private slid(v: number): number {
    const a = this.first(), b = this.last(), span = (b - a) / YR;
    if (span <= LOG_SPAN) return a + ((b - a) * v) / 1000;
    return b - ((span + 1) ** (1 - v / 1000) - 1) * YR;
  }

  /** The slider position for instant t: the inverse of `slid`. */
  private slider(t: number): number {
    const a = this.first(), b = this.last(), span = (b - a) / YR;
    if (span <= LOG_SPAN) return ((t - a) / (b - a)) * 1000;
    return (1 - Math.log(Math.max(0, b - t) / YR + 1) / Math.log(span + 1)) * 1000;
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
    this.cut();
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

  /** Everything the map says about these moments, in sentences. */
  inWords(): Summary {
    return summary(this.w.moments, this.w.stars, Date.now());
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
    this.rig.zoom(k, w.visiting ? 0.4 : DMIN, this.rig.fit(FARTHEST));
  }

  /** A key that steers the map went down or came up: the arrows turn it, + and - zoom. */
  steerBy(move: Move, down: boolean): void {
    const { keys, rig } = this, has = (m: Move) => Number(keys.has(m));
    if (keys.has(move) === down) return; // a held key repeats
    if (down) keys.add(move);
    else keys.delete(move);
    const turning = move !== 'in' && move !== 'out';
    if (turning) {
      if (down) {
        rig.turned();
        this.spin = 0;
        this.steer = false;
      }
      rig.steer(has('right') - has('left'), has('down') - has('up'));
    } else {
      this.zooming = has('out') - has('in');
      if (down) this.zoom(KEY_ZOOM ** (move === 'out' ? 1 : -1));
    }
    if (down) this.wake();
  }

  /** Every key let go: focus has gone elsewhere, and their release with it. */
  private letGo(): void {
    for (const m of [...this.keys]) this.steerBy(m, false);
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
    const on = (t: EventTarget, type: string, f: (e: Event) => void) => {
      t.addEventListener(type, f, { passive: true, capture: true });
      this.cleanup.push(() => t.removeEventListener(type, f, { capture: true }));
    };
    const here = () => {
      this.pace.attend();
      if (this.pace.drift < 1) this.look(); // the idle motion had stopped: start it again
    };
    for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focus']) on(window, type, here);
    on(window, 'blur', (e) => {
      if (e.target === window) this.letGo(); // not just focus moving from one control to another
    });
    on(document, 'visibilitychange', () => {
      if (document.hidden) this.sleep();
      else this.wake();
      this.giveUp();
    });
    this.cleanup.push(this.store.subscribe(() => this.wake()));
  }

  /**
   * The browser can take the graphics away: a phone short of memory, a driver restarting. three.js uploads
   * everything again when they come back; until then the map fades out and waits, trip and all.
   */
  private bindLoss(): void {
    const cv = this.dom.canvas;
    const on = (type: string, f: () => void) => {
      cv.addEventListener(type, f);
      this.cleanup.push(() => cv.removeEventListener(type, f));
    };
    on('webglcontextlost', () => {
      this.running = false;
      this.sleep();
      cv.toggleAttribute('data-lost', true);
      this.lost = -1;
      this.giveUp();
    });
    on('webglcontextrestored', () => {
      clearTimeout(this.lost);
      this.lost = 0;
      this.galaxy.forget();
      this.running = !(window as { __hold?: boolean }).__hold;
      if (!this.running) return;
      this.frame(performance.now());
      cv.removeAttribute('data-lost');
      if (this.store.get().status === 'lost') this.store.set({ status: 'ready' });
      this.wake();
    });
  }

  /** If the graphics are gone and don't come back while someone is looking, say so. They can still return after that. */
  private giveUp(): void {
    if (!this.lost) return;
    clearTimeout(this.lost);
    this.lost = document.hidden ? -1 : window.setTimeout(() => this.store.set({ status: 'lost' }), LOST);
  }

  /**
   * With reduced motion, keep a copy of the view on screen over the map and fade it out, so whatever comes
   * next appears as a cross-fade rather than a flight or a jump. Call it before changing anything.
   */
  private cut(): void {
    if (!this.calm || !this.running || this.cutting) return;
    this.cutting = true;
    const { canvas: cv, fade } = this.dom, left = this.fading ? Number(getComputedStyle(fade).opacity) : 0;
    // The canvas is only readable straight after it's drawn. Nothing has moved since the last frame, so this is that frame.
    this.pipeline.render(0);
    const same = fade.width === cv.width && fade.height === cv.height;
    if (!same) Object.assign(fade, { width: cv.width, height: cv.height });
    const x = fade.getContext('2d');
    if (!x) return;
    // In the middle of another fade: start from the mixture on screen.
    x.globalAlpha = same ? 1 - left : 1;
    x.drawImage(cv, 0, 0);
    this.fading?.cancel();
    this.fading = fade.animate({ opacity: [1, 0] }, { duration: CUT, easing: 'ease-in-out' });
    this.fading.onfinish = () => {
      this.fading = null;
      fade.width = fade.height = 0; // gives its memory back
    };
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
      busy: (!!this.trip && this.trip.held === null) || !!this.run || !!rig.fly || rig.hand.on || rig.unsettled() || this.galaxy.refining,
      speed: this.speed,
      turning: this.intro && !this.calm,
      shimmer: !this.calm && (this.shells.film || this.w.sol),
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
    const ratio = Math.min(devicePixelRatio || 1, this.tier.dprMax) * this.dprScale;
    if (ratio > 1 && this.dprScale > LEAST) {
      this.dprScale = Math.max(LEAST, this.dprScale - 0.15);
    } else {
      const t = lowerTier(this.tier);
      if (t) this.setTier(t);
      return;
    }
    this.layout();
  }

  frame(now: number): void {
    const { w, rig, pace, calm } = this;
    const v = rig.view;
    this.cutting = false;
    const gap = now - this.prev;
    const dt = Math.max(0, Math.min(0.05, gap / 1000));
    this.prev = now;
    const shown = Math.max(0, Math.min(0.1, gap / 1000)); // the slowest pace is 10 a second
    if (!calm) w.clock += shown;
    pace.step(shown);
    if (gap > GAP) {
      if (this.trip) this.trip.t0 += gap;
      if (rig.fly && this.trip) rig.fly.t0 += gap;
    }
    if (this.zooming) this.zoom(Math.exp(this.zooming * KEY_ZOOMING * dt));
    if (rig.unsettled()) rig.aim(Math.min(1, dt * 3.2));
    if (this.trip) {
      if (!ride(this.trip, now, dt, w, rig, this.steer)) this.endTrip();
      else this.cues(this.trip, now);
    } else if (this.intro) w.t += calm ? 0 : dt * 1000 * LAPSE * pace.drift;
    else if (w.live) w.t = Date.now();
    this.runOn(now);
    const ease = calm ? 1 : Math.min(1, dt * 4);
    // A flight that only turns the camera leaves the framing below to carry on.
    const flying = !!rig.fly && !rig.fly.turnOnly;
    if (rig.hand.on) this.posed = false;
    if (rig.fly) rig.step(now);
    if (!flying) {
      if (this.auto && !this.trip) v.D *= (rig.levelD(this.autoLevel) / v.D) ** ease;
      // The opening keeps Earth framed as the question and the date field settle into place.
      else if (this.intro && !rig.hand.on) v.D *= (rig.levelD('earth') / v.D) ** ease;
    }
    rig.follow(dt);
    if (!rig.fly && !this.trip && !w.visiting && !rig.hand.on && !calm) {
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
    this.cosmos.update();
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
      live.caption(h, !trip ? 'settled' : trip.held !== null ? 'now' : trip.out || h.id === 'leave' ? 'settled' : 'head');
    }
    live.setAge(trip && ageAt(trip.film, elapsed(trip, now)));
    live.setWhen(w.live || trip?.out ? 'Today' : shortMonthYear(w.t));
    live.setScrub(clamp(this.slider(w.t), 0, 1000), w.live || !!trip);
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
    else if (this.auto) v.D = this.rig.levelD(this.autoLevel);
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
    clearTimeout(this.lost);
    this.fading?.cancel();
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
