// Ideas for a day to follow, offered under the date. A day of one's own only names the moment, since
// only the reader knows its date; a day from history brings its date too, and a note on exactly what
// is followed: the light that left Earth that day, which is not the same as the thing that happened.
// Dates are UTC calendar days; older moments are so many years ago.
import { reach } from '@/astro/cosmos';
import { agoDate, momentTime } from '@/astro/dates';
import { AU, LS, YR } from '@/astro/units';
import { voyagerAU } from '@/astro/voyager';
import { lightYears } from '@/astro/wording';

export type Idea = {
  label: string;
  date?: string;
  /** What following this day means, said at instant `now`. */
  note?: (now: number) => string;
};

/** How far the light from a date has gone by `now`: "57 light-years", "300,000 light-years", "5.39 billion light-years". */
function out(date: string, now: number): string {
  const r = reach((now - momentTime(date, now)) / YR);
  return r < 1000 ? `${Math.round(r)} light-years` : lightYears(r);
}

const HUMANS = agoDate(300_000), JURASSIC = agoDate(201_000_000), EARTH = agoDate(4_540_000_000);

/** How far Voyager 1 is by `now`, in the light-time it is known by. */
function voyager(now: number): string {
  const hours = (voyagerAU(now) * AU) / LS / 3600;
  return Math.abs(hours - 24) < 1 ? 'about a light-day' : `about ${Math.round(hours)} light-hours`;
}

export const IDEAS: readonly Idea[] = [
  { label: 'A birthday' },
  { label: 'The day you met' },
  { label: 'A wedding' },
  {
    // Apollo 11's lander touched down at 20:17 UTC.
    label: 'The Moon landing',
    date: '1969-07-20',
    note: (now) => `You’ll follow the light that left Earth that day, now ${out('1969-07-20', now)} away. The Moon itself is only 1.3 light-seconds from Earth.`,
  },
  {
    // Launched from Cape Canaveral at 12:56 UTC.
    label: 'The day Voyager 1 launched',
    date: '1977-09-05',
    note: (now) =>
      `You’ll follow the light that left Earth that day, now ${out('1977-09-05', now)} away. Voyager 1 is far slower: it’s ${voyager(now)} out, at the edge of the solar system.`,
  },
  {
    // Beamed from Arecibo towards the star cluster M13: a message sent to the stars on purpose.
    label: 'The Arecibo message',
    date: '1974-11-16',
    note: (now) => `Radio travels at the speed of light, so the message itself is out there with this light, ${out('1974-11-16', now)} from Earth.`,
  },
  {
    // The oldest fossils of Homo sapiens, from Jebel Irhoud in Morocco.
    label: 'The first humans',
    date: HUMANS,
    note: (now) =>
      `The oldest known fossils of our species are about 300,000 years old. Light from then is ${out(HUMANS, now)} out, past the Magellanic Clouds and far beyond the Milky Way.`,
  },
  {
    // The Jurassic began 201.4 million years ago, after the end-Triassic extinction.
    label: 'The Jurassic period',
    date: JURASSIC,
    note: (now) =>
      `The Jurassic began about 201 million years ago, as the dinosaurs spread. Light from then is about ${out(JURASSIC, now)} out now, past the Virgo Cluster and many thousands of galaxies.`,
  },
  {
    label: 'The formation of Earth',
    date: EARTH,
    note: (now) =>
      `Light from the newly formed Earth has travelled for 4.54 billion years. Space has stretched while it went, so it’s now about ${out(EARTH, now)} away.`,
  },
];
