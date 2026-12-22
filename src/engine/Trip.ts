import { MILKY_WAY } from '@/astro/beyond';
import { beatAt, type Film } from '@/astro/film';
import { mix, ss, turn } from '@/astro/math';
import { GAL_TH, type CameraRig } from './CameraRig';
import { V, type World } from './world';

/** The flight out to the whole galaxy: how long after the pull-back it starts, and how long it takes (ms). */
const PAUSE = 900, FLIGHT = 5600;
/** The galaxy's angle from above. */
const GAL_PH = 1.12;

export type TripState = {
  /** performance.now() when the trip began. */
  t0: number;
  /** Camera angle at the start, facing the Sun. */
  th: number;
  /** The script: clock, passes and captions. */
  film: Film;
  /** True once the pull-back to the galaxy has begun. */
  out: boolean;
  /** How many passes have been sounded. */
  heard: number;
  /** Taken one still at a time: the second it's held at. Null while it plays. */
  held: number | null;
};

/** Seconds into the trip. */
export const elapsed = (trip: TripState, now: number): number => trip.held ?? (now - trip.t0) / 1000;

/** What the light has passed since the last caption. */
export const passed = (trip: TripState, now: number) => beatAt(trip.film, elapsed(trip, now)).marks;

/** The camera's angle `e` seconds in: from facing the Sun round to the galaxy's angle by the pull-back. */
export const heading = (trip: TripState, e: number): number => trip.th + turn(trip.th, GAL_TH) * ss(3, trip.film.pullBack, e);

/**
 * Ride the birthday's light out: the film's clock sets the time, the camera frames both Earth and the
 * shell, and after the ride the view pulls back to the whole galaxy. `steer` is false once someone has
 * turned the camera: the angle is theirs from then on. Returns false when the trip is over; one held at a
 * still never is.
 */
export function ride(trip: TripState, now: number, dt: number, w: World, rig: CameraRig, steer: boolean): boolean {
  const e = elapsed(trip, now), { film } = trip, view = rig.view;
  if (e < film.pullBack) {
    const s = film.since(e);
    w.since(s * 1000);
    const own = Math.hypot(rig.levelD('earth'), rig.fit(w.R(0)));
    view.D = Math.exp(mix(Math.log(own), Math.log(Math.max(own, rig.fit(w.maxR()))), ss(film.rideEnd - 1, film.pullBack, e)));
    if (steer) {
      const still = trip.held !== null;
      view.th += (heading(trip, e) - view.th) * (still ? 1 : 1 - Math.exp(-dt * 5));
      view.ph += (GAL_PH - view.ph) * (still ? 1 : 1 - Math.exp(-dt * 0.6));
    }
    return true;
  }
  w.t = Date.now();
  // Light that has left the Milky Way is seen among the galaxies; the rest, with the whole galaxy.
  const far = w.maxR() > MILKY_WAY.edge, out = far ? 'universe' : 'galaxy';
  if (trip.held !== null) {
    // The last two stills: the stars (or the light, out among the galaxies) as the pull-back begins, and where it ends.
    trip.out = true;
    view.D = rig.levelD(e < film.end ? (far ? 'universe' : 'stars') : out);
    if (steer) Object.assign(view, { th: GAL_TH, ph: GAL_PH });
    return true;
  }
  if (!trip.out) {
    trip.out = true;
    rig.flyFrom(now + PAUSE, FLIGHT, { base: V(), D: rig.levelD(out), th: GAL_TH, ph: GAL_PH }, turn(view.th, GAL_TH));
  }
  return e <= film.end;
}
