// Every length in Lightrek is in light-years.

/** Milliseconds in a Julian year: the year a light-year is defined by. */
export const YR = 31557600000;
/** Kilometres in one light-year. */
export const KM = 9.4607304725808e12;
/** One astronomical unit, in light-years. */
export const AU = 1.5812507e-5;
/** One light-second, in light-years. */
export const LS = 1 / 31557600;
/** Earth's mean radius, in light-years. */
export const RE = 6371 / KM;
/** The Sun's radius, in light-years. */
export const SUN_R = 695700 / KM;
/** Light-years in a kiloparsec. */
export const GAL = 3261.56;
/** Stars closer than this are individually tracked, counted and pickable. */
export const NEAR_LIMIT = 112.1;

/** One colour of light per moment, in order. The first is always the day the trip follows. */
export const MOMENT_COLOURS = ['#ff7d5c', '#8fd3ff', '#f2e86d', '#ff9ed2', '#b9f0d9'] as const;
export const MAX_MOMENTS = MOMENT_COLOURS.length;
