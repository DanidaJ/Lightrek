// How far the light that left Earth as the page opened has got, in the trip's own words. Light-weight on
// purpose: the home screen uses it before the map, and the planets' positions, have loaded.
import { AU, KM, LS } from './units';

/** Kilometres light travels in a second. */
export const C_KM = KM * LS;
/** Kilometres in an astronomical unit. */
const AU_KM = AU * KM;
/** The farthest the Moon ever gets from Earth, km: light further out than this is past it, wherever it is. */
export const MOON_FAR_KM = 406_700;
/** Days from the Unix epoch to J2000. */
const J2000 = 10957.5;

/** Earth's distance from the Sun at instant t, km: the low-precision solar formula, good to about 0.0001 AU. */
export function sunKm(t: number): number {
  const g = ((357.529 + 0.98560028 * (t / 86_400_000 - J2000)) * Math.PI) / 180;
  return (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * AU_KM;
}

/** A place on light's way out, and how long light takes to reach it from Earth. */
export type Waymark = { name: string; s: number; took: string };

/**
 * Places on light's way out, nearest first, for the home screen's ruler. Fixed, so the page's own HTML can
 * draw them: the Sun at its mean distance, Voyager 1 at about a light-day (it is one in February 2027, see
 * voyager.ts), Proxima Centauri where the star catalogue puts it, and the Andromeda Galaxy as in beyond.ts.
 */
export const WAYMARKS: readonly Waymark[] = [
  { name: 'Sun', s: AU / LS, took: '8 minutes' },
  { name: 'Voyager 1', s: 86_400, took: '1 day' },
  { name: 'Proxima Centauri', s: 4.22 / LS, took: '4.2 years' },
  { name: 'Andromeda Galaxy', s: 2.45e6 / LS, took: '2.5 million years' },
];

/** Powers of ten of light-seconds the ruler spans, from one second at Earth: Andromeda sits four-fifths along. */
const SPAN = 17.5;

/** How far along the ruler, 0 to 1, light that has been going `s` seconds is. */
export const along = (s: number): number => Math.min(1, Math.log10(Math.max(1, s)) / SPAN);

/** A short wait, counted in minutes and seconds: "7 min 12 s", "8 min", "40 s". */
function wait(seconds: number): string {
  const s = Math.ceil(seconds), m = Math.floor(s / 60);
  return !m ? `${s} s` : s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
}

/** What light that left `s` seconds before instant `t` has passed, in one line. */
export function outward(s: number, t: number): string {
  const km = s * C_KM, sun = sunKm(t);
  if (km < MOON_FAR_KM) return 'On its way to the Moon.';
  if (km < sun) return `Past the Moon. It reaches the Sun in ${wait((sun - km) / C_KM)}.`;
  return 'Past the Moon and the Sun, and still going.';
}
