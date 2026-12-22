// Voyager 1's distance on a straight-line model. Kept apart from the ephemeris so the first screen can
// use it without loading the planets' positions.
import { YR } from './units';

/** Voyager 1 was 173.14 AU from the Sun on 4 Feb 2027: one light-day. */
const VOYAGER_T = Date.UTC(2027, 1, 4);
export const VOYAGER_LAUNCHED = Date.UTC(1981, 0); // close enough to start drawing it past the planets

/** Voyager 1's distance from the Sun at instant t, in AU, on a straight-line model. */
export const voyagerAU = (t: number): number => 173.14 - (3.57 * (VOYAGER_T - t)) / YR;
