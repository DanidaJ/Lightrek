// Everything Earth needs before it can be drawn, fetched as soon as the page runs and counted as it comes
// in, so the progress shown is the real thing. The page's head asks for the same files even earlier.

export const FIRST = {
  stars: '/data/stars.bin',
  /** Earth's day colour and water, at 2K. */
  earth: '/textures/earth-a-2k.ktx2',
  /** Unpacks the textures for this device's graphics. */
  decoder: '/basis/',
} as const;
export const DECODER_FILES = ['basis_transcoder.js', 'basis_transcoder.wasm'] as const;

/** What each part weighs on the wire, in kilobytes: its share of the whole. */
const KB = { engine: 205, decoder: 240, stars: 133, earth: 325, picture: 45 };
export type Part = keyof typeof KB;
const ALL = Object.values(KB).reduce((a, b) => a + b, 0);

/** Adds up how much has arrived, 0 to 1. It never goes back. */
export class Progress {
  private readonly had: Record<Part, number> = { engine: 0, decoder: 0, stars: 0, earth: 0, picture: 0 };
  constructor(private readonly tell: (share: number) => void) {}

  readonly at = (part: Part, share = 1): void => {
    const s = Math.min(1, share);
    if (!(s > this.had[part])) return;
    this.had[part] = s;
    let sum = 0;
    for (const p in KB) sum += KB[p as Part] * this.had[p as Part];
    this.tell(sum / ALL);
  };
}

/** Download a file, reporting the share of it that has arrived. `size` is for when the server doesn't say. */
export async function download(url: string, size: number, at: (share: number) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  if (!r.body) return r.arrayBuffer();
  // Sent compressed, the length is of fewer bytes than arrive here.
  const total = (!r.headers.get('content-encoding') && Number(r.headers.get('content-length'))) || size;
  const parts: Uint8Array[] = [], reader = r.body.getReader();
  let got = 0;
  for (let x = await reader.read(); !x.done; x = await reader.read()) {
    parts.push(x.value);
    got += x.value.length;
    at(got / total);
  }
  const out = new Uint8Array(got);
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  at(1);
  return out.buffer;
}

export type First = { stars: Promise<ArrayBuffer>; earth: Promise<ArrayBuffer> };

export function fetchFirst(p: Progress, signal?: AbortSignal): First {
  const first = {
    stars: download(FIRST.stars, KB.stars * 1024, (s) => p.at('stars', s), signal),
    earth: download(FIRST.earth, KB.earth * 1024, (s) => p.at('earth', s), signal),
  };
  // Whoever waits for these reports a failure; if nobody gets that far (no WebGL), it doesn't matter.
  for (const f of Object.values(first)) f.catch(() => {});
  return first;
}
