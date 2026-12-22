// The trip's script, worked out from the birthday before it starts: how fast the clock runs, when the
// light passes each thing, and when each caption goes up. Nothing here is fixed to one person's order.
import { reach as outTo, travel } from './cosmos';
import { clamp } from './math';
import { PACE, PACE_END, curve, pace, reach, type Knot } from './pace';
import type { Mark } from './passes';
import { LS, YR } from './units';

/** Seconds holding on Earth before the light sets off. */
export const HOLD = 1.6;
/** A caption stays up at least this long, so it can be read. Passes closer together than this share one. */
export const DWELL = 1.6;
/** From the pull-back to the end: the flight out, then a hold on the whole galaxy. */
export const LINGER = 10.5;
/** Beyond this many light-years, the light goes from one landmark to the next: galaxies and clusters, not stars. */
export const FAR = 1e4;
/** Seconds from the nearest stars to the first landmark beyond them, and from the last landmark to where the light is now. */
const TO_FAR = 3, TO_NOW = 2.5;
/** Landmarks closer than this factor apart are passed in one stride and told in one caption. */
const TOGETHER = 1.3;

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
 * Knots for light that has gone beyond the stars: on from three light-years to each landmark in turn, a
 * caption's length apart, then to where the light is now. Seconds since birth at each are the years the
 * light takes to get that far, as space stretches.
 */
function strides(at: number, age: number, marks: readonly Mark[]): Knot[] {
  const knots: Knot[] = [];
  let prev = 0, skipped: Mark | null = null;
  const stop = (m: Mark) => {
    at += knots.length ? DWELL : TO_FAR;
    knots.push([at, (travel(m.r) * YR) / 1000]);
    prev = m.r;
    skipped = null;
  };
  for (const m of marks) {
    if (m.r < FAR || m.r > outTo(age * LS)) continue;
    if (prev && !m.h && m.r < prev * TOGETHER) {
      skipped = m;
      continue;
    }
    // What was passed on the way shares the next caption, unless that one has a headline of its own:
    // then it gets a stop of its own first, so the captions don't fall behind the light.
    if (m.h && skipped) stop(skipped);
    stop(m);
  }
  return knots;
}

/**
 * The trip for light that left `age` seconds ago, past `marks` (nearest first).
 *
 * The clock follows PACE out to three light-years, then runs up to today in log time and comes to
 * rest there. The named stars lie at roughly even steps of log distance, so this spreads them out. A
 * young child's light hasn't gone far, so their run up is shorter rather than a long wait. Light that
 * has gone further than the stars goes on from landmark to landmark (see `strides`).
 */
export function film(age: number, marks: readonly Mark[]): Film {
  const far = PACE[PACE.length - 1]![1];
  const ride = age >= far ? PACE_END : reach(pace, age, PACE_END);
  const beyond = strides(PACE_END, age, marks);
  const runUp = beyond.length ? beyond[beyond.length - 1]![0] - ride + TO_NOW : 2.5 + 5.5 * clamp(Math.log(age / far) / Math.log(4), 0, 1);
  const last = ride + runUp;
  const clock = curve([...PACE.filter(([, s]) => s < age * 0.7), ...beyond, [last, age]], true);
  const R = outTo(age * LS);
  const passed = marks.filter((m) => m.r <= R).map((mark) => ({ at: HOLD + reach(clock, (travel(mark.r) * YR) / 1000, last), mark }));
  const beats = schedule(passed);
  const pullBack = Math.max(HOLD + last, beats[beats.length - 1]!.at + DWELL);
  return {
    since: (e) => (e <= HOLD ? 0 : clock(e - HOLD)),
    passes: passed,
    beats,
    // Out among the galaxies the view keeps framing the light until it comes to rest.
    rideEnd: HOLD + (beyond.length ? last - TO_NOW : ride),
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
