// The headline and the line under it, which the engine rewrites as the map moves. During the trip it's
// all there is, apart from Skip.
import { motion } from 'motion/react';
import { useApp, useOcclude } from './context';
import { Button, Wordmark } from './kit';
import { DURATION, EASE_OUT } from './tokens';

const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: DURATION.calm, ease: EASE_OUT },
} as const;

export function Caption({ trip }: { trip: boolean }) {
  const { live } = useApp();
  const occlude = useOcclude<HTMLElement>();
  return (
    <motion.header
      {...fade}
      ref={occlude}
      data-occlude
      className="pointer-events-none fixed top-0 left-0 z-chrome w-full pt-safe pr-safe pl-safe dock-top desk:w-auto desk:dock-left"
    >
      <motion.div initial={false} animate={{ opacity: trip ? 0 : 1, height: trip ? 0 : 'auto' }} transition={fade.transition} className="overflow-hidden">
        <Wordmark className="pb-3 tab:pb-4" />
      </motion.div>
      <h1 ref={live.headRef} className="max-w-wide font-serif text-headline desk:max-w-measure tracking-tight text-balance on-sky" />
      <p ref={live.subRef} className="mt-2 max-w-wide text-soft desk:max-w-measure on-sky tab:mt-3 tab:text-lead [&_b]:font-medium [&_b]:text-ink" />
    </motion.header>
  );
}

/** The trip's one control. */
export function Skip() {
  const { engine } = useApp();
  const occlude = useOcclude<HTMLDivElement>();
  return (
    <motion.div {...fade} className="pointer-events-none fixed inset-x-0 bottom-0 z-chrome flex justify-center px-safe pb-safe">
      <div ref={occlude} data-occlude className="pointer-events-auto dock-bottom">
        <Button onClick={() => engine.current?.endTrip()} className="px-6">
          Skip
        </Button>
      </div>
    </motion.div>
  );
}
