import { CanvasTexture, DataTexture, SRGBColorSpace, Texture } from 'three';
import { mix } from '@/astro/math';

const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};

/** Every colour texture is sRGB-encoded; three.js decodes it to linear when sampling. */
const srgb = <T extends Texture>(t: T): T => {
  t.colorSpace = SRGBColorSpace;
  return t;
};

export const solid = (r: number, g: number, b: number, a = 255): DataTexture => {
  const t = srgb(new DataTexture(new Uint8Array([r, g, b, a]), 1, 1));
  t.needsUpdate = true;
  return t;
};

/** A soft radial glow with an optional hard white core. */
export function glow(rgb: string, hard: number): CanvasTexture {
  const [c, x] = canvas(128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, hard > 0.05 ? '#fff' : `rgba(${rgb},.9)`);
  if (hard > 0.05) g.addColorStop(hard, '#fff');
  g.addColorStop(hard + 0.07, `rgba(${rgb},.36)`);
  g.addColorStop(0.42, `rgba(${rgb},.08)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return srgb(new CanvasTexture(c));
}

export function dot(): CanvasTexture {
  const [c, x] = canvas(64);
  x.fillStyle = '#fff';
  x.beginPath();
  x.arc(32, 32, 22, 0, 7);
  x.fill();
  return srgb(new CanvasTexture(c));
}

/** The "You are here" marker: a ring around a dot, in the birthday's colour. */
export function here(): CanvasTexture {
  const [c, x] = canvas(96);
  x.strokeStyle = '#ff7d5c';
  x.lineWidth = 9;
  x.beginPath();
  x.arc(48, 48, 38, 0, 7);
  x.stroke();
  x.fillStyle = '#ff7d5c';
  x.beginPath();
  x.arc(48, 48, 13, 0, 7);
  x.fill();
  return srgb(new CanvasTexture(c));
}

// ---- painted planet surfaces, until Phase 2 brings real maps
type Paint = (y: number, a: number) => number[];

const wav = (y: number, a: number, s: number) =>
  Math.sin(y * 9 * s + Math.sin(a * 2 + s) * 1.3) * 0.5 +
  Math.sin(((a * 3 * s) % 99) + y * 7 + Math.sin(y * 13) * 2) * 0.3 +
  Math.sin(a * 7 + y * 21 * s) * 0.2;

export const rock = (r: number, g: number, b: number, k: number): Paint => (y, a) => {
  const q = 1 + wav(y, a, 1.7) * k + (Math.abs(y) > 0.9 ? k : 0);
  return [r * q, g * q, b * q];
};

export const gas = (p: readonly [readonly number[], readonly number[]], s: number, k: number): Paint => (y, a) => {
  const q = (Math.sin((y + Math.sin(a * 4 + y * 22) * 0.012) * s) + 1) / 2;
  const w = 1 + wav(y, a, 3) * k;
  return p[0].map((c, i) => mix(c, p[1][i]!, q) * w);
};

export const jupiter: Paint = (y, a) => {
  const c = gas([[232, 214, 188], [176, 126, 88]], 17, 0.06)(y, a);
  const q = Math.hypot((y - 0.36) * 2.6, (a - 2) * 0.9);
  return q < 0.42 ? [206, 104, 72] : c;
};

export function skin(f: Paint): CanvasTexture {
  const [c, x] = canvas(256, 128);
  const d = x.createImageData(256, 128);
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 256; i++) {
      const a = (i / 256) * Math.PI * 2;
      d.data.set([...f((j / 127) * 2 - 1, a).map((q) => Math.max(0, Math.min(255, q))), 255], (j * 256 + i) * 4);
    }
  x.putImageData(d, 0, 0);
  return srgb(new CanvasTexture(c));
}

export function saturnRings(): CanvasTexture {
  const [c, x] = canvas(128, 1);
  for (let i = 0; i < 128; i++) {
    const k = i / 128;
    const al = k > 0.64 && k < 0.71 ? 0.06 : k < 0.2 ? 0.22 : 0.82 - 0.3 * Math.abs(Math.sin(k * 31));
    x.fillStyle = `rgba(226,204,160,${al})`;
    x.fillRect(i, 0, 1, 1);
  }
  return srgb(new CanvasTexture(c));
}

// ---- loading
export async function image(url: string): Promise<HTMLImageElement> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const src = URL.createObjectURL(await r.blob());
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } finally {
    URL.revokeObjectURL(src);
  }
  return img;
}
