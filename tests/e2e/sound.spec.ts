// Renders the trip's sound to a file, with the real timings of the sample birthday, and checks its level:
// quiet, never clipping, silent at the end. Writes tests/e2e/ui-out/trip-sound.wav to listen to.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { expect, test } from '@playwright/test';
import { dateTime } from '@/astro/dates';
import { film } from '@/astro/film';
import { catalogue } from '@/astro/fixtures';
import { passes } from '@/astro/passes';
import { NOW, listen } from './harness';

// The two rates devices play at. The echo is made sample by sample, so it's a different one at each.
for (const RATE of [44100, 48000]) test(`the trip’s sound is quiet, clean and fades to nothing at ${RATE} Hz`, async ({ page }) => {
  const log = listen(page);
  const birth = dateTime('2002-03-14');
  const f = film((NOW.getTime() - birth) / 1000, passes(birth, catalogue().named));
  const count = { world: 0, edge: 0, star: 0 };
  const notes = f.passes.map((p) => {
    const kind = p.mark.h ? 'edge' : p.mark.r > 1 ? 'star' : 'world';
    return { at: p.at, kind, n: count[kind]++ } as const;
  });
  const score = stripTypeScriptTypes(readFileSync(new URL('../../src/sound/score.ts', import.meta.url), 'utf8'));
  await page.goto('http://127.0.0.1:3100/');
  const pcm = await page.evaluate(
    async ({ score, notes, out, end, rate }) => {
      const { Score } = (await import(/* @vite-ignore */ URL.createObjectURL(new Blob([score], { type: 'text/javascript' })))) as typeof import('@/sound/score');
      const ctx = new OfflineAudioContext(2, Math.ceil((end + 8) * rate), rate);
      const s = new Score(ctx);
      s.start(0.01);
      for (const n of notes) s.pass(n.kind, n.n, n.at);
      s.open(out);
      // The fade is set from the level at that instant, so it has to be asked for then.
      void ctx.suspend(end).then(() => {
        s.end(ctx.currentTime, 6);
        return ctx.resume();
      });
      const buf = await ctx.startRendering();
      return [0, 1].map((c) => Array.from(buf.getChannelData(c), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)));
    },
    { score, notes, out: f.pullBack, end: f.end, rate: RATE },
  );

  const [l, r] = pcm as [number[], number[]];
  const level = (from: number, to: number) => {
    let sum = 0, peak = 0;
    const a = Math.floor(from * RATE), b = Math.floor(to * RATE);
    for (let i = a; i < b; i++) {
      sum += (l[i]! ** 2 + r[i]! ** 2) / 2;
      peak = Math.max(peak, Math.abs(l[i]!), Math.abs(r[i]!));
    }
    return { rms: 20 * Math.log10(Math.sqrt(sum / (b - a)) / 32767 || 1e-9), peak: 20 * Math.log10(peak / 32767 || 1e-9) };
  };
  const rows = [['hold', 0, 4.5], ['planets', 8, 16], ['stars', 19, 26], ['pull-back', 28, 33], ['galaxy', 33, 37], ['after the fade', f.end + 6.5, f.end + 7.9]] as const;
  // How far each note stands above what's sounding just before it, above 250 Hz: the bed sits below that.
  const high = new Float64Array(l.length);
  const k = Math.exp((-2 * Math.PI * 250) / RATE);
  for (let c = 0; c < 2; c++) {
    const x = c ? r : l;
    let y1 = 0, y2 = 0, x1 = 0, p1 = 0;
    for (let i = 0; i < x.length; i++) {
      y1 = k * (y1 + x[i]! - x1); // two one-pole high-passes in a row
      x1 = x[i]!;
      y2 = k * (y2 + y1 - p1);
      p1 = y1;
      high[i]! += y2 * y2;
    }
  }
  const above = (from: number, to: number) => {
    let sum = 0;
    for (let i = Math.floor(from * RATE); i < to * RATE; i++) sum += high[i]!;
    return 10 * Math.log10(sum / ((to - from) * RATE));
  };
  const lift = f.passes.map((p) => [p.mark.n, p.mark.h ? 99 : above(p.at + 0.03, p.at + 0.3) - above(p.at - 0.25, p.at)] as const);
  console.log('notes ' + lift.map(([n, d]) => `${n} ${d.toFixed(1)}`).join(', ') + ' dB');
  for (const [n, d] of lift) expect(d, `${n} can be heard`).toBeGreaterThan(3);
  for (const [n, a, b] of rows) {
    const x = level(a, b);
    console.log(`${n.padEnd(16)} rms ${x.rms.toFixed(1)} dBFS, peak ${x.peak.toFixed(1)} dBFS`);
  }
  const all = level(0, f.end);
  expect(all.peak).toBeLessThan(-8);
  expect(all.rms).toBeGreaterThan(-40);
  expect(all.rms).toBeLessThan(-22);
  expect(level(0, 4.5).rms, 'the bed alone is low').toBeLessThan(-27);
  expect(level(f.end + 6.5, f.end + 7.9).rms).toBeLessThan(-60);

  if (RATE !== 44100) return expect(log).toEqual([]); // one file to listen to is enough
  const data = Buffer.alloc(44 + l.length * 4);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + l.length * 4, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(l.length * 4, 40);
  for (let i = 0; i < l.length; i++) {
    data.writeInt16LE(l[i]!, 44 + i * 4);
    data.writeInt16LE(r[i]!, 46 + i * 4);
  }
  const out = new URL('./ui-out/', import.meta.url);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL('trip-sound.wav', out), data);
  expect(log).toEqual([]);
});
