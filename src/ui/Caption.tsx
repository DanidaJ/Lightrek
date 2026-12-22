// The headline and the line under it, which the engine rewrites as the map moves. During the trip it's
// all there is, with the years counting up below, apart from Skip and the sound.
import { motion, useReducedMotion } from 'motion/react';
import { useApp, useOcclude } from './context';
import { BackIcon, SoundIcon } from './icons';
import { Button, IconButton, Wordmark } from './kit';
import { DURATION, EASE_OUT } from './tokens';
import { useStore } from './useStore';

const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: DURATION.calm, ease: EASE_OUT },
} as const;

export function Caption({ trip }: { trip: boolean }) {
  const { store, live } = useApp();
  const calm = useReducedMotion();
  const occlude = useOcclude<HTMLElement>();
  return (
    <motion.header
      {...fade}
      ref={occlude}
      data-occlude
      // The trip is a film: on desktops Earth sits in the middle of the screen with the words over it, and
      // the map only moves aside once there are controls.
      className={`pointer-events-none fixed top-0 left-0 z-chrome w-full pt-safe pr-safe pl-safe dock-top desk:w-auto ${trip ? 'desk:dock-none' : 'desk:dock-left'}`}
    >
      {/* Shown only when reached with the keyboard: a short way to the whole story as text, the first stop after
          the map. It shows over the wordmark, which comes next. */}
      {!trip && (
        <Button onClick={() => store.set({ panel: 'words' })} className="sr-only focus-visible:pointer-events-auto focus-visible:not-sr-only focus-visible:absolute focus-visible:z-10 focus-visible:min-h-tap focus-visible:px-4">
          Read your light in words
        </Button>
      )}
      {/* Padded out and back, so the wordmark's tap area isn't clipped; out of reach while the trip hides it. */}
      <motion.div
        initial={false}
        animate={{ opacity: trip ? 0 : 1, height: trip ? 0 : 'auto' }}
        transition={calm ? { duration: 0 } : fade.transition}
        inert={trip || undefined}
        className="-mx-2 -mt-2.5 overflow-hidden px-2 pt-2.5"
      >
        <Wordmark className="pb-3 tab:pb-4" />
      </motion.div>
      <div className={trip ? 'min-h-caption' : undefined}>
        <div ref={live.captionRef} className="relative max-w-wide desk:w-measure">
          {[0, 1].map((i) => (
            <div key={i} className="words on-sky">
              <h1 className="font-serif text-headline tracking-tight text-balance" />
              <p className="mt-2 text-soft tab:mt-3 tab:text-lead [&_b]:font-medium [&_b]:text-ink" />
            </div>
          ))}
        </div>
        {trip && (
          <p ref={live.ageRef} className="age mt-2 font-serif text-lead tabular on-sky tab:mt-3 tab:text-title" />
        )}
      </div>
    </motion.header>
  );
}

/** The trip's controls: Skip, and sound for those who want it. Taken in steps, also Back and Next. */
export function Skip() {
  const { store, engine, setSound } = useApp();
  const sound = useStore(store, (s) => s.sound);
  const step = useStore(store, (s) => s.step);
  const occlude = useOcclude<HTMLDivElement>();
  const last = !!step && step.at === step.of - 1;
  return (
    <motion.div {...fade} className="pointer-events-none fixed inset-x-0 bottom-0 z-chrome flex justify-center px-safe pb-safe">
      <div
        ref={occlude}
        data-occlude
        data-scene="trip"
        role="group"
        aria-label="The trip"
        tabIndex={-1}
        className="pointer-events-auto flex flex-col items-center gap-2 outline-none dock-bottom"
      >
        {step && (
          <p className="text-small text-soft tabular on-sky">
            <span className="sr-only">Step </span>
            {step.at + 1} of {step.of}
          </p>
        )}
        <div className="flex gap-2">
          {step && (
            <>
              <IconButton label="Back a step" disabled={!step.at} onClick={() => engine.current?.step(step.at - 1)} className="border border-edge bg-panel">
                <BackIcon />
              </IconButton>
              <Button kind="primary" data-first onClick={() => engine.current?.step(step.at + 1)} className="px-6">
                {last ? 'Explore the map' : 'Next'}
              </Button>
            </>
          )}
          {!last && (
            <Button aria-keyshortcuts="Space" onClick={() => engine.current?.endTrip()} className={step ? '' : 'px-6'}>
              Skip
            </Button>
          )}
          <Button aria-pressed={sound} onClick={() => setSound(!sound)}>
            <SoundIcon on={sound} />
            Sound
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
