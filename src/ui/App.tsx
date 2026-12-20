'use client';

// The page: the map's canvas and labels, and an interface that changes with what's happening.
//   opening    Earth turning, one question, one date field, one button
//   trip       the caption and Skip, nothing else
//   map        the caption, one compact bar, and a panel (side panel on desktops, bottom sheet below)
//   look-back  standing on a star: the sentence set large, with the map
import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import type { Engine } from '@/engine/Engine';
import { loadSaved, save, type Moment } from '@/lightmap';
import { Live } from '@/live';
import { Sound } from '@/sound';
import { createStore, type AppState } from '@/store';
import { Bar } from './Bar';
import { Caption, Skip } from './Caption';
import { AppContext, useMedia, type App as AppApi } from './context';
import { Opening } from './Opening';
import { Panel, closePanel } from './Panel';
import { LookBack } from './Star';
import { DESK, TAB } from './tokens';
import { useStore } from './useStore';

const INITIAL: AppState = {
  status: 'loading',
  opening: true,
  moments: [],
  panel: null,
  editing: 0,
  level: null,
  trip: false,
  live: true,
  sound: false,
  star: null,
  stars: [],
};

export function App() {
  const store = useMemo(() => createStore<AppState>(INITIAL), []);
  const live = useMemo(() => new Live(), []);
  const sound = useMemo(() => new Sound(), []);
  const engine = useRef<Engine | null>(null);
  /** A birthday entered before the map finished loading, to start with once it has. */
  const queued = useRef<Moment[] | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);

  const app = useMemo<AppApi>(
    () => ({
      store,
      engine,
      live,
      setSound(on) {
        store.set({ sound: on });
        sound.set(on);
      },
      begin(date) {
        sound.wake(); // browsers only let a page make sound from a click or a key press
        const now = store.get().moments;
        const moments = now.length ? [{ ...now[0]!, date }, ...now.slice(1)] : [{ label: 'You were born', date }];
        store.set({ moments });
        save(moments);
        if (engine.current) engine.current.begin(moments);
        else queued.current = moments;
      },
    }),
    [store, live, sound],
  );

  useEffect(() => {
    const saved = loadSaved();
    if (saved) store.set({ moments: saved });
    store.set({ sound: sound.on });
    const abort = new AbortController();
    let made: Engine | null = null;
    const dom = { canvas: canvas.current!, labels: labels.current!, live, cue: sound.cue };
    const debug = process.env.NODE_ENV !== 'production' || new URLSearchParams(location.search).has('debug');
    import('@/engine/Engine')
      .then(({ Engine }) => Engine.create(dom, store, saved ? { moments: saved } : null, { debug, signal: abort.signal }))
      .then(
        (e) => {
          if (abort.signal.aborted) return e.dispose();
          made = e;
          engine.current = e;
          if (queued.current) e.begin(queued.current);
          queued.current = null;
        },
        async (err: unknown) => {
          if (abort.signal.aborted) return;
          const { NoWebGLError } = await import('@/engine/Engine');
          const nogl = err instanceof NoWebGLError;
          store.set({ status: nogl ? 'no-webgl' : 'failed' });
          if (!nogl) console.error(err);
        },
      );
    return () => {
      abort.abort();
      made?.dispose();
      engine.current = null;
      sound.dispose();
    };
  }, [store, live, sound]);

  const status = useStore(store, (s) => s.status);
  const opening = useStore(store, (s) => s.opening);
  const trip = useStore(store, (s) => s.trip);
  const panel = useStore(store, (s) => s.panel);
  const visiting = useStore(store, (s) => !!s.star?.visiting);
  const map = !opening && !trip;
  const panelShown = !!panel && !(panel === 'star' && visiting);
  // Desktops keep the bar beside the side panel; below that the bottom sheet takes its place.
  const desk = useMedia(DESK);
  const tab = useMedia(TAB);
  const bar = map && !visiting && (desk || !panelShown);
  // On phones an open sheet and the caption together would leave the map a sliver; the sheet wins.
  const caption = !opening && !visiting && (tab || !panelShown);

  // Escape skips the trip, closes the panel, then steps off a star.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (trip) engine.current?.endTrip();
      else if (panelShown) closePanel(app, visiting);
      else if (visiting) engine.current?.shut();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [app, trip, panelShown, visiting]);

  return (
    <AppContext.Provider value={app}>
      <MotionConfig reducedMotion="user">
        <canvas
          id="sky"
          ref={canvas}
          data-ready={status === 'ready' || undefined}
          className="opacity-0 transition-opacity duration-slow ease-out not-data-dim:data-ready:opacity-100"
          aria-label="3D map from Earth to the Milky Way. Drag to turn it, scroll or pinch to zoom, tap a star to open it."
        />
        <div id="tags" ref={labels} aria-hidden="true" />
        <AnimatePresence>{opening && <Opening key="opening" />}</AnimatePresence>
        <AnimatePresence>{caption && <Caption key="caption" trip={trip} />}</AnimatePresence>
        <AnimatePresence>{trip && <Skip key="skip" />}</AnimatePresence>
        <AnimatePresence>{bar && <Bar key="bar" panelOpen={panelShown} />}</AnimatePresence>
        {!opening && <Panel visiting={visiting} />}
        <AnimatePresence>{map && visiting && <LookBack key="look-back" />}</AnimatePresence>
      </MotionConfig>
    </AppContext.Provider>
  );
}
