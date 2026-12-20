// Where the map can't be drawn: a picture of Earth, taken from the map, in the place it would have been.
import { useOverEarth } from './Loading';

/** How much wider the picture is than the Earth in it (scripts/still.ts makes it so). */
export const STILL_ROOM = 1.5;

export function Still() {
  const ref = useOverEarth<HTMLImageElement>(STILL_ROOM);
  return (
    <img
      ref={ref}
      src="/stills/earth.webp"
      alt="Earth from space, the day side bright and city lights showing past the edge of night."
      className="still invisible pointer-events-none fixed z-map max-w-none"
    />
  );
}
