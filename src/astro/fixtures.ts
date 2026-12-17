// Test-only helpers. Never imported by the app.
import { readFileSync } from 'node:fs';
import { decodeStars, encodeStars, type StarRow } from './starfile';
import { nearStars } from './stars';

export const sourceRows = (): StarRow[] =>
  JSON.parse(readFileSync(new URL('../../data/stars.json', import.meta.url), 'utf8')) as StarRow[];

export const shippedFile = (): Uint8Array => readFileSync(new URL('../../public/data/stars.bin', import.meta.url));

export function catalogue() {
  const stars = nearStars(decodeStars(encodeStars(sourceRows())));
  return { stars, named: stars.filter((s) => s.name) };
}

/** 16 December 2026, 12:00 UTC: the brief's frozen clock, pinned to an instant. */
export const FROZEN_NOW = Date.UTC(2026, 11, 16, 12);
