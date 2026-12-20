import type { Page } from '@playwright/test';

export const PORT = 'http://127.0.0.1:3100/?debug';
export const PROTOTYPE = 'http://127.0.0.1:3101/index.html';

/** The moments the prototype shipped as sample dates. The product has none; tests seed these. */
export const SAMPLE = [
  { label: 'You were born', date: '2002-03-14' },
  { label: 'The day you met', date: '2019-08-03' },
  { label: 'Mum was born', date: '1971-11-20' },
];

/**
 * Save moments in the page's storage before it loads, as a returning visitor would have them. The
 * prototype uses the same key, so the side-by-side runs start from the same dates.
 */
export async function seed(page: Page, moments: { label: string; date: string }[] = SAMPLE): Promise<void> {
  await page.addInitScript((m) => {
    localStorage.setItem('lightrek-moments', JSON.stringify(m));
  }, moments);
}

/** The brief's frozen clock, as an instant. */
export const NOW = new Date('2026-12-16T12:00:00Z');

export const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '820', width: 820, height: 1180 },
  { name: '1440', width: 1440, height: 900 },
] as const;

/** The views to compare: [name, what to run in the page]. */
export const VIEWS: [string, string][] = [
  ['earth', `__map.at('earth')`],
  ['planets', `__map.at('solar')`],
  ['stars', `__map.at('stars')`],
  ['stars-3000ly', `__map.at('stars', {D: 3000})`],
  ['galaxy', `__map.at('galaxy')`],
  ['vega-look-back', `__map.at('stars'); __map.choose('Vega'); __map.stand()`],
  ['trip-3s', `__map.ride(3)`],
  ['trip-12.5s', `__map.ride(12.5)`],
  ['trip-22s', `__map.ride(22)`],
];

/** Record console errors and warnings, and uncaught exceptions. */
export function listen(page: Page): string[] {
  const log: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') log.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => log.push(`uncaught: ${e.message}`));
  return log;
}

/**
 * Open a map with its render loop held, so every screenshot is one deterministic frame:
 * the clock is frozen, all fonts are loaded first, and the galaxy is in.
 */
export async function openHeld(page: Page, url: string, moments: { label: string; date: string }[] | null = SAMPLE): Promise<void> {
  await page.clock.setFixedTime(NOW);
  if (moments) await seed(page, moments);
  await page.addInitScript(() => ((window as unknown as { __hold: boolean }).__hold = true));
  await page.goto(url);
  await page.waitForFunction(() => {
    const m = (window as unknown as { __map?: { info(): { n: number } } }).__map;
    try {
      return !!m && m.info().n > 0;
    } catch {
      return false;
    }
  }, null, { timeout: 60_000 });
  await page.evaluate(async () => {
    await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
    await document.fonts.ready;
  });
  await frames(page, 1);
  await page.waitForFunction(() => (window as unknown as { __gal?: number }).__gal === 1, null, { timeout: 60_000 });
  // The port also loads planet maps and (on desktops) 4K Earth after the galaxy; the prototype has none.
  if (!url.startsWith(PROTOTYPE)) await page.waitForFunction(() => (window as unknown as { __tex?: number }).__tex === 1, null, { timeout: 60_000 });
  await frames(page, 1);
}

export async function frames(page: Page, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    await page.evaluate(() => (window as unknown as { __map: { frame(t: number): void } }).__map.frame(performance.now()));
  }
}

/** Run a view's script, settle the framing, draw and take a screenshot. */
export async function capture(page: Page, run: string): Promise<Buffer> {
  const tick = () => page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
  // The prototype measures its header before its web fonts arrive and only eases towards the new size
  // while frames run, so settle first: the view's scale is then computed from the final layout in both.
  await page.evaluate('__map.settle()');
  await page.evaluate(run);
  // Let React commit any panel change and the layout observers report the free space, then settle.
  await tick();
  await page.evaluate('__map.settle()');
  // The first frame writes the headline, which can rewrap and resize the header. Settle again rather
  // than let the camera ease by however much real time passes between frames.
  await frames(page, 1);
  await tick();
  await page.evaluate('__map.settle()');
  await frames(page, 1);
  return page.screenshot({ type: 'png' });
}
