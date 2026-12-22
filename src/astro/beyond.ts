// Beyond the Milky Way: real galaxies, clusters and the largest structures, where they are and how far.
// Positions are J2000 right ascension and declination in degrees; distances are in light-years, from each
// object's published value (Wikipedia, checked December 2026). Galaxies' and clusters' distances are
// uncertain by a few to ten percent, so everything said about them is "about". Tilts are approximate: they
// only shape how each is drawn.
import { rd, type Vec3 } from './frames';
import { OBSERVABLE } from './cosmos';

export type FarKind = 'spiral' | 'elliptical' | 'cluster' | 'supercluster' | 'void';

export type FarThing = {
  name: string;
  /** How the light's passing is said: "the Andromeda Galaxy". */
  the: string;
  ra: number;
  dec: number;
  /** Light-years from Earth. */
  d: number;
  kind: FarKind;
  /** Across, in light-years: a galaxy's disc, or a cluster's or void's whole extent. */
  size: number;
  /** For a spiral: its tilt from face-on and the direction its long axis points on the sky, in degrees. */
  tilt?: number;
  pa?: number;
  /** A caption of its own on the trip, rather than sharing one with whatever was passed at about the same time. */
  h?: string;
  /** Galaxies in a cluster, for drawing it. */
  members?: number;
};

const hms = (h: number, m: number, s = 0) => (h + m / 60 + s / 3600) * 15;
const dms = (d: number, m: number, s = 0) => Math.sign(d || 1) * (Math.abs(d) + m / 60 + s / 3600);

/** The Large and Small Magellanic Clouds are drawn with the Milky Way, which they orbit. */
export const MAGELLANIC: readonly FarThing[] = [
  { name: 'Large Magellanic Cloud', the: 'the Large Magellanic Cloud', ra: hms(5, 23, 34), dec: dms(-69, 45.4), d: 163_000, kind: 'spiral', size: 32_200 },
  { name: 'Small Magellanic Cloud', the: 'the Small Magellanic Cloud', ra: hms(0, 52, 44.8), dec: dms(-72, 49, 43), d: 203_700, kind: 'spiral', size: 18_900 },
];

export const GALAXIES: readonly FarThing[] = [
  { name: 'Andromeda Galaxy', the: 'the Andromeda Galaxy', ra: hms(0, 42, 44.3), dec: dms(41, 16, 9), d: 2_450_000, kind: 'spiral', size: 152_000, tilt: 77, pa: 38, h: 'Past the Andromeda Galaxy' },
  { name: 'Triangulum Galaxy', the: 'the Triangulum Galaxy', ra: hms(1, 33, 50.02), dec: dms(30, 39, 36.7), d: 2_880_000, kind: 'spiral', size: 61_120, tilt: 55, pa: 23 },
  { name: 'Sculptor Galaxy', the: 'the Sculptor Galaxy', ra: hms(0, 47, 33.13), dec: dms(-25, 17, 17.1), d: 11_400_000, kind: 'spiral', size: 120_500, tilt: 76, pa: 52 },
  { name: 'Centaurus A', the: 'Centaurus A', ra: hms(13, 25, 27.615), dec: dms(-43, 1, 8.806), d: 12_000_000, kind: 'elliptical', size: 123_100 },
  { name: 'Bode’s Galaxy', the: 'Bode’s Galaxy', ra: hms(9, 55, 33.173), dec: dms(69, 3, 55.06), d: 11_990_000, kind: 'spiral', size: 96_000, tilt: 59, pa: 157 },
  { name: 'Pinwheel Galaxy', the: 'the Pinwheel Galaxy', ra: hms(14, 3, 12.544), dec: dms(54, 20, 56.22), d: 21_600_000, kind: 'spiral', size: 252_000, tilt: 18, pa: 40 },
  { name: 'Whirlpool Galaxy', the: 'the Whirlpool Galaxy', ra: hms(13, 29, 52.7), dec: dms(47, 11, 43), d: 23_500_000, kind: 'spiral', size: 76_900, tilt: 20, pa: 163 },
  { name: 'Sombrero Galaxy', the: 'the Sombrero Galaxy', ra: hms(12, 39, 59.431), dec: dms(-11, 37, 23.118), d: 31_100_000, kind: 'spiral', size: 95_000, tilt: 84, pa: 90 },
];

export const CLUSTERS: readonly FarThing[] = [
  { name: 'Virgo Cluster', the: 'the Virgo Cluster', ra: hms(12, 27), dec: dms(12, 43), d: 53_800_000, kind: 'cluster', size: 15e6, members: 1500, h: 'Past the Virgo Cluster' },
  { name: 'Fornax Cluster', the: 'the Fornax Cluster', ra: hms(3, 38), dec: dms(-35, 27), d: 62_000_000, kind: 'cluster', size: 6e6, members: 120 },
  { name: 'Centaurus Cluster', the: 'the Centaurus Cluster', ra: hms(12, 48, 51.8), dec: dms(-41, 18, 21), d: 170_900_000, kind: 'cluster', size: 10e6, members: 600 },
  { name: 'Hydra Cluster', the: 'the Hydra Cluster', ra: hms(10, 36, 42.71), dec: dms(-27, 31, 42.9), d: 190_100_000, kind: 'cluster', size: 10e6, members: 400 },
  { name: 'Norma Cluster', the: 'the Norma Cluster', ra: hms(16, 14, 22), dec: dms(-60, 52, 20), d: 221_100_000, kind: 'cluster', size: 12e6, members: 800, h: 'Past the Great Attractor' },
  { name: 'Perseus Cluster', the: 'the Perseus Cluster', ra: hms(3, 19, 48.1), dec: dms(41, 30, 42), d: 240_000_000, kind: 'cluster', size: 15e6, members: 1000 },
  { name: 'Coma Cluster', the: 'the Coma Cluster', ra: hms(12, 59, 48.7), dec: dms(27, 58, 50), d: 336_000_000, kind: 'cluster', size: 20e6, members: 1500, h: 'Past the Coma Cluster' },
  { name: 'Hercules Cluster', the: 'the Hercules Cluster', ra: hms(16, 5, 15), dec: dms(17, 44, 55), d: 509_000_000, kind: 'cluster', size: 15e6, members: 600 },
  { name: 'Shapley Supercluster', the: 'the Shapley Supercluster', ra: hms(13, 25), dec: dms(-30, 0), d: 652_000_000, kind: 'supercluster', size: 150e6, members: 4000, h: 'Past the Shapley Supercluster' },
  { name: 'Boötes Void', the: 'the Boötes Void', ra: hms(14, 50), dec: dms(46, 0), d: 700_000_000, kind: 'void', size: 400e6 },
];

/** Where a far thing is in the scene frame, light-years from Earth. */
export const farAt = (f: FarThing): Vec3 => rd(f.ra, f.dec, f.d);

/** The Milky Way's own landmarks, as the light leaves it: its centre, and its far edge on the other side. */
export const MILKY_WAY = { centre: 26_700, edge: 87_000 } as const;

/** Something passed beyond the nearest stars: a light-year distance and how its passing is told. An `idea` is no thing at all. */
export type FarMark = { n: string; r: number; h?: string; sub?: string; idea?: boolean };

/**
 * Everything beyond the stars that the light passes, nearest first. The Boötes Void is a hole, not a
 * thing, so it is passed in silence. The Sloan Great Wall's distance is all that's needed here.
 */
export const FAR_MARKS: readonly FarMark[] = [
  { n: 'the centre of the Milky Way', r: MILKY_WAY.centre, h: 'Past the centre of the Milky Way' },
  { n: 'the far edge of the Milky Way', r: MILKY_WAY.edge, h: 'Out of the Milky Way', sub: 'The whole galaxy is inside your light now.' },
  ...[...MAGELLANIC, ...GALAXIES, ...CLUSTERS].filter((f) => f.kind !== 'void').map((f) => ({ n: f.the, r: f.d, h: f.h })),
  { n: 'the Sloan Great Wall', r: 1.0e9, h: 'Past the Sloan Great Wall', sub: 'One of the largest things known: a wall of galaxies 1.37 billion light-years long.' },
  { n: 'stretching space', r: 2.5e9, idea: true, h: 'Space is stretching', sub: 'The universe has grown while the light travelled, so it’s further out than the years it has been going.' },
].sort((a, b) => a.r - b.r);

/** The edge of the observable universe, for drawing and labelling it. */
export const EDGE = OBSERVABLE;
