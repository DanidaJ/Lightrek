import { eq, type Vec3 } from './frames';
import type { Catalogue } from './starfile';
import { NEAR_LIMIT } from './units';

/** A star close enough to be counted, named and picked. */
export type NearStar = { p: Vec3; d: number; mag: number; name: string };

/** Stars within 112.1 ly, nearest first. Same rule and order as the prototype. */
export function nearStars(c: Catalogue): NearStar[] {
  const out: NearStar[] = [];
  for (let i = 0; i < c.count; i++) {
    const p = eq(c.x[i]!, c.y[i]!, c.z[i]!);
    const d = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z); // as Vector3.length(), to match the prototype bit for bit
    if (d <= NEAR_LIMIT) out.push({ p, d, mag: c.mag[i]!, name: c.name(i) });
  }
  return out.sort((a, b) => a.d - b.d);
}

/** How many stars light has passed after travelling r light-years. `stars` must be sorted by distance. */
export function countWithin(stars: readonly NearStar[], r: number): number {
  let a = 0, b = stars.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (stars[m]!.d <= r) a = m + 1;
    else b = m;
  }
  return a;
}

/** The first named star light hasn't reached yet. */
export const nextNamed = (named: readonly NearStar[], r: number): NearStar | undefined => named.find((s) => s.d > r);

/** Bright stars that get a label on the map, in the prototype's priority order. */
export const FAMOUS = [
  'Alpha Centauri', 'Sirius', 'Procyon', 'Altair', 'Vega', 'Fomalhaut', 'Pollux', 'Denebola', 'Arcturus', 'Capella',
  'Rasalhague', 'Castor', 'Aldebaran', 'Alderamin', 'Caph', 'Regulus', 'Hamal', 'Menkent', 'Epsilon Eridani', 'Tau Ceti',
  'Proxima Centauri', 'Alioth', 'Mizar', 'Merak', 'Gacrux', 'Alphecca', 'Diphda', 'Ankaa', 'Muphrid', 'Porrima',
] as const;
