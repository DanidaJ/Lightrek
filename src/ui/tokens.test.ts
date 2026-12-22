import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BREAKPOINT, DURATION, EASE_IN_OUT, EASE_OUT, MOUSE } from './tokens';

const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim();

describe('tokens used from script', () => {
  it('match the stylesheet', () => {
    for (const [k, s] of Object.entries(DURATION)) expect(token(`transition-duration-${k}`), k).toBe(`${Math.round(s * 1000)}ms`);
    expect(token('ease-out')).toBe(`cubic-bezier(${EASE_OUT.join(', ')})`);
    expect(token('ease-in-out')).toBe(`cubic-bezier(${EASE_IN_OUT.join(', ')})`);
    for (const [k, r] of Object.entries(BREAKPOINT)) expect(token(`breakpoint-${k}`), k).toBe(`${r}rem`);
    expect(css).toContain(`@custom-variant mouse (@media ${MOUSE});`);
  });
});
