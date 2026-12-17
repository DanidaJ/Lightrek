// The first screen: Earth turning slowly behind one question, one date field and one button.
// A returning visitor finds their date already filled in.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { dateProblem, fromDate, toDate, type Parts } from '@/astro/dateEntry';
import { DateField, EMPTY } from './DateField';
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
  const typed = useRef(false);
  const occlude = useOcclude<HTMLFormElement>();

  // Saved moments arrive after the first render (the page is static); fill them in unless the reader has started typing.
  useEffect(() => {
    if (saved && !typed.current) setParts(fromDate(saved));
  }, [saved]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    setTried(true);
    const date = toDate(parts);
    if (!date || dateProblem(parts)) return;
    if (status !== 'ready') setWaiting(true);
    app.begin(date);
  };

  const broken = status === 'failed' || status === 'no-webgl';

  return (
    <motion.main
      className="pointer-events-none fixed inset-0 z-chrome flex h-screen-d flex-col px-safe pt-safe pb-safe"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: DURATION.calm, ease: EASE_OUT } }}
      transition={{ duration: DURATION.slow, ease: EASE_OUT }}
    >
      <Wordmark />
      <form
        ref={occlude}
        data-occlude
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
        <Button kind="primary" type="submit" className="mt-3 w-full tab:w-auto tab:px-6" disabled={waiting || broken}>
          {waiting ? 'Loading the stars…' : 'Follow my light'}
        </Button>
        <p className="mt-3 text-caption text-faint on-sky">
          {status === 'no-webgl'
            ? 'This map needs WebGL, which this browser has switched off.'
            : status === 'failed'
              ? 'Part of the map didn’t load. Refresh the page to try again.'
              : 'Your date stays on this device.'}
        </p>
      </form>
    </motion.main>
  );
}
