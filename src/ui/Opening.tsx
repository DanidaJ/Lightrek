// Before the trip, with Earth turning behind. First the home screen: what this is, how far light has got
// since the page opened, and one way in. Then the question: which day to follow, with ideas for one.
// A returning visitor finds their day already filled in.
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent, type Ref } from 'react';
import { motion } from 'motion/react';
import { agoOf, dateTime, dayText, yearOf } from '@/astro/dates';
import { C_KM, WAYMARKS, along, outward } from '@/astro/outward';
import { nf } from '@/astro/wording';
import { FIRST_LABEL, LABEL_MAX } from '@/lightmap';
import { useApp, useOcclude } from './context';
import { BackIcon } from './icons';
import { IDEAS, type Idea } from './ideas';
import { Button, FIELD, Wordmark } from './kit';
import { DURATION, EASE_OUT } from './tokens';
import { useStore } from './useStore';
import { WhenField, toWhen, whenDate, type When } from './WhenField';

/** How often the distance is rewritten (ms): fast enough to look alive, or once a second for reduced motion. */
const TICK = { live: 100, calm: 1000 } as const;

const leave = { opacity: 0, transition: { duration: DURATION.calm, ease: EASE_OUT } } as const;
/** Nothing to subscribe to: whether the code is running never changes once it is. */
const still = () => () => {};
/** A part's place in the home screen's order of arrival. */
const nth = (i: number) => ({ '--i': i }) as CSSProperties;

/** The wordmark, shared by both screens so it stays put while one gives way to the other. */
export function OpeningMark() {
  return (
    <motion.header initial={false} animate={{ opacity: 1 }} exit={leave} className="pointer-events-none fixed top-0 left-0 z-chrome px-safe pt-safe">
      <Wordmark />
    </motion.header>
  );
}

/**
 * Light's way out, a power of ten of seconds to each step: the places it reaches, named above the line with
 * how long light takes to get there below, and the light that left as the page opened, moving out from Earth.
 * Rows of fixed height, so each place's tick crosses the line at its middle.
 */
function Ruler({ dot, lit, marks }: { dot: Ref<HTMLSpanElement>; lit: Ref<HTMLSpanElement>; marks: Ref<HTMLOListElement> }) {
  return (
    <div className="relative mt-6 h-[3.4375rem] w-full text-caption leading-[1.125rem] on-sky tab:mt-8">
      {/* On the narrowest phones the line starts at Earth unnamed, and Andromeda goes without "Galaxy", so nothing collides. */}
      <span aria-hidden className="absolute top-0 left-0 text-soft max-[24rem]:hidden">
        Earth
      </span>
      {/* The line, fading out past the last place: the light goes on. */}
      <div aria-hidden className="absolute inset-x-0 top-[1.6875rem] h-px">
        <span className="absolute inset-0 bg-edge/70 [mask-image:linear-gradient(to_right,#000_82%,transparent)]" />
        <span ref={lit} className="absolute inset-0 origin-left scale-x-0 bg-ink/80 transition-transform duration-100 ease-linear motion-reduce:transition-none" />
        <span ref={dot} className="absolute inset-0 transition-transform duration-100 ease-linear motion-reduce:transition-none">
          <span className="absolute top-1/2 left-0 size-2 -translate-1/2 rounded-full bg-ink shadow-[0_0_0.5rem_0.125rem_color-mix(in_oklab,var(--color-ink)_55%,transparent)]" />
        </span>
      </div>
      <ol ref={marks} aria-label="How long light takes to get there" className="absolute inset-0">
        {WAYMARKS.map((m, i) => (
          <li
            key={m.name}
            // Voyager 1 sits too close to its neighbours on a phone's ruler.
            className={`group absolute top-0 flex -translate-x-1/2 flex-col items-center whitespace-nowrap ${i === 1 ? 'max-tab:hidden' : ''}`}
            style={{ left: `${along(m.s) * 100}%` }}
          >
            <span className="text-soft transition-colors duration-slow group-data-lit:text-ink">
              {m.name.replace(/ Galaxy$/, '')}
              {m.name.endsWith(' Galaxy') && <span className="max-[24rem]:hidden"> Galaxy</span>}
            </span>
            <span aria-hidden className="my-1 h-[0.6875rem] w-px bg-edge transition-colors duration-slow group-data-lit:bg-ink" />
            <span className="text-faint tabular">{m.took}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** How far light has gone since the page opened, and what it has passed, rewritten as it goes. */
function SinceOpened({ shown }: { shown: boolean }) {
  const km = useRef<HTMLSpanElement>(null);
  const past = useRef<HTMLSpanElement>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const lit = useRef<HTMLSpanElement>(null);
  const marks = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const [a, b, d, l] = [km.current!, past.current!, dot.current!, lit.current!];
    const places = [...marks.current!.children];
    const write = () => {
      // The page's clock starts as it starts loading.
      const s = performance.now() / 1000;
      a.textContent = nf(s * C_KM) + ' km';
      const line = outward(s, Date.now());
      if (b.textContent !== line) b.textContent = line;
      const x = along(s);
      d.style.transform = `translateX(${x * 100}%)`;
      l.style.transform = `scaleX(${x})`;
      places.forEach((p, i) => p.toggleAttribute('data-lit', s >= WAYMARKS[i]!.s));
    };
    write();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = setInterval(write, calm ? TICK.calm : TICK.live);
    return () => clearInterval(id);
  }, []);
  // One line each, never wrapping, so the block never changes height and Earth never shifts as digits are added.
  return (
    <div className="rise mt-10 w-full tab:mt-14" style={nth(3)}>
      <div className={`transition-opacity duration-slow ease-out ${shown ? '' : 'opacity-0'}`}>
        <p className="whitespace-nowrap on-sky">
          <span ref={km} className="block font-serif text-headline tabular" />
          <span className="mt-1 block text-caption text-faint">travelled by light since you opened this page</span>
          <span ref={past} className="mt-2 block text-small text-soft" />
        </p>
        <Ruler dot={dot} lit={lit} marks={marks} />
      </div>
    </div>
  );
}

/** The home screen: the idea, the way in, and light leaving Earth as you read, beside Earth at dawn. */
export function Home() {
  const { store } = useApp();
  const status = useStore(store, (s) => s.status);
  /** The page's code is running. Until then the words can be read, but Begin does nothing. False only in the
   *  page's own HTML and as it comes alive: coming back from the question, Begin can take focus straight away. */
  const awake = useSyncExternalStore(still, () => true, () => false);
  const occlude = useOcclude<HTMLElement>();

  return (
    <motion.main
      className="pointer-events-none fixed inset-0 z-chrome flex h-screen-d flex-col px-safe pt-safe pb-safe"
      // In the page's own HTML, so there's something to read before any code has run.
      initial={false}
      animate={{ opacity: 1 }}
      exit={leave}
    >
      <section
        ref={occlude}
        data-occlude
        data-scene="home"
        aria-labelledby="home-title"
        className="pointer-events-auto mt-auto flex w-full max-w-wide flex-col items-start pt-6 dock-bottom desk:my-auto desk:dock-left"
      >
        <hgroup>
          <h1 id="home-title" className="rise font-serif text-hero tracking-tight on-sky">
            Lightrek
          </h1>
          <p className="rise mt-2 font-serif text-lead tracking-tight text-balance on-sky tab:mt-3 tab:text-title" style={nth(1)}>
            Any day, measured in light-years.
          </p>
        </hgroup>
        <Button
          kind="primary"
          data-first
          className="rise mt-6 px-8 tab:mt-8"
          style={awake ? nth(2) : { ...nth(2), opacity: 1 }}
          disabled={!awake}
          onClick={() => store.set({ opening: 'ask' })}
        >
          Begin
        </Button>
        {status === 'no-webgl' || status === 'failed' ? (
          <p aria-live="polite" className="rise mt-8 max-w-measure border-t border-line pt-4 text-small text-soft on-sky tab:mt-10" style={nth(3)}>
            {status === 'failed' ? 'Part of the map didn’t load. Refresh the page to try again.' : 'This browser can’t draw the 3D map, so you’ll get the story in words.'}
          </p>
        ) : (
          <SinceOpened shown={awake} />
        )}
      </section>
    </motion.main>
  );
}

/** Ideas for a day: one's own names the moment, one from history brings its date. */
function Ideas({ name, date, onPick }: { name: string; date: string | null; onPick(i: Idea, on: boolean): void }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-2 text-caption text-soft">
        Ideas
      </p>
      {/* On phones one row that scrolls sideways, so the map keeps its room; wider screens show them all. */}
      <ul data-scroller className="quiet-scroll -mx-edge flex gap-2 overflow-x-auto px-edge tab:mx-0 tab:flex-wrap tab:overflow-visible tab:px-0">
        {IDEAS.map((i) => {
          const on = name === i.label && (!i.date || i.date === date);
          return (
            <li key={i.label} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onPick(i, on)}
                className={`inline-flex min-h-tap cursor-pointer items-center gap-1.5 rounded-full border px-3 text-small whitespace-nowrap transition-colors duration-quick ease-out mouse:min-h-9 ${
                  on ? 'border-ink bg-raised text-ink' : 'border-edge text-soft hover:bg-raised hover:text-ink'
                }`}
              >
                {i.label}
                {i.date && <span className="text-faint tabular">{agoOf(i.date) === null ? yearOf(dateTime(i.date)) : dayText(i.date)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The question: which day, and what happened that day if they'd like to say. */
export function Ask() {
  const app = useApp();
  const saved = useStore(app.store, (s) => s.moments[0]);
  const status = useStore(app.store, (s) => s.status);
  const [when, setWhen] = useState<When>(() => toWhen(saved?.date));
  // A day nobody named is shown as empty, so the hint shows instead.
  const [name, setName] = useState(() => (saved && saved.label !== FIRST_LABEL ? saved.label : ''));
  const [tried, setTried] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const form = useRef<HTMLFormElement | null>(null);
  const occlude = useOcclude<HTMLFormElement>();
  // Kept the same from render to render: a new one each time would take the form off the map's list and
  // put it back on every keystroke, and the map would lay itself out again each time.
  const formRef = useCallback(
    (el: HTMLFormElement | null) => {
      form.current = el;
      return occlude(el);
    },
    [occlude],
  );
  const nameId = useId();

  const date = whenDate(when);
  const chosen = IDEAS.find((i) => i.date && i.date === date && i.label === name);

  const pick = (i: Idea, on: boolean) => {
    if (on) return setName('');
    setName(i.label);
    if (i.date) return setWhen(toWhen(i.date));
    // A day of one's own: on to its date, once the date's fields are the ones showing.
    setWhen((w) => ({ ...w, mode: 'date' }));
    requestAnimationFrame(() => {
      const fields = [...(form.current?.querySelectorAll<HTMLInputElement>('input[data-part]') ?? [])];
      (fields.find((f) => !f.value) ?? fields[0])?.focus();
    });
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (waiting) return;
    setTried(true);
    if (!date) return;
    if (status === 'loading') setWaiting(true);
    app.begin({ date, label: name.trim() || FIRST_LABEL });
  };

  const broken = status === 'failed';

  return (
    <motion.main
      className="pointer-events-none fixed inset-x-0 z-chrome flex below-mark flex-col overflow-y-auto overscroll-contain px-safe pb-safe"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: DURATION.slow, ease: EASE_OUT } }}
      exit={leave}
    >
      {/* Wider from tablets up, so the ideas take fewer rows; it scrolls if a short window still can't hold it. */}
      <form
        ref={formRef}
        data-occlude
        data-ask
        data-scene="ask"
        noValidate
        onSubmit={submit}
        aria-labelledby="ask"
        className="pointer-events-auto mt-auto w-full max-w-measure pt-6 dock-bottom tab:max-w-wide desk:my-auto desk:dock-left"
      >
        <Button kind="quiet" className="-ml-3 px-3" onClick={() => app.store.set({ opening: 'home' })}>
          <BackIcon />
          Back
        </Button>
        <h1 id="ask" data-first tabIndex={-1} className="mt-2 font-serif text-display tracking-tight text-balance outline-none on-sky">
          Choose a day
        </h1>
        <p className="mt-3 max-w-measure text-lead text-soft on-sky">Any day from the formation of Earth to today: yours, someone else’s, or one from history.</p>
        <div className="mt-5">
          <WhenField value={when} onChange={setWhen} legend="The day" showProblem={tried} onEnter={() => submit()} />
        </div>
        <label htmlFor={nameId} className="mt-3 mb-2 flex items-baseline gap-2 text-caption text-soft">
          What happened? <span className="text-faint">Optional</span>
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          maxLength={LABEL_MAX}
          placeholder="The day we met"
          autoComplete="off"
          enterKeyHint="go"
          className={`${FIELD} max-w-measure`}
        />
        <div className="mt-4">
          <Ideas name={name} date={date} onPick={pick} />
          {/* What a day from history means here: its light, not the thing itself. */}
          <p aria-live="polite" className="mt-3 max-w-measure text-caption text-soft on-sky empty:mt-0">
            {chosen?.note?.(Date.now())}
          </p>
        </div>
        <Button kind="primary" type="submit" className="mt-6 w-full tab:w-auto tab:px-6" disabled={broken} aria-disabled={waiting || undefined}>
          {waiting && !broken ? (
            <>
              Loading the stars <span ref={app.live.percentRef} className="tabular" />
            </>
          ) : (
            'Follow the light'
          )}
        </Button>
        <p aria-live="polite" className="mt-3 text-caption text-faint on-sky">
          {status === 'no-webgl'
            ? 'This browser can’t draw the 3D map, so you’ll get the story in words. Your date stays on this device.'
            : status === 'failed'
              ? 'Part of the map didn’t load. Refresh the page to try again.'
              : 'Your date stays on this device.'}
        </p>
      </form>
    </motion.main>
  );
}
