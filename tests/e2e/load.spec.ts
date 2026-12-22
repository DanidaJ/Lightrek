// Getting there: Earth on screen within 2.5 seconds on 4G and 1.5 MB, with the first words long before it and
// the real progress shown meanwhile. And getting back, when the browser takes the graphics away.
import { expect, test, type Page } from '@playwright/test';
import { NOW, capture, listen, openHeld, seed } from './harness';

const BASE = process.env.BASE ?? 'http://127.0.0.1:3100/';

test.use({ timezoneId: 'UTC', locale: 'en-GB' });

/** 4G as WebPageTest has it. */
const G4 = { offline: false, latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 9e6 / 8 };

test('Earth is there within 2.5 seconds on 4G and 1.5 MB', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', G4);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const got: [number, number][] = [];
  let t0 = 0;
  cdp.on('Network.requestWillBeSent', (e) => (t0 ||= e.timestamp));
  cdp.on('Network.dataReceived', (e) => got.push([e.timestamp, e.encodedDataLength || 0]));
  await page.addInitScript(() => {
    const T = ((window as unknown as { __T: Record<string, number | number[]> }).__T = { ask: 0, seen: 0, shares: [] as number[] });
    const look = () => {
      const h = document.getElementById('home-title'), sky = document.getElementById('sky'), ring = document.querySelector('[role=progressbar]');
      if (!T.ask && h && getComputedStyle(h.closest('main')!).opacity === '1') T.ask = performance.now();
      if (ring) (T.shares as number[]).push(Number(ring.getAttribute('aria-valuenow')));
      // Half way through fading in, Earth is plainly there.
      if (sky?.hasAttribute('data-ready') && Number(getComputedStyle(sky).opacity) >= 0.5) T.seen = performance.now();
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto(BASE, { waitUntil: 'commit' });
  await page.waitForFunction(() => (window as unknown as { __T: { seen: number } }).__T.seen, null, { timeout: 30_000 });
  const T = await page.evaluate(() => (window as unknown as { __T: { ask: number; seen: number; shares: number[] } }).__T);
  const bytes = got.filter(([t]) => t <= t0 + T.seen / 1000).reduce((s, [, n]) => s + n, 0);
  console.log(`words ${(T.ask / 1000).toFixed(2)} s, Earth ${(T.seen / 1000).toFixed(2)} s, ${(bytes / 1e6).toFixed(2)} MB`);
  expect(T.seen).toBeLessThan(2500);
  expect(bytes).toBeGreaterThan(5e5);
  expect(bytes).toBeLessThan(1.5e6);
  expect(T.ask).toBeLessThan(1000);
  // Progress only goes forward, through the middle and not in one jump.
  T.shares.forEach((s, i) => i && expect(s).toBeGreaterThanOrEqual(T.shares[i - 1]!));
  expect(new Set(T.shares).size).toBeGreaterThan(4);
  await context.close();
});

test('a day entered while the map loads is kept, and shows how far it has got', async ({ page }) => {
  let go = () => {};
  const held = new Promise<void>((r) => (go = r));
  await page.route('**/earth-a-2k.ktx2', async (route) => {
    await held;
    await route.continue();
  });
  // Hold the page's code back as well: the words are there to read, but Begin waits for it.
  let run = () => {};
  const code = new Promise<void>((r) => (run = r));
  await page.route('**/_next/static/chunks/*.js', async (route) => {
    await code;
    await route.continue();
  });
  const log = listen(page);
  await page.clock.setFixedTime(NOW);
  await page.goto(BASE, { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { name: 'Lightrek', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Begin' })).toBeDisabled();
  run();
  await expect(page.getByRole('button', { name: 'Begin' })).toBeEnabled();
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.getByLabel('Day', { exact: true }).fill('14');
  await page.getByLabel('Month', { exact: true }).fill('03');
  await page.getByLabel('Year', { exact: true }).pressSequentially('2002');
  await expect(page.getByText('14 March 2002')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Loading the stars\s*(4|5|6)\d%/ })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Loading the map' })).toHaveAttribute('aria-valuenow', /^(4|5|6)\d$/);
  go();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  expect(log, 'no console errors or warnings').toEqual([]);
});

test('when frames run slow it draws fewer pixels, then fewer stars', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await openHeld(page, `${BASE}?debug&quality=high`);
  type Engine = { cheaper(): void; gl: { getPixelRatio(): number }; galaxy: { scattered: { points: { geometry: { drawRange: { count: number }; attributes: { position: { count: number } } } } }[] }; w: { tier: { name: string } } };
  const steps = await page.evaluate(() => {
    const e = (window as unknown as { __map: { engine: Engine } }).__map.engine;
    const now = () => ({
      ratio: e.gl.getPixelRatio(), tier: e.w.tier.name,
      stars: e.galaxy.scattered.reduce((s, { points: { geometry: g } }) => s + Math.min(g.drawRange.count, g.attributes.position.count), 0),
    });
    const out = [now()];
    for (let i = 0; i < 8; i++) {
      e.cheaper();
      out.push(now());
    }
    return out;
  });
  steps.forEach((s, i) => {
    if (!i) return;
    expect(s.ratio).toBeLessThanOrEqual(steps[i - 1]!.ratio);
    expect(s.stars).toBeLessThanOrEqual(steps[i - 1]!.stars);
  });
  expect(steps[1]!.ratio, 'pixels go first').toBeLessThan(2);
  expect(steps[1]!.stars).toBe(steps[0]!.stars);
  expect(steps.at(-1)!.tier).toBe('low');
  expect(steps.at(-1)!.stars / steps[0]!.stars).toBeCloseTo(0.46, 1);
  await context.close();
});

type Lose = { loseContext(): void; restoreContext(): void };
type Win = { __lose: Lose };
const grab = (page: Page) => page.evaluate(() => {
  const gl = (document.getElementById('sky') as HTMLCanvasElement).getContext('webgl2')!;
  (window as unknown as Win).__lose = gl.getExtension('WEBGL_lose_context')!;
});

test('the map comes back as it was when the graphics do', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  const log = listen(page);
  await openHeld(page, `${BASE}?debug`);
  await grab(page);
  for (const level of ['earth', 'solar', 'stars', 'galaxy', 'universe']) {
    const view = `__map.engine.w.clock = 5; __map.at('${level}')`; // the Sun's shimmer at the same point each time
    // The framing follows the caption, which this changes, and the bar's highlight takes a moment to move.
    await capture(page, view);
    await page.waitForFunction(() => document.getAnimations().length === 0);
    const before = await capture(page, view);
    await page.evaluate(async () => {
      const cv = document.getElementById('sky')!, { __lose } = window as unknown as Win;
      const gone = new Promise((r) => cv.addEventListener('webglcontextlost', r, { once: true }));
      __lose.loseContext();
      await gone;
      const back = new Promise((r) => cv.addEventListener('webglcontextrestored', r, { once: true }));
      await new Promise((r) => setTimeout(r, 50));
      __lose.restoreContext();
      await back;
      cv.removeAttribute('data-lost'); // the loop is held, so nothing else will draw and show it again
    });
    await page.waitForTimeout(400);
    const after = await capture(page, view);
    expect(await differ(before, after), view).toBeLessThan(0.002);
  }
  expect(log.filter((l) => !/Context Lost|context lost/i.test(l)), 'no console errors or warnings').toEqual([]);
});

test('losing the graphics mid-trip pauses it, and if they stay away there is a way on', async ({ page }) => {
  await seed(page);
  await page.goto(`${BASE}?debug`);
  await expect(page.locator('#sky[data-ready]')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.getByRole('button', { name: 'Follow the light' }).click();
  await expect(page.getByRole('heading', { name: 'Past the Sun' })).toBeVisible({ timeout: 20_000 });
  await grab(page);
  const since = () => page.evaluate(() => {
    const { engine } = (window as unknown as { __map: { engine: { w: { t: number; times: number[] } } } }).__map;
    return engine.w.t - engine.w.times[0]!;
  });
  await page.evaluate(() => (window as unknown as Win).__lose.loseContext());
  await expect(page.locator('#sky')).toHaveCSS('opacity', '0');
  const held = await since();
  await page.waitForTimeout(2000);
  expect(await since(), 'the trip waits').toBe(held);
  await page.evaluate(() => (window as unknown as Win).__lose.restoreContext());
  await expect(page.locator('#sky')).toHaveCSS('opacity', '1');
  await expect.poll(since).toBeGreaterThan(held);
  expect(await since(), 'and carries on from there').toBeLessThan(held * 4);
  await expect(page.getByRole('heading', { name: 'Past Mars' })).toBeVisible({ timeout: 10_000 });

  // Gone for good: say so, and offer to start again. If they do come back, that goes away.
  await page.evaluate(() => (window as unknown as Win).__lose.loseContext());
  await expect(page.getByRole('button', { name: 'Start it again' })).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => (window as unknown as Win).__lose.restoreContext());
  await expect(page.getByRole('button', { name: 'Start it again' })).toBeHidden();
  await expect(page.locator('#sky')).toHaveCSS('opacity', '1');
});

/** Share of pixels that differ plainly. */
async function differ(a: Buffer, b: Buffer): Promise<number> {
  const [{ PNG }, { default: pixelmatch }] = await Promise.all([import('pngjs'), import('pixelmatch')]);
  const x = PNG.sync.read(a), y = PNG.sync.read(b);
  return pixelmatch(x.data, y.data, undefined, x.width, x.height, { threshold: 0.1 }) / (x.width * x.height);
}
