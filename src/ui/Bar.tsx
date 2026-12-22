// After the trip: one compact bar. The four scales always; the time slider from tablet width up; Replay
// on desktops. Everything else is in the panel (a side panel on desktops, a bottom sheet below that).
import type { KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { LEVELS, type Level } from '@/astro/headline';
import { useApp, useOcclude } from './context';
import { MenuIcon, ReplayIcon } from './icons';
import { Button, IconButton } from './kit';
import { DURATION, EASE_OUT, TRAVEL } from './tokens';
import { useStore } from './useStore';

const NAMES: Record<Level, string> = { earth: 'Earth', solar: 'Planets', stars: 'Stars', galaxy: 'Milky Way', universe: 'Universe' };
/** How far the arrow and page keys move the time slider, of its 1000: about a month, and about a year. */
const SLIDE: Record<string, number> = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2, PageDown: -20, PageUp: 20 };

export function Scales({ className = '' }: { className?: string }) {
  const { store, engine } = useApp();
  const level = useStore(store, (s) => s.level);
  // Five scales and the menu share one row on a phone: snug padding, and on the narrowest, smaller type.
  return (
    <div role="group" aria-label="How far out you are" className={`flex ${className}`}>
      {LEVELS.map((l, i) => (
        <button
          key={l}
          type="button"
          data-level={l}
          aria-pressed={level === l}
          aria-keyshortcuts={String(i + 1)}
          onClick={() => engine.current?.goLevel(l)}
          className="min-h-tap flex-1 cursor-pointer rounded-control px-1 text-small whitespace-nowrap text-soft transition-colors duration-quick ease-out hover:text-ink aria-pressed:bg-raised aria-pressed:font-semibold aria-pressed:text-ink max-[22.5rem]:px-0 max-[22.5rem]:text-caption tab:px-3.5 tab:text-body"
        >
          {NAMES[l]}
        </button>
      ))}
    </div>
  );
}

/** The time slider and the date it shows. The engine moves both as time runs. */
export function Time({ className = '' }: { className?: string }) {
  const { store, engine, live } = useApp();
  const isLive = useStore(store, (s) => s.live);
  const slide = (e: KeyboardEvent<HTMLInputElement>) => {
    const by = SLIDE[e.key], el = e.currentTarget;
    if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    el.value = String(Math.max(0, Math.min(1000, Number(el.value) + by)));
    engine.current?.scrub(Number(el.value));
  };
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <input
        type="range"
        min={0}
        max={1000}
        step={0.1}
        defaultValue={800}
        aria-label="Move through time"
        ref={live.scrubRef}
        onKeyDown={slide}
        onChange={(e) => engine.current?.scrub(Number(e.currentTarget.value))}
        className="scrub min-w-24 flex-1"
      />
      <span ref={live.whenRef} className="w-18 shrink-0 text-right text-small font-semibold tabular" aria-live="off" />
      {!isLive && (
        <Button kind="quiet" onClick={() => engine.current?.now()} className="px-3">
          Today
        </Button>
      )}
    </div>
  );
}

export function Bar({ panelOpen }: { panelOpen: boolean }) {
  const { store, engine, live } = useApp();
  const isLive = useStore(store, (s) => s.live);
  const occlude = useOcclude<HTMLDivElement>();
  return (
    <motion.nav
      aria-label="Map controls"
      data-scene="map"
      tabIndex={-1}
      initial={{ opacity: 0, y: TRAVEL.bar }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: TRAVEL.bar }}
      transition={{ duration: DURATION.calm, ease: EASE_OUT }}
      className={`pointer-events-none fixed bottom-0 outline-none left-0 z-chrome flex justify-center px-safe pb-safe transition-[right] duration-calm ease-out ${panelOpen ? 'right-0 desk:right-aside' : 'right-0'}`}
    >
      <div ref={occlude} data-occlude className="pointer-events-auto w-full rounded-panel border border-line bg-panel p-1 dock-bottom tab:w-auto tab:max-w-full">
        {/* Phones have no room for the slider; while the map shows another time, say so here. */}
        {!isLive && (
          <div className="flex items-center justify-between gap-2 border-b border-line pr-1 pb-1 pl-3 tab:hidden">
            <span className="text-small text-soft">
              Showing <span ref={live.whenRef} className="font-semibold text-ink tabular" />
            </span>
            <Button kind="quiet" onClick={() => engine.current?.now()} className="px-3">
              Back to today
            </Button>
          </div>
        )}
        <div className="flex items-center gap-1">
          <Scales className="flex-1 tab:flex-none" />
          <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-line tab:block" />
          <span className="hidden desk:contents">
            <IconButton label="Replay the trip" aria-keyshortcuts="Space" onClick={() => engine.current?.play()}>
              <ReplayIcon />
            </IconButton>
          </span>
          <Time className="hidden w-64 min-w-0 tab:flex desk:w-72" />
          <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-line tab:block" />
          <button
            type="button"
            aria-expanded={panelOpen}
            data-opener
            onClick={() => store.set({ panel: store.get().panel ? null : 'menu' })}
            className="inline-flex min-h-tap shrink-0 cursor-pointer items-center gap-2 rounded-control px-2.5 text-soft tab:px-3 transition-colors duration-quick ease-out hover:bg-raised hover:text-ink aria-expanded:bg-raised aria-expanded:text-ink"
          >
            <MenuIcon />
            <span className="sr-only desk:not-sr-only">Moments and stars</span>
          </button>
        </div>
      </div>
    </motion.nav>
  );
}
