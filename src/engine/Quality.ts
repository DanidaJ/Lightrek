/**
 * Quality tiers. The kind of device sets the best tier it may have; timing its graphics while Earth is
 * on screen then settles which one it gets, before anything large is downloaded. After that the
 * frame-time monitor steps the pixel ratio down (and then the tier) if frames still run slow.
 * `?quality=high|medium|low` overrides the choice.
 */
export type TierName = 'high' | 'medium' | 'low';

export type Tier = {
  name: TierName;
  /** Highest device pixel ratio rendered. */
  dprMax: number;
  /** Earth texture size loaded after the 2K first paint ('2k' means no upgrade). */
  earth: '4k' | '2k';
  /** The Milky Way's face-on map. */
  galaxy: '4k' | '2k';
  /** MSAA samples on the main render target (0 = off). */
  msaa: number;
  /** Share of the Milky Way's star points drawn. */
  points: number;
  /** Resolution of the galaxy's volume pass, as a share of the screen. */
  volumeScale: number;
  /** Ray-march steps along the galaxy's disc; rays that cut through it take fewer. */
  volumeSteps: number;
};

export const TIERS: Record<TierName, Tier> = {
  high: { name: 'high', dprMax: 2, earth: '4k', galaxy: '4k', msaa: 4, points: 1, volumeScale: 0.5, volumeSteps: 48 },
  medium: { name: 'medium', dprMax: 2, earth: '2k', galaxy: '2k', msaa: 0, points: 0.7, volumeScale: 0.5, volumeSteps: 40 },
  low: { name: 'low', dprMax: 1.5, earth: '2k', galaxy: '2k', msaa: 0, points: 0.45, volumeScale: 0.35, volumeSteps: 30 },
};

const ORDER: TierName[] = ['high', 'medium', 'low'];

/** The tier asked for in the address, if any. */
export function forcedTier(search = location.search): Tier | null {
  const name = new URLSearchParams(search).get('quality');
  return name && name in TIERS ? TIERS[name as TierName] : null;
}

/** The best tier this kind of device may have. Phones and tablets do without the 4K maps, whose memory they need more. */
export const bestTier = (): Tier => (matchMedia('(pointer: coarse)').matches ? TIERS.medium : TIERS.high);

/** A whole frame at its heaviest costs about this many times the cloud in it (measured: 1.3 at 20,000 light-years). */
const WHOLE = 1.4;
/** The most that frame may take (ms), to keep 60 a second with some room. */
const ROOM = 13;

/** The longest frame expected (ms) at a tier, on a screen of w × h CSS pixels, given the time the cloud takes per million pixels. */
export const heaviest = (t: Tier, speed: number, w: number, h: number, dpr: number): number =>
  ((w * h * Math.min(dpr, t.dprMax) ** 2) / 1e6) * t.volumeScale ** 2 * (t.volumeSteps / TIERS.high.volumeSteps) * speed * WHOLE;

/** The best tier from `best` down that this device can draw smoothly, or the lowest if none. */
export function fitTier(best: Tier, speed: number, w: number, h: number, dpr: number): Tier {
  for (let t = best; ; ) {
    const next = lowerTier(t);
    if (!next || heaviest(t, speed, w, h, dpr) <= ROOM) return t;
    t = next;
  }
}

export function lowerTier(t: Tier): Tier | null {
  const i = ORDER.indexOf(t.name);
  return i < ORDER.length - 1 ? TIERS[ORDER[i + 1]!] : null;
}

/** Times to try before accepting a lower tier, and the pause between them (ms). */
const TRIES = 8, BETWEEN = 150;

/**
 * Settle the tier by timing the device. Anything else using the graphics meanwhile, another tab or this
 * page's own loading, can only make it look slower than it is, so the quickest reading is the true one:
 * a lower tier is accepted only after several tries agree on it.
 */
export async function settleTier(
  best: Tier, time: () => Promise<number>, fit: (speed: number) => Tier,
  pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms)),
): Promise<{ tier: Tier; speed: number }> {
  let speed = await time();
  for (let i = 1; i < TRIES && fit(speed) !== best; i++) {
    await pause(BETWEEN);
    speed = Math.min(speed, await time());
  }
  return { tier: fit(speed), speed };
}

/**
 * Watches frame times. When the average stays above the budget for two seconds it asks for a
 * cheaper setting: first a lower pixel ratio, then a lower tier. It never steps back up.
 */
export class FrameMonitor {
  private avg = 16.7;
  private slow = 0;
  private settle = 0;

  constructor(private readonly budgetMs = 1000 / 50) {}

  /** Feed one frame's duration. Returns true when the caller should step quality down. */
  tick(ms: number): boolean {
    if (ms <= 0 || ms > 250) return false; // tab switches and stalls say nothing about steady speed
    this.avg += (ms - this.avg) * 0.05;
    if (this.settle > 0) {
      this.settle -= ms;
      return false;
    }
    this.slow = this.avg > this.budgetMs ? this.slow + ms : 0;
    if (this.slow < 2000) return false;
    this.slow = 0;
    this.settle = 3000; // give the cheaper setting time to show its effect
    return true;
  }
}
