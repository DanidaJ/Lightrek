import { GeoMoon, HelioVector, Body } from 'astronomy-engine';
import { time, voyagerAU } from './ephemeris';
import type { NearStar } from './stars';
import { AU } from './units';

/** Something the light passes: its name, how far it was in light-years, and an optional headline. */
export type Mark = { n: string; r: number; h?: string };

const TRIP_STARS = ['Proxima Centauri', 'Sirius', 'Procyon', 'Altair', 'Vega', 'Arcturus', 'Capella', 'Aldebaran', 'Regulus'];

/**
 * What light leaving Earth at `birth` passes, nearest first. Planet distances are where each
 * body was at that instant, so the order depends on the birthday.
 */
export function passes(birth: number, named: readonly NearStar[]): Mark[] {
  const at = time(birth);
  const E = HelioVector(Body.Earth, at);
  const far = (b: Body) => {
    const h = HelioVector(b, at);
    return Math.hypot(h.x - E.x, h.y - E.y, h.z - E.z) * AU;
  };
  const m = GeoMoon(at);
  const marks: Mark[] = [
    { n: 'the Moon', r: Math.hypot(m.x, m.y, m.z) * AU },
    { n: 'the Sun', r: Math.hypot(E.x, E.y, E.z) * AU },
    ...(['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const).map((b) => ({ n: b as string, r: far(Body[b]) })),
  ];
  const v = voyagerAU(birth);
  if (v > 45) marks.push({ n: 'Voyager 1', r: v * AU });
  marks.push({ n: 'the edge of the Oort cloud', r: 2200 * AU, h: 'Into the Oort cloud' });
  for (const name of TRIP_STARS) {
    const s = named.find((x) => x.name === name);
    if (s) marks.push({ n: s.name, r: s.d });
  }
  return marks.sort((a, b) => a.r - b.r);
}
