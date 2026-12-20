// Take the still picture of Earth shown where the map can't be drawn, from the map itself:
//   npm run build && node scripts/still.ts
// Writes public/stills/earth.webp. Build again afterwards to ship it.
import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const SIDE = 1500;
/** The picture is this many times as wide as the Earth in it. src/ui/Still.tsx lays it out by the same number. */
const ROOM = 1.5;
const PORT = 3107;
const root = new URL('..', import.meta.url).pathname;

const server = spawn('node', [root + 'scripts/serve.ts', root + 'out', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch({ channel: 'chrome', args: process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: SIDE / 2, height: SIDE / 2 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => {
    (window as unknown as { __hold: boolean }).__hold = true;
    localStorage.setItem('lightrek-moments', '[{"label":"You were born","date":"2002-03-14"}]');
  });
  await page.goto(`http://127.0.0.1:${PORT}/?debug&quality=high`);
  await page.waitForFunction(() => document.querySelector('#sky[data-ready]'));
  await page.evaluate('__map.frame(performance.now())');
  await page.waitForFunction(() => (window as unknown as { __tex?: number }).__tex === 1);
  await page.addStyleTag({ content: 'body > *:not(#sky) { display: none !important } #sky { opacity: 1 !important; transition: none !important }' });
  // Radius on screen = (a / √(1 − a²)) × height / 0.8284, where a = Earth's radius / distance.
  const k = 0.8284 / (2 * ROOM), a = k / Math.sqrt(1 + k * k);
  // Early afternoon in Greenwich at midsummer: Africa, Europe and India, with night coming up from the east, and
  // the Sun's glint falling on the Sahara, where it doesn't show.
  await page.evaluate(`__map.at('earth', { t: Date.UTC(2026, 5, 21, 13, 5), D: __map.RE / ${a} })`);
  // With the interface gone the map centres itself on the whole screen.
  await page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
  await page.evaluate('__map.settle(); __map.frame(performance.now()); __map.frame(performance.now())');
  const png = await page.screenshot({ type: 'png' });
  mkdirSync(root + 'public/stills', { recursive: true });
  await sharp(png).webp({ quality: 82, effort: 6 }).toFile(root + 'public/stills/earth.webp');
  console.log(`public/stills/earth.webp  ${SIDE}×${SIDE}  ${Math.round(statSync(root + 'public/stills/earth.webp').size / 1024)} KB`);
} finally {
  await browser.close();
  server.kill();
}
