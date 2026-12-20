// The first screen: Earth turning slowly behind one question, one date field and one button.
// A returning visitor finds their date already filled in.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { dateProblem, fromDate, toDate, type Parts } from '@/astro/dateEntry';
import { DateField, EMPTY, readDateFields } from './DateField';
import { useApp, useOcclude } from './context';
import { Button, Wordmark } from './kit';
import { DURATION, EASE_OUT } from './tokens';
import { useStore } from './useStore';

export function Opening() {
  const app = useApp();
  const saved = useStore(app.store, (s) => s.moments[0]?.date ?? '');
  const status = useStore(app.store, (s) => s.status);
  const [parts, setParts] = useState<Parts>(EMPTY);
  const [tried, setTried] = useState(false);
  const [waiting, setWaiting] = useState(false);
  /** The page's code is running. Until then the question can be read and the fields filled in, but not sent. */
  const [awake, setAwake] = useState(false);
  const typed = useRef(false);
  const occlude = useOcclude<HTMLFormElement>();

  // Saved moments arrive after the first render (the page is static); fill them in unless the reader has started typing.
  useEffect(() => {
    if (saved && !typed.current) setParts(fromDate(saved));
  }, [saved]);

  // Keep what was typed before the code arrived: React starts from empty fields, and the page may not be.
  useEffect(() => {
    setAwake(true);
    const now = readDateFields(document.querySelector('[data-ask]')!);
    if (!now) return;
    typed.current = true;
    setParts(now);
  }, []);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (waiting) return;
    setTried(true);
    const date = toDate(parts);
    if (!date || dateProblem(parts)) return;
    if (status === 'loading') setWaiting(true);
    app.begin(date);
  };

  const broken = status === 'failed';

  return (
    <motion.main
      className="pointer-events-none fixed inset-0 z-chrome flex h-screen-d flex-col px-safe pt-safe pb-safe"
      // In the page's own HTML, so the question is there to read before any code has run.
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: DURATION.calm, ease: EASE_OUT } }}
    >
      <Wordmark />
      <form
        ref={occlude}
        data-occlude
        data-ask
        data-scene="opening"
        noValidate
        onSubmit={submit}
        aria-labelledby="ask"
        className="pointer-events-auto mt-auto w-full max-w-measure pt-6 dock-bottom desk:my-auto desk:dock-left"
      >
        <h1 id="ask" className="font-serif text-display tracking-tight text-balance on-sky">
          When were you born?
        </h1>
        <p className="mt-3 max-w-measure text-lead text-soft on-sky">Your light left Earth that day and hasn’t stopped. See how far it has gone.</p>
        <div className="mt-6">
          <DateField
            value={parts}
            onChange={(p) => {
              typed.current = true;
              setParts(p);
            }}
            legend="Your birthday"
            showLegend={false}
            forBirthday
            showProblem={tried}
            onEnter={() => submit()}
          />
        </div>
        <Button kind="primary" type="submit" className="mt-3 w-full tab:w-auto tab:px-6" disabled={!awake || broken} style={awake ? undefined : { opacity: 1 }} aria-disabled={waiting || undefined}>
          {waiting && !broken ? (
            <>
              Loading the stars <span ref={app.live.percentRef} className="tabular" />
            </>
          ) : (
            'Follow my light'
          )}
        </Button>
        <p aria-live="polite" className="mt-3 text-caption text-faint on-sky">
          {status === 'no-webgl'
            ? 'This browser can’t draw the 3D map, so you’ll get your light’s story in words. Your date stays on this device.'
            : status === 'failed'
              ? 'Part of the map didn’t load. Refresh the page to try again.'
              : 'Your date stays on this device.'}
        </p>
      </form>
    </motion.main>
  );
}
