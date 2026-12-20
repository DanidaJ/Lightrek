import { describe, expect, it } from 'vitest';
import { DRIFT, FULL, Pace, SHIMMER, due, nap, type Doing } from './Pace';

const still: Doing = { busy: false, speed: 0, turning: false, shimmer: false };
/** Let `s` seconds go by at 30 frames a second. */
const wait = (p: Pace, s: number) => {
  for (let i = 0; i < s * 30; i++) p.step(1 / 30);
};

describe('how often the map is drawn', () => {
  it('stops when nothing moves', () => expect(new Pace().fps(0, still)).toBe(0));
  it('keeps up with anything quick', () => {
    const p = new Pace();
    expect(p.fps(0, { ...still, busy: true })).toBe(FULL);
    expect(p.fps(0, { ...still, speed: 0.5 })).toBe(FULL);
  });
  it('draws the idle turn (0.018 rad/s) at 30, the shimmer alone at 10', () => {
    const p = new Pace();
    expect(p.fps(0, { ...still, speed: 0.018, shimmer: true })).toBe(DRIFT);
    expect(p.fps(0, { ...still, turning: true })).toBe(DRIFT);
    expect(p.fps(0, { ...still, shimmer: true })).toBe(SHIMMER);
  });
  it('draws every frame for a second after a change', () => {
    const p = new Pace();
    p.wake(5000);
    expect(p.fps(5900, still)).toBe(FULL);
    expect(p.fps(6001, still)).toBe(0);
  });
});

describe('the idle motion', () => {
  it('eases to a stop after a minute with nobody there', () => {
    const p = new Pace();
    wait(p, 59);
    expect(p.drift).toBe(1);
    wait(p, 2);
    expect(p.drift).toBeGreaterThan(0.1);
    expect(p.drift).toBeLessThan(0.9);
    wait(p, 5);
    expect(p.drift).toBe(0);
    expect(p.fps(0, { ...still, turning: true, shimmer: true })).toBe(0);
  });
  it('carries on as long as someone is there', () => {
    const p = new Pace();
    for (let i = 0; i < 4; i++) {
      wait(p, 50);
      p.attend();
    }
    expect(p.drift).toBe(1);
  });
  it('eases back in when someone returns', () => {
    const p = new Pace();
    wait(p, 70);
    p.attend();
    p.step(1 / 30);
    expect(p.drift).toBeGreaterThan(0);
    expect(p.drift).toBeLessThan(0.1);
    wait(p, 5);
    expect(p.drift).toBe(1);
  });
});

describe('pacing on real screens', () => {
  /** Frames a second drawn on a screen of `hz`, for a wanted rate, sleeping and waking as the engine does. */
  const drawn = (hz: number, fps: number) => {
    const tick = 1000 / hz;
    let last = 0, t = 0, n = 0;
    while (t < 10_000) {
      t = Math.ceil((t + nap(t - last, fps) + 0.01) / tick) * tick;
      if (due(t - last, fps)) {
        n++;
        last = t;
      }
    }
    return n / 10;
  };
  it.each([[60, 30], [120, 30], [90, 30], [144, 28.8], [75, 25]])('at %i Hz the drift is drawn %f times a second, evenly', (hz, want) => {
    expect(drawn(hz, DRIFT)).toBeCloseTo(want, 0);
  });
  it('draws every refresh when busy', () => expect(drawn(120, FULL)).toBeCloseTo(120, 0));
  it('never sleeps when busy', () => expect(nap(0, FULL)).toBe(0));
});
