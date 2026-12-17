// The site as people use it: the render loop running, no debug hook, a first visit with nothing saved.
// Goes from the opening question through the trip to every part of the interface, and fails on any
// console error or warning. Also checks the loading order: the galaxy is only requested once Earth's
// textures have arrived.
import { expect, test, type Page } from '@playwright/test';
import { NOW, SIZES, listen } from './harness';

const SITE = 'http://127.0.0.1:3100/';

test.use({ timezoneId: 'UTC', locale: 'en-GB' });

/** Paste text into a field the way a browser does, with the text on the event's clipboard. */
async function paste(page: Page, label: string, text: string): Promise<void> {
  await page.getByLabel(label, { exact: true }).evaluate((el, t) => {
    const data = new DataTransfer();
    data.setData('text', t);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

for (const size of SIZES.filter((s) => s.name !== '820')) {
  test(`the live site runs cleanly at ${size.name} px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const log = listen(page);
    const seen: string[] = [];
    const file = (u: string) => new URL(u).pathname.split('/').pop()!;
    page.on('request', (r) => seen.push(file(r.url()) + ' requested'));
    page.on('requestfinished', (r) => seen.push(file(r.url()) + ' finished'));
    await page.clock.setFixedTime(NOW);
    await page.goto(SITE);

    // The opening: one question, one date field, one button.
    await expect(page.getByRole('heading', { name: 'When were you born?' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => typeof (window as { __map?: unknown }).__map)).toBe('undefined');
    await expect(page.getByRole('button', { name: 'Follow my light' })).toBeVisible();

    // Typing moves from field to field; the date is read back in words.
    await page.getByLabel('Day', { exact: true }).click();
    await page.keyboard.type('31');
    await expect(page.getByLabel('Month', { exact: true })).toBeFocused();
    await page.keyboard.type('02');
    await page.keyboard.type('2001');
    await page.getByRole('button', { name: 'Follow my light' }).click();
    await expect(page.getByText('That day doesn’t exist.')).toBeVisible();
    // A whole date pasted into any field fills all three, in any common form.
    await paste(page, 'Year', '1 July 1990');
    await expect(page.getByText('1 July 1990')).toBeVisible();
    await paste(page, 'Day', '2002-03-14');
    await expect(page.getByText('14 March 2002')).toBeVisible();
    await expect(page.getByLabel('Month', { exact: true })).toHaveValue('03');

    // Earth's textures arrive before the galaxy is asked for. (The frozen clock stubs the page's
    // performance timeline, so watch the network.)
    await expect.poll(() => seen.includes('earth-a-2k.ktx2 finished'), { timeout: 60_000 }).toBe(true);
    await expect.poll(() => seen.some((s) => /^galaxy-\dk\.ktx2 requested$/.test(s)), { timeout: 60_000 }).toBe(true);
    expect(seen.findIndex((s) => /^galaxy-\dk\.ktx2 requested$/.test(s))).toBeGreaterThan(seen.indexOf('earth-a-2k.ktx2 finished'));

    // Going on starts the trip: the caption and Skip, nothing else. The date is stored as YYYY-MM-DD.
    await page.getByRole('button', { name: 'Follow my light' }).click();
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'When were you born?' })).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Map controls' })).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('oldlight-moments'))).toBe('[{"label":"You were born","date":"2002-03-14"}]');
    await page.waitForTimeout(3000);

    // Skip, then every scale.
    await page.getByRole('button', { name: 'Skip' }).click();
    const bar = page.getByRole('navigation', { name: 'Map controls' });
    await expect(bar).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your light has passed 161 stars' })).toBeVisible();
    for (const l of ['earth', 'solar', 'stars', 'galaxy']) {
      await bar.locator(`[data-level="${l}"]`).click();
      await expect(bar.locator(`[data-level="${l}"]`)).toHaveAttribute('aria-pressed', 'true');
      await page.waitForTimeout(1200);
    }

    // Find a star: search, see whether the light has got there, and stand on it.
    await page.getByRole('button', { name: 'Moments and stars' }).click();
    await page.getByRole('button', { name: /Find a star/ }).click();
    await page.getByRole('combobox').fill('veg');
    await expect(page.getByRole('option').first()).toContainText('Vega');
    await expect(page.getByRole('option').first()).toContainText('Arrives around March 2027');
    await page.getByRole('combobox').press('Enter');
    const lookBack = page.getByRole('region', { name: 'Looking back at Earth from Vega' });
    await expect(lookBack).toBeVisible();
    await expect(lookBack.getByRole('heading')).toHaveText('From Vega, Earth tonight looks as it did in November 2001.');
    await expect(lookBack).toContainText('You won’t be born for another 3 months.');
    await page.waitForTimeout(2500);

    // Another star from the look-back, then back to the whole map.
    await page.getByRole('button', { name: 'Another star' }).click();
    await page.getByRole('combobox').fill('sirius');
    await page.getByRole('option', { name: /Sirius/ }).click();
    await expect(page.getByRole('region', { name: 'Looking back at Earth from Sirius' })).toBeVisible();
    await expect(page.getByRole('option').first()).toBeHidden();
    await page.waitForTimeout(2000);
    await page.getByRole('button', { name: 'Back to the whole map' }).click();
    await expect(bar).toBeVisible();

    // Through time and back to today. Phones keep the slider in the sheet.
    if (size.width < 704) await page.getByRole('button', { name: 'Moments and stars' }).click();
    await page.getByRole('slider', { name: 'Move through time' }).fill('300');
    await expect(page.getByRole('button', { name: /^(Today|Back to today)$/ }).first()).toBeVisible();
    await page.getByRole('button', { name: /^(Today|Back to today)$/ }).first().click();
    await expect(page.getByRole('slider', { name: 'Move through time' })).not.toHaveValue('300');
    await page.keyboard.press('Escape');

    // What's real, then a second moment.
    await page.getByRole('button', { name: 'Moments and stars' }).click();
    await page.getByRole('button', { name: 'What’s real here' }).click();
    await expect(page.getByRole('heading', { name: 'What’s real here' })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Add a moment' }).click();
    await page.getByLabel('What happened?').fill('First day at school');
    await page.getByLabel('Day', { exact: true }).click();
    await page.keyboard.type('0109');
    await page.keyboard.type('2007');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Add a moment' })).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('oldlight-moments'))).toContain('{"label":"First day at school","date":"2007-09-01"}');
    await page.waitForTimeout(1500);

    // Escape closes the panel.
    await page.getByRole('button', { name: 'Moments and stars' }).click();
    await expect(page.getByRole('heading', { name: 'Moments and stars' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Moments and stars' })).toBeHidden();
    await page.waitForTimeout(800);

    expect(log, 'no console errors or warnings').toEqual([]);
    await context.close();
  });
}
