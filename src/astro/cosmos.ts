// How far light gets over millions and billions of years. Space stretches while it travels, so light that
// left long ago is now further away than the years it has been going: this says by how much. A flat
// universe of matter and dark energy, with the Planck satellite's 2018 numbers.
import { KM } from './units';

/** The Hubble constant, km/s per megaparsec, and the share of the universe that is matter. */
const H0 = 67.66, OM = 0.3111, OL = 1 - OM;
/** Kilometres in a megaparsec. */
const MPC_KM = 3.0856775814913673e19;
/** The Hubble time, 1 / H0, in years: light-years per (km/s per light-year), since c is 1 light-year a year. */
const TH = MPC_KM / H0 / (KM / 299_792.458);
/** The rate in the universe's expansion law, per year. */
const K = (1.5 * Math.sqrt(OL)) / TH;
const C = Math.cbrt(OM / OL);

/** How stretched the universe was at cosmic time t (years after the Big Bang), against today's 1. */
const scale = (t: number): number => C * Math.sinh(K * t) ** (2 / 3);

/** The universe's age, in years. */
export const AGE = Math.asinh(Math.sqrt(OL / OM)) / K;

/** Earth's age, in years: there was no Earth, and so no light from it, before this. */
export const EARTH_AGE = 4.54e9;

/** How far away the edge of the observable universe is now, in light-years. */
export const OBSERVABLE = 46.5e9;

/**
 * Under this many years of travel, stretching adds less than a part in a hundred thousand to the distance,
 * which nothing on the map could show: it counts as none, so nearer light stays exactly a light-year a year.
 */
const STRETCH = 1e5;

/** Where light that left `years` ago is now, in light-years. */
export function reach(years: number): number {
  if (years < STRETCH) return years;
  // Each year of travel covers a light-year of the space of its day, which has since stretched by 1 / scale.
  const n = 64, t0 = AGE - years, h = years / n;
  let s = 1 / scale(t0) + 1;
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) / scale(t0 + i * h);
  return (s * h) / 3;
}

/** How many years light takes to get `ly` light-years away, as things are now: the inverse of `reach`. */
export function travel(ly: number): number {
  if (ly < STRETCH) return ly;
  // Light gets at least as far as it travels, so the years are no more than the distance.
  let a = 0, b = ly;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (reach(m) < ly) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
