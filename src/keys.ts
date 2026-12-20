// What a key press does to the map. Keys belong to whatever has focus first: typing, a focused button and
// a list being scrolled all keep theirs.
import { LEVELS, type Level } from '@/astro/headline';

/** Ways to steer while a key is held: round Earth, or nearer and further. */
export type Move = 'left' | 'right' | 'up' | 'down' | 'in' | 'out';

export type Action =
  | { do: 'move'; move: Move }
  | { do: 'level'; level: Level }
  /** Start the trip, or skip it if it's playing. */
  | { do: 'trip' };

/** What the focused element does with keys of its own. */
export type Focus = {
  /** A text field or a slider: every key is its own. */
  field: boolean;
  /** A button or a link: Space presses it. */
  control: boolean;
  /** Inside something that scrolls: the arrows scroll it. */
  scroller: boolean;
};

const ARROWS: Record<string, Move> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
/** With and without Shift, so it's the same key on any layout. */
const ZOOMS: Record<string, Move> = { '+': 'in', '=': 'in', '-': 'out', _: 'out' };

export const moveFor = (key: string): Move | undefined => ARROWS[key] ?? ZOOMS[key];

export function actionFor(key: string, at: Focus): Action | null {
  if (at.field) return null;
  const move = moveFor(key);
  if (move) return key in ARROWS && at.scroller ? null : { do: 'move', move };
  if (/^[1-9]$/.test(key)) {
    const level = LEVELS[Number(key) - 1];
    return level ? { do: 'level', level } : null;
  }
  return key === ' ' && !at.control ? { do: 'trip' } : null;
}

const FIELD = 'input, textarea, select, [contenteditable], [role=listbox]';
const CONTROL = 'button, a[href], label, summary, [role=option]';

export const focusOf = (target: EventTarget | null): Focus => {
  const el = target instanceof Element ? target : null;
  return { field: !!el?.closest(FIELD), control: !!el?.closest(CONTROL), scroller: !!el?.closest('[data-scroller]') };
};
