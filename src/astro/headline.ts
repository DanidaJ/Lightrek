import { monthYear, roughly, yearOf } from './dates';
import type { Mark } from './passes';
import { countWithin, nextNamed, type NearStar } from './stars';
import { AU, KM, YR } from './units';
import { VOYAGER_LAUNCHED } from './ephemeris';
import { capital, nf, plural, span, took } from './wording';

export type Level = 'earth' | 'solar' | 'stars' | 'galaxy';
export const LEVELS: readonly Level[] = ['earth', 'solar', 'stars', 'galaxy'];

/** Which scale a camera distance (light-years) belongs to. */
export const levelAt = (D: number): Level => (D < 0.03 * AU ? 'earth' : D < 4000 * AU ? 'solar' : D < 9000 ? 'stars' : 'galaxy');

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
  /** The birthday, as an instant. */
  birth: number;
  marks: readonly Mark[];
  stars: readonly NearStar[];
  named: readonly NearStar[];
  /** Distance from Earth to Voyager 1 at `t`, light-years. */
  voyager: number;
};

const list = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? '') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]!;

/**
 * The trip's caption once the light has passed `marks`, the things since the last caption. Worlds say
 * how long after the birth that was. Stars say how far, since the age counting up says when.
 */
export function tripHeadline(birth: number, marks: readonly Mark[]): Headline {
  const last = marks[marks.length - 1];
  if (!last) return { id: 'leave', head: 'Your light leaves Earth', sub: [monthYear(birth) + '. Nothing in the universe moves faster.'] };
  return {
    id: 'past ' + last.n,
    head: last.h || `Past ${list(marks.map((m) => m.n))}`,
    sub: [last.r > 1 ? `${list(marks.map((m) => m.r.toFixed(1)))} light-years from Earth.` : `${capital(took(last.r))} after you were born.`],
  };
}

export const lineKey = (h: Headline): string => h.head + h.sub.map((x) => (typeof x === 'string' ? x : x.b)).join('');

export function headline(s: HeadlineState): Headline {
  const r = (s.t - s.birth) / YR;
  const L = levelAt(s.D);
  const mark = (n: string) => s.marks.find((m) => m.n === n)!;
  if (L === 'galaxy') {
    const across = Math.max(1, Math.round(r * 2));
    return {
      id: 'galaxy',
      head: 'This is the Milky Way',
      sub: [`It’s about 100,000 light-years across. Since you were born, your light has filled a bubble ${plural(across, 'light-year')} wide.`],
    };
  }
  if (r < 0) return { id: 'before', head: 'Your light hasn’t left yet', sub: [`This is ${yearOf(s.t)}, ${span(r)} before you were born.`] };
  if (L === 'earth') {
    return { id: 'earth', head: 'This is where your light set off', sub: [`It left in ${monthYear(s.birth)} and passed the Moon ${took(mark('the Moon').r)} later.`] };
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
    return {
      id: 'planets',
      head: `Your light crossed all this in ${took(n.r).replace(/ \d+ minutes?$/, '')}`,
      sub: [`It passed the Sun ${took(mark('the Sun').r)} after you were born, and Neptune after ${took(n.r)}.`],
    };
  }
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
