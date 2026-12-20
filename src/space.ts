// The part of the screen the interface leaves free, which the map centres itself in. The engine lays the
// map out with it, and the loading ring uses it to sit where Earth will be before there is an engine.

/** The free space: its size, and how far its middle is from the screen's, in pixels. */
export type Space = { w: number; h: number; x: number; y: number };

/** Where an interface block sits, from its CSS --dock (set with the dock-* utilities). */
type Dock = 'top' | 'bottom' | 'left' | 'right';
const DOCKS = new Set(['top', 'bottom', 'left', 'right']);

/** A 45° camera sees this many times its distance from top to bottom. */
const VIEW = 0.828;
/** How much of the free space's shorter side a sphere fills. */
const FILL = 0.84;
/** Earth is framed a little looser than that. */
export const EARTH_ROOM = 1.06;

/**
 * Measure the space the blocks leave. Each says which edge it sits against, so the rules live with the
 * layout, per breakpoint. A block that is sliding in counts where it will come to rest.
 */
export function freeSpace(blocks: Iterable<Element>, W: number, H: number): Space {
  let l = 0, t = 0, r = W, b = H;
  for (const e of blocks) {
    const cs = getComputedStyle(e), dock = cs.getPropertyValue('--dock').trim();
    if (!DOCKS.has(dock) || cs.display === 'none') continue;
    const box = e.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // Undo the block's own slide, if any: Motion moves panels with a translate.
    const m = cs.transform === 'none' ? null : new DOMMatrixReadOnly(cs.transform);
    const x0 = box.left - (m?.m41 ?? 0), y0 = box.top - (m?.m42 ?? 0);
    switch (dock as Dock) {
      case 'top': t = Math.max(t, y0 + box.height); break;
      case 'bottom': b = Math.min(b, y0); break;
      case 'left': l = Math.max(l, x0 + box.width); break;
      case 'right': r = Math.min(r, x0); break;
    }
  }
  r = Math.max(r, l + 120);
  return { w: r - l, h: Math.max(120, b - t), x: (l + r) / 2 - W / 2, y: (t + b) / 2 - H / 2 };
}

/** Camera distance that fits a sphere of radius r in the free space of a screen H pixels tall. */
export const fitDistance = (r: number, free: { w: number; h: number }, H: number): number => (2 * r * H) / (FILL * Math.min(free.w, free.h) * VIEW);

/** How large Earth is on the opening screen: its radius in pixels. */
export function earthRadius(free: { w: number; h: number }, H: number): number {
  const a = 1 / (fitDistance(1, free, H) * EARTH_ROOM);
  return ((a / Math.sqrt(1 - a * a)) * H) / VIEW;
}
