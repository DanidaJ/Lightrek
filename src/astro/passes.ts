import { GeoMoon, HelioVector, Body } from 'astronomy-engine';
import { FAR_MARKS } from './beyond';
import { time, voyagerAU } from './ephemeris';
import type { NearStar } from './stars';
import { AU, KM, YR } from './units';

/**
 * Something the light passes: its name, how far it was in light-years, an optional headline, an optional
 * line to say under it, and how long after leaving it was, when that can only be said roughly. An `idea`
 * is a point on the way rather than a thing.
 */
export type Mark = { n: string; r: number; h?: string; sub?: string; idea?: boolean; after?: string };

const TRIP_STARS = ['Proxima Centauri', 'Sirius', 'Procyon', 'Altair', 'Vega', 'Arcturus', 'Capella', 'Aldebaran', 'Regulus'];

/**
 * Stars move about a light-year every ten thousand years against the Sun, so older light passed them
 * somewhere else: only younger light is said to pass the named ones.
 */
const STAR_YEARS = 1e4;
/** The Moon formed tens of millions of years after Earth, from a collision with it. */
const MOON_YEARS = 4.51e9;
/** The Oort cloud gathered over the Solar System's first hundred million years or so. */
const OORT_YEARS = 4.4e9;

/** The solar system of a moment known only to the year or less: nobody can say where the planets were. */
function anyDay(years: number): Mark[] {
  return [
    ...(years < MOON_YEARS ? [{ n: 'the Moon', r: 384_400 / KM, after: 'about a second' }] : []),
    { n: 'the Sun', r: AU, after: 'about eight minutes' },
    { n: 'the planets', r: 30.07 * AU, after: 'a few hours' },
  ];
}

/** The solar system on the day: each body where it was at that instant, so the order depends on the day. */
function thatDay(birth: number): Mark[] {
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
  return marks;
}

/**
 * What light leaving Earth at `birth` passes, nearest first, out to the largest things known. A dated
 * moment passes the planets where they were that day; one counted in years ago (`vague`) passes them
 * somewhere within a few hours. Light from before the Moon formed doesn't pass it.
 */
export function passes(birth: number, named: readonly NearStar[], vague = false, now = Date.now()): Mark[] {
  const years = (now - birth) / YR;
  const marks = vague ? anyDay(years) : thatDay(birth);
  if (years < OORT_YEARS) marks.push({ n: 'the edge of the Oort cloud', r: 2200 * AU, h: 'Into the Oort cloud' });
  if (years < STAR_YEARS)
    for (const name of TRIP_STARS) {
      const s = named.find((x) => x.name === name);
      if (s) marks.push({ n: s.name, r: s.d });
    }
  marks.push(...FAR_MARKS);
  return marks.sort((a, b) => a.r - b.r);
}
