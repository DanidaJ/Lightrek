// What the map costs to leave open: with the render loop running, it draws only while something moves.
// The Milky Way is a still picture, the idle turn runs at 30 frames a second and stops when nobody is
// there, and a hidden page draws nothing. Any input brings it back at once.
import { expect, test, type Page } from '@playwright/test';
import { listen, seed } from './harness';

const BASE = process.env.BASE ?? 'http://127.0.0.1:3100/';

test.use({ timezoneId: 'UTC', locale: 'en-GB', viewport: { width: 1280, height: 800 } });

type Hook = {
  at(l: string): void;
  engine: { frame(now: number): void; level(l: string): void; spin: number; pace: { idle: number; drift: number } };
};
type Win = Window & { __map: Hook; __drawn: number };

/** Frames drawn per second, over the next `ms`. */
const rate = (page: Page, ms = 1000) => page.evaluate(async (ms) => {
  const w = window as unknown as Win, t = performance.now();
  w.__drawn = 0;
  await new Promise((r) => setTimeout(r, ms));
  return (w.__drawn * 1000) / (performance.now() - t);
}, ms);
/** Wait until the map has drawn nothing for half a second. */
const rests = (page: Page) => expect.poll(() => rate(page, 500), { timeout: 20_000, intervals: [100] }).toBe(0);
const caption = (page: Page) => page.evaluate(() => document.querySelector('.words[data-on]')!.textContent);

test('the map draws only while something moves', async ({ page }) => {
  const log = listen(page);
  await seed(page);
  await page.goto(`${BASE}?debug`);
  await page.waitForFunction(() => (window as { __tex?: number }).__tex === 1, undefined, { timeout: 60_000 });
  await page.evaluate(() => {
    const w = window as unknown as Win, e = w.__map.engine, frame = e.frame.bind(e);
    w.__drawn = 0;
    e.frame = (now) => {
      w.__drawn++;
      frame(now);
    };
    w.__map.at('galaxy');
  });

  // Arrived at the Milky Way: nothing moves, so nothing is drawn, even with the pointer passing over.
  await rests(page);
  await page.mouse.move(500, 300);
  await page.mouse.move(700, 380, { steps: 5 });
  expect(await rate(page, 500), 'a pointer passing over').toBe(0);

  // A wheel zoom draws at the full rate, then comes to rest again.
  await page.mouse.wheel(0, -120);
  expect(await rate(page, 400), 'zooming').toBeGreaterThan(45);
  await rests(page);

  // A change of window size is drawn at once.
  await page.setViewportSize({ width: 1100, height: 760 });
  expect(await rate(page, 300), 'resized').toBeGreaterThan(30);
  await rests(page);

  // Among the stars the idle turn runs at 30 a second, and the distance goes on counting.
  await page.evaluate(() => {
    const e = (window as unknown as Win).__map.engine;
    e.spin = 1;
    e.level('stars');
  });
  await expect.poll(() => rate(page), { timeout: 20_000 }).toBeLessThan(33);
  expect(await rate(page), 'the idle turn').toBeGreaterThan(24);

  // With nobody there for a minute it stops; the caption still counts.
  await page.evaluate(() => ((window as unknown as Win).__map.engine.pace.idle = 60));
  await rests(page);
  const said = await caption(page);
  await expect.poll(() => caption(page), { message: 'the caption counts on' }).not.toBe(said);
  expect(await rate(page, 500)).toBe(0);

  // Someone comes back: it turns again.
  await page.mouse.move(520, 320);
  await expect.poll(() => rate(page), { timeout: 10_000 }).toBeGreaterThan(24);

  // A hidden page draws nothing; shown again, it carries on.
  const hide = (hidden: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  expect(await rate(page, 500), 'hidden').toBe(0);
  await hide(false);
  expect(await rate(page, 500), 'shown again').toBeGreaterThan(24);
  expect(log, 'no console errors or warnings').toEqual([]);
});
