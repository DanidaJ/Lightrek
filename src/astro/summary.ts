// The whole story in plain sentences, for anyone who'd rather read it than see it, and for browsers that
// can't draw the map. It says what the map says, from the same numbers, and no more precisely.
import { dateTime, longDate, roughly } from './dates';
import { starFacts, type MomentLike } from './lookback';
import { passes } from './passes';
import { countWithin, nextNamed, type NearStar } from './stars';
import { KM, YR } from './units';
import { big, capital, plural, span, took } from './wording';

/** One thing the light passed, and when. */
export type Passed = { what: string; when: string };
export type Section = { title: string; text?: string[]; list?: Passed[] };
export type Summary = { head: string; lead: string; sections: Section[] };

const lightYears = (r: number): string => (r < 0.1 ? 'less than a tenth of a light-year' : r.toFixed(1) + ' light-years');

/** `stars`: every star near enough to count, nearest first. `t`: the instant to tell it from. */
export function summary(moments: readonly MomentLike[], stars: readonly NearStar[], t: number): Summary {
  const born = dateTime(moments[0]!.date), r = Math.max(0, (t - born) / YR);
  const named = stars.filter((s) => s.name), marks = passes(born, named).filter((m) => m.r <= r);
  const near = marks.filter((m) => m.r < 1), far = marks.filter((m) => m.r >= 1);
  const count = countWithin(stars, r), next = nextNamed(named, r);
  const on = (d: number) => roughly(born + d * YR, d);
  const sections: Section[] = [];

  if (near.length) {
    sections.push({
      title: 'Leaving the planets',
      list: near.map((m) => (m.h ? { what: 'The edge of the Oort cloud (predicted, not seen)', when: `after ${took(m.r)}` } : { what: capital(m.n), when: `after ${took(m.r)}` })),
    });
  }

  const ahead = next && `The next named star is ${next.name}, ${next.d.toFixed(1)} light-years from Earth. Your light gets there around ${on(next.d)}.`;
  sections.push({
    title: 'Among the stars',
    text: [count ? `It has passed ${plural(count, 'star')}${far.length ? ', these among them:' : '.'}` : 'It’s still on its way to its first star.'],
    ...(far.length && { list: far.map((m) => ({ what: `${m.n}, ${m.r.toFixed(1)} light-years away`, when: `around ${on(m.r)}` })) }),
  });
  if (ahead) sections.push({ title: 'Still ahead', text: [ahead] });

  // Looking back from the last star it passed, and from the next.
  const last = far.length ? named.find((s) => s.name === far[far.length - 1]!.n) : undefined;
  const views = [last, next].flatMap((s) => (s ? [starFacts(s, t, true, moments).view] : []));
  if (views.length) sections.push({ title: 'Looking back at Earth', text: views });

  const others = moments.slice(1);
  if (others.length) {
    sections.push({
      title: 'Your other moments',
      list: others.map((m) => {
        const d = Math.max(0, (t - dateTime(m.date)) / YR), n = countWithin(stars, d);
        return { what: `${m.label}, ${longDate(m.date)}`, when: `${lightYears(d)} out${n ? `, past ${plural(n, 'star')}` : ''}` };
      }),
    });
  }

  sections.push({
    title: 'The whole galaxy',
    text: [
      `The Milky Way is about 100,000 light-years across. Since you were born, your light has filled a bubble ${plural(Math.max(1, Math.round(r * 2)), 'light-year')} wide.`,
      'Distances to stars are measured, not exact, so the dates among them are approximate.',
    ],
  });

  return {
    head: count ? `Your light has passed ${plural(count, 'star')}` : 'Your light is on its way',
    lead: `Your light left Earth on ${longDate(moments[0]!.date)} and has been travelling for ${r * 365.25 < 1 ? 'less than a day' : r < 1 / 12 ? plural(r * 365.25, 'day') : span(r)}. It’s now about ${big(r * KM)} kilometres from home, or ${lightYears(r)}.`,
    sections,
  };
}

/** The same as bare text, one line to a thing. */
export const asText = (s: Summary): string =>
  [s.head, s.lead, ...s.sections.flatMap((x) => ['', x.title, ...(x.text ?? []), ...(x.list ?? []).map((l) => `${l.what}: ${l.when}`)])].join('\n');
