// The trip, played for real: every caption is up long enough to read and cross-fades to the next, the
// age counts up, the camera can be turned without stopping it, and scrolling or Skip ends it without a
// jump. Then a strip of stills at each size for review, in tests/e2e/ui-out/{size}/film-{seconds}.png.
//   SIZE=390 npx playwright test tests/e2e/trip.spec.ts -g stills
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { NOW, SIZES, capture, frames, listen, openHeld } from './harness';

const BASE = process.env.BASE ?? 'http://127.0.0.1:3100/';
const sizes = process.env.SIZE ? SIZES.filter((s) => process.env.SIZE!.split(',').includes(s.name)) : SIZES;
const STILLS = [1, 5.8, 9.5, 12.6, 15.4, 17.9, 19.9, 21.9, 24.6, 28, 30.5, 35];

test.use({ timezoneId: 'UTC', locale: 'en-GB' });
test.setTimeout(100_000);

type Info = { D: number; th: number };
const info = (page: Page) => page.evaluate(() => (window as unknown as { __map: { info(): Info } }).__map.info());

const said = (page: Page, name: string, timeout = 20_000) => expect(page.getByRole('heading', { name })).toBeVisible({ timeout });

/**
 * Wait until the camera has stopped turning ('th') or zooming ('D') for 12 frames running, and give the
 * view it stopped at. After the trip the map keeps turning slowly by itself, so wait for the zoom there.
 */
async function still(page: Page, what: keyof Info = 'th'): Promise<Info> {
  await page.evaluate((what) => new Promise<void>((done) => {
    const map = (window as unknown as { __map: { info(): Info } }).__map;
    let last = NaN, calm = 0;
    const step = () => {
      const now = what === 'D' ? Math.log(map.info().D) : map.info().th;
      calm = Math.abs(now - last) < 1e-4 ? calm + 1 : 0;
      last = now;
      if (calm >= 12) done();
      else requestAnimationFrame(step);
    };
    step();
  }), what);
  return info(page);
}

/** Open the site, enter the sample day and set off. */
async function setOff(browser: Browser, width: number, height: number) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const log = listen(page);
  await page.addInitScript(() => {
    // Count audio contexts: there must be none until someone asks for sound.
    const w = window as unknown as { __audio: AudioContext[] };
    w.__audio = [];
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor(o?: AudioContextOptions) {
        super(o);
        w.__audio.push(this);
      }
    };
  });
  await page.clock.setFixedTime(NOW);
  await page.goto(`${BASE}?debug`);
  await expect(page.locator('#sky[data-ready]')).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { __tex?: number }).__tex === 1, null, { timeout: 60_000 });
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.getByLabel('Day', { exact: true }).click();
  await page.keyboard.type('14032002');
  await page.getByRole('button', { name: 'Follow the light' }).click();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  return { context, page, log };
}

test('the whole trip plays, reads well, and ends by itself', async ({ browser }) => {
  const { context, page, log } = await setOff(browser, 1280, 800);
  // Sample what's on screen every frame: the caption that is up, how strongly each layer shows, and the age.
  await page.evaluate(() => {
    type Row = { at: number; head: string; up: number; down: number; age: string; trip: boolean; top: number };
    const rows: Row[] = ((window as unknown as { __rows: Row[] }).__rows = []);
    const t0 = performance.now();
    const step = () => {
      const on = document.querySelector('.words[data-on]'), off = document.querySelector('.words:not([data-on])'), age = document.querySelector('.age[data-on]');
      rows.push({
        at: (performance.now() - t0) / 1000,
        head: on?.querySelector('h1')?.textContent ?? '',
        up: on ? Number(getComputedStyle(on).opacity) : 0,
        down: off ? Number(getComputedStyle(off).opacity) : 0,
        age: age?.textContent ?? '',
        trip: !!document.querySelector('.age'),
        top: on?.getBoundingClientRect().top ?? 0,
      });
      requestAnimationFrame(step);
    };
    step();
  });

  // Turn the camera in the middle of it: the angle changes and the trip carries on.
  await said(page, 'Past Mars');
  const before = await info(page);
  await page.mouse.move(700, 450);
  await page.mouse.down();
  await page.mouse.move(900, 470, { steps: 12 });
  await page.mouse.up();
  const after = await still(page);
  expect(Math.abs(after.th - before.th)).toBeGreaterThan(0.8);
  expect(after.D).toBeGreaterThan(before.D);
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();

  // And again during the pull-back, which goes on to the whole galaxy with the angle left alone.
  await said(page, 'Your light has passed 161 stars', 30_000);
  const start = (await info(page)).D;
  await expect.poll(async () => (await info(page)).D / start, { intervals: [50] }).toBeGreaterThan(1.5);
  await page.mouse.move(700, 450);
  await page.mouse.down();
  await page.mouse.move(820, 450, { steps: 10 });
  await page.mouse.up();
  const turned = await still(page);
  await said(page, 'This is the Milky Way');
  await expect.poll(async () => (await info(page)).D).toBeGreaterThan(60_000);
  const far = await info(page);
  expect(Math.abs(far.th - turned.th)).toBeLessThan(0.05);

  // It ends by itself, back among the stars.
  await expect(page.getByRole('navigation', { name: 'Map controls' })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('heading', { name: 'Your light has passed 161 stars' })).toBeVisible();
  await expect.poll(async () => (await info(page)).D, { timeout: 10_000 }).toBeLessThan(400);

  const rows = await page.evaluate(() => (window as unknown as { __rows: { at: number; head: string; up: number; down: number; age: string; trip: boolean }[] }).__rows);
  const trip = rows.filter((r) => r.trip);
  const heads: { head: string; from: number; to: number; clear: number }[] = [];
  for (const r of trip) {
    const s = heads.at(-1);
    if (r.head && s?.head !== r.head) heads.push({ head: r.head, from: r.at, to: r.at, clear: 0 });
    else if (s) {
      s.clear += r.up > 0.9 ? r.at - s.to : 0;
      s.to = r.at;
    }
  }
  console.log(heads.map((s) => `${s.from.toFixed(1)}–${s.to.toFixed(1)} (${s.clear.toFixed(1)} s clear) ${s.head}`).join('\n'));
  expect(heads.map((s) => s.head)).toEqual([
    'Your light leaves Earth', 'Past the Moon', 'Past the Sun', 'Past Mars', 'Past Jupiter', 'Past Saturn', 'Past Uranus',
    'Past Neptune and Voyager 1', 'Into the Oort cloud', 'Past Proxima Centauri', 'Past Sirius', 'Past Procyon', 'Past Altair',
    'Your light has passed 161 stars', 'This is the Milky Way',
  ]);
  for (const s of heads) expect(s.clear, `${s.head} is up and readable`).toBeGreaterThan(1);
  // The fades overlap a little, and the two captions are never both strong.
  expect(Math.max(...trip.map((r) => Math.min(r.up, r.down)))).toBeLessThan(0.6);
  expect(trip.some((r) => r.up > 0.05 && r.up < 0.95)).toBe(true);
  // The years count up to 24 without going back, once the captions reach the stars: "1 year later", then "2 years later".
  const counted = trip.map((r) => r.age).filter(Boolean);
  for (const a of counted) expect(a).toMatch(/^(1 year|\d+ years) later$/);
  const ages = counted.map((a) => parseInt(a, 10));
  expect(ages[0]).toBeLessThan(7);
  expect(trip.find((r) => r.age)!.head).toBe('Past Proxima Centauri');
  expect(ages.at(-1)).toBe(24);
  ages.forEach((a, i) => i && expect(a).toBeGreaterThanOrEqual(ages[i - 1]!));

  expect(await page.evaluate(() => (window as unknown as { __audio: unknown[] }).__audio.length), 'no sound was asked for').toBe(0);
  expect(log, 'no console errors or warnings').toEqual([]);
  await context.close();
});

test('Skip, scrolling and Escape end it without a jump', async ({ browser }) => {
  const { context, page, log } = await setOff(browser, 1280, 800);
  const seen = () => page.evaluate(() => {
    const m = document.querySelector<HTMLInputElement>('input[type=range]');
    return m ? Number(m.value) : null;
  });
  // Skip during the planets: the light runs on to today with the flight, not in one frame.
  await said(page, 'Past the Moon');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Your light has passed 161 stars' })).toBeVisible();
  const values: number[] = [];
  await expect.poll(async () => {
    const v = await seen();
    if (v !== null) values.push(v);
    return v ?? 0;
  }, { intervals: [80], timeout: 10_000 }).toBeGreaterThan(490);
  expect(values.some((v) => v > 1 && v < 480), `the time slider moves through the years: ${values.join(' ')}`).toBe(true);
  await expect.poll(async () => (await info(page)).D).toBeLessThan(400);

  // Replay, then scroll: it stops there, among the planets, and the zoom is the reader's.
  await page.getByRole('button', { name: 'Replay the trip' }).click();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  await said(page, 'Past Mars');
  const at = await info(page);
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 100);
  await expect(page.getByRole('navigation', { name: 'Map controls' })).toBeVisible();
  await expect.poll(seen).toBeGreaterThan(490);
  const then = await still(page, 'D');
  expect(then.D / at.D).toBeGreaterThan(1.2);
  expect(then.D / at.D).toBeLessThan(3);

  // Escape works too.
  await page.getByRole('button', { name: 'Replay the trip' }).click();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  await said(page, 'Your light leaves Earth');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('navigation', { name: 'Map controls' })).toBeVisible();
  // And Skip pressed while the map is still dimming.
  await page.getByRole('button', { name: 'Replay the trip' }).click();
  await page.getByRole('button', { name: 'Skip' }).click({ delay: 0 });
  await expect(page.getByRole('navigation', { name: 'Map controls' })).toBeVisible();
  await expect(page.locator('#sky[data-dim]')).toHaveCount(0);
  await page.waitForTimeout(600);
  await expect(page.getByRole('button', { name: 'Skip' })).toBeHidden();
  expect(log, 'no console errors or warnings').toEqual([]);
  await context.close();
});

test('sound is off until asked for, then plays with the trip and is remembered', async ({ browser }) => {
  const { context, page, log } = await setOff(browser, 390, 844);
  const audio = () => page.evaluate(() => (window as unknown as { __audio: AudioContext[] }).__audio.map((a) => a.state));
  const toggle = page.getByRole('button', { name: 'Sound' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await audio()).toEqual([]);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(audio).toEqual(['running']);
  await said(page, 'Past the Moon');
  await toggle.click();
  await expect.poll(audio).toEqual(['suspended']);
  await toggle.click();
  await expect.poll(audio).toEqual(['running']);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect.poll(audio, { timeout: 5000 }).toEqual(['suspended']);
  expect(await page.evaluate(() => localStorage.getItem('lightrek-sound'))).toBe('on');

  await page.reload();
  await expect(page.locator('#sky[data-ready]')).toBeVisible({ timeout: 60_000 });
  expect(await audio(), 'nothing plays before a click').toEqual([]);
  await page.getByRole('button', { name: 'Begin' }).click();
  expect(await audio(), 'nor on the way to the question').toEqual([]);
  await page.getByRole('button', { name: 'Follow the light' }).click();
  await expect(page.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(audio).toEqual(['running']);
  expect(log, 'no console errors or warnings').toEqual([]);
  await context.close();
});

for (const size of sizes) {
  test(`stills at ${size.name} px`, async ({ browser }) => {
    const out = new URL(`./ui-out/${size.name}/`, import.meta.url);
    mkdirSync(out, { recursive: true });
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const log = listen(page);
    // One moment, as after the opening.
    await openHeld(page, `${BASE}?debug`, [{ label: 'You were born', date: '2002-03-14' }]);
    for (const s of STILLS) {
      await capture(page, `__map.ride(${s})`);
      // The pull-back flight is queued as the ride ends; hold the trip at the instant while it catches up.
      await page.waitForTimeout(900);
      await frames(page, 1);
      await page.waitForTimeout(300);
      await frames(page, 1);
      writeFileSync(new URL(`film-${s}.png`, out), await page.screenshot({ type: 'png' }));
    }
    expect(log, 'no console errors or warnings').toEqual([]);
    await context.close();
  });
}
