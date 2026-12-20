// The star catalogue as a compact binary file. Self-contained so Node can run the packer directly.
//
// Layout, little-endian:
//   0  'OLS1'
//   4  uint32 count
//   8  uint32 fine     the first `fine` rows store positions in 0.01 ly steps, the rest in 0.1 ly
//  12  uint32 names    how many rows have a name
//  16  int16 × 5 × count: x, y, z, magnitude × 10, B−V × 100
//  ..  names: uint16 row, uint8 byte length, UTF-8 bytes
//
// These steps are exactly the precision of the source JSON, so decoding gives back the same numbers.

/** [x, y, z (light-years, J2000 equatorial), apparent magnitude, B−V colour, name] */
export type StarRow = [number, number, number, number, number, string];

export type Catalogue = {
  count: number;
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  mag: Float64Array;
  ci: Float64Array;
  name: (i: number) => string;
};

const MAGIC = 0x314c534f; // 'OLS1', from the project's first name; a format tag, kept so old files still read
const HEADER = 16;

const exact = (v: number, k: number): boolean => Math.round(v * k) / k === v && Math.abs(Math.round(v * k)) <= 32767;

export function encodeStars(rows: readonly StarRow[]): Uint8Array {
  let fine = 0;
  while (fine < rows.length && rows[fine]!.slice(0, 3).every((v) => exact(v as number, 100))) fine++;
  const enc = new TextEncoder();
  const named = rows.flatMap((r, i) => (r[5] ? [[i, enc.encode(r[5])] as const] : []));
  const size = HEADER + rows.length * 10 + named.reduce((s, [, b]) => s + 3 + b.length, 0);
  const buf = new Uint8Array(size);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, rows.length, true);
  dv.setUint32(8, fine, true);
  dv.setUint32(12, named.length, true);
  rows.forEach((r, i) => {
    const k = i < fine ? 100 : 10;
    const vals = [r[0] * k, r[1] * k, r[2] * k, r[3] * 10, r[4] * 100];
    const checks: [number, number][] = [[r[0], k], [r[1], k], [r[2], k], [r[3], 10], [r[4], 100]];
    for (const [v, s] of checks) if (!exact(v, s)) throw new Error(`Row ${i} (${r.join(', ')}) can't be stored losslessly`);
    vals.forEach((v, j) => dv.setInt16(HEADER + (i * 5 + j) * 2, Math.round(v), true));
  });
  if (rows.length > 65535) throw new Error('Too many rows for 16-bit name indices');
  let o = HEADER + rows.length * 10;
  for (const [i, b] of named) {
    if (b.length > 255) throw new Error(`Name on row ${i} is too long`);
    dv.setUint16(o, i, true);
    dv.setUint8(o + 2, b.length);
    buf.set(b, o + 3);
    o += 3 + b.length;
  }
  return buf;
}

export function decodeStars(data: ArrayBuffer | Uint8Array): Catalogue {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('Not a Lightrek star file');
  const count = dv.getUint32(4, true);
  const fine = dv.getUint32(8, true);
  const nameCount = dv.getUint32(12, true);
  const x = new Float64Array(count), y = new Float64Array(count), z = new Float64Array(count);
  const mag = new Float64Array(count), ci = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const o = HEADER + i * 10;
    const k = i < fine ? 100 : 10;
    x[i] = dv.getInt16(o, true) / k;
    y[i] = dv.getInt16(o + 2, true) / k;
    z[i] = dv.getInt16(o + 4, true) / k;
    mag[i] = dv.getInt16(o + 6, true) / 10;
    ci[i] = dv.getInt16(o + 8, true) / 100;
  }
  const names = new Map<number, string>();
  const dec = new TextDecoder();
  let o = HEADER + count * 10;
  for (let n = 0; n < nameCount; n++) {
    const i = dv.getUint16(o, true);
    const len = dv.getUint8(o + 2);
    names.set(i, dec.decode(bytes.subarray(o + 3, o + 3 + len)));
    o += 3 + len;
  }
  return { count, x, y, z, mag, ci, name: (i) => names.get(i) ?? '' };
}

export function catalogueRows(c: Catalogue): StarRow[] {
  return Array.from({ length: c.count }, (_, i) => [c.x[i]!, c.y[i]!, c.z[i]!, c.mag[i]!, c.ci[i]!, c.name(i)]);
}
