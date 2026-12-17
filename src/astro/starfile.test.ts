import { describe, expect, it } from 'vitest';
import { shippedFile, sourceRows } from './fixtures';
import { catalogueRows, decodeStars, encodeStars } from './starfile';

const plain = (rows: unknown[][]) => rows.map((r) => r.map((v) => (v === 0 ? 0 : v))); // -0.0 in the JSON is just 0

describe('stars.bin', () => {
  it('decodes to exactly the numbers in stars.json', () => {
    const rows = sourceRows();
    expect(plain(catalogueRows(decodeStars(encodeStars(rows))))).toEqual(plain(rows));
    expect(rows).toHaveLength(12919);
  });

  it('is up to date with stars.json', () => {
    expect(Buffer.from(shippedFile()).equals(Buffer.from(encodeStars(sourceRows())))).toBe(true);
  });

  it('refuses a file that is not a star file', () => {
    expect(() => decodeStars(new Uint8Array(16))).toThrow();
  });
});
