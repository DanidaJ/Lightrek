// The story in words straight from the star file, for a page with no map to ask.
import { decodeStars } from '@/astro/starfile';
import { nearStars } from '@/astro/stars';
import { summary, type Summary } from '@/astro/summary';
import type { Moment } from '@/lightmap';

export const tellStory = (moments: readonly Moment[], file: ArrayBuffer, t = Date.now()): Summary => summary(moments, nearStars(decodeStars(file)), t);
