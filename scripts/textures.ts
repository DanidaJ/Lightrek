// Build the GPU textures in public/textures/ from the sources in assets-src/ (run fetch-sources.ts first).
// Needs basisu (Homebrew: `brew install basis_universal`) for KTX2.
//
// Earth comes in two packed textures per size, 4K for desktops and 2K for phones:
//   earth-a: day colour (sRGB) + water mask in alpha, for the sun's glint
//   earth-b: cloud cover in colour + night lights in alpha, both linear data
// ETC1S keeps colour and alpha in separate slices, so packing them costs nothing in quality.
// Compressed textures can't be flipped on upload, so every image is stored bottom row first.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { SOURCES, SRC_DIR, type Source } from './sources.ts';

const root = new URL('..', import.meta.url);
const OUT = new URL('public/textures/', root);
const TMP = join(tmpdir(), 'old-light-textures');
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

const src = (s: Source) => new URL(s.file, SRC_DIR).pathname;
const big = { limitInputPixels: false } as const;
const kb = (f: URL) => Math.round(statSync(f).size / 1024) + ' KB';

/** Raw single-channel pixels, w × h, stored bottom row first. */
async function grey(s: Source, w: number, h: number): Promise<Buffer> {
  return sharp(src(s), big).resize(w, h, { kernel: 'lanczos3', fit: 'fill' }).flip().greyscale().raw().toBuffer();
}

async function rgb(s: Source, w: number, h: number): Promise<Buffer> {
  return sharp(src(s), big).resize(w, h, { kernel: 'lanczos3', fit: 'fill' }).flip().removeAlpha().toColourspace('srgb').raw().toBuffer();
}

/** Interleave RGB and one more channel into RGBA. */
function rgba(c: Buffer, a: Buffer, n: number): Buffer {
  const o = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    o[i * 4] = c[i * 3]!;
    o[i * 4 + 1] = c[i * 3 + 1]!;
    o[i * 4 + 2] = c[i * 3 + 2]!;
    o[i * 4 + 3] = a[i]!;
  }
  return o;
}

/** Write raw pixels to PNG and encode them as mipmapped ETC1S KTX2. */
async function ktx2(name: string, px: Buffer, w: number, h: number, channels: 3 | 4, colour: 'srgb' | 'linear'): Promise<void> {
  const png = join(TMP, name + '.png');
  await sharp(px, { raw: { width: w, height: h, channels } }).png({ compressionLevel: 3 }).toFile(png);
  const out = new URL(name + '.ktx2', OUT);
  execFileSync('basisu', ['-ktx2', `-${colour}`, '-mipmap', '-q', '255', '-comp_level', '2', png, '-output_file', out.pathname], { stdio: 'ignore' });
  console.log(`${name}.ktx2  ${w}×${h}  ${kb(out)}`);
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

async function earth(size: number, tag: string): Promise<void> {
  const w = size, h = size / 2, n = w * h;
  const day = await rgb(SOURCES.day, w, h);
  const water = await grey(SOURCES.water, w, h);
  await ktx2(`earth-a-${tag}`, rgba(day, water, n), w, h, 4, 'srgb');

  // Clouds: cut the dark floor (no cloud) and keep the soft edges.
  const cl = await grey(SOURCES.clouds, w, h);
  const cloud = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) cloud.fill(Math.round(255 * smooth(18, 225, cl[i]!)), i * 3, i * 3 + 3);
  // Night lights: drop the faint background glow; the shader decodes the rest with a 2.2 curve.
  const li = await grey(SOURCES.lights, w, h);
  for (let i = 0; i < n; i++) li[i] = Math.max(0, Math.round((li[i]! - 3) * (255 / 252)));
  await ktx2(`earth-b-${tag}`, rgba(cloud, li, n), w, h, 4, 'linear');
}

async function planets(): Promise<void> {
  for (const k of ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const) {
    await ktx2(k, await rgb(SOURCES[k], 1024, 512), 1024, 512, 3, 'srgb');
  }
  // Saturn's rings: one row from the inner edge (left) to the outer edge, colour and opacity.
  const ring = new URL('saturn-ring.png', OUT);
  await sharp(src(SOURCES.saturnRing)).resize(1024, 1, { kernel: 'lanczos3', fit: 'fill' }).png().toFile(ring.pathname);
  console.log(`saturn-ring.png  1024×1  ${kb(ring)}`);
}

const only = process.argv[2];
if (!only || only === 'earth') {
  await earth(4096, '4k');
  await earth(2048, '2k');
}
if (!only || only === 'planets') await planets();

// The transcoder three.js uses to unpack KTX2 in a worker.
mkdirSync(new URL('public/basis/', root), { recursive: true });
for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
  copyFileSync(new URL(`node_modules/three/examples/jsm/libs/basis/${f}`, root), new URL(`public/basis/${f}`, root));
}
rmSync(TMP, { recursive: true, force: true });
