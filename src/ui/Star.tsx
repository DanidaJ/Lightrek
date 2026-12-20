// A star: its details in the panel, and the look-back from it, which has a composition of its own
// because it's the view people will keep.
import { motion } from 'motion/react';
import type { StarFacts } from '@/astro/lookback';
import { useApp, useOcclude } from './context';
import { Button, Dot, Wordmark } from './kit';
import { DURATION, EASE_OUT } from './tokens';
import { useStore } from './useStore';

/** When each moment's light reaches this star. */
function Facts({ facts, className = '' }: { facts: StarFacts['facts']; className?: string }) {
  return (
    <ul className={`divide-y divide-line ${className}`}>
      {facts.map((f, i) => (
        <li key={i} className="flex gap-3 py-2.5">
          <Dot colour={f.colour} className="mt-1.5" />
          <p>
            <b className="font-semibold">{f.label}</b>
            {f.text}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** A star picked on the map. */
export function StarView() {
  const { store, engine } = useApp();
  const star = useStore(store, (s) => s.star);
  if (!star) return null;
  return (
    <div>
      <p className="text-soft">{star.distance}</p>
      <p className="mt-3 font-serif text-lead">
        {star.seen} {star.you}
      </p>
      <Facts facts={star.facts} className="mt-3 border-t border-line" />
      <Button kind="primary" className="mt-4 w-full" onClick={() => engine.current?.toggleVisit()}>
        Stand here and look back
      </Button>
    </div>
  );
}

/** Standing on a star: the sentence set large, the map beside or above it. */
export function LookBack() {
  const { store, engine } = useApp();
  const star = useStore(store, (s) => s.star);
  const occlude = useOcclude<HTMLDivElement>();
  if (!star) return null;
  return (
    <motion.section
      aria-label={`Looking back at Earth from ${star.name}`}
      data-scene="look-back"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: DURATION.slow, ease: EASE_OUT }}
      className="pointer-events-none fixed inset-0 z-chrome flex h-screen-d flex-col px-safe pt-safe pb-safe"
    >
      <Wordmark />
      <div ref={occlude} data-occlude className="pointer-events-auto mt-auto max-w-wide dock-bottom desk:dock-left">
        <p className="text-small text-soft on-sky">
          Standing on {star.name} · {star.distance}
        </p>
        <h2 data-first tabIndex={-1} className="mt-2 font-serif text-display tracking-tight text-balance outline-none on-sky tab:mt-3">{star.seen}</h2>
        <p className="mt-2 font-serif text-title text-soft text-balance on-sky tab:mt-3 tab:text-headline">{star.you}</p>
        {/* On phones the sentence and the map are enough; the list of moments would push the map off the screen. */}
        <Facts facts={star.facts} className="mt-5 hidden max-w-measure text-small text-soft on-sky tab:block [&_b]:text-ink" />
        <div className="mt-5 flex flex-wrap gap-2">
          <Button kind="primary" onClick={() => engine.current?.shut()}>
            Back to the whole map
          </Button>
          <Button onClick={() => store.set({ panel: 'find' })}>Another star</Button>
        </div>
      </div>
    </motion.section>
  );
}
