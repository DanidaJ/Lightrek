import { describe, expect, it } from 'vitest';
import { LS } from './units';
import { nf, plural, span, took } from './wording';

describe('wording', () => {
  it('writes light travel times at every scale', () => {
    expect(took(1.357 * LS)).toBe('1.4 seconds');
    expect(took(61 * LS)).toBe('1 minute');
    expect(took(3600 * LS)).toBe('1 hour');
    expect(took(3 * 86400 * LS)).toBe('3 days');
    expect(took(25.04)).toBe('25 years');
  });

  it('writes spans in years, months or weeks', () => {
    expect(span(-0.288)).toBe('3 months');
    expect(span(2.5)).toBe('2 years');
    expect(span(0.05)).toBe('a few weeks');
  });

  it('pluralises and groups thousands', () => {
    expect(plural(1, 'star')).toBe('1 star');
    expect(plural(161, 'star')).toBe('161 stars');
    expect(nf(234255953484087.7)).toBe('234,255,953,484,087');
  });
});
