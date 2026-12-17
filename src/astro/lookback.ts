import { dateTime, roughly, yearOf } from './dates';
import type { NearStar } from './stars';
import { MOMENT_COLOURS, YR } from './units';
import { span } from './wording';

export type MomentLike = { label: string; date: string };

export type StarFacts = {
  name: string;
  distance: string;
  /** "From Vega, Earth tonight looks as it did in November 2001." */
  seen: string;
  /** "You won’t be born for another 3 months." */
  you: string;
  /** Both sentences together. */
  view: string;
  facts: { label: string; colour: string; text: string }[];
};

/** What Earth looks like from a star at instant t, and when each moment's light reaches it. */
export function starFacts(s: NearStar, t: number, live: boolean, moments: readonly MomentLike[]): StarFacts {
  const seen = t - s.d * YR;
  const born = dateTime(moments[0]!.date);
  const age = (seen - born) / YR;
  const when = live ? 'tonight looks' : 'in ' + yearOf(t) + ' looks';
  const you = age >= 0 ? (age < 1 ? 'You’re a newborn.' : `You’re ${Math.floor(age)}.`) : `You won’t be born for another ${span(age)}.`;
  const from = `From ${s.name || 'this star'}, Earth ${when} as it did in ${roughly(seen, s.d)}.`;
  return {
    name: s.name || 'Unnamed star',
    distance: s.d.toFixed(1) + ' light-years from Earth',
    seen: from,
    you,
    view: from + ' ' + you,
    facts: moments.map((m, i) => {
      const at = dateTime(m.date) + s.d * YR;
      return {
        label: m.label,
        colour: MOMENT_COLOURS[i]!,
        text: at <= t ? `: this light passed here in ${roughly(at, s.d)}.` : `: this light gets here around ${roughly(at, s.d)}.`,
      };
    }),
  };
}

/** The label beside Earth when standing on a star: "Earth in November 2001". */
export const earthAsSeen = (s: NearStar, t: number): string => 'Earth in ' + roughly(t - s.d * YR, s.d);

/** For the list of stars: whether the birthday's light has got there, and roughly when. */
export function arrival(d: number, birth: number, t: number): { arrived: boolean; text: string } {
  const at = birth + d * YR;
  return at <= t ? { arrived: true, text: `Reached around ${roughly(at, d)}` } : { arrived: false, text: `Arrives around ${roughly(at, d)}` };
}
