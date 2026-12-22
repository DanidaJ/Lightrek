// One small store shared by the engine and the interface. The engine writes to it only when a
// value changes, so React re-renders on interaction, never per frame.
import type { Level } from '@/astro/headline';
import type { StarFacts } from '@/astro/lookback';
import type { Moment } from '@/lightmap';

/** What the side panel (desktop) or bottom sheet (phone) shows. */
export type Panel = 'menu' | 'find' | 'star' | 'edit' | 'words' | 'about' | null;

export type AppState = {
  /** 'lost': the browser took the graphics away and hasn't given them back. */
  status: 'loading' | 'ready' | 'failed' | 'no-webgl' | 'lost';
  /**
   * Before the trip, with Earth turning: 'home' says what this is and offers one way in; 'ask' asks for
   * the day to follow. False once the trip has started.
   */
  opening: false | 'home' | 'ask';
  moments: Moment[];
  panel: Panel;
  /** Which moment the edit view is for; equal to moments.length when adding one. */
  editing: number;
  /** The scale the camera is at, for the scale buttons; null until the first frame. */
  level: Level | null;
  trip: boolean;
  /** With reduced motion the trip is a set of stills: which one is up, from 0, and how many there are. */
  step: { at: number; of: number } | null;
  live: boolean;
  /** The trip's sound. Off unless someone has turned it on. */
  sound: boolean;
  /** The open star's text, and whether we're standing on that star. */
  star: (StarFacts & { visiting: boolean }) | null;
  /** Every named star, nearest first, for the star finder. */
  stars: { name: string; d: number }[];
};

export type Store<T> = {
  get(): T;
  set(patch: Partial<T>): void;
  subscribe(listener: () => void): () => void;
};

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch) {
      let changed = false;
      for (const k in patch) if (!Object.is(state[k], patch[k])) changed = true;
      if (!changed) return;
      state = { ...state, ...patch };
      for (const l of listeners) l();
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export type AppStore = Store<AppState>;
