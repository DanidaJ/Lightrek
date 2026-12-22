import { describe, expect, it } from 'vitest';
import { isMomentDate } from '@/astro/dates';
import { FROZEN_NOW } from '@/astro/fixtures';
import { LABEL_MAX } from '@/lightmap';
import { IDEAS } from './ideas';

describe('ideas for a day', () => {
  it('only offers dates someone could type themselves', () => {
    for (const i of IDEAS) if (i.date) expect(isMomentDate(i.date), i.label).toBe(true);
  });

  it('fit where a moment’s name goes', () => {
    for (const i of IDEAS) expect(i.label.length, i.label).toBeLessThanOrEqual(LABEL_MAX);
  });

  it('say exactly what is followed, which is the light and not the thing that happened', () => {
    const note = (label: string) => IDEAS.find((i) => i.label === label)!.note!(FROZEN_NOW);
    expect(note('The Moon landing')).toBe('You’ll follow the light that left Earth that day, now 57 light-years away. The Moon itself is only 1.3 light-seconds from Earth.');
    expect(note('The day Voyager 1 launched')).toBe(
      'You’ll follow the light that left Earth that day, now 49 light-years away. Voyager 1 is far slower: it’s about a light-day out, at the edge of the solar system.',
    );
    expect(note('The Arecibo message')).toBe('Radio travels at the speed of light, so the message itself is out there with this light, 52 light-years from Earth.');
    // Further back, the light is out among the galaxies, and further than the years it has travelled.
    expect(note('The first humans')).toContain('Light from then is 300,000 light-years out, past the Magellanic Clouds');
    expect(note('The Jurassic period')).toContain('about 202 million light-years out now');
    expect(note('The formation of Earth')).toContain('it’s now about 5.39 billion light-years away');
    // Every day from history says what it means; days of one's own need no note.
    for (const i of IDEAS) expect(!!i.note, i.label).toBe(!!i.date);
  });
});
