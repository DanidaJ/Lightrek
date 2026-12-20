/**
 * How often the map is drawn. A picture that isn't changing costs nothing to leave on screen, so the map
 * is drawn at the screen's own rate only while it's really moving, 30 times a second while it only
 * drifts, 10 while nothing but the shimmer of the light moves, and not at all once it's still.
 */
export const FULL = Infinity;
/** The idle turn moves the sky by less than a pixel a frame at this rate, so it looks the same as at the full one. */
export const DRIFT = 30;
/** The film of the shells and the Sun's corona change over many seconds. */
export const SHIMMER = 10;

/** With nobody there for this long (seconds), the idle motion eases to a stop. */
const IDLE = 60;
/** How quickly it stops and starts again (per second). */
const EASE = 1.2;
/** After a change, draw at the full rate for this long (ms): panels slide and labels fade with the map. */
const HOLD = 1000;
/** Turning or zooming faster than this (radians, or powers of e, a second) needs the full rate. */
const QUICK = 0.03;
/** Slower than this, it takes minutes to cross a pixel. */
const STILL = 1e-5;

/** What is going on, for `fps`. */
export type Doing = {
  /** A flight, the trip, a hand on the map: anything that needs every frame. */
  busy: boolean;
  /** How fast the view is turning or zooming. */
  speed: number;
  /** Something besides the view moves slowly: Earth turning on the opening screen. */
  turning: boolean;
  /** A shell's film or the Sun's corona is in sight. */
  shimmer: boolean;
};

export class Pace {
  /** Strength of the idle motion, 0 to 1. */
  drift = 1;
  /** Seconds drawn since anyone touched anything. */
  private idle = 0;
  private until = 0;

  /** Someone is there: a pointer moved, a key was pressed. */
  attend(): void {
    this.idle = 0;
  }

  /** Something changed: draw at the full rate for a moment, and count it as someone being there. */
  wake(now: number): void {
    this.attend();
    this.until = now + HOLD;
  }

  step(dt: number): void {
    this.idle += dt;
    const to = this.idle < IDLE ? 1 : 0;
    this.drift += (to - this.drift) * (1 - Math.exp(-dt * EASE));
    if (Math.abs(to - this.drift) < 0.01) this.drift = to;
  }

  /** The map has come to rest. If someone is there, motion may start at full strength: nothing is moving to jump. */
  rest(): void {
    if (this.idle < IDLE) this.drift = 1;
  }

  /** Frames a second the map needs now; 0 when it is a still picture. */
  fps(now: number, d: Doing): number {
    if (d.busy || now < this.until || d.speed > QUICK) return FULL;
    if (d.speed > STILL || (d.turning && this.drift)) return DRIFT;
    return d.shimmer && this.drift ? SHIMMER : 0;
  }
}

/** Whether a frame is due `gap` ms after the last one. A little early counts, so pacing locks to the screen's refresh. */
export const due = (gap: number, fps: number): boolean => fps === FULL || gap >= 1000 / fps - 4;

/** How long (ms) to sleep before asking for the next frame, leaving time to line up with the screen's refresh. */
export const nap = (gap: number, fps: number): number => Math.max(0, 1000 / fps - gap - 12);
