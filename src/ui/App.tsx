'use client';

// The page: the map's canvas and labels, and an interface that changes with what's happening.
//   home       Earth turning, what this is, and Begin
//   ask        Earth moved aside for the question: which day, with ideas for one
//   trip       the caption and Skip, nothing else
//   map        the caption, one compact bar, and a panel (side panel on desktops, bottom sheet below)
//   look-back  standing on a star: the sentence set large, with the map
// Where the map can't be drawn, a still picture takes its place and the story is told in words.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import type { Engine } from '@/engine/Engine';
import { actionFor, focusOf, moveFor } from '@/keys';
import { loadSaved, save, type Moment } from '@/lightmap';
import { Live } from '@/live';
import { FIRST, Progress, fetchFirst, type First } from '@/loading';
import { Sound } from '@/sound';
import { createStore, type AppState } from '@/store';
import { Ahead } from './Ahead';
import { Bar } from './Bar';
import { Caption, Skip } from './Caption';
import { AppContext, useMedia, type App as AppApi } from './context';
import { Loading } from './Loading';
import { Lost } from './Lost';
import { Ask, Home, OpeningMark } from './Opening';
import { Panel, closePanel } from './Panel';
import { LookBack } from './Star';
import { Still } from './Still';
import { DESK, MOUSE, TAB } from './tokens';
import { useStore } from './useStore';
import { WordsPage } from './Words';

const INITIAL: AppState = {
  status: 'loading',
  opening: 'home',
  moments: [],
  panel: null,
  editing: 0,
  level: null,
  trip: false,
  step: null,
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
  /** A day entered before the map finished loading, to start with once it has. */
  const queued = useRef<Moment[] | null>(null);
  const first = useRef<First | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fade = useRef<HTMLCanvasElement>(null);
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
      begin({ date, label }) {
        sound.wake(); // browsers only let a page make sound from a click or a key press
        const now = store.get().moments;
        // A photo already sent out with the first moment stays with it.
        const moments = [{ ...now[0], date, label }, ...now.slice(1)];
        store.set({ moments });
        save(moments);
        if (engine.current) engine.current.begin(moments);
        else if (store.get().status === 'no-webgl') store.set({ opening: false });
        else queued.current = moments;
      },
      home() {
        if (engine.current) engine.current.goHome();
        else store.set({ opening: 'home', panel: null, star: null });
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
    const dom = { canvas: canvas.current!, fade: fade.current!, labels: labels.current!, live, cue: sound.cue };
    const debug = process.env.NODE_ENV !== 'production' || new URLSearchParams(location.search).has('debug');
    const progress = new Progress((share) => live.setLoaded(share));
    const files = (first.current = fetchFirst(progress, abort.signal));
    import('@/engine/Engine')
      .then(({ Engine }) => {
        abort.signal.throwIfAborted(); // development mounts everything twice: don't build a map for the first
        progress.at('engine');
        return Engine.create(dom, store, saved ? { moments: saved } : null, files, { debug, signal: abort.signal, progress: progress.at });
      })
      .then(
        (e) => {
          if (abort.signal.aborted) return e.dispose();
          made = e;
          engine.current = e;
          const o = store.get().opening;
          if (o) e.setOpening(o);
          if (queued.current) e.begin(queued.current);
          queued.current = null;
        },
        async (err: unknown) => {
          if (abort.signal.aborted) return;
          const { NoWebGLError } = await import('@/engine/Engine');
          const nogl = err instanceof NoWebGLError;
          // A day already entered goes straight on to its story in words; otherwise the opening carries on.
          store.set(!nogl ? { status: 'failed' } : queued.current ? { status: 'no-webgl', opening: false } : { status: 'no-webgl' });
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
  const starName = useStore(store, (s) => (s.star?.visiting ? s.star.name : ''));
  const stepped = useStore(store, (s) => !!s.step);
  const drawn = status !== 'no-webgl';
  const map = drawn && !opening && !trip;
  const panelShown = !!panel && !(panel === 'star' && visiting);
  // Desktops keep the bar beside the side panel; below that the bottom sheet takes its place.
  const desk = useMedia(DESK);
  const tab = useMedia(TAB);
  const bar = map && !visiting && (desk || !panelShown);
  // On phones an open sheet and the caption together would leave the map a sliver; the sheet wins.
  const caption = drawn && !opening && !visiting && (tab || !panelShown);

  // The map swings round to each opening screen's view. In an effect, so the screen's layout is in and
  // Earth's place in it known.
  useEffect(() => {
    if (opening) engine.current?.setOpening(opening);
  }, [opening]);

  // Escape skips the trip, closes the panel, then steps off a star. Before the trip, it goes back home.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (opening === 'ask') store.set({ opening: 'home' });
      else if (trip) engine.current?.endTrip();
      else if (panelShown) closePanel(app, visiting);
      else if (visiting) engine.current?.shut();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [app, store, opening, trip, panelShown, visiting]);

  // The map's keys work from anywhere on the page, unless what has focus has a use for them.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const map = engine.current;
      if (!map || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const act = actionFor(e.key, focusOf(e.target));
      if (!act) return;
      e.preventDefault(); // Space and the arrows would scroll
      if (act.do === 'move') map.steerBy(act.move, true);
      else if (e.repeat) return;
      else if (act.do === 'level') !store.get().opening && map.goLevel(act.level);
      else if (store.get().trip) map.endTrip();
      else if (!store.get().opening) map.play();
      else if (store.get().opening === 'home') store.set({ opening: 'ask' });
      else document.querySelector<HTMLFormElement>('[data-ask]')?.requestSubmit();
    };
    const up = (e: KeyboardEvent) => {
      const move = moveFor(e.key);
      if (move) engine.current?.steerBy(move, false);
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
    };
  }, [store]);

  // Controls come and go with what's happening. When the one with focus goes, focus moves to what took its
  // place, so the next Tab carries on from there rather than from the top of the page.
  const scene = opening || (!drawn ? 'words' : trip ? 'trip' : visiting ? 'look-back' : 'map');
  const was = useRef({ scene, panelShown });
  useEffect(() => {
    const from = was.current;
    was.current = { scene, panelShown };
    // A panel sees to itself, and nothing is taken from someone still on the same opening screen.
    if (panelShown || (from.scene === scene && (scene === 'home' || scene === 'ask'))) return;
    const at = document.activeElement, part = at?.closest('[data-scene], [data-panel]');
    const here = document.querySelector<HTMLElement>(`[data-scene="${scene}"]`);
    if (!here || (at && at !== document.body && (!part || part === here))) return;
    // With a mouse about, the question starts in its first date field so typing can begin at once. On touch
    // screens that would throw up the keyboard over the ideas, so it starts at the heading.
    const typing = scene === 'ask' && matchMedia(MOUSE).matches;
    const to =
      from.scene === scene && from.panelShown
        ? here.querySelector<HTMLElement>('[data-opener]')
        : here.querySelector<HTMLElement>(typing ? 'input[data-part]' : '[data-first]');
    (to ?? here).focus({ preventScroll: true });
  }, [scene, panelShown, starName, stepped]);

  const stars = useCallback(() => first.current?.stars.catch(() => fetch(FIRST.stars).then((r) => r.arrayBuffer())) ?? Promise.reject(new Error('no star file')), []);

  return (
    <AppContext.Provider value={app}>
      <MotionConfig reducedMotion="user">
        <canvas
          id="sky"
          ref={canvas}
          role="application"
          tabIndex={map || trip ? 0 : -1}
          hidden={!drawn}
          data-ready={status === 'ready' || undefined}
          className="opacity-0 transition-opacity duration-slow ease-out not-data-dim:data-ready:opacity-100"
          aria-label="Map from Earth to the Milky Way"
          aria-describedby="sky-keys"
        />
        <p id="sky-keys" hidden>
          Arrow keys turn it, plus and minus zoom, and 1 to 5 go to Earth, the planets, the stars, the Milky Way and the universe. “Read your light in words” tells the same story as text.
        </p>
        <canvas id="fade" ref={fade} width={0} height={0} aria-hidden="true" />
        <div id="tags" ref={labels} aria-hidden="true" />
        <Ahead />
        <AnimatePresence>{opening && status === 'loading' && <Loading key="loading" />}</AnimatePresence>
        {!drawn && <Still />}
        {/* Says each new caption aloud in a screen reader. */}
        <p ref={live.voiceRef} role="status" className="sr-only" />
        {/* Home names itself in its heading; the question has the wordmark, as the way back. */}
        <AnimatePresence>{opening === 'ask' && <OpeningMark key="mark" />}</AnimatePresence>
        {/* Both at once, not one after the other: Earth moves straight to its place for the next one. */}
        <AnimatePresence>
          {opening === 'home' && <Home key="home" />}
          {opening === 'ask' && <Ask key="ask" />}
        </AnimatePresence>
        {scene === 'words' && <WordsPage stars={stars} />}
        <AnimatePresence>{caption && <Caption key="caption" trip={trip} />}</AnimatePresence>
        <AnimatePresence>{trip && <Skip key="skip" />}</AnimatePresence>
        <AnimatePresence>{bar && <Bar key="bar" panelOpen={panelShown} />}</AnimatePresence>
        {drawn && !opening && <Panel visiting={visiting} />}
        <AnimatePresence>{map && visiting && <LookBack key="look-back" />}</AnimatePresence>
        <AnimatePresence>{status === 'lost' && <Lost key="lost" />}</AnimatePresence>
      </MotionConfig>
    </AppContext.Provider>
  );
}
