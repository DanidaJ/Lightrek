// Every third-party image the textures are built from: where it comes from and its licence.
// `node scripts/fetch-sources.ts` downloads them into assets-src/, which git ignores. Keep CREDITS.md in step.

export type Source = { file: string; url: string; licence: string; credit: string };

const BMNG = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/june';
const EO = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897';
const SSS = 'https://www.solarsystemscope.com/textures/download';
const NASA = 'NASA imagery: not copyrighted in the US; credit NASA';
const CC_BY = 'CC BY 4.0';

export const SOURCES = {
  day: { file: 'world.200406.3x5400x2700.jpg', url: `${BMNG}/world.200406.3x5400x2700.jpg`, licence: NASA, credit: 'NASA Earth Observatory, Blue Marble: Next Generation (June 2004), Reto Stöckli' },
  lights: { file: 'BlackMarble_2016_3km_gray.jpg', url: `${EO}/BlackMarble_2016_3km_gray.jpg`, licence: NASA, credit: 'NASA Earth Observatory, Black Marble 2016, Joshua Stevens and Miguel Román' },
  clouds: { file: '8k_earth_clouds.jpg', url: `${SSS}/8k_earth_clouds.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  water: { file: '8k_earth_specular_map.tif', url: `${SSS}/8k_earth_specular_map.tif`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  moon: { file: '2k_moon.jpg', url: `${SSS}/2k_moon.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA LRO imagery' },
  mercury: { file: '2k_mercury.jpg', url: `${SSS}/2k_mercury.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  venus: { file: '2k_venus_atmosphere.jpg', url: `${SSS}/2k_venus_atmosphere.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  mars: { file: '2k_mars.jpg', url: `${SSS}/2k_mars.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  jupiter: { file: '2k_jupiter.jpg', url: `${SSS}/2k_jupiter.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  saturn: { file: '2k_saturn.jpg', url: `${SSS}/2k_saturn.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  saturnRing: { file: '8k_saturn_ring_alpha.png', url: `${SSS}/8k_saturn_ring_alpha.png`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  uranus: { file: '2k_uranus.jpg', url: `${SSS}/2k_uranus.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
  neptune: { file: '2k_neptune.jpg', url: `${SSS}/2k_neptune.jpg`, licence: CC_BY, credit: 'Solar System Scope (INOVE), based on NASA imagery' },
} satisfies Record<string, Source>;

export const SRC_DIR = new URL('../assets-src/', import.meta.url);
