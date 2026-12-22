import { describe, expect, it } from 'vitest';
import { FROZEN_NOW, catalogue } from './fixtures';
import { asText, summary } from './summary';

const { stars } = catalogue();
const told = (date: string, ...more: { label: string; date: string }[]) => asText(summary([{ label: 'You were born', date }, ...more], stars, FROZEN_NOW));

describe('the story in words', () => {
  it('tells the sample birthday with the map’s own facts', () => {
    const s = told('2002-03-14', { label: 'The day you met', date: '2019-08-03' });
    expect(s).toBe(`Your light has passed 161 stars
Your light left Earth on 14 March 2002 and has been travelling for 24 years. It’s now about 234 trillion kilometres from home, or 24.8 light-years.

Leaving the planets
The Moon: after 1.4 seconds
The Sun: after 8 minutes
Mars: after 17 minutes
Jupiter: after 41 minutes
Saturn: after 1 hour 16 minutes
Uranus: after 2 hours 53 minutes
Neptune: after 4 hours 16 minutes
Voyager 1: after 11 hours 40 minutes
The edge of the Oort cloud (predicted, not seen): after 13 days

Among the stars
It has passed 161 stars, these among them:
Proxima Centauri, 4.2 light-years away: around June 2006
Sirius, 8.6 light-years away: around October 2010
Procyon, 11.5 light-years away: around August 2013
Altair, 16.7 light-years away: around December 2018

Still ahead
The next named star is Vega, 25.0 light-years from Earth. Your light gets there around March 2027.

Looking back at Earth
From Altair, Earth tonight looks as it did in March 2010. Your light left 8 years before that.
From Vega, Earth tonight looks as it did in November 2001. Your light won’t leave for another 3 months.

Your other moments
The day you met, 3 August 2019: 7.4 light-years out, past 3 stars

The whole galaxy
The Milky Way is about 100,000 light-years across. So far, your light has filled a bubble 50 light-years wide.
Distances to stars are measured, not exact, so the dates among them are approximate.`);
  });

  it('reads well for a child whose light has reached no star yet', () => {
    const s = told('2025-03-03');
    expect(s).toContain('Your light is on its way\n');
    expect(s).toContain('It’s still on its way to its first star.');
    expect(s).toContain('The next named star is Proxima Centauri');
    expect(told('2026-12-16')).toContain('less than a day');
    expect(told('2026-12-06')).toMatch(/travelling for 10 days\. It’s now about 259 billion kilometres from home, or less than a tenth of a light-year\./);
  });

  it('never gives a day for anything among the stars, nor more than a year beyond 30 light-years', () => {
    for (const b of ['1917-05-05', '1950-01-31', '1990-07-01', '2015-10-10']) {
      for (const line of told(b).split('\n').filter((l) => /light-years away/.test(l))) {
        const d = Number(line.match(/, ([\d.]+) light/)![1]);
        expect(line, b).toMatch(d < 30 ? /: around [A-Z][a-z]+ \d{4}$/ : /: around \d{4}$/);
      }
      expect(told(b)).not.toMatch(/undefined|NaN/);
    }
  });
});
