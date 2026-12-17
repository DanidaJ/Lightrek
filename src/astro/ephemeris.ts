import { Body, GeoMoon, HelioVector, MakeTime, SiderealTime, type AstroTime } from 'astronomy-engine';
import { eq, rd, type Vec3 } from './frames';
import { AU, YR } from './units';

export type Planet = 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune';
export const PLANETS: readonly Planet[] = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];

/** Orbital periods in days, for drawing each orbit as one full loop around the date shown. */
export const PERIODS: Readonly<Record<Planet | 'Earth', number>> = {
  Mercury: 88, Venus: 224.7, Earth: 365.26, Mars: 687, Jupiter: 4332.6, Saturn: 10759, Uranus: 30687, Neptune: 60190,
};

export const time = (t: number): AstroTime => MakeTime(new Date(t));

/** Heliocentric position in AU, in the scene frame. */
export function helio(body: Planet | 'Earth', at: AstroTime): Vec3 {
  const h = HelioVector(Body[body], at);
  return eq(h.x, h.y, h.z);
}

/** Geocentric Moon in AU, in the scene frame. */
export function moon(at: AstroTime): Vec3 {
  const g = GeoMoon(at);
  return eq(g.x, g.y, g.z);
}

/** Greenwich sidereal time as an angle, in radians. */
export const earthTurn = (at: AstroTime): number => (SiderealTime(at) * Math.PI) / 12;

/** Voyager 1 heads towards RA 258.9°, Dec +12.3°, and was 173.14 AU from the Sun on 4 Feb 2027. */
export const VOYAGER_DIR = rd(258.9, 12.3);
const VOYAGER_T = Date.UTC(2027, 1, 4);
export const VOYAGER_LAUNCHED = Date.UTC(1981, 0); // close enough to start drawing it past the planets

/** Voyager 1's distance from the Sun at instant t, in AU, on a straight-line model. */
export const voyagerAU = (t: number): number => 173.14 - (3.57 * (VOYAGER_T - t)) / YR;

/** Everything the solar system layer needs for one instant, in light-years from Earth. */
export type Sky = { sun: Vec3; planets: Record<Planet, Vec3>; moon: Vec3; voyager: Vec3; turn: number };

export function skyAt(t: number): Sky {
  const at = time(t);
  const E = helio('Earth', at);
  const sun = { x: -E.x * AU, y: -E.y * AU, z: -E.z * AU };
  const planets = {} as Record<Planet, Vec3>;
  for (const p of PLANETS) {
    const h = helio(p, at);
    planets[p] = { x: (h.x - E.x) * AU, y: (h.y - E.y) * AU, z: (h.z - E.z) * AU };
  }
  const m = moon(at);
  const v = voyagerAU(t) * AU;
  return {
    sun,
    planets,
    moon: { x: m.x * AU, y: m.y * AU, z: m.z * AU },
    voyager: { x: VOYAGER_DIR.x * v + sun.x, y: VOYAGER_DIR.y * v + sun.y, z: VOYAGER_DIR.z * v + sun.z },
    turn: earthTurn(at),
  };
}
