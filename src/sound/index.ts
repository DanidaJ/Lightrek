// The trip's sound: off until someone turns it on, and remembered on this device. Nothing is created,
// not even an audio context, while it's off.
import type { Cue } from '@/engine/Engine';
import { Score } from './score';

const KEY = 'lightrek-sound';
/** Seconds to fade out: after the whole trip, when it's cut short, and when the sound is turned off. */
const FADE = { over: 6, quick: 1.6, off: 0.5 } as const;

function saved(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false; // storage is blocked: the sound just isn't remembered
  }
}

export class Sound {
  /** Whether the trip should have sound. */
  on = saved();
  private ctx: AudioContext | null = null;
  private score: Score | null = null;
  /** The trip is under way, and whether the view has pulled back yet. */
  private trip: 'no' | 'riding' | 'out' = 'no';
  private rest = 0;

  /** Get ready to play. Browsers only allow this from a click, a tap or a key press. */
  wake(): void {
    if (!this.on) return;
    clearTimeout(this.rest);
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'playback' });
      document.addEventListener('visibilitychange', this.watch);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  /** The trip waits while the page is hidden, and so does its sound. */
  private readonly watch = (): void => {
    if (!this.ctx) return;
    if (document.hidden) void this.ctx.suspend().catch(() => {});
    else if (this.score) void this.ctx.resume().catch(() => {});
  };

  /** Turn the sound on or off, from a click. Mid-trip it joins in or fades out where it is. */
  set(on: boolean): void {
    this.on = on;
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // Storage is blocked or full.
    }
    if (!on) this.fade(FADE.off);
    else {
      this.wake();
      if (this.trip !== 'no') this.begin();
    }
  }

  private begin(): void {
    if (!this.ctx) return;
    const at = this.ctx.currentTime + 0.05;
    this.score?.end(at, 0.2);
    this.score = new Score(this.ctx);
    this.score.start(at);
    if (this.trip === 'out') this.score.open(at);
  }

  private fade(secs: number): void {
    if (!this.ctx || !this.score) return;
    this.score.end(this.ctx.currentTime, secs);
    this.score = null;
    clearTimeout(this.rest);
    // Let the audio hardware sleep until the next trip.
    this.rest = window.setTimeout(() => void this.ctx?.suspend().catch(() => {}), secs * 1000 + 200);
  }

  /** What the engine reports as the trip plays. */
  readonly cue = (c: Cue): void => {
    if (c.on === 'start') this.trip = 'riding';
    else if (c.on === 'out') this.trip = 'out';
    else if (c.on === 'end') this.trip = 'no';
    if (!this.on) return;
    if (c.on === 'start') {
      this.wake();
      this.begin();
    } else if (c.on === 'end') this.fade(c.quick ? FADE.quick : FADE.over);
    else if (this.ctx && this.score) {
      const at = this.ctx.currentTime + 0.02;
      if (c.on === 'pass') this.score.pass(c.kind, c.n, at);
      else this.score.open(at);
    }
  };

  dispose(): void {
    clearTimeout(this.rest);
    document.removeEventListener('visibilitychange', this.watch);
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.score = null;
    this.trip = 'no';
  }
}
