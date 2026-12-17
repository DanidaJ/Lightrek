// Screenshots of the interface in each of its states, for review: the opening, the trip, the map with
// its bar, the panel or sheet, the star finder, a star, the look-back and editing a moment. Filter with
//   SIZE=390 BASE=http://localhost:3000/ npx playwright test tests/e2e/ui.spec.ts
// Writes tests/e2e/ui-out/{size}/{state}.png and an index.html to look through them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { SIZES, capture, frames, listen, openHeld } from './harness';

const OUT = new URL('./ui-out/', import.meta.url);
const BASE = process.env.BASE ?? 'http://127.0.0.1:3100/';
const sizes = process.env.SIZE ? SIZES.filter((s) => process.env.SIZE!.split(',').includes(s.name)) : SIZES;

const STATES = ['opening', 'opening-typed', 'trip', 'map', 'menu', 'find', 'star', 'look-back', 'edit', 'galaxy', 'inner-planets', 'past'];

test.use({ timezoneId: 'UTC', locale: 'en-GB' });

/** Let Motion finish (the longest transition is 0.6 s), then draw one frame and take the picture. */
async function shot(page: Page, size: string, name: string): Promise<void> {
  // The dev server's issues badge would sit on the interface; the production build has none.
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
  await page.waitForTimeout(700);
  // Draw once so any flight that has run its time lands, then settle the framing.
  await frames(page, 1);
  await page.evaluate('__map.settle()');
  // Labels fade over 0.2 s as they come and go; draw, let any fade finish, then draw the picture.
  await frames(page, 1);
  await page.waitForTimeout(300);
  await frames(page, 1);
  writeFileSync(new URL(`${size}/${name}.png`, OUT), await page.screenshot({ type: 'png' }));
}

for (const size of sizes) {
  test(`interface at ${size.name} px`, async ({ browser }) => {
    test.setTimeout(240_000);
    mkdirSync(new URL(`${size.name}/`, OUT), { recursive: true });
    const viewport = { width: size.width, height: size.height };

    // A first visit: nothing saved.
    {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
      const page = await context.newPage();
      const log = listen(page);
      await openHeld(page, `${BASE}?debug`, null);
      await expect(page.getByRole('heading', { name: 'When were you born?' })).toBeVisible();
      await shot(page, size.name, 'opening');
      await page.getByLabel('Day').click();
      await page.keyboard.type('14032002');
      await expect(page.getByText('14 March 2002')).toBeVisible();
      await shot(page, size.name, 'opening-typed');
      expect(log, 'no console errors or warnings').toEqual([]);
      await context.close();
    }

    // A returning visitor with three moments.
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const log = listen(page);
    await openHeld(page, `${BASE}?debug`);

    await capture(page, `__map.ride(5)`);
    await shot(page, size.name, 'trip');

    await capture(page, `__map.at('stars')`);
    await shot(page, size.name, 'map');

    await page.getByRole('button', { name: 'Moments and stars' }).click();
    await shot(page, size.name, 'menu');

    await page.getByRole('button', { name: /Find a star/ }).click();
    await page.getByRole('combobox').fill('ve');
    await shot(page, size.name, 'find');

    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await capture(page, `__map.at('stars'); __map.choose('Sirius')`);
    await shot(page, size.name, 'star');

    await capture(page, `__map.choose('Vega'); __map.stand()`);
    await expect(page.getByRole('heading', { name: /From Vega, Earth tonight looks as it did in November 2001/ })).toBeVisible();
    await shot(page, size.name, 'look-back');

    await page.getByRole('button', { name: 'Back to the whole map' }).click();
    await page.getByRole('button', { name: 'Moments and stars' }).click();
    await page.getByRole('button', { name: 'Add a moment' }).click();
    await shot(page, size.name, 'edit');
    await page.keyboard.press('Escape');

    await capture(page, `__map.at('galaxy')`);
    await shot(page, size.name, 'galaxy');
    await capture(page, `__map.at('solar', {D: __map.AU * 4})`);
    await shot(page, size.name, 'inner-planets');
    await capture(page, `__map.at('stars', {t: Date.UTC(2010, 5, 1)})`);
    await shot(page, size.name, 'past');

    expect(log, 'no console errors or warnings').toEqual([]);
    await context.close();
    const sections = sizes.map((z) => `<h2>${z.name}</h2>` + STATES.map((v) => `<figure><figcaption>${v}</figcaption><img loading="lazy" src="${z.name}/${v}.png"></figure>`).join(''));
    writeFileSync(
      new URL('index.html', OUT),
      `<!doctype html><meta charset="utf-8"><title>Old Light interface</title><style>body{background:#050f13;color:#f4efe4;font:15px system-ui;margin:24px}img{width:100%;display:block}figure{margin:0 0 24px}figcaption{color:#a9bfc0}</style>${sections.join('')}`,
    );
  });
}
