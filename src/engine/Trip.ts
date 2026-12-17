import { mix, ss } from '@/astro/math';
import { PACE_END, pace } from '@/astro/pace';
import { LS } from '@/astro/units';
import { GAL_TH, type CameraRig } from './CameraRig';
import { V, type World } from './world';

/** Seconds holding on Earth before the light sets off. */
export const HOLD = 1.6;
const RIDE_END = HOLD + PACE_END; // the paced ride ends here (18.8 s)
const CATCH_UP = 8; // then the clock catches up to today over 8 s
const PULL_BACK = RIDE_END + CATCH_UP; // 26.8 s: the flight out to the galaxy is queued
const LINGER = 10.5; // and the trip ends 10.5 s later

export type TripState = {
  /** performance.now() when the trip began. */
  t0: number;
  /** Camera angle at the start, facing the Sun. */
  th: number;
  /** Seconds from the birthday to now. */
  A: number;
  /** True once the pull-back to the galaxy has begun. */
  out: boolean;
};

/**
 * Ride the birthday's light out: time follows `pace`, the camera frames both Earth and the
 * shell, and after the ride the view pulls back to the whole galaxy.
 * Returns false when the trip is over.
 */
export function ride(trip: TripState, now: number, w: World, rig: CameraRig, steer: boolean): boolean {
  const e = (now - trip.t0) / 1000;
  const T0 = w.times[0]!;
  const L1 = Math.min(trip.A, 9.5e7);
  const view = rig.view;
  if (e < PULL_BACK) {
    const s = e < HOLD ? 0 : e < RIDE_END ? Math.min(L1, pace(e - HOLD)) : L1 + (trip.A - L1) * (1 - (1 - (e - RIDE_END) / CATCH_UP) ** 1.7);
    w.t = T0 + s * 1000;
    const r = s * LS;
    const D0 = rig.levelD('earth');
    const own = Math.sqrt(D0 * D0 + rig.fit(r) ** 2);
    view.D = Math.exp(mix(Math.log(own), Math.log(Math.max(own, rig.fit(w.maxR()))), ss(RIDE_END - 1, PULL_BACK, e)));
    if (steer) {
      view.th += (trip.th + (((GAL_TH - trip.th + 9.4248) % 6.2832) - 3.1416) * ss(3, PULL_BACK, e) - view.th) * 0.08;
      view.ph += (1.12 - view.ph) * 0.01;
    }
  } else if (!trip.out) {
    trip.out = true;
    w.t = Date.now();
    const dth = ((((GAL_TH - view.th + 9.4248) % 6.2832) + 6.2832) % 6.2832) - 3.1416;
    rig.flyFrom(now + 900, 5600, { base: V(), D: rig.levelD('galaxy'), th: GAL_TH, ph: 1.12 }, dth);
  } else {
    w.t = Date.now();
    if (e > PULL_BACK + LINGER) return false;
  }
  return true;
}
