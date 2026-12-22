// The one serialisable object the engine starts from. A gift link will carry one of these.
import { AGO_RE, DATE_RE, isMomentDate } from '@/astro/dates';
import { MAX_MOMENTS } from '@/astro/units';

export type Moment = { label: string; date: string; photoUrl?: string };

/** What the first moment is called when nobody has named it. */
export const FIRST_LABEL = 'Your day';
/** The longest name a moment may have: it sits beside its shell on the map. */
export const LABEL_MAX = 28;

export type LightMap = {
  /** The first moment is the day the trip follows: a birthday, or any other. */
  moments: Moment[];
  from?: string;
  to?: string;
  message?: string;
};

/** Check a LightMap from outside (storage, a link). Returns the reason it's unusable, or null. */
export function lightMapProblem(x: unknown, now = Date.now()): string | null {
  if (!x || typeof x !== 'object') return 'not an object';
  const m = (x as LightMap).moments;
  if (!Array.isArray(m) || m.length < 1) return 'needs at least one moment';
  if (m.length > MAX_MOMENTS) return `at most ${MAX_MOMENTS} moments`;
  for (const [i, o] of m.entries()) {
    if (!o || typeof o.label !== 'string' || typeof o.date !== 'string') return `moment ${i + 1} needs a label and a date`;
    if (!isMomentDate(o.date, now)) return `moment ${i + 1} isn't a real day from the year 1000 to today, nor up to 4.54 billion years ago`;
  }
  return null;
}

const KEY = 'lightrek-moments';
/** Where the prototype, under the project's first name, kept them: read once and moved over. */
const OLD_KEY = 'oldlight-moments';

/** The reader's saved moments, or null on a first visit. Same storage format as the prototype. */
export function loadSaved(): Moment[] | null {
  try {
    const old = localStorage.getItem(OLD_KEY);
    if (old !== null) {
      if (localStorage.getItem(KEY) === null) localStorage.setItem(KEY, old);
      localStorage.removeItem(OLD_KEY);
    }
    const s: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(s) && s[0] && typeof s[0].date === 'string' && (DATE_RE.test(s[0].date) || AGO_RE.test(s[0].date))) {
      const moments = s.slice(0, MAX_MOMENTS).filter((m): m is Moment => !!m && typeof m.label === 'string' && typeof m.date === 'string');
      return moments.map(({ label, date }) => ({ label, date }));
    }
  } catch {
    // Storage blocked or corrupt: treat it as a first visit.
  }
  return null;
}

export function save(moments: readonly Moment[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(moments.map((m) => ({ label: m.label, date: m.date }))));
  } catch {
    // Private mode: nothing to do.
  }
}
