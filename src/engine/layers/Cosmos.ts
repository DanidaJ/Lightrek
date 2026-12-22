import { Color, DoubleSide, Mesh, ShaderMaterial, SphereGeometry, type Points } from 'three';
import { CLUSTERS, EDGE, GALAXIES, farAt, type FarThing } from '@/astro/beyond';
import { GC, GX, GY, GZ, type Vec3 } from '@/astro/frames';
import { lg, mix, ss } from '@/astro/math';
import { lcg } from '../rng';
import { COSMOS_VERT, EDGE_FRAG, EDGE_VERT, GALAXY_FRAG } from '../shaders';
import { ADD, ORIGIN, V, type World } from '../world';
import { cloud } from './Stars';

/** A clump of galaxies the web is strung between: where it is, how many it holds, and how widely they spread (light-years). */
type Node = { p: Vec3; rich: number; s: number };

/**
 * The universe at one scale. Galaxies are scattered through a sphere `R` light-years round Earth: in
 * clumps, along filaments between neighbouring clumps, and thinly everywhere else. Each band shows over
 * its own range of camera distances, so the view never holds more points than it can show.
 */
type Band = {
  R: number;
  /** Points at the high tier, and clumps besides the real ones. */
  n: number;
  nodes: number;
  /** Camera distances (light-years) it fades in over, and out over. */
  in: [number, number];
  out?: [number, number];
  /** Brightness of a point, and its size in light-years, so near ones grow. */
  lum: number;
  sz: number;
  seed: number;
  /** Real clumps the web is anchored on. */
  real?: () => Node[];
};

const at = (f: FarThing): Node => ({ p: farAt(f), rich: f.members ?? 30, s: f.size / 5 });
/** Groups near the Local Group: real places, with about this many galaxies each. */
const groups = (): Node[] =>
  GALAXIES.filter((g) => g.d > 5e6).map((g) => ({ p: farAt(g), rich: 20, s: 1.2e6 }));

const BANDS: readonly Band[] = [
  { R: 1.2e8, n: 30_000, nodes: 160, in: [1.5e6, 6e6], out: [1.5e8, 6e8], lum: 0.75, sz: 1.2e5, seed: 11, real: () => [...groups(), ...CLUSTERS.filter((c) => c.d < 1e8).map(at)] },
  { R: 2e9, n: 100_000, nodes: 900, in: [4e7, 2e8], out: [2.5e9, 8e9], lum: 0.65, sz: 1.2e6, seed: 12, real: () => CLUSTERS.filter((c) => c.kind !== 'void').map(at) },
  { R: 1.5e10, n: 100_000, nodes: 2500, in: [1.5e9, 6e9], out: [2e10, 6e10], lum: 0.65, sz: 1e7, seed: 13 },
  { R: EDGE, n: 60_000, nodes: 1500, in: [1.2e10, 4e10], lum: 0.7, sz: 5e7, seed: 14 },
];

/** Empty regions left empty: the Boötes Void. */
const VOIDS = CLUSTERS.filter((c) => c.kind === 'void').map((v) => ({ p: farAt(v), r: v.size / 2 }));

/** Fade for camera distance D in log space: in over [a, b], out over [c, d]. */
const fade = (L: number, i: [number, number], o?: [number, number]) => ss(lg(i[0]), lg(i[1]), L) * (o ? 1 - ss(lg(o[0]), lg(o[1]), L) : 1);

/** Linear colours: a spiral's blue-white disc and an old warm core. */
const BLUE = [0.6, 0.7, 1] as const, WARM = [1, 0.82, 0.62] as const;

/** Arrays a cloud of points is made from, filled in turn. */
class Fill {
  readonly pos: Float32Array;
  readonly col: Float32Array;
  readonly sz: Float32Array;
  i = 0;
  constructor(readonly n: number) {
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.sz = new Float32Array(n);
  }
  put(p: Vec3, c: readonly number[], k: number, s: number): void {
    const i = this.i++;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.col.set([c[0]! * k, c[1]! * k, c[2]! * k], i * 3);
    this.sz[i] = s;
  }
}

/**
 * Everything beyond the Milky Way. The galaxies named on the map are drawn where they are, at their real
 * size and tilt; so is the Milky Way itself, once its own picture is too small to see. The web of
 * galaxies around them is an illustration, strung between the real clusters and leaving the Boötes Void
 * empty. Further out than any survey reaches it carries on, the same everywhere, to the edge of what can
 * be seen at all.
 */
export class Cosmos {
  private readonly u = { uT: { value: V() }, uI: { value: 1 }, uP: { value: 1 }, uS: { value: 965 } };
  private readonly fades: { pts: Points; a: { value: number }; f: (L: number) => number }[] = [];
  private readonly edge: Mesh<SphereGeometry, ShaderMaterial>;
  /** What is still to be made: one piece at a time, so no frame waits long. */
  private todo: (() => void)[];

  constructor(private readonly w: World) {
    this.edge = new Mesh(
      new SphereGeometry(1, 96, 64),
      new ShaderMaterial({ ...ADD, side: DoubleSide, uniforms: { c: { value: new Color('#ff9466') }, o: { value: 0 } }, vertexShader: EDGE_VERT, fragmentShader: EDGE_FRAG }),
    );
    this.edge.frustumCulled = false;
    this.edge.visible = false;
    w.scene.add(this.edge);
    this.todo = [() => this.named(), ...BANDS.map((b) => () => this.band(b))];
  }

  /** Make the next piece. Returns true once there's nothing left to make. */
  build(): boolean {
    this.todo.shift()?.();
    return !this.todo.length;
  }

  private add(f: Fill, a: (L: number) => number): void {
    const uA = { value: 0 };
    const mat = new ShaderMaterial({ ...ADD, uniforms: { ...this.u, uA }, vertexShader: COSMOS_VERT, fragmentShader: GALAXY_FRAG });
    const pts = cloud(this.w, f.pos.subarray(0, f.i * 3), { col: f.col.subarray(0, f.i * 3), sz: f.sz.subarray(0, f.i) }, mat);
    pts.visible = false;
    this.fades.push({ pts, a: uA, f: a });
  }

  /** The named galaxies, and the Milky Way as it looks from millions of light-years away. */
  private named(): void {
    const share = this.w.tier.points, rnd = lcg(21);
    const gau = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;
    const list = GALAXIES.map((g) => ({ g, n: Math.round(Math.min(2800, 800 + g.size / 90) * share) }));
    const named = new Fill(list.reduce((s, x) => s + x.n, 0));
    for (const { g, n } of list) this.galaxy(named, g, farAt(g), n, rnd, gau);
    this.add(named, (L) => ss(lg(1.2e5), lg(6e5), L) * (1 - ss(lg(2e8), lg(1e9), L)));
    const n = Math.round(2600 * share), home = new Fill(n);
    this.galaxy(home, { name: 'Milky Way', the: '', ra: 0, dec: 0, d: 0, kind: 'spiral', size: 100_000 }, GC, n, rnd, gau, [GX, GY, GZ]);
    this.add(home, (L) => ss(lg(3e6), lg(2e7), L) * (1 - ss(lg(2e8), lg(1e9), L)));
  }

  /** One galaxy's points: a spiral's disc and bulge, or an elliptical's round glow. `axes` puts a disc's plane where it really lies. */
  private galaxy(f: Fill, g: FarThing, c: Vec3, n: number, rnd: () => number, gau: () => number, axes?: [Vec3, Vec3, Vec3]): void {
    const S = g.size;
    if (g.kind === 'elliptical') {
      for (let i = 0; i < n; i++) {
        const r = S / 7;
        f.put({ x: c.x + gau() * r, y: c.y + gau() * r * 0.8, z: c.z + gau() * r * 0.75 }, WARM, 0.28 * (0.5 + rnd()), S / 18);
      }
      return;
    }
    // The disc's axes: its long axis on the sky, across it, and its pole, from the tilt and position angle.
    let [a, b, N] = axes ?? [ORIGIN, ORIGIN, ORIGIN];
    if (!axes) {
      const los = V(c.x, c.y, c.z).normalize();
      const north = V(0, 1, 0).addScaledVector(los, -los.y).normalize();
      const east = V().crossVectors(north, los).normalize();
      const pa = ((g.pa ?? 0) * Math.PI) / 180, tilt = ((g.tilt ?? 0) * Math.PI) / 180;
      const major = north.clone().multiplyScalar(Math.cos(pa)).addScaledVector(east, Math.sin(pa));
      const minor = north.clone().multiplyScalar(-Math.sin(pa)).addScaledVector(east, Math.cos(pa));
      const pole = los.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(minor, Math.sin(tilt));
      [a, b, N] = [major, V().crossVectors(pole, major), pole];
    }
    const h = S / 8; // the disc's scale length: nearly all of it lies within half its size
    for (let i = 0; i < n; ) {
      if (rnd() < 0.2) {
        const s = S * 0.035;
        f.put({ x: c.x + gau() * s, y: c.y + gau() * s, z: c.z + gau() * s }, WARM, 0.32 * (0.5 + rnd()), S / 30);
        i++;
        continue;
      }
      const r = Math.min(S * 0.62, -h * Math.log(1 - rnd() * 0.999)), t = rnd() * Math.PI * 2;
      // Two arms winding out: points between them are mostly turned away.
      if (rnd() > 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(2 * (t - 2.4 * Math.log(r / h + 0.3))))) continue;
      const x = Math.cos(t) * r, y = Math.sin(t) * r, z = gau() * S * 0.006, k = Math.exp(-r / h);
      f.put(
        { x: c.x + a.x * x + b.x * y + N.x * z, y: c.y + a.y * x + b.y * y + N.y * z, z: c.z + a.z * x + b.z * y + N.z * z },
        [mix(BLUE[0], WARM[0], k), mix(BLUE[1], WARM[1], k), mix(BLUE[2], WARM[2], k)],
        0.22 * (0.4 + rnd()),
        S / 18,
      );
      i++;
    }
  }

  /** One band of the web: clumps, the filaments between them, and a thin scatter. */
  private band(B: Band): void {
    const rnd = lcg(B.seed), share = this.w.tier.points;
    const gau = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;
    const inSphere = (R: number): Vec3 => {
      for (;;) {
        const p = { x: rnd() * 2 - 1, y: rnd() * 2 - 1, z: rnd() * 2 - 1 };
        const q = p.x * p.x + p.y * p.y + p.z * p.z;
        if (q <= 1 && q > 1e-6) return { x: p.x * R, y: p.y * R, z: p.z * R };
      }
    };
    const empty = (p: Vec3) => VOIDS.some((v) => Math.hypot(p.x - v.p.x, p.y - v.p.y, p.z - v.p.z) < v.r);
    const gap = (1.61 * B.R) / Math.cbrt(B.nodes);
    const real = B.real?.() ?? [], nodes = [...real];
    while (nodes.length < real.length + B.nodes) {
      const p = inSphere(B.R);
      if (empty(p) || Math.hypot(p.x, p.y, p.z) < gap * 0.3) continue;
      const rich = 4 + 260 * rnd() ** 7;
      nodes.push({ p, rich, s: gap * 0.05 * Math.cbrt(rich / 30) });
    }
    // Each clump joined to its three nearest, unless they're far apart.
    const edges: [Node, Node, number][] = [];
    const seen = new Set<string>();
    nodes.forEach((a, i) => {
      const near = nodes
        .map((b, j) => ({ j, d: Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y, a.p.z - b.p.z) }))
        .filter((x) => x.j !== i && x.d < gap * 2.2)
        .sort((x, y) => x.d - y.d)
        .slice(0, 3);
      for (const { j, d } of near) {
        const key = i < j ? i + ':' + j : j + ':' + i;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push([a, nodes[j]!, d]);
      }
    });
    const pick = <T>(xs: T[], weight: (x: T) => number) => {
      const cdf: number[] = [];
      let s = 0;
      for (const x of xs) cdf.push((s += weight(x)));
      return () => {
        const u = rnd() * s;
        let a = 0, b = cdf.length - 1;
        while (a < b) {
          const m = (a + b) >> 1;
          if (cdf[m]! < u) a = m + 1;
          else b = m;
        }
        return xs[a]!;
      };
    };
    const node = pick(nodes, (x) => x.rich), edge = pick(edges, (e) => e[2]);
    const n = Math.round(B.n * share), f = new Fill(n);
    for (let tries = 0; f.i < n && tries < n * 4; tries++) {
      const u = rnd();
      let p: Vec3, warm: number;
      if (u < 0.28) {
        const c = node();
        p = { x: c.p.x + gau() * c.s, y: c.p.y + gau() * c.s, z: c.p.z + gau() * c.s };
        warm = 0.75;
      } else if (u < 0.86 && edges.length) {
        const [a, b, d] = edge(), k = rnd(), s = d * 0.035 + gap * 0.01;
        p = { x: mix(a.p.x, b.p.x, k) + gau() * s, y: mix(a.p.y, b.p.y, k) + gau() * s, z: mix(a.p.z, b.p.z, k) + gau() * s };
        warm = 0.4;
      } else {
        p = inSphere(B.R);
        warm = 0.3;
      }
      const r = Math.hypot(p.x, p.y, p.z);
      if (r > B.R || empty(p)) continue;
      // Thinning out towards the band's edge, so no band ends in a hard sphere.
      const k = B.lum * (0.35 + 0.65 * rnd()) * (1 - ss(B.R * 0.65, B.R, r));
      const c = rnd() < warm ? WARM : BLUE;
      f.put(p, c, k, B.sz * (0.6 + 0.8 * rnd()));
    }
    this.add(f, (L) => fade(L, B.in, B.out));
  }

  update(): void {
    const { w, u } = this;
    u.uT.value.copy(w.tgt);
    u.uI.value = w.inv;
    u.uP.value = w.dpr * Math.max(0.85, Math.min(1.15, w.H / 800));
    u.uS.value = 1.207 * 800;
    for (const x of this.fades) {
      x.a.value = x.f(w.L);
      x.pts.visible = x.a.value > 0.002;
    }
    const o = 0.55 * ss(lg(6e9), lg(4e10), w.L);
    this.edge.visible = o > 0.002;
    if (!this.edge.visible) return;
    w.at(ORIGIN, this.edge.position);
    this.edge.scale.setScalar(EDGE * w.inv);
    this.edge.material.uniforms.o!.value = o;
  }
}
