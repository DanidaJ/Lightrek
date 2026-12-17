import { GAL } from './units';

/** A position in the scene frame, in light-years. THREE.Vector3 satisfies this. */
export type Vec3 = { x: number; y: number; z: number };

const add = (a: Vec3, b: Vec3, k: number): Vec3 => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const scale = (a: Vec3, k: number): Vec3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });

/**
 * J2000 equatorial (x to the vernal equinox, z to the celestial pole) into the scene frame,
 * which is y-up: celestial north points up the screen.
 */
export const eq = (x: number, y: number, z: number): Vec3 => ({ x, y: z, z: -y });

/** Right ascension and declination in degrees, at distance d. */
export function rd(ra: number, de: number, d = 1): Vec3 {
  const a = ra * (Math.PI / 180);
  const b = de * (Math.PI / 180);
  return eq(Math.cos(b) * Math.cos(a) * d, Math.cos(b) * Math.sin(a) * d, Math.sin(b) * d);
}

/** Galactic axes in the scene frame: towards the centre, along rotation, and galactic north. */
export const GX = eq(-0.0548755604, -0.8734370902, -0.4838350155);
export const GY = eq(0.4941094279, -0.44482963, 0.7469822445);
export const GZ = eq(-0.867666149, -0.1980763734, 0.4559837762);

/** The galactic centre, 8.2 kpc away. */
export const GC = scale(GX, 8.2 * GAL);

/** A point in the face-on galaxy map, in kpc, with the Sun at (0, +8.2). */
export const gal = (X: number, Y: number, Z: number): Vec3 =>
  add(add(scale(GX, (8.2 - Y) * GAL), GY, X * GAL), GZ, Z * GAL);

/** A point on a logarithmic spiral arm with 12.5° pitch, R0 kpc out at angle `deg` from the Sun. */
export function armAt(R0: number, deg: number): Vec3 {
  const b = deg * (Math.PI / 180);
  const r = R0 * Math.exp(-b * Math.tan(0.21817));
  return gal(Math.sin(b) * r, Math.cos(b) * r, 0);
}

/** The ecliptic pole in the scene frame. */
export const ECLIPTIC_N: Vec3 = { x: 0, y: Math.cos(0.40909), z: Math.sin(0.40909) };
