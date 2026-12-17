// Before and after: renders the prototype and the product under the same frozen clock and writes
// side-by-side images (prototype | product | difference) plus a summary to tests/e2e/parity-out.
// Phase 1 held the difference near zero; from Phase 2 on it shows what changed. Fails on console noise.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { PORT, PROTOTYPE, SIZES, VIEWS, capture, listen, openHeld } from './harness';

const OUT = new URL('./parity-out/', import.meta.url);

// The prototype reads a date as local midnight. In UTC−12 that is 12:00 UTC, which is what the port uses.
test.use({ timezoneId: 'Etc/GMT+12' });

function sideBySide(a: PNG, b: PNG): { png: PNG; diff: number } {
  const { width: w, height: h } = a;
  const d = new PNG({ width: w, height: h });
  const n = pixelmatch(a.data, b.data, d.data, w, h, { threshold: 0.1, diffColor: [255, 80, 80], alpha: 0.35 });
  const out = new PNG({ width: w * 3, height: h });
  PNG.bitblt(a, out, 0, 0, w, h, 0, 0);
  PNG.bitblt(b, out, 0, 0, w, h, w, 0);
  PNG.bitblt(d, out, 0, 0, w, h, w * 2, 0);
  return { png: out, diff: n / (w * h) };
}

/** One page to review every run so far: per width, prototype | port | difference for each view. */
function reviewPage(): string {
  const sections = SIZES.filter((z) => existsSync(new URL(`summary-${z.name}.md`, OUT))).map((z) => {
    const rows = readFileSync(new URL(`summary-${z.name}.md`, OUT), 'utf8').split('\n').filter((l) => /^\| [a-z]/.test(l) && !l.startsWith('| View'));
    const pct = Object.fromEntries(rows.map((l) => l.split('|').map((c) => c.trim()).slice(1, 3) as [string, string]));
    return `<h2>${z.width} × ${z.height}</h2>` + VIEWS.map(([v]) =>
      `<figure><figcaption>${v}: ${pct[v] ?? ''} of pixels differ</figcaption><a href="${z.name}/${v}.png"><img src="${z.name}/${v}.png" loading="lazy" alt="${v} at ${z.name} px: prototype, port, difference"></a></figure>`).join('');
  });
  return `<!doctype html><meta charset="utf-8"><title>Old Light: before and after</title>
<style>body{background:#050f13;color:#f4efe4;font:15px/1.4 system-ui;margin:24px}img{width:100%;height:auto;display:block}
figure{margin:0 0 28px}figcaption{color:#a9bfc0;margin-bottom:6px}h2{font-weight:500;margin:40px 0 12px}</style>
<h1>Before and after</h1><p>Each image: the prototype (three.js r147), the product now, and the pixels that differ (red).</p>${sections.join('')}`;
}

for (const size of SIZES) {
  test(`prototype and product side by side at ${size.name} px`, async ({ browser }) => {
    const ctx = { viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 };
    const shots: Record<'prototype' | 'port', Buffer[]> = { prototype: [], port: [] };
    const logs: Record<string, string[]> = {};
    for (const [which, url] of [['prototype', PROTOTYPE], ['port', PORT]] as const) {
      const context = await browser.newContext(ctx);
      const page = await context.newPage();
      logs[which] = listen(page);
      await openHeld(page, url);
      for (const [, run] of VIEWS) shots[which].push(await capture(page, run));
      await context.close();
    }
    mkdirSync(new URL(`${size.name}/`, OUT), { recursive: true });
    mkdirSync(new URL('port/', OUT), { recursive: true });
    const rows: string[] = [];
    VIEWS.forEach(([name], i) => {
      const a = PNG.sync.read(shots.prototype[i]!), b = PNG.sync.read(shots.port[i]!);
      const { png, diff } = sideBySide(a, b);
      writeFileSync(new URL(`${size.name}/${name}.png`, OUT), PNG.sync.write(png));
      writeFileSync(new URL(`port/${size.name}-${name}.png`, OUT), shots.port[i]!);
      rows.push(`| ${name} | ${(diff * 100).toFixed(2)}% |`);
    });
    const summary = [`## ${size.width} × ${size.height}`, '', '| View | Pixels that differ |', '|---|---|', ...rows, '',
      `Prototype console: ${logs.prototype!.length ? logs.prototype!.join('; ') : 'clean'}`, `Port console: ${logs.port!.length ? logs.port!.join('; ') : 'clean'}`, ''].join('\n');
    writeFileSync(new URL(`summary-${size.name}.md`, OUT), summary);
    writeFileSync(new URL('index.html', OUT), reviewPage());
    console.log('\n' + summary);
    expect(logs.port, 'the port logs no errors or warnings').toEqual([]);
  });
}
