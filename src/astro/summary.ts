// The whole story in plain sentences, for anyone who'd rather read it than see it, and for browsers that
// can't draw the map. It says what the map says, from the same numbers, and no more precisely.
import { MILKY_WAY } from './beyond';
import { reach, travel } from './cosmos';
import { agoOf, dayText, momentTime, roughly } from './dates';
import { FAR } from './film';
import { starFacts, type MomentLike } from './lookback';
import { passes } from './passes';
import { countWithin, nextNamed, type NearStar } from './stars';
import { KM, NEAR_LIMIT, YR } from './units';
import { big, bigYears, capital, lightYears, plural, span, took } from './wording';

/** One thing the light passed, and when. */
export type Passed = { what: string; when: string };
export type Section = { title: string; text?: string[]; list?: Passed[] };
export type Summary = { head: string; lead: string; sections: Section[] };

/** `stars`: every star near enough to count, nearest first. `t`: the instant to tell it from. */
export function summary(moments: readonly MomentLike[], stars: readonly NearStar[], t: number): Summary {
  const day = moments[0]!.date, vague = agoOf(day) !== null;
  const born = momentTime(day, t), years = Math.max(0, (t - born) / YR), r = reach(years);
  const named = stars.filter((s) => s.name), every = passes(born, named, vague, t), marks = every.filter((m) => m.r <= r && !m.idea);
  const near = marks.filter((m) => m.r < 1), far = marks.filter((m) => m.r >= 1 && m.r < FAR), beyond = marks.filter((m) => m.r >= FAR);
  const counted = r <= NEAR_LIMIT, count = counted ? countWithin(stars, r) : 0, next = counted ? nextNamed(named, r) : undefined;
  const on = (d: number) => roughly(born + d * YR, d);
  const sections: Section[] = [];

  if (near.length) {
    sections.push({
      title: 'Leaving the planets',
      list: near.map((m) => (m.h ? { what: 'The edge of the Oort cloud (predicted, not seen)', when: `after ${took(m.r)}` } : { what: capital(m.n), when: `after ${m.after ?? took(m.r)}` })),
    });
  }

  const ahead = next && `The next named star is ${next.name}, ${next.d.toFixed(1)} light-years from Earth. Your light gets there around ${on(next.d)}.`;
  sections.push({
    title: 'Among the stars',
    text: [
      !counted ? 'It passed the stars near the Sun long ago, where they were then.' : count ? `It has passed ${plural(count, 'star')}${far.length ? ', these among them:' : '.'}` : 'It’s still on its way to its first star.',
    ],
    ...(far.length && { list: far.map((m) => ({ what: `${m.n}, ${m.r.toFixed(1)} light-years away`, when: `around ${on(m.r)}` })) }),
  });
  if (beyond.length) {
    sections.push({
      title: 'Beyond the stars',
      // How long it took, rather than when: from a date that long ago, the "when" barely changes.
      list: beyond.map((m) => ({ what: `${capital(m.n)}, about ${lightYears(m.r)} away`, when: `after about ${bigYears(Number(travel(m.r).toPrecision(3)))}` })),
    });
  }
  const after = every.find((m) => m.r > r && !m.idea && m.r >= FAR);
  if (ahead) sections.push({ title: 'Still ahead', text: [ahead] });
  else if (after) sections.push({ title: 'Still ahead', text: [`Next, ${after.n}, about ${lightYears(after.r)} from Earth. Your light gets there in about ${bigYears(travel(after.r) - years)}.`] });

  // Looking back from the last star it passed, and from the next.
  const last = far.length ? named.find((s) => s.name === far[far.length - 1]!.n) : undefined;
  const views = [last, next].flatMap((s) => (s ? [starFacts(s, t, true, moments).view] : []));
  if (views.length) sections.push({ title: 'Looking back at Earth', text: views });

  const others = moments.slice(1);
  if (others.length) {
    sections.push({
      title: 'Your other moments',
      list: others.map((m) => {
        const d = reach(Math.max(0, (t - momentTime(m.date, t)) / YR)), n = d <= NEAR_LIMIT ? countWithin(stars, d) : 0;
        return { what: `${m.label}, ${dayText(m.date)}`, when: `${lightYears(d)} out${n ? `, past ${plural(n, 'star')}` : ''}` };
      }),
    });
  }

  sections.push({
    title: 'The whole galaxy',
    text: [
      r >= MILKY_WAY.edge
        ? `The Milky Way is about 100,000 light-years across. Your light left it long ago, and is now ${lightYears(r)} out.`
        : `The Milky Way is about 100,000 light-years across. So far, your light has filled a bubble ${plural(Math.max(1, Math.round(r * 2)), 'light-year')} wide.`,
      beyond.length
        ? 'Distances to stars and galaxies are measured, not exact, so the dates among them are approximate.'
        : 'Distances to stars are measured, not exact, so the dates among them are approximate.',
      ...(years >= 1e9 ? [`Your light has travelled for ${bigYears(years)}, but space has stretched while it went, so it is further out than that.`] : []),
    ],
  });

  const lead = vague
    ? `Your light left Earth ${dayText(day)}. It’s now ${r < 1e6 ? `about ${big(r * KM)} kilometres from home, or ` : ''}${lightYears(r)} away.`
    : `Your light left Earth on ${dayText(day)} and has been travelling for ${years * 365.25 < 1 ? 'less than a day' : years < 1 / 12 ? plural(years * 365.25, 'day') : span(years)}. It’s now about ${big(r * KM)} kilometres from home, or ${lightYears(r)}.`;
  return {
    head: r >= MILKY_WAY.edge ? 'Your light has left the Milky Way' : !counted ? 'Your light is out among the stars' : count ? `Your light has passed ${plural(count, 'star')}` : 'Your light is on its way',
    lead,
    sections,
  };
}

/** The same as bare text, one line to a thing. */
export const asText = (s: Summary): string =>
  [s.head, s.lead, ...s.sections.flatMap((x) => ['', x.title, ...(x.text ?? []), ...(x.list ?? []).map((l) => `${l.what}: ${l.when}`)])].join('\n');
