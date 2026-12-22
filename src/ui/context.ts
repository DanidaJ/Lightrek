import { createContext, useCallback, useContext, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { useIsPresent } from 'motion/react';
import type { Engine } from '@/engine/Engine';
import type { Live } from '@/live';
import { save, type Moment } from '@/lightmap';
import type { AppStore } from '@/store';

export type App = {
  store: AppStore;
  engine: RefObject<Engine | null>;
  live: Live;
  /** Turn the trip's sound on or off, and remember it. */
  setSound(on: boolean): void;
  /** Leave the opening with this day, and what it's called, and start the trip. */
  begin(day: { date: string; label: string }): void;
  /** Back to the home screen, from wherever the map or the story is. */
  home(): void;
};

export const AppContext = createContext<App | null>(null);

export function useApp(): App {
  const a = useContext(AppContext);
  if (!a) throw new Error('useApp outside <App>');
  return a;
}

/** Save new moments and hand them to the map. */
export function commit(app: App, moments: Moment[]): void {
  app.store.set({ moments });
  save(moments);
  app.engine.current?.setMoments(moments);
}

/** Close the panel, and step off a star if standing on one. */
export function close(app: App): void {
  if (app.engine.current) app.engine.current.shut();
  else app.store.set({ panel: null });
}

/**
 * A ref for an interface block the map should keep clear of. A block on its way out stops counting
 * as its exit starts, so the map eases back while it fades, and counts again if it's called back.
 */
export function useOcclude<E extends HTMLElement>(): (el: E | null) => (() => void) | undefined {
  const { live } = useApp();
  const present = useIsPresent();
  const node = useRef<E | null>(null);
  useEffect(() => {
    const el = node.current;
    if (!el) return;
    // Motion revives a block that is called back mid-exit rather than mounting a new one.
    if (present) live.claim(el);
    else live.release(el);
  }, [present, live]);
  return useCallback(
    (el: E | null) => {
      node.current = el;
      return live.occludeRef(el);
    },
    [live],
  );
}

/** A media query, false on the server and in the first render so hydration matches. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (f) => {
      const m = matchMedia(query);
      m.addEventListener('change', f);
      return () => m.removeEventListener('change', f);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}
