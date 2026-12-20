// The prototype's console hook, kept with the same API: tests and screenshots drive the map with it.
//   __map.at('earth')            also 'solar', 'stars', 'galaxy'
//   __map.at('stars', {D: 3000}) any distance in between
//   __map.ride(12.5)             the trip, 12.5 seconds in
//   __map.choose('Vega'); __map.stand()
//   __map.look({x, y, z})         put the camera on this side of its target (scene frame)
//   __map.axes                    the galactic axes GX, GY, GZ, for edge-on views
//   __map.near('Saturn', D)       centre on a body, D light-years away
//   __map.sun()                   unit vector from Earth towards the Sun, at the instant shown
import { GX, GY, GZ, type Vec3 } from '@/astro/frames';
import type { Level } from '@/astro/headline';
import { AU, RE } from '@/astro/units';
import { took } from '@/astro/wording';
import type { Engine } from './Engine';

export type MapHook = {
  frame(now: number): void;
  at(l: Level, o?: { t?: number; D?: number }): void;
  choose(name: string): void;
  stand(): void;
  settle(): void;
  ride(s: number): void;
  info(): { n: number; D: number; th: number; ph: number; marks: string[]; tier: string; speed: number };
  look(dir: Vec3): void;
  near(name: string, D: number): void;
  sun(): Vec3;
  axes: { GX: Vec3; GY: Vec3; GZ: Vec3 };
  AU: number;
  RE: number;
  /** The engine itself, for measuring one part at a time. */
  engine: Engine;
};

export function attachDebug(e: Engine): void {
  const hook: MapHook = {
    frame: (now) => e.frame(now),
    at: (l, o = {}) => e.jump(l, o),
    choose: (name) => {
      const s = e.w.named.find((x) => x.name === name);
      if (s) e.choose(s);
    },
    stand: () => {
      if (e.w.picked) e.stand(e.w.picked);
      e.rig.land();
    },
    settle: () => e.settle(),
    ride: (s) => e.seek(s),
    info: () => ({ n: e.w.stars.length, D: e.rig.view.D, th: e.rig.view.th, ph: e.rig.view.ph, marks: e.marks.map((m) => m.n + ' ' + took(m.r)), tier: e.w.tier.name, speed: e.timed }),
    look: (d) => {
      e.rig.land();
      const l = Math.hypot(d.x, d.y, d.z);
      e.rig.view.th = Math.atan2(d.x, d.z);
      e.rig.view.ph = Math.min(3.08, Math.max(0.06, Math.acos(d.y / l)));
      e.hold();
    },
    near: (name, D) => e.focusBody(name, D),
    sun: () => ({ x: e.w.sunD.x, y: e.w.sunD.y, z: e.w.sunD.z }),
    axes: { GX, GY, GZ },
    AU,
    RE,
    engine: e,
  };
  (window as unknown as { __map: MapHook }).__map = hook;
}
