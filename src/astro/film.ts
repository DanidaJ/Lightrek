// The trip's script, worked out from the birthday before it starts: how fast the clock runs, when the
// light passes each thing, and when each caption goes up. Nothing here is fixed to one person's order.
import { clamp } from './math';
import { PACE, PACE_END, curve, pace, reach } from './pace';
import type { Mark } from './passes';
import { LS, YR } from './units';

/** Seconds holding on Earth before the light sets off. */
export const HOLD = 1.6;
/** A caption stays up at least this long, so it can be read. Passes closer together than this share one. */
export const DWELL = 1.6;
/** From the pull-back to the end: the flight out, then a hold on the whole galaxy. */
export const LINGER = 10.5;

/** One caption: when it goes up, in seconds from the start, and what the light has passed since the last. None yet on the first. */
export type Beat = { at: number; marks: readonly Mark[] };

export type Film = {
  /** Seconds since birth, `e` seconds into the trip. */
  since(e: number): number;
  /** When each thing is passed, in order. */
  passes: readonly { at: number; mark: Mark }[];
  beats: readonly Beat[];
  /** When the paced ride gives way to the run up to today, and when the view pulls back. */
  rideEnd: number;
  pullBack: number;
  end: number;
};

/** The caption schedule: something is announced once it has been passed, never before. */
export function schedule(passes: Film['passes'], dwell = DWELL): Beat[] {
  const beats: Beat[] = [{ at: 0, marks: [] }];
  let free = dwell, i = 0;
  while (i < passes.length) {
    const at = Math.max(passes[i]!.at, free);
    let j = i + 1;
    // Everything already behind the light by then shares the caption, except what has a headline of its own.
    if (!passes[i]!.mark.h) while (j < passes.length && passes[j]!.at <= at && !passes[j]!.mark.h) j++;
    beats.push({ at, marks: passes.slice(i, j).map((p) => p.mark) });
    free = at + dwell;
    i = j;
  }
  return beats;
}

/**
 * The trip for light that left `age` seconds ago, past `marks` (nearest first).
 *
 * The clock follows PACE out to three light-years, then runs up to today in log time and comes to
 * rest there. The named stars lie at roughly even steps of log distance, so this spreads them out. A
 * young child's light hasn't gone far, so their run up is shorter rather than a long wait.
 */
export function film(age: number, marks: readonly Mark[]): Film {
  const far = PACE[PACE.length - 1]![1];
  const ride = age >= far ? PACE_END : reach(pace, age, PACE_END);
  const runUp = 2.5 + 5.5 * clamp(Math.log(age / far) / Math.log(4), 0, 1);
  const last = ride + runUp;
  const clock = curve([...PACE.filter(([, s]) => s < age * 0.7), [last, age]], true);
  const passed = marks.filter((m) => m.r <= age * LS).map((mark) => ({ at: HOLD + reach(clock, mark.r / LS, last), mark }));
  const beats = schedule(passed);
  const pullBack = Math.max(HOLD + last, beats[beats.length - 1]!.at + DWELL);
  return {
    since: (e) => (e <= HOLD ? 0 : clock(e - HOLD)),
    passes: passed,
    beats,
    rideEnd: HOLD + ride,
    pullBack,
    end: pullBack + LINGER,
  };
}

/**
 * The age to count up at `e` seconds: whole years, once there are any and the captions have reached the
 * stars. "13 days after you were born" and "You're 3" would clash. A child whose light hasn't reached a star yet sees
 * their age once the last caption has had its time.
 */
export function ageAt(f: Film, e: number): number | null {
  const years = Math.floor((f.since(e) * 1000) / YR);
  const b = beatAt(f, e);
  const free = (b.marks[0]?.r ?? 0) > 1 || (b === f.beats[f.beats.length - 1] && e >= b.at + DWELL);
  return years >= 1 && free && e < f.pullBack ? years : null;
}

/** The caption up at `e` seconds. */
export function beatAt(f: Film, e: number): Beat {
  let b = f.beats[0]!;
  for (const x of f.beats) if (x.at <= e) b = x;
  return b;
}

/**
 * The trip as stills, for those who'd rather it didn't move: a time for each caption, from the middle of its
 * turn on screen, then the nearby stars today, then the whole galaxy.
 */
export function stills(f: Film): number[] {
  const at = f.beats.map((b, i) => (b.at + (f.beats[i + 1]?.at ?? f.pullBack)) / 2);
  return [...at, f.pullBack, f.end];
}
