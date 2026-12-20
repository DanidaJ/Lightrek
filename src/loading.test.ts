import { describe, expect, it, vi } from 'vitest';
import { Progress, download } from './loading';

describe('loading progress', () => {
  it('adds the parts up to exactly one, and never goes back', () => {
    const seen: number[] = [];
    const p = new Progress((s) => seen.push(s));
    p.at('stars', 0.5);
    p.at('stars', 0.25); // out of date: ignored
    p.at('earth', 0.9);
    p.at('engine');
    p.at('earth', 1.4); // more than was promised
    p.at('decoder');
    p.at('stars');
    p.at('picture');
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen).toHaveLength(7);
    expect(seen.at(-1)).toBeCloseTo(1, 10);
  });

  it('counts a download as it arrives and returns it whole', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array([1, 2, 3]));
        c.enqueue(new Uint8Array([4]));
        c.close();
      },
    });
    vi.stubGlobal('fetch', async () => new Response(body, { headers: { 'content-length': '4' } }));
    const at: number[] = [];
    const got = await download('/x', 99, (s) => at.push(s));
    expect([...new Uint8Array(got)]).toEqual([1, 2, 3, 4]);
    expect(at).toEqual([0.75, 1, 1]);
    vi.unstubAllGlobals();
  });

  it('goes by the known size when the length is of compressed bytes', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(50), { headers: { 'content-length': '20', 'content-encoding': 'br' } }));
    const at: number[] = [];
    await download('/x', 100, (s) => at.push(s));
    expect(at).toEqual([0.5, 1]);
    vi.unstubAllGlobals();
  });

  it('fails loudly when the file is missing', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    await expect(download('/x', 1, () => {})).rejects.toThrow('/x: 404');
    vi.unstubAllGlobals();
  });
});
