// The map without a mouse, without motion, without sight of it, and without WebGL: the keyboard, the trip
// as steps, what a screen reader is told, where focus goes, and the story in words. The render loop runs.
import { expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { NOW, SIZES, listen } from './harness';

const BASE = process.env.BASE ?? 'http://127.0.0.1:3100/';
const WIDE = { width: 1280, height: 800 };

test.use({ timezoneId: 'UTC', locale: 'en-GB' });
test.setTimeout(120_000);

type Hook = { info(): { D: number; th: number; ph: number }; at(l: string): void; engine: { spin: number; w: { t: number } } };
type Win = Window & { __map: Hook; __tex?: number; __drawn: number };
const info = (page: Page) => page.evaluate(() => (window as unknown as Win).__map.info());
const focused = (page: Page) => page.evaluate(() => {
  const e = document.activeElement!;
  return e.getAttribute('aria-label') || e.textContent || e.tagName;
});
const said = (page: Page) => page.locator('p[role="status"]');
const up = (page: Page, name: string | RegExp) => expect(page.getByRole('heading', { name })).toBeVisible({ timeout: 20_000 });
const bar = (page: Page) => page.getByRole('navigation', { name: 'Map controls' });

async function open(browser: Browser, o: BrowserContextOptions = {}, before?: () => void) {
  const context = await browser.newContext({ viewport: WIDE, deviceScaleFactor: 1, ...o });
  const page = await context.newPage();
  const log = listen(page);
  await page.clock.setFixedTime(NOW);
  if (before) await page.addInitScript(before);
  await page.goto(`${BASE}?debug`);
  return { context, page, log };
}
const loaded = (page: Page) => page.waitForFunction(() => (window as unknown as Win).__tex === 1, null, { timeout: 60_000 });
async function enter(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.getByLabel('Day', { exact: true }).click();
  await page.keyboard.type('14032002');
  await page.keyboard.press('Enter');
}

test('the keyboard does everything the pointer does', async ({ browser }) => {
  const { context, page, log } = await open(browser);
  await loaded(page);
  // Space on the home screen goes to the question, and with a mouse about, the first date field has focus.
  await page.keyboard.press('Space');
  await expect(page.getByLabel('Day', { exact: true })).toBeFocused();
  // Escape goes back home, and focus to the way in.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Begin' })).toBeFocused();
  await page.keyboard.press('Enter');
  // Digits and minus belong to the date while it's being typed.
  await expect(page.getByLabel('Day', { exact: true })).toBeFocused();
  await page.keyboard.type('14032002');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  expect(await focused(page), 'focus goes to the trip, not back to the top').toContain('The trip');

  // Space skips the trip, and focus follows to the controls that replace it.
  await page.keyboard.press('Space');
  await expect(bar(page)).toBeVisible();
  await expect.poll(() => focused(page)).toBe('Map controls');

  // 1 to 5. Light still in the Milky Way: the universe is shown out past the Coma Cluster.
  for (const [key, level, D] of [['1', 'earth', 2e-9], ['4', 'galaxy', 6e4], ['5', 'universe', 1e9], ['2', 'solar', 1e-2], ['3', 'stars', 60]] as const) {
    await page.keyboard.press(key);
    await expect(page.locator(`[data-level="${level}"]`)).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
    await expect.poll(async () => Math.abs(Math.log10((await info(page)).D / D)), { timeout: 15_000 }).toBeLessThan(1);
  }
  await expect.poll(async () => (await info(page)).D, { timeout: 15_000 }).toBeGreaterThan(50);

  // Arrows turn while held, each its own way, and glide to a stop.
  await page.evaluate(() => ((window as unknown as Win).__map.engine.spin = 0));
  const turn = async (key: string) => {
    const a = await info(page);
    await page.keyboard.down(key);
    await page.waitForTimeout(400);
    await page.keyboard.up(key);
    const b = await info(page);
    return { th: b.th - a.th, ph: b.ph - a.ph };
  };
  expect((await turn('ArrowRight')).th).toBeGreaterThan(0.2);
  await page.waitForTimeout(1500);
  expect((await turn('ArrowLeft')).th).toBeLessThan(-0.2);
  await page.waitForTimeout(1500);
  expect((await turn('ArrowUp')).ph).toBeLessThan(-0.2);
  await expect.poll(async () => {
    const a = await info(page);
    await page.waitForTimeout(120);
    return Math.abs((await info(page)).ph - a.ph);
  }, { timeout: 8000 }).toBeLessThan(1e-4);
  // A tap too short for a frame still turns it.
  const before = (await info(page)).th;
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await info(page)).th - before).toBeGreaterThan(0.06);

  // + and - zoom, with Shift or without; held, they carry on.
  const d0 = (await info(page)).D;
  await page.keyboard.press('=');
  await expect.poll(async () => (await info(page)).D / d0).toBeLessThan(0.8);
  await page.keyboard.down('-');
  await page.waitForTimeout(900);
  await page.keyboard.up('-');
  await expect.poll(async () => (await info(page)).D / d0).toBeGreaterThan(2);

  // Leaving the window with a key down lets go of it.
  await page.keyboard.down('-');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(700);
  const rest = (await info(page)).D;
  await page.waitForTimeout(300);
  expect((await info(page)).D / rest, 'held, it would have nearly doubled').toBeLessThan(1.05);
  await page.keyboard.up('-');

  // Space on a focused button presses the button; on the map it starts the trip.
  await bar(page).getByRole('button', { name: 'Milky Way' }).focus();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-level="galaxy"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Skip' })).toBeHidden();
  await page.locator('#sky').focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bar(page)).toBeVisible();

  // A number typed into the star search is a search; the arrows move through its list.
  await page.getByRole('button', { name: 'Moments and stars' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /Find a star/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('combobox')).toBeFocused();
  const th = (await info(page)).th;
  await page.keyboard.type('61');
  await expect(page.getByRole('combobox')).toHaveValue('61');
  await page.getByRole('combobox').fill('vega');
  await page.keyboard.press('ArrowDown');
  expect(Math.abs((await info(page)).th - th)).toBeLessThan(0.05);
  await page.keyboard.press('Enter');
  await up(page, /From Vega, Earth tonight looks as it did in November 2001/);
  await expect.poll(() => focused(page)).toContain('From Vega');
  // Escape steps back off it, and focus is on the bar again.
  await page.keyboard.press('Escape');
  await expect(bar(page)).toBeVisible();
  await expect.poll(() => focused(page)).toBe('Map controls');

  // Closing a panel goes back to the button that opened it.
  await page.getByRole('button', { name: 'Moments and stars' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Moments and stars' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Moments and stars' })).toBeFocused();

  // The time slider moves by about a month, and says the date.
  const slider = page.getByRole('slider', { name: 'Move through time' });
  await expect(slider).toHaveAttribute('aria-valuetext', 'Today');
  await slider.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Aug 2026');

  expect(log, 'no console errors or warnings').toEqual([]);
  await context.close();
});

/** Tab through everything on screen; give the names of any control whose focus can't be seen. */
async function unseen(page: Page, least: number): Promise<string[]> {
  const bad: string[] = [], seen = new Set<string>();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(async () => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return null;
      await Promise.all(e.getAnimations().map((a) => a.finished)); // the ring's colour fades in
      // The file picker's own input is hidden; the label around it shows the ring.
      const show = e instanceof HTMLInputElement && e.type === 'file' ? e.closest('label')! : e;
      const cs = getComputedStyle(show), box = show.getBoundingClientRect();
      const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1 && cs.outlineColor === 'rgb(244, 239, 228)';
      const key = (e.getAttribute('aria-label') || e.getAttribute('data-part') || e.getAttribute('placeholder') || e.textContent || e.tagName).slice(0, 40);
      return { key, ok: ring && box.width > 8 && box.height > 8 };
    });
    if (!at) continue; // off the end of the page, and round to the top again
    if (seen.has(at.key)) break;
    seen.add(at.key);
    if (!at.ok) bad.push(at.key);
  }
  expect(seen.size, [...seen].join(' · ')).toBeGreaterThanOrEqual(least);
  return bad;
}

for (const size of SIZES.filter((s) => s.name !== '820')) {
  test(`every control shows its focus at ${size.name} px`, async ({ browser }) => {
    const { context, page, log } = await open(browser, { viewport: { width: size.width, height: size.height } });
    await loaded(page);
    expect(await unseen(page, 1), 'home').toEqual([]);
    await page.getByRole('button', { name: 'Begin' }).click();
    expect(await unseen(page, 8), 'the question').toEqual([]);
    await page.getByLabel('Day', { exact: true }).click();
    await page.keyboard.type('14032002');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    expect(await unseen(page, 2), 'the trip').toEqual([]);
    await page.keyboard.press('Escape');
    await expect(bar(page)).toBeVisible();
    expect(await unseen(page, 6), 'the map').toEqual([]);
    const menu = page.getByRole('button', { name: 'Moments and stars' });
    await menu.click();
    await page.waitForTimeout(500);
    expect(await unseen(page, 6), 'the menu').toEqual([]);
    await page.getByRole('button', { name: 'Add a moment' }).click();
    await page.waitForTimeout(400);
    expect(await unseen(page, 6), 'adding a moment').toEqual([]);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'What’s real here' }).click();
    await page.waitForTimeout(400);
    expect(await unseen(page, 4), 'what’s real').toEqual([]);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: /Find a star/ }).click();
    await page.getByRole('combobox').fill('vega');
    await page.keyboard.press('Enter');
    await up(page, /From Vega/);
    expect(await unseen(page, 3), 'the look-back').toEqual([]);
    expect(log, 'no console errors or warnings').toEqual([]);
    await context.close();
  });
}

test('a screen reader hears the trip, then one caption at a time, and has it all in words', async ({ browser }) => {
  const { context, page, log } = await open(browser);
  await loaded(page);
  await page.evaluate(() => {
    const heard: string[] = ((window as unknown as { __heard: string[] }).__heard = []);
    const el = document.querySelector('p[role="status"]')!;
    new MutationObserver(() => heard.push(el.textContent!)).observe(el, { childList: true, characterData: true, subtree: true });
  });
  const heard = () => page.evaluate(() => (window as unknown as { __heard: string[] }).__heard);
  await enter(page);
  await expect(bar(page)).toBeVisible({ timeout: 60_000 });
  await expect(said(page)).toHaveText(/^Your light has passed 161 stars\./);
  const all = await heard();
  expect(all).toEqual([
    'Your light leaves Earth. March 2002. Nothing in the universe moves faster.',
    'Past the Moon.', 'Past the Sun.', 'Past Mars.', 'Past Jupiter.', 'Past Saturn.', 'Past Uranus.', 'Past Neptune and Voyager 1.',
    'Into the Oort cloud.', 'Past Proxima Centauri.', 'Past Sirius.', 'Past Procyon.', 'Past Altair.',
    'Your light has passed 161 stars. It’s about 234 trillion km from home and still going. Next named star: Vega, around March 2027.',
    'This is the Milky Way. It’s about 100,000 light-years across. So far, your light has filled a bubble 50 light-years wide.',
    'Your light has passed 161 stars. It’s about 234 trillion km from home and still going. Next named star: Vega, around March 2027.',
  ]);
  // The distance goes on counting on screen without being read out again.
  await page.waitForTimeout(1500);
  expect(await heard()).toHaveLength(all.length);

  // The way to the words is the first stop after the map.
  await page.locator('#sky').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Read your light in words' })).toBeFocused();
  await page.keyboard.press('Enter');
  const words = page.getByRole('complementary', { name: 'Your light in words' });
  await expect(words).toContainText('Your light left Earth on 14 March 2002');
  for (const line of ['after 1.4 seconds', 'after 11 hours 40 minutes', 'It has passed 161 stars', 'Your light gets there around March 2027.', 'From Vega, Earth tonight looks as it did in November 2001.'])
    await expect(words).toContainText(line);
  expect(log, 'no console errors or warnings').toEqual([]);
  await context.close();
});

test('with reduced motion the trip is steps, and scales cross-fade', async ({ browser }) => {
  const { context, page, log } = await open(browser, { reducedMotion: 'reduce' });
  await loaded(page);
  // Count frames: on the opening nothing turns, so after the first second nothing is drawn.
  await page.evaluate(() => {
    const w = window as unknown as Win & { __map: { engine: { frame(n: number): void } } }, f = w.__map.engine.frame.bind(w.__map.engine);
    w.__drawn = 0;
    w.__map.engine.frame = (n) => {
      w.__drawn++;
      f(n);
    };
  });
  const drawn = async (ms: number) => {
    const a = await page.evaluate(() => (window as unknown as Win).__drawn);
    await page.waitForTimeout(ms);
    return (await page.evaluate(() => (window as unknown as Win).__drawn)) - a;
  };
  await expect.poll(() => drawn(400), { timeout: 10_000 }).toBe(0);
  const t = await page.evaluate(() => (window as unknown as Win).__map.engine.w.t);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as Win).__map.engine.w.t), 'Earth stands still').toBe(t);

  await enter(page);
  const next = page.getByRole('button', { name: 'Next' });
  await expect(next).toBeFocused();
  await expect(page.getByText('1 of 15')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back a step' })).toBeDisabled();
  await up(page, 'Your light leaves Earth');
  // It waits for as long as the reader likes, and costs nothing meanwhile.
  await page.waitForTimeout(1800);
  expect(await drawn(800)).toBe(0);
  await up(page, 'Your light leaves Earth');

  const heads = [
    'Past the Moon', 'Past the Sun', 'Past Mars', 'Past Jupiter', 'Past Saturn', 'Past Uranus', 'Past Neptune and Voyager 1',
    'Into the Oort cloud', 'Past Proxima Centauri', 'Past Sirius', 'Past Procyon', 'Past Altair', 'Your light has passed 161 stars', 'This is the Milky Way',
  ];
  for (const [i, head] of heads.entries()) {
    await page.keyboard.press(i % 2 ? 'Enter' : 'Space');
    await expect(page.getByText(`${i + 2} of 15`)).toBeVisible();
    await expect(page.locator('.words[data-on] h1')).toHaveText(head);
    await expect(said(page), 'and says it at once').toContainText(head, { timeout: 400 });
  }
  expect((await info(page)).D).toBeGreaterThan(6e4);
  // Back, and on again.
  await page.getByRole('button', { name: 'Back a step' }).click();
  await up(page, 'Your light has passed 161 stars');
  expect((await info(page)).D).toBeLessThan(500);
  await page.getByRole('button', { name: 'Back a step' }).click();
  await up(page, 'Past Altair');
  await next.click();
  await next.click();
  await page.getByRole('button', { name: 'Explore the map' }).click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(() => focused(page)).toBe('Map controls');

  // A scale is reached at once: the old view fades out over the new one, and is gone within half a second.
  await page.waitForTimeout(600);
  const cut = await page.evaluate(async () => {
    const w = window as unknown as Win, fade = document.getElementById('fade') as HTMLCanvasElement;
    const rows: number[] = [];
    (document.querySelector('[data-level="galaxy"]') as HTMLElement).click();
    const t = performance.now(), D = w.__map.info().D, size = fade.width;
    while (performance.now() - t < 600) {
      rows.push(fade.width ? Number(getComputedStyle(fade).opacity) : 0);
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { D, size, rows };
  });
  expect(cut.D, 'there at once').toBeGreaterThan(6e4);
  expect(cut.size).toBe(WIDE.width);
  expect(cut.rows[0]).toBeGreaterThan(0.9);
  expect(cut.rows.some((o) => o > 0.2 && o < 0.8), 'half way through it is half there').toBe(true);
  cut.rows.forEach((o, i) => i && expect(o).toBeLessThanOrEqual(cut.rows[i - 1]! + 1e-6));
  expect(cut.rows.at(-1)).toBe(0);
  // The keys still turn and zoom it, without a glide.
  const a = (await info(page)).th;
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await info(page)).th - a).toBeGreaterThan(0.1);
  const b = (await info(page)).th;
  await page.waitForTimeout(300);
  expect((await info(page)).th).toBe(b);
  // The captions still fade.
  expect(await page.locator('.words').first().evaluate((e) => getComputedStyle(e).transitionDuration)).not.toContain('0.001s');
  expect(log, 'no console errors or warnings').toEqual([]);
  await context.close();
});

const noWebGL = () => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
    return /webgl/.test(type) ? null : (real as (...a: unknown[]) => unknown).call(this, type, ...rest);
  } as typeof real;
};

for (const size of SIZES) {
  test(`without WebGL there is a picture and the story in words at ${size.name} px`, async ({ browser }) => {
    const { context, page, log } = await open(browser, { viewport: { width: size.width, height: size.height } }, noWebGL);
    await expect(page.getByText('This browser can’t draw the 3D map')).toBeVisible({ timeout: 20_000 });
    const still = page.getByRole('img', { name: /Earth from space/ });
    await expect(still).toBeVisible();
    await expect.poll(() => still.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1500);
    await enter(page);
    await up(page, 'Your light has passed 161 stars');
    await expect(page.getByRole('heading', { name: 'Your light has passed 161 stars' })).toBeFocused();
    const main = page.locator('[data-scene="words"]');
    for (const line of ['14 March 2002', 'after 1.4 seconds', 'after 11 hours 40 minutes', 'around March 2027', 'From Vega, Earth tonight looks as it did in November 2001. Your light won’t leave for another 3 months.'])
      await expect(main).toContainText(line);
    await expect(still).toBeVisible();
    // The words never run under the picture, nor off the side.
    const fits = await main.evaluate((m) => m.scrollWidth <= m.clientWidth);
    expect(fits).toBe(true);
    await page.getByRole('button', { name: 'Try another day' }).click();
    await expect(page.getByLabel('Year', { exact: true })).toHaveValue('2002');
    // three.js says once that it couldn't make a context; nothing else goes wrong.
    expect(log.filter((l) => !/Error creating WebGL context/.test(l))).toEqual([]);
    await context.close();
  });
}
