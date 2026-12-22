import { MAGELLANIC, MILKY_WAY } from './beyond';
import { reach } from './cosmos';
import { EARLY, monthYear, roughly, yearOf } from './dates';
import type { Mark } from './passes';
import { countWithin, nextNamed, type NearStar } from './stars';
import { AU, KM, NEAR_LIMIT, YR } from './units';
import { VOYAGER_LAUNCHED } from './ephemeris';
import { bigYears, capital, farness, lightYears, nf, plural, span, took } from './wording';

export type Level = 'earth' | 'solar' | 'stars' | 'galaxy' | 'universe';
export const LEVELS: readonly Level[] = ['earth', 'solar', 'stars', 'galaxy', 'universe'];

/** Further out than this (light-years), the Milky Way is one smudge among other galaxies. */
export const UNIVERSE_D = 1.5e6;

/** Which scale a camera distance (light-years) belongs to. */
export const levelAt = (D: number): Level =>
  D < 0.03 * AU ? 'earth' : D < 4000 * AU ? 'solar' : D < 9000 ? 'stars' : D < UNIVERSE_D ? 'galaxy' : 'universe';

/** A run of text, or a bold one. */
export type Line = string | { b: string };
/**
 * A caption. `id` says what it's about: a caption on something new cross-fades in, while a change
 * within the same one (a star count going up, a distance) is rewritten in place.
 */
export type Headline = { id: string; head: string; sub: Line[] };

export type HeadlineState = {
  /** Camera distance, light-years. */
  D: number;
  /** The instant shown. */
  t: number;
  /** The day being followed, as an instant: when its light left. */
  birth: number;
  marks: readonly Mark[];
  stars: readonly NearStar[];
  named: readonly NearStar[];
  /** Distance from Earth to Voyager 1 at `t`, light-years. */
  voyager: number;
};

/** The Andromeda Galaxy, the nearest large one: light from there takes this many years to arrive. */
const ANDROMEDA = 2.45e6;
/** The further of the Magellanic Clouds (light-years). */
const SMC = Math.max(...MAGELLANIC.map((m) => m.d));

const list = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? '') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]!;

/** When light left, to follow "It left": "in March 2002", or "66 million years ago". */
const leftAt = (t: number): string => (t < EARLY ? monthYear(t) : 'in ' + monthYear(t));

/** Roughly how many stars there are within `r` light-years, in the Sun's part of the Milky Way's disc. */
function starsWithin(r: number): number {
  // About 0.003 stars a cubic light-year here, thinning away from the disc's middle over about 1,000 light-years.
  const n0 = 0.003, h = 1000, k = 32, dz = r / k;
  let s = 0;
  for (let i = 0; i <= k; i++) {
    const z = i * dz;
    s += (i === 0 || i === k ? 1 : i % 2 ? 4 : 2) * (r * r - z * z) * Math.exp(-z / h);
  }
  return 2 * Math.PI * n0 * ((s * dz) / 3);
}

/** A count too large to make, in words: "hundreds of thousands of stars". */
const many = (n: number): string =>
  n < 1e5 ? 'tens of thousands of stars' : n < 1e6 ? 'hundreds of thousands of stars' : n < 1e9 ? 'millions of stars' : 'billions of stars';

/**
 * The trip's caption once the light has passed `marks`, the things since the last caption. Worlds say
 * how long after it left that was. Stars say how far, since the years counting up say when.
 */
export function tripHeadline(birth: number, marks: readonly Mark[]): Headline {
  const last = marks[marks.length - 1];
  if (!last) return { id: 'leave', head: 'Your light leaves Earth', sub: [monthYear(birth) + '. Nothing in the universe moves faster.'] };
  const far = last.r >= 1e4 ? 'About ' : '';
  return {
    id: 'past ' + last.n,
    head: last.h || `Past ${list(marks.map((m) => m.n))}`,
    sub: [last.sub ?? (last.r > 1 ? `${far}${list(marks.map((m) => farness(m.r)))} light-years from Earth.` : `${capital(last.after ?? took(last.r))} after leaving Earth.`)],
  };
}

export const lineKey = (h: Headline): string => h.head + h.sub.map((x) => (typeof x === 'string' ? x : x.b)).join('');

/** Out among the galaxies: how far the light has got, and the last real thing it passed. */
function amongGalaxies(s: HeadlineState, years: number, r: number): Headline {
  if (r < ANDROMEDA) {
    return {
      id: 'universe',
      head: 'Beyond the Milky Way',
      sub: [
        r < MILKY_WAY.edge
          ? `Each speck here is a galaxy, or a cluster of them. Your light is ${lightYears(r)} out, still inside the Milky Way.`
          : `Your light has gone ${lightYears(r)}${r > SMC ? ', past the Magellanic Clouds' : ''}. Light from the Andromeda Galaxy, the nearest large galaxy, takes 2.5 million years to get here.`,
      ],
    };
  }
  const last = [...s.marks].reverse().find((m) => !m.idea && m.r <= r);
  const stretched = years >= 1e9 ? ` It has travelled for ${bigYears(years)}, and space has stretched while it went.` : '';
  return {
    id: 'universe far',
    head: `Your light is ${lightYears(r)} out`,
    sub: [(last ? `It has passed ${last.n}, about ${lightYears(last.r)} from Earth.` : '') + stretched],
  };
}

export function headline(s: HeadlineState): Headline {
  const years = (s.t - s.birth) / YR, r = reach(Math.max(0, years));
  const L = levelAt(s.D);
  const mark = (n: string) => s.marks.find((m) => m.n === n);
  if (L === 'universe' && years >= 0) return amongGalaxies(s, years, r);
  if (L === 'galaxy' || L === 'universe') {
    if (r >= MILKY_WAY.edge) {
      return { id: 'galaxy', head: 'This is the Milky Way', sub: [`It’s about 100,000 light-years across. Your light left it long ago, and is now ${lightYears(r)} out.`] };
    }
    const across = Math.max(1, Math.round(r * 2));
    return {
      id: 'galaxy',
      head: 'This is the Milky Way',
      sub: [`It’s about 100,000 light-years across. So far, your light has filled a bubble ${plural(across, 'light-year')} wide.`],
    };
  }
  if (years < 0) return { id: 'before', head: 'Your light hasn’t left yet', sub: [`This is ${yearOf(s.t)}, ${span(years)} before it leaves.`] };
  if (L === 'earth') {
    const moon = mark('the Moon');
    const then = moon ? ` and passed the Moon ${moon.after ?? took(moon.r)} later.` : ', before there was a Moon.';
    return { id: 'earth', head: 'This is where your light set off', sub: [`It left ${leftAt(s.birth)}${then}`] };
  }
  if (L === 'solar' && s.D > 320 * AU && s.t > VOYAGER_LAUNCHED) {
    return {
      id: 'voyager',
      head: 'Your light left the planets behind within hours',
      sub: [`Voyager 1 set off in 1977 and has been flying ever since. Light covers the same distance in ${took(s.voyager)}.`],
    };
  }
  if (L === 'solar') {
    const n = mark('Neptune');
    if (!n) {
      return { id: 'planets', head: 'Your light crossed all this within hours', sub: ['It passed the Sun about eight minutes after leaving Earth, and the outermost planets within hours.'] };
    }
    return {
      id: 'planets',
      head: `Your light crossed all this in ${took(n.r).replace(/ \d+ minutes?$/, '')}`,
      sub: [`It passed the Sun ${took(mark('the Sun')!.r)} after leaving Earth, and Neptune after ${took(n.r)}.`],
    };
  }
  if (r >= MILKY_WAY.edge) return { id: 'stars', head: 'Your light passed these stars long ago', sub: [`It’s now ${lightYears(r)} out, beyond the Milky Way.`] };
  if (r > NEAR_LIMIT) return { id: 'stars', head: `Your light has passed ${many(starsWithin(r))}`, sub: ['It’s ', { b: nf(r * KM) + ' km' }, ' from home and still going.'] };
  const n = countWithin(s.stars, r);
  const nx = nextNamed(s.named, r);
  return {
    id: 'stars',
    head: n ? `Your light has passed ${plural(n, 'star')}` : 'Your light is still on its way to its first star',
    sub: [
      'It’s ',
      { b: nf(r * KM) + ' km' },
      ' from home and still going.' + (nx ? ` Next named star: ${nx.name}, around ${roughly(s.birth + nx.d * YR, nx.d)}.` : ''),
    ],
  };
}
