// Lay screenshots side by side, for reviewing a set of views at a glance:
//   node scripts/contact-sheet.ts <dir> <out.png> <columns> <tile width> <name> [<name>…]
// reads <dir>/<name>.png for each name.
import sharp from 'sharp';
const [dir, out, cols, w, ...names] = process.argv.slice(2);
if (!dir || !out || !names.length) throw new Error('usage: node scripts/contact-sheet.ts <dir> <out.png> <columns> <tile width> <name>…');
const W = Number(w), C = Number(cols);
const tiles = await Promise.all(names.map((n) => sharp(`${dir}/${n}.png`).resize({ width: W }).png().toBuffer({ resolveWithObject: true })));
const H = Math.max(...tiles.map((t) => t.info.height));
const rows = Math.ceil(tiles.length / C);
await sharp({ create: { width: C * W + (C - 1) * 8, height: rows * H + (rows - 1) * 8, channels: 3, background: '#333' } })
  .composite(tiles.map((t, i) => ({ input: t.data, left: (i % C) * (W + 8), top: Math.floor(i / C) * (H + 8) })))
  .png().toFile(out);
