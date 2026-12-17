// Screenshots of the port alone, for reviewing visual work. Filter with env vars:
//   VIEW=earth,galaxy SIZE=1440 BASE=http://127.0.0.1:3200/ npx playwright test tests/e2e/views.spec.ts
// Writes tests/e2e/views-out/{size}/{view}.png and an index.html to look through them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { SIZES, VIEWS, capture, listen, openHeld } from './harness';

const OUT = new URL('./views-out/', import.meta.url);
const BASE = process.env.BASE ?? 'http://127.0.0.1:3100/';
const QUALITY = process.env.QUALITY ? `&quality=${process.env.QUALITY}` : '';

/** Phase 2 views on top of the parity set: closer looks and the 500 to 20,000 ly transition. */
export const MORE: [string, string][] = [
  ['earth-close', `__map.at('earth', {D: __map.RE * 2.3})`],
  ['earth-sun', `__map.at('earth', {D: __map.RE * 4}); const s=__map.sun(); __map.look({x:-s.x+s.z*.55,y:-s.y+.2,z:-s.z-s.x*.55})`],
  ['saturn', `__map.at('solar'); __map.near('Saturn', __map.RE * 9.45 * 7)`],
  ['jupiter', `__map.at('solar'); __map.near('Jupiter', __map.RE * 11 * 6)`],
  ['moon', `__map.at('solar'); __map.near('Moon', __map.RE * 0.27 * 7)`],
  ['earth-moon', `__map.at('solar', {D: __map.AU * 0.012})`],
  ['inner-planets', `__map.at('solar', {D: __map.AU * 4})`],
  ['kuiper', `__map.at('solar', {D: __map.AU * 160})`],
  ['ly-500', `__map.at('stars', {D: 500})`],
  ['ly-2000', `__map.at('stars', {D: 2000})`],
  ['ly-6000', `__map.at('stars', {D: 6000})`],
  ['ly-20000', `__map.at('stars', {D: 20000})`],
  ['galaxy-edge', `__map.at('galaxy'); __map.look(__map.axes.GY)`],
  ['galaxy-tilt', `__map.at('galaxy'); const a=__map.axes; __map.look({x:a.GY.x+a.GZ.x*.45,y:a.GY.y+a.GZ.y*.45,z:a.GY.z+a.GZ.z*.45})`],
  ['trip-5s', `__map.ride(5)`],
  ['trip-27s', `__map.ride(26.7)`],
];

const ALL = [...VIEWS, ...MORE];
const only = process.env.VIEW?.split(',');
const views = only ? ALL.filter(([n]) => only.includes(n)) : ALL;
const sizes = process.env.SIZE ? SIZES.filter((s) => process.env.SIZE!.split(',').includes(s.name)) : SIZES;

test.use({ timezoneId: 'UTC' });

for (const size of sizes) {
  test(`views at ${size.name} px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const log = listen(page);
    await openHeld(page, `${BASE}?debug${QUALITY}`);
    mkdirSync(new URL(`${size.name}/`, OUT), { recursive: true });
    for (const [name, run] of views) {
      writeFileSync(new URL(`${size.name}/${name}.png`, OUT), await capture(page, run));
    }
    const sections = sizes.map((z) => `<h2>${z.name}</h2>` + ALL.map(([v]) => `<figure><figcaption>${v}</figcaption><img loading="lazy" src="${z.name}/${v}.png"></figure>`).join(''));
    writeFileSync(new URL('index.html', OUT), `<!doctype html><meta charset="utf-8"><title>Old Light views</title><style>body{background:#050f13;color:#f4efe4;font:15px system-ui;margin:24px}img{width:100%;display:block}figure{margin:0 0 24px}figcaption{color:#a9bfc0}</style>${sections.join('')}`);
    await context.close();
    expect(log, 'no console errors or warnings').toEqual([]);
  });
}
