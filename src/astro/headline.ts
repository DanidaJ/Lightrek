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
export type Headline = { head: string; sub: Line[] };

export type HeadlineState = {
  /** Camera distance, light-years. */
  D: number;
  /** The instant shown. */
  t: number;
  /** The birthday, as an instant. */
  birth: number;
  /** True while the trip is riding the light out (not during the pull-back). */
  riding: boolean;
  marks: readonly Mark[];
  stars: readonly NearStar[];
  named: readonly NearStar[];
  /** Distance from Earth to Voyager 1 at `t`, light-years. */
  voyager: number;
};

export const lineKey = (h: Headline): string => h.head + h.sub.map((x) => (typeof x === 'string' ? x : x.b)).join('');

export function headline(s: HeadlineState): Headline {
  const r = (s.t - s.birth) / YR;
  const L = levelAt(s.D);
  const mark = (n: string) => s.marks.find((m) => m.n === n)!;
  if (L === 'galaxy') {
    const across = Math.max(1, Math.round(r * 2));
    return {
      head: 'This is the Milky Way',
      sub: [`It’s about 100,000 light-years across. Since you were born, your light has filled a bubble ${plural(across, 'light-year')} wide.`],
    };
  }
  if (s.riding) {
    const p = s.marks.filter((m) => m.r <= r).pop();
    const y = Math.floor(r);
    if (!p) return { head: 'Your light leaves Earth', sub: [monthYear(s.birth) + '. Nothing in the universe moves faster.'] };
    return { head: p.h || `Past ${p.n}`, sub: [`${capital(took(p.r))} after you were born.`, y >= 1 ? ` You’re ${y} now.` : ''] };
  }
  if (r < 0) return { head: 'Your light hasn’t left yet', sub: [`This is ${yearOf(s.t)}, ${span(r)} before you were born.`] };
  if (L === 'earth') {
    return { head: 'This is where your light set off', sub: [`It left in ${monthYear(s.birth)} and passed the Moon ${took(mark('the Moon').r)} later.`] };
  }
  if (L === 'solar' && s.D > 320 * AU && s.t > VOYAGER_LAUNCHED) {
    return {
      head: 'Your light left the planets behind within hours',
      sub: [`Voyager 1 set off in 1977 and has been flying ever since. Light covers the same distance in ${took(s.voyager)}.`],
    };
  }
  if (L === 'solar') {
    const n = mark('Neptune');
    return {
      head: `Your light crossed all this in ${took(n.r).replace(/ \d+ minutes?$/, '')}`,
      sub: [`It passed the Sun ${took(mark('the Sun').r)} after you were born, and Neptune after ${took(n.r)}.`],
    };
  }
  const n = countWithin(s.stars, r);
  const nx = nextNamed(s.named, r);
  return {
    head: n ? `Your light has passed ${plural(n, 'star')}` : 'Your light is still on its way to its first star',
    sub: [
      'It’s ',
      { b: nf(r * KM) + ' km' },
      ' from home and still going.' + (nx ? ` Next named star: ${nx.name}, around ${roughly(s.birth + nx.d * YR, nx.d)}.` : ''),
    ],
  };
}
