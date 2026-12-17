// Build the Milky Way's face-on maps (our own illustration, no third-party pixels).
//   public/textures/galaxy-4k.ktx2, galaxy-2k.ktx2: RGB = light of the disc at its mid-plane (sRGB-encoded
//     linear light), A = dust. The bulge and bar are added in 3D by the shader, so they aren't in here.
//   public/textures/galaxy-points.jpg (256 px): the whole galaxy's light seen face-on, to scatter star points by.
// Layout as scripts/build_data.py: seen from galactic north, 37 kpc across, Sun at (0, +8.2) kpc, four arms
// of 12.5° pitch (Reid et al. 2019), bar at 28°. Row 0 is the bottom (Y = −18.5 kpc).
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const L = 18.5;
const TAN = Math.tan((12.5 * Math.PI) / 180);
const TAN11 = Math.tan((11 * Math.PI) / 180);
const PI = Math.PI;
const root = new URL('..', import.meta.url);
const OUT = new URL('public/textures/', root);
const TMP = join(tmpdir(), 'old-light-galaxy');
mkdirSync(TMP, { recursive: true });

// ---- noise: smooth value noise on a lattice, summed in octaves
function hash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
/** Octaves of noise at (s, t) in 0..1, starting at `cells` lattice cells across. */
function fbm(s: number, t: number, cells: number, seed: number, oct = 5): number {
  let sum = 0, amp = 1, tot = 0;
  for (let i = 0; i < oct; i++) {
    const c = cells * 2 ** i;
    sum += amp * noise(s * c, t * c, seed + i);
    tot += amp;
    amp *= 0.55;
  }
  return sum / tot;
}
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const wrap = (x: number) => x - 2 * PI * Math.floor((x + PI) / (2 * PI)); // into −π..π

type Pixel = { e: [number, number, number]; dust: number; total: [number, number, number] };

/** Everything about one point of the face-on map, X and Y in kpc. */
function sample(X: number, Y: number): Pixel {
  const R = Math.hypot(X, Y) + 1e-4, B = Math.atan2(X, Y);
  // Noise swirled along the arms.
  const th = B + (Math.log(R) / TAN) * 0.22;
  const s = ((R * Math.sin(th)) / L + 1) / 2, t = ((-R * Math.cos(th)) / L + 1) / 2;
  const n1 = fbm(s, t, 10, 1), n2 = fbm(s, t, 34, 20), n3 = fbm(s, t, 70, 40, 4), n4 = fbm(s, t, 150, 60, 3);
  // Fine structure, down to a few tens of parsecs: star clouds and clusters, and dust filaments.
  const n5 = fbm(s, t, 420, 80, 3), rid = (1 - Math.abs(2 * fbm(s, t, 260, 90, 3) - 1)) ** 4;
  const wob = (n1 - 0.5) * 0.34;
  const phase = (Math.log(R / 9.95) + wob * 0.35) / TAN + B; // 0 on the Perseus arm, π/2 per arm
  const w = 0.34 + 0.038 * R;
  const arm = (k: number, width: number) => {
    const d = wrap(phase - (k * PI) / 2);
    return Math.exp(-(((d * TAN * R) / Math.sqrt(1 + TAN * TAN) / width) ** 2));
  };
  const strong = 1.0 * arm(0, w * 1.05) + 0.62 * arm(1, w * 0.8) + 1.05 * arm(2, w * 1.1) + 0.72 * arm(3, w * 0.8);
  const db = wrap(B);
  const spur = Math.exp(-(((R - 8.45 * Math.exp(-db * TAN11)) / 0.33) ** 2)) * Math.exp(-(((db + 0.05) / 0.42) ** 2));
  const disc = Math.exp(-R / 4.2) * (1 - 0.45 * Math.exp(-((R / 3.2) ** 2)));
  const inner = 1 / (1 + Math.exp(-(R - 3.1) / 0.45));
  const edge = 1 / (1 + Math.exp((R - 14.6 - (n1 - 0.5) * 5) / 0.75));
  const clump = (0.25 + 1.9 * clamp01(n2 - 0.3) ** 1.2) * (0.4 + 1.2 * n3) * (0.65 + 0.7 * n4);
  const knots = 0.45 + 1.1 * n5 + 3 * clamp01(n5 - 0.58);
  const armL = (strong * inner * edge * Math.exp(-R / 9.5) * 1.75 + spur * 0.62) * clump * knots;
  const base = disc * edge * 1.25 * (0.8 + 0.4 * n2);
  // Dust: lanes along the inner edges of the arms, broken into filaments, and a thin haze inside.
  let lanes = 0;
  for (let k = 0; k < 4; k++) lanes += Math.exp(-(((wrap(phase - (k * PI) / 2 + 0.42) * TAN * R) / (w * 0.3)) ** 2));
  const dust = clamp01((lanes * (0.25 + 1.25 * n3) * (0.35 + 1.3 * n4) * (0.35 + 1.5 * rid) + 0.1 * disc * (0.4 + 2.2 * rid)) * inner * edge);
  // Star-forming regions: small pink knots along the arms.
  const hk = clamp01(noise(s * 260, t * 260, 70) * 0.65 + noise(s * 600, t * 600, 71) * 0.35 - 0.66) ** 1.5 * 30;
  const h2 = hk * clamp01(strong + spur - 0.45) * inner * edge * Math.exp(-R / 11);
  const fade = clamp01((L - R) / 2.2);
  // Linear light: old stars warm, the arms' young stars blue-white, star-forming regions pink.
  const old = base * 0.28;
  const e: [number, number, number] = [
    (old * 1.0 + armL * 0.45 + h2 * 1.0) * fade,
    (old * 0.74 + armL * 0.65 + h2 * 0.25) * fade,
    (old * 0.48 + armL * 1.0 + h2 * 0.42) * fade,
  ];
  // The bulge and bar, flattened, only for the point-scattering map.
  const tb = (28 * PI) / 180, bx = X * Math.sin(tb) + Y * Math.cos(tb), by = X * Math.cos(tb) - Y * Math.sin(tb);
  const bar = Math.exp(-((Math.abs(bx) / 4.5) ** 4 + (Math.abs(by) / 0.72) ** 2)), bulge = Math.exp(-(Math.hypot(bx / 1.15, by / 0.8) ** 1.2));
  const c = bar * 0.85 + bulge * 1.5;
  const total: [number, number, number] = [e[0] + c, e[1] + c * 0.83, e[2] + c * 0.57];
  return { e, dust: dust * fade, total };
}

/** Linear light, 0..EMAX, sRGB-encoded so the faint outskirts keep their precision in 8 bits. */
export const EMAX = 3;
const srgb = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const enc = (x: number) => srgb(clamp01(x / EMAX));

async function build(N: number, tag: string): Promise<void> {
  const px = Buffer.alloc(N * N * 4);
  for (let j = 0; j < N; j++) {
    const Y = -L + ((j + 0.5) / N) * 2 * L;
    for (let i = 0; i < N; i++) {
      const X = -L + ((i + 0.5) / N) * 2 * L;
      const p = sample(X, Y), o = (j * N + i) * 4;
      px[o] = enc(p.e[0]);
      px[o + 1] = enc(p.e[1]);
      px[o + 2] = enc(p.e[2]);
      px[o + 3] = Math.round(255 * p.dust);
    }
  }
  const png = join(TMP, `galaxy-${tag}.png`);
  await sharp(px, { raw: { width: N, height: N, channels: 4 } }).png({ compressionLevel: 3 }).toFile(png);
  const out = new URL(`galaxy-${tag}.ktx2`, OUT);
  execFileSync('basisu', ['-ktx2', '-srgb', '-mipmap', '-mip_clamp', '-q', '255', '-comp_level', '2', png, '-output_file', out.pathname], { stdio: 'ignore' });
  console.log(`galaxy-${tag}.ktx2  ${N}×${N}  ${Math.round(statSync(out).size / 1024)} KB`);
  if (process.env.PREVIEW) {
    // Top-down preview, north up, as a person would see the map (for checking by eye).
    // Roughly what the face-on view shows: the light times a gain, without the alpha channel.
    const rgb = Buffer.alloc(N * N * 3);
    for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) {
      const lin = ((px[i * 4 + c]! / 255 + 0.055) / 1.055) ** 2.4 * EMAX;
      rgb[i * 3 + c] = srgb(clamp01(lin * 0.6));
    }
    await sharp(rgb, { raw: { width: N, height: N, channels: 3 } }).flip().resize(1024, 1024).png().toFile(join(process.env.PREVIEW, `galaxy-${tag}-light.png`));
    await sharp(px, { raw: { width: N, height: N, channels: 4 } }).flip().extractChannel(3).resize(1024, 1024).png().toFile(join(process.env.PREVIEW, `galaxy-${tag}-dust.png`));
  }
}

async function cdf(): Promise<void> {
  const N = 256, px = Buffer.alloc(N * N * 3);
  for (let j = 0; j < N; j++) {
    const Y = L - ((j + 0.5) / N) * 2 * L; // top row first, as the runtime reads it
    for (let i = 0; i < N; i++) {
      const X = -L + ((i + 0.5) / N) * 2 * L;
      const t = sample(X, Y).total;
      for (let c = 0; c < 3; c++) px[(j * N + i) * 3 + c] = Math.round(255 * clamp01(1 - Math.exp(-t[c]! * 1.25)) * clamp01((L - Math.hypot(X, Y)) / 2.2));
    }
  }
  const out = new URL('galaxy-points.jpg', OUT);
  await sharp(px, { raw: { width: N, height: N, channels: 3 } }).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toFile(out.pathname);
  console.log(`galaxy-points.jpg  ${N}×${N}  ${Math.round(statSync(out).size / 1024)} KB`);
}

await cdf();
const sizes = process.argv[2] === 'quick' ? [[2048, '2k']] as const : ([[2048, '2k'], [4096, '4k']] as const);
for (const [n, tag] of sizes) await build(n, tag);
rmSync(TMP, { recursive: true, force: true });
