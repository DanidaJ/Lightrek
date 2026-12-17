/**
 * Quality tiers. One is picked at start from the device, and the frame-time monitor steps the
 * pixel ratio down (and then the tier) if frames run slow. `?quality=high|medium|low` overrides.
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
  /** Ray-march steps through the galaxy's disc. */
  volumeSteps: number;
};

export const TIERS: Record<TierName, Tier> = {
  high: { name: 'high', dprMax: 2, earth: '4k', galaxy: '4k', msaa: 4, points: 1, volumeScale: 0.5, volumeSteps: 48 },
  medium: { name: 'medium', dprMax: 2, earth: '2k', galaxy: '2k', msaa: 0, points: 0.7, volumeScale: 0.5, volumeSteps: 32 },
  low: { name: 'low', dprMax: 1.5, earth: '2k', galaxy: '2k', msaa: 0, points: 0.45, volumeScale: 0.35, volumeSteps: 22 },
};

const ORDER: TierName[] = ['high', 'medium', 'low'];

/** Pick a tier from what the browser says about the device. */
export function pickTier(search = location.search): Tier {
  const forced = new URLSearchParams(search).get('quality');
  if (forced && forced in TIERS) return TIERS[forced as TierName];
  const nav = navigator as Navigator & { deviceMemory?: number };
  const touch = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 700;
  if (touch && small) return (nav.deviceMemory ?? 4) <= 4 || (nav.hardwareConcurrency ?? 4) <= 4 ? TIERS.low : TIERS.medium;
  if (touch) return TIERS.medium;
  return TIERS.high;
}

export function lowerTier(t: Tier): Tier | null {
  const i = ORDER.indexOf(t.name);
  return i < ORDER.length - 1 ? TIERS[ORDER[i + 1]!] : null;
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
