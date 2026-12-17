// data/stars.json → public/data/stars.bin, checking that nothing is lost on the way.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { catalogueRows, decodeStars, encodeStars, type StarRow } from '../src/astro/starfile.ts';

const root = new URL('..', import.meta.url);
const json = readFileSync(new URL('data/stars.json', root), 'utf8');
const rows = JSON.parse(json) as StarRow[];
const bin = encodeStars(rows);
if (JSON.stringify(catalogueRows(decodeStars(bin))) !== JSON.stringify(rows)) {
  throw new Error('stars.bin does not decode back to stars.json');
}
mkdirSync(new URL('public/data/', root), { recursive: true });
writeFileSync(new URL('public/data/stars.bin', root), bin);
const kb = (n: number) => (n / 1024).toFixed(0) + ' KB';
console.log(`stars.bin: ${rows.length} stars, ${kb(bin.length)} (${kb(gzipSync(bin, { level: 9 }).length)} gzipped); stars.json was ${kb(json.length)} (${kb(gzipSync(json, { level: 9 }).length)} gzipped)`);
