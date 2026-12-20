import { describe, expect, it } from 'vitest';
import { NOTES, noteFor, type Kind } from './score';

describe('the trip’s notes', () => {
  it('rise as the light gets further out', () => {
    for (const k of ['world', 'star'] as const) {
      NOTES[k].forEach((f, i) => i && expect(f).toBeGreaterThan(NOTES[k][i - 1]!));
    }
  });

  it('all belong to D major pentatonic and stay in a soft range', () => {
    for (const f of (Object.keys(NOTES) as Kind[]).flatMap((k) => NOTES[k])) {
      const semis = Math.round(12 * Math.log2(f / 293.665));
      expect(Math.abs(12 * Math.log2(f / 293.665) - semis)).toBeLessThan(0.01);
      expect([0, 2, 4, 7, 9]).toContain(((semis % 12) + 12) % 12);
      expect(f).toBeGreaterThan(140);
      expect(f).toBeLessThan(1500);
    }
  });

  it('never run out', () => {
    expect(noteFor('star', 40)).toBe(NOTES.star.at(-1));
  });
});
