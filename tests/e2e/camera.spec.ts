// The camera's feel, with the render loop running: a flick keeps turning and slows to a stop, a drag
// that stopped before release stays put, and a wheel notch eases the zoom in over several frames.
import { expect, test, type Page } from '@playwright/test';
import { listen, seed } from './harness';

const BASE = process.env.BASE ?? 'http://127.0.0.1:3100/';
type Info = { D: number; th: number; ph: number };
const info = (page: Page) => page.evaluate(() => (window as unknown as { __map: { info(): Info } }).__map.info());

test('the camera has weight', async ({ page }) => {
  const log = listen(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  await page.goto(`${BASE}?debug`);
  await page.waitForFunction(() => (window as { __gal?: number }).__gal === 1, undefined, { timeout: 60_000 });
  await page.evaluate(() => (window as unknown as { __map: { at(l: string): void } }).__map.at('stars'));
  await page.waitForTimeout(300);

  // A flick: the view keeps turning after release, then comes to rest.
  const x = 900, y = 450;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x - i * 30, y, { steps: 1 });
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  const a = await info(page);
  await page.waitForTimeout(250);
  const b = await info(page);
  expect(b.th - a.th, 'turning on after release').toBeGreaterThan(0.05);
  await page.waitForTimeout(2500);
  const c = await info(page);
  await page.waitForTimeout(300);
  const d = await info(page);
  expect(Math.abs(d.th - c.th), 'at rest').toBeLessThan(0.002);

  // A drag that stopped before release doesn't glide.
  await page.mouse.down();
  await page.mouse.move(x - 120, y, { steps: 6 });
  await page.waitForTimeout(600);
  await page.mouse.up();
  const e = await info(page);
  await page.waitForTimeout(400);
  const f = await info(page);
  expect(Math.abs(f.th - e.th), 'no glide after a held drag').toBeLessThan(0.003);

  // One wheel notch: eased in over a few frames, landing at the same place a jump would have.
  const g = await info(page);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(34);
  const h = await info(page);
  await page.waitForTimeout(1200);
  const i = await info(page);
  const goal = g.D * Math.exp(100 * 0.0042);
  expect(h.D, 'part of the way after two frames').toBeGreaterThan(g.D);
  expect(h.D, 'not all the way at once').toBeLessThan(goal * 0.97);
  expect(i.D / goal).toBeCloseTo(1, 2);
  expect(log, 'no console errors or warnings').toEqual([]);
});
