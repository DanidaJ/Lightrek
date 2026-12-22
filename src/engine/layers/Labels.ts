import { Vector3, type Quaternion } from 'three';
import { GC, armAt, rd, type Vec3 } from '@/astro/frames';
import { CLUSTERS, EDGE, GALAXIES, MAGELLANIC, farAt } from '@/astro/beyond';
import { VOYAGER_LAUNCHED } from '@/astro/ephemeris';
import { earthAsSeen } from '@/astro/lookback';
import { FAMOUS } from '@/astro/stars';
import { AU, MOMENT_COLOURS, RE } from '@/astro/units';
import { nf, plural, said } from '@/astro/wording';
import type { Ring } from './Rings';
import { ORIGIN, type Star, type World } from '../world';

/** A screen position, with an optional gap between the point and the label's left edge. */
type At = [number, number, number?] | null;
type Box = [number, number, number, number];

/** One label element, with its measured size cached. */
class Tag {
  w = 0;
  h = 0;
  text = '';
  /** Showing (fading in or fully in), as opposed to fading out or gone. */
  on = false;
  constructor(readonly el: HTMLDivElement) {}
}

/** Extra room a hidden label needs before it comes back, so two labels near a tie don't flicker. */
const CLEAR = 5;

type Fixed = { tag: Tag; p: Vec3; a: number; b: number; star?: Star; voyager?: boolean; wide?: boolean };
type RingLabel = { tag: Tag; ring: Ring };
/** Labels after the moments, in priority order: bodies, the galaxy's parts, distance rings, star names. */
type Entry = Fixed | RingLabel;

export type LabelContext = {
  /** Interface boxes labels must not cover, in screen pixels. */
  boxes(): Box[];
  /** Camera distance for the Earth view, to keep the birthday label off Earth early in the trip. */
  earthD(): number;
  /** True while the trip is riding out. */
  riding(): boolean;
  /** True before the trip, while Earth is all there is to see and needs no name. */
  opening(): boolean;
  /** Whether the star card is open. */
  starCard(): boolean;
};

/**
 * Labels are plain DOM elements moved with transforms. They're placed in priority order: the star
 * you picked, Earth, "You are here", the moments, the Sun and planets, the galaxy's parts, distance
 * rings and then star names. A label that would overlap the interface or a label placed before it
 * fades out where it is, and a hidden one needs a little more room than that before it fades back.
 */
export class Labels {
  private moments: Tag[] = [];
  private pick!: Tag;
  private home!: Tag;
  private here!: Fixed;
  private entries: Entry[] = [];
  private readonly q = new Vector3();
  private readonly p = new Vector3();
  private readonly rg = new Vector3();
  private readonly up = new Vector3();
  private readonly rp = new Vector3();

  constructor(
    private readonly w: World,
    private readonly root: HTMLElement,
    private readonly ring: { rings: Ring[]; q: Quaternion },
    private readonly bodies: { name: string; p: Vec3; moon: boolean }[],
    private readonly ctx: LabelContext,
  ) {}

  private els: HTMLElement[] = [];

  private tag(cls: string, text = ''): Tag {
    const e = document.createElement('div');
    e.className = cls ? 'tag ' + cls : 'tag';
    e.textContent = text;
    this.root.append(e);
    this.els.push(e);
    return new Tag(e);
  }

  /** Remove this instance's labels, leaving anything else in the layer alone. */
  clear(): void {
    for (const e of this.els) e.remove();
    this.els = [];
  }

  /** Rebuild every label, for a new set of moments. */
  build(): void {
    const w = this.w;
    this.clear();
    this.moments = w.moments.map((m, i) => {
      const t = this.tag('me');
      t.el.style.setProperty('--c', MOMENT_COLOURS[i]!);
      if (m.photoUrl) {
        const im = new Image();
        im.src = m.photoUrl;
        im.alt = '';
        im.onload = () => (t.w = 0);
        t.el.append(im);
      }
      t.el.append(document.createElement('span'));
      return t;
    });
    this.pick = this.tag('pick');
    this.home = this.tag('pick');
    const G = (n: string, p: Vec3, a: number, b: number, c = 'body', o: Partial<Fixed> = {}): Fixed => ({ tag: this.tag(c, n), p, a, b, ...o });
    this.here = G('You are here', ORIGIN, 1100, Infinity, 'here', { wide: true });
    this.entries = [
      G('Sun', w.sunP, 0.02 * AU, 2500 * AU, 'body', { wide: true }),
      ...this.bodies.map((b) => (b.moon ? G('Moon', b.p, 0.0004 * AU, 0.05 * AU) : G(b.name, b.p, 0.02 * AU, 700 * AU))),
      G('Voyager 1', w.voy, 150 * AU, 9000 * AU, 'body', { voyager: true }),
      G('Oort cloud, predicted', rd(40, 55, 9000 * AU), 0.14, 3, ''),
      // Set on the galaxy's bright light, so these get a faint backing as well as the halo.
      G('Galactic centre', GC, 14000, 1.2e6, 'body far'),
      G('Perseus Arm', armAt(9.95, -42), 26000, 8e5, 'far'),
      G('Sagittarius Arm', armAt(7.03, 62), 26000, 8e5, 'far'),
      G('Scutum–Centaurus Arm', armAt(4.96, -95), 26000, 8e5, 'far'),
      G('Outer Arm', armAt(14.1, 38), 26000, 8e5, 'far'),
      ...MAGELLANIC.map((m, i) => G(m.name, farAt(m), i ? 1e5 : 60000, 3e6, 'far')),
      // Beyond: each named once it's far enough off to share the view with others, until they crowd together.
      ...[...GALAXIES, ...CLUSTERS].map((f) => G(f.name, farAt(f), f.d / 14, f.d * 22, 'far')),
      G('Edge of the observable universe', rd(0, 20, EDGE), 7e9, Infinity, 'far'),
    ];
    for (const ring of this.ring.rings) this.entries.push({ tag: this.tag('ring'), ring });
    for (const n of FAMOUS) {
      const s = w.named.find((x) => x.name === n);
      if (s) this.entries.push({ tag: this.tag('', n), p: s.p, star: s, a: 1.5, b: 1100 });
    }
  }

  /** Forget measured sizes, after fonts load. */
  remeasure(): void {
    for (const t of [...this.moments, ...this.entries.map((f) => f.tag)]) t.w = 0;
    if (this.here) this.here.tag.w = 0;
    if (this.pick) this.pick.w = this.home.w = 0;
  }

  private proj(p: Vec3): At {
    const q = this.q.copy(p).project(this.w.cam);
    return q.z < 1 && q.z > -1 ? [((q.x + 1) / 2) * this.w.W, ((1 - q.y) / 2) * this.w.H] : null;
  }

  draw(): void {
    const w = this.w, D = w.D, W = w.W, H = w.H, cam = w.cam;
    const boxes = this.ctx.boxes();
    /** Fade a label out, where it last was or at (x, y) so it keeps moving with the scene as it goes. */
    const hide = (t: Tag, x?: number, y?: number) => {
      if (t.on) {
        t.on = false;
        t.el.classList.remove('on');
      }
      if (x !== undefined && y !== undefined) move(t, x, y);
      return false;
    };
    const move = (t: Tag, x: number, y: number) => {
      const s = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      if (t.el.style.transform !== s) t.el.style.transform = s;
    };
    const put = (t: Tag, c: At, force = false, center = false): boolean => {
      if (!c) return hide(t);
      const e = t.el;
      if (!t.w || t.text !== e.textContent) {
        t.text = e.textContent ?? '';
        t.w = e.offsetWidth;
        t.h = e.offsetHeight;
      }
      let x = center ? c[0] - t.w / 2 : c[0] + (c[2] || 11);
      let y = e.querySelector('img') && !w.visiting ? c[1] - t.h : c[1] - t.h / 2;
      if (force) {
        x = Math.max(8, Math.min(W - t.w - 8, x));
        y = Math.max(8, y);
      }
      const m = t.on ? 0 : CLEAR;
      const b: Box = [x - 3 - m, y - 2 - m, x + t.w + 3 + m, y + t.h + 2 + m];
      if (b[0] < 0 || b[2] > W || b[1] < 0 || b[3] > H || boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return hide(t, x, y);
      boxes.push([x - 3, y - 2, x + t.w + 3, y + t.h + 2]);
      // Move first, then fade in: a label never slides in from where it last was.
      move(t, x, y);
      if (!t.on) {
        t.on = true;
        e.classList.add('on');
      }
      return true;
    };

    this.rg.setFromMatrixColumn(cam.matrixWorld, 0);
    this.up.setFromMatrixColumn(cam.matrixWorld, 1);
    const picked = w.picked;
    const map = D > 1 && D < 2500;
    const hp = this.proj(w.at(ORIGIN, this.p));
    // Standing on the star, its name is in the sentence; the label there is the birthday's light, just short of it.
    const pk = !!picked && this.ctx.starCard() && map && !w.visiting;
    const text = (t: Tag, s: string) => {
      if (t.el.textContent !== s) t.el.textContent = s;
    };
    text(this.pick, pk ? picked!.name || 'This star' : '');

    if (w.visiting && picked) {
      text(this.home, earthAsSeen(picked, w.t));
      if (!hp) hide(this.home);
      else [[0, -34], [0, 36], [-118, 0], [-60, -40], [-60, 40]].some(([dx, dy]) => put(this.home, [hp[0] + dx!, hp[1] + dy!], false, true));
    }
    if (pk) put(this.pick, this.proj(w.at(picked!.p, this.p)));
    else hide(this.pick);
    if (!w.visiting) {
      text(this.home, 'Earth');
      if (!this.ctx.opening() && D < 900 && D > 11 * RE && hp) put(this.home, D < 600 * RE ? [hp[0], hp[1], Math.max(11, (RE / D) * H * 1.25)] : hp);
      else hide(this.home);
    }
    const here = this.here;
    if (D < here.a || D > here.b || !hp) hide(here.tag);
    else put(here.tag, [hp[0], hp[1], 18]);

    // Moment labels sit on their shells, the largest first.
    const order = w.moments.map((_, i) => i).sort((a, b) => w.R(b) - w.R(a));
    const AN = [62, -34, 118, -118, 20];
    const solo = this.ctx.riding();
    order.forEach((i, k) => {
      const r = w.R(i), t = this.moments[i]!, f = r / D;
      if (r <= 0 || (f > 0.75 && !w.visiting) || f < 0.035 || (solo && i === 0 && D < this.ctx.earthD() * 1.6) || (w.visiting && picked && r > picked.d)) return hide(t);
      const span = t.el.lastChild!;
      if (span.textContent !== w.moments[i]!.label) span.textContent = w.moments[i]!.label;
      const p = this.p;
      if (w.visiting && picked) w.at(p.copy(picked.p).multiplyScalar(r / picked.d), p);
      else {
        const a = (AN[k]! * Math.PI) / 180, rs = f * Math.sqrt(1 - f * f);
        w.at(ORIGIN, p);
        p.addScaledVector(this.rp.copy(cam.position).sub(p).normalize(), f * f).addScaledVector(this.rg, Math.cos(a) * rs).addScaledVector(this.up, Math.sin(a) * rs);
      }
      put(t, this.proj(p), true, !w.visiting);
    });

    const reach = Math.max(...w.moments.map((_, i) => w.R(i)));
    for (const l of this.entries) {
      if ('ring' in l) {
        const { tag, ring } = l;
        const k = ring.op > 0.5 ? Math.max(1, Math.min(9, Math.round((0.27 * D) / ring.s))) : 0;
        if (!k || w.visiting) {
          hide(tag);
          continue;
        }
        const v = k * (ring.k ?? 0), n = ring.k ? (v >= 1e6 ? said(v) : nf(v)) + ' light-years' : plural(k, ring.n);
        if (tag.el.textContent !== n) tag.el.textContent = n;
        const p = this.p.set(0.5, 0, 0.866).applyQuaternion(this.ring.q).multiplyScalar(k * ring.s);
        put(tag, this.proj(w.at(p, p)));
        continue;
      }
      if (D < l.a || D > l.b || (l.star && l.star === picked && (pk || w.visiting)) || (l.voyager && w.t < VOYAGER_LAUNCHED)) {
        hide(l.tag);
        continue;
      }
      if (l.star) l.tag.el.classList.toggle('dim', l.star.d > reach);
      const c = this.proj(w.at(l.p, this.p));
      if (c && l.wide) c[2] = 18;
      put(l.tag, c);
    }
  }
}

