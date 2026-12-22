// The motion and breakpoint tokens from globals.css, for Motion and matchMedia, which take numbers.
// tokens.test.ts checks that they match the stylesheet.

/** Seconds. */
export const DURATION = { quick: 0.16, fade: 0.2, calm: 0.32, slow: 0.6 } as const;
export const EASE_OUT = [0.22, 0.8, 0.24, 1] as const;
export const EASE_IN_OUT = [0.6, 0, 0.3, 1] as const;
/** How far, in pixels, blocks travel as they arrive: the side panel from the right, the bar from below. */
export const TRAVEL = { panel: 32, bar: 12 } as const;
/** A bottom sheet dragged down further than this (px), or flicked faster (px/s), closes. */
export const SHEET_CLOSE = { distance: 96, speed: 600 } as const;
/** rem. */
export const BREAKPOINT = { tab: 44, desk: 60 } as const;

export const DESK = `(width >= ${BREAKPOINT.desk}rem)`;
export const TAB = `(width >= ${BREAKPOINT.tab}rem)`;
/** A mouse or trackpad: the stylesheet's mouse variant. */
export const MOUSE = '(hover: hover) and (pointer: fine)';
