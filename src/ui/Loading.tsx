// While the map loads: a thin ring exactly where Earth's edge will be, drawn round as the files arrive.
// Earth then fades in inside it.
import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { earthRadius, freeSpace } from '@/space';
import { useApp } from './context';
import { DURATION, EASE_OUT } from './tokens';

/** Gap between Earth's edge and the ring, so its air has room. */
const GAP = 1.06;

/** Keep an element over the spot where the opening's Earth is, sized to it times `scale`. */
export function useOverEarth<E extends HTMLElement>(scale: number) {
  const { live } = useApp();
  const ref = useRef<E>(null);
  useEffect(() => {
    const el = ref.current!;
    const place = () => {
      const free = freeSpace(live.occluders, innerWidth, innerHeight), d = 2 * scale * earthRadius(free, innerHeight);
      el.style.width = el.style.height = d.toFixed(1) + 'px';
      el.style.left = (innerWidth / 2 + free.x - d / 2).toFixed(1) + 'px';
      el.style.top = (innerHeight / 2 + free.y - d / 2).toFixed(1) + 'px';
      el.style.visibility = 'visible';
    };
    const ro = new ResizeObserver(place);
    const watch = () => {
      ro.disconnect();
      ro.observe(document.documentElement);
      for (const e of live.occluders) ro.observe(e);
    };
    watch();
    const stop = live.watch(watch);
    return () => {
      stop();
      ro.disconnect();
    };
  }, [live, scale]);
  return ref;
}

export function Loading() {
  const { live } = useApp();
  const ref = useOverEarth<HTMLDivElement>(GAP);
  return (
    <motion.div
      ref={ref}
      className="pointer-events-none invisible fixed z-map"
      initial={{ opacity: 0 }}
      // A quick connection or a second visit is over before it would be worth showing.
      animate={{ opacity: 1, transition: { duration: DURATION.slow, delay: DURATION.calm } }}
      exit={{ opacity: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } }}
    >
      <div ref={live.progressRef} role="progressbar" aria-label="Loading the map" aria-valuemin={0} aria-valuemax={100}>
        {/* Sized in percentages, so the line keeps its thickness and its dashes their length at any size. */}
        <svg aria-hidden="true" className="absolute inset-0 size-full -rotate-90 overflow-visible" fill="none">
          <circle cx="50%" cy="50%" r="50%" className="stroke-line" />
          <circle cx="50%" cy="50%" r="50%" pathLength="1" className="load stroke-soft" strokeWidth="1.5" />
        </svg>
      </div>
    </motion.div>
  );
}
