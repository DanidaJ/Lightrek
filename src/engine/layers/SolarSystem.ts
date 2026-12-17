import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Line, Mesh, PlaneGeometry, Points, PointsMaterial, Quaternion,
  RingGeometry, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, Vector3, type Texture,
} from 'three';
import { ECLIPTIC_N, rd, type Vec3 } from '@/astro/frames';
import { PERIODS, helio, moon as geoMoon, skyAt, time, type Planet } from '@/astro/ephemeris';
import { lg, mix, ss } from '@/astro/math';
import { AU, KM, RE, SUN_R, YR } from '@/astro/units';
import { BODY_FRAG, ORBIT_FRAG, ORBIT_VERT, RING_FRAG, RING_VERT, SUN_FRAG, SUN_VERT, WORLD_VERT } from '../shaders';
import { gas, glow, jupiter, rock, saturnRings, skin } from '../textures';
import { lcg } from '../rng';
import { ADD, ORIGIN, V, v3, type World } from '../world';

export type BodyName = Planet | 'Moon';
type Body = { name: BodyName; r: number; px: number; m: Mesh<SphereGeometry, ShaderMaterial>; p: Vector3; w: Vector3; size: number; ring?: Mesh<RingGeometry, ShaderMaterial> };
/** Something drawn larger than life: where it is, the size it wants, and the smallest it may be. */
type Sized = { p: Vector3; want: number; floor: number; size: number };

const BODIES: [BodyName, number, number, Parameters<typeof skin>[0]][] = [
  ['Mercury', 2440, 3.4, rock(158, 146, 134, 0.2)],
  ['Venus', 6052, 5.2, gas([[236, 214, 170], [214, 180, 124]], 7, 0.06)],
  ['Mars', 3390, 4.6, rock(196, 104, 66, 0.22)],
  ['Jupiter', 69911, 11, jupiter],
  ['Saturn', 58232, 9, gas([[236, 216, 170], [206, 178, 124]], 12, 0.04)],
  ['Uranus', 25362, 7, gas([[178, 226, 230], [150, 206, 216]], 4, 0.02)],
  ['Neptune', 24622, 7, gas([[86, 128, 226], [56, 92, 196]], 6, 0.08)],
  ['Moon', 1737, 4.4, rock(172, 170, 166, 0.24)],
];

/** Saturn's rings, inner edge of the C ring to outer edge of the A ring, in Saturn radii. */
const RING_IN = 1.24, RING_OUT = 2.27;
const MOON_POINTS = 121;
const ORBIT_POINTS = 241;
/** Bodies drawn larger than life never grow past this share of the gap to their nearest neighbour. */
const GAP = 0.36;
const SATURN_POLE = v3(rd(40.58, 83.54)).normalize();

/** A line whose buffer is allocated at full size up front, so later updates never outgrow it. */
function line(w: World, n: number, colour: string, opacity: number) {
  const pos = new BufferAttribute(new Float32Array(n * 3), 3);
  const k = new BufferAttribute(new Float32Array(n), 1);
  for (let i = 0; i < n; i++) k.setX(i, i / (n - 1));
  const g = new BufferGeometry();
  g.setAttribute('position', pos);
  g.setAttribute('k', k);
  const m = new ShaderMaterial({ ...ADD, uniforms: { c: { value: new Vector3().setFromColor(new Color(colour)) }, o: { value: opacity }, uNow: { value: 0 } }, vertexShader: ORBIT_VERT, fragmentShader: ORBIT_FRAG });
  const l = new Line(g, m);
  l.frustumCulled = false;
  w.scene.add(l);
  return { l, pos, o: opacity, m };
}

function dust(w: World, n: number, f: () => Vector3, colour: string, size: number) {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) f().toArray(p, i * 3);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p, 3));
  const m = new Points(g, new PointsMaterial({ color: colour, size, sizeAttenuation: false, ...ADD }));
  m.frustumCulled = false;
  w.scene.add(m);
  return m;
}

/** The Sun, planets, Moon, orbits and dust belts, where they were at the instant shown. */
export class SolarSystem {
  private readonly sunGlow: Sprite;
  private readonly bodies: Body[];
  private readonly moon: Body;
  private readonly saturn: Body;
  private readonly sun: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly orbits: (ReturnType<typeof line> & { P: number; start: number })[];
  private readonly moonLine: ReturnType<typeof line>;
  private readonly rocks: Points<BufferGeometry, PointsMaterial>;
  private readonly kuiper: Points<BufferGeometry, PointsMaterial>;
  private readonly oort: Points<BufferGeometry, PointsMaterial>;
  private readonly ringTex = { value: saturnRings() as Texture };
  private moonAt = 0;
  private readonly t0 = performance.now();
  private readonly s = V();
  private readonly e = V();
  private readonly earthW = V();

  constructor(private readonly w: World) {
    this.sunGlow = new Sprite(new SpriteMaterial({ map: glow('255,236,200', 0.11), ...ADD, sizeAttenuation: false }));
    w.scene.add(this.sunGlow);

    const sphere = new SphereGeometry(1, 64, 48);
    this.bodies = BODIES.map(([name, km, px, paint]) => {
      const m = new Mesh(
        sphere,
        new ShaderMaterial({
          uniforms: { m: { value: skin(paint) as Texture }, s: { value: V(1, 0, 0) }, a: { value: 1 }, uRing: { value: 0 }, uRingN: { value: SATURN_POLE }, uRingR: { value: [RING_IN, RING_OUT] }, tRing: this.ringTex },
          transparent: true,
          vertexShader: WORLD_VERT,
          fragmentShader: BODY_FRAG,
        }),
      );
      w.scene.add(m);
      return { name, r: km / KM, px, m, p: V(), w: V(), size: 0 };
    });
    this.moon = this.bodies.find((b) => b.name === 'Moon')!;
    this.saturn = this.bodies.find((b) => b.name === 'Saturn')!;
    this.saturn.m.material.uniforms.uRing!.value = 1;

    const g = new RingGeometry(RING_IN, RING_OUT, 160, 1);
    const p = g.attributes.position!, uv = g.attributes.uv!;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - RING_IN) / (RING_OUT - RING_IN), 0.5);
    const ring = new Mesh(
      g,
      new ShaderMaterial({
        uniforms: { tRing: this.ringTex, s: { value: V(1, 0, 0) }, uC: { value: V() }, uR: { value: 1 }, a: { value: 1 } },
        transparent: true, side: DoubleSide, depthWrite: false, vertexShader: RING_VERT, fragmentShader: RING_FRAG,
      }),
    );
    ring.quaternion.setFromUnitVectors(V(0, 0, 1), SATURN_POLE);
    this.saturn.m.add(ring);
    this.saturn.ring = ring;

    this.sun = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({ ...ADD, uniforms: { uS: { value: 1 }, uD: { value: 0.2 }, uI: { value: 9 }, uA: { value: 1 }, uTime: { value: 0 } }, vertexShader: SUN_VERT, fragmentShader: SUN_FRAG }),
    );
    this.sun.frustumCulled = false;
    w.scene.add(this.sun);

    const t0 = Date.now();
    this.orbits = (['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const).map((b) => {
      const P = PERIODS[b] * 864e5, start = t0 - P / 2;
      const o = line(w, ORBIT_POINTS, b === 'Earth' ? '#8fd3ff' : '#9fb7b4', b === 'Earth' ? 0.55 : 0.32);
      for (let i = 0; i < ORBIT_POINTS; i++) {
        const h = helio(b, time(start + (i / (ORBIT_POINTS - 1)) * P));
        o.pos.setXYZ(i, h.x, h.y, h.z);
      }
      return { ...o, P, start };
    });
    this.moonLine = line(w, MOON_POINTS, '#b9cfd0', 0.42);

    // Dust is scattered once, from a fixed seed so every visit looks the same.
    const rnd = lcg(2026);
    const qE = new Quaternion().setFromUnitVectors(V(0, 1, 0), v3(ECLIPTIC_N));
    const belt = (a: number, b: number, h: number) => () => {
      const r = a + ((b - a) * (rnd() + rnd())) / 2;
      const q = rnd() * 6.2832;
      return V(Math.cos(q) * r, (rnd() + rnd() - 1) * h * r, Math.sin(q) * r).applyQuaternion(qE);
    };
    this.rocks = dust(w, 1300, belt(2.1, 3.4, 0.12), '#a08f7c', 1.1);
    this.kuiper = dust(w, 2600, belt(37, 50, 0.16), '#7fa3b8', 1.2);
    this.oort = dust(w, 3600, () => V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(2000 * 30 ** rnd()), '#8fb4c4', 1.2);
  }

  /** Bodies' positions for labels: Sun, planets in order, then the Moon. */
  get positions(): { name: string; p: Vec3; moon: boolean }[] {
    return this.bodies.map((b) => ({ name: b.name, p: b.p, moon: b === this.moon }));
  }

  /** A real surface map, once it has loaded. */
  setMap(name: BodyName, t: Texture): void {
    const b = this.bodies.find((x) => x.name === name);
    if (b) b.m.material.uniforms.m!.value = t;
  }

  setRingMap(t: Texture): void {
    this.ringTex.value = t;
  }

  /** Move everything to where it was at w.t. D is the camera distance, for the Moon's orbit line. */
  compute(D: number): void {
    const w = this.w;
    const sky = skyAt(w.t);
    w.sunP.copy(sky.sun);
    w.sunD.copy(w.sunP).normalize();
    for (const b of this.bodies) if (b !== this.moon) b.p.copy(sky.planets[b.name as Planet]);
    this.moon.p.copy(sky.moon);
    w.voy.copy(sky.voyager);
    w.turn = sky.turn;
    w.cloudDrift = ((w.t / YR) * 3) % 1;
    if (D < 0.02 * AU && Math.abs(w.t - this.moonAt) > 3e8) {
      this.moonAt = w.t;
      for (let i = 0; i < MOON_POINTS; i++) {
        const q = geoMoon(time(w.t + (i / (MOON_POINTS - 1) - 0.5) * 27.32 * 864e5));
        this.moonLine.pos.setXYZ(i, q.x, q.y, q.z);
      }
      this.moonLine.pos.needsUpdate = true;
    }
  }

  /** Sets w.body, w.orb, w.grow and w.earthCap, which Earth and the rings use too. */
  update(): void {
    const w = this.w, L = w.L, D = w.D, cam = w.cam.position;
    const body = 1 - ss(lg(90 * AU), lg(900 * AU), L);
    const orb = ss(lg(0.02 * AU), lg(0.6 * AU), L) * (1 - ss(lg(260 * AU), lg(2500 * AU), L));
    const grow = mix(0.4, 1, ss(lg(0.05 * AU), lg(3 * AU), L));
    w.body = body;
    w.orb = orb;
    w.grow = grow;

    const s = this.s;
    w.at(w.sunP, s);
    const sd = s.distanceTo(cam);
    const earthW = w.at(ORIGIN, this.earthW);
    const sun: Sized = { p: s, want: Math.max(SUN_R * w.inv, 6.5 * grow * w.px * sd), floor: Math.max(SUN_R * w.inv, 1.6 * w.px * sd), size: 0 };
    const earth: Sized = { p: earthW, want: Math.max(RE * w.inv, mix(6.5, 5.6, grow) * w.px * body), floor: Math.max(RE * w.inv, 1.4 * w.px), size: 0 };

    // Where each body is, and how big it would like to be: true size, or a few pixels if that's larger.
    const sized: Sized[] = [sun, earth];
    const shown: [Body, Sized][] = [];
    for (const b of this.bodies) {
      const on = w.sol && body > 0.01 && (b !== this.moon || D < 0.06 * AU);
      b.m.visible = on;
      if (!on) continue;
      w.at(b.p, b.w);
      const dc = b.w.distanceTo(cam);
      if (dc > 2000) {
        b.m.visible = false;
        continue;
      }
      const z: Sized = { p: b.w, want: Math.max(b.r * w.inv, b.px * (b === this.moon ? 1 : grow) * w.px * dc), floor: Math.max(b.r * w.inv, 1.2 * w.px * dc), size: 0 };
      sized.push(z);
      shown.push([b, z]);
    }
    // Larger than life, but never so large that anything covers its neighbours: each keeps to a
    // share of the gap to the nearest other thing, though never smaller than its true size or a pixel.
    for (const z of sized) {
      let gap = Infinity;
      for (const o of sized) if (o !== z) gap = Math.min(gap, o.p.distanceTo(z.p));
      z.size = Math.max(z.floor, Math.min(z.want, GAP * gap));
    }
    const sunR = sun.size;
    w.earthCap = w.sol ? earth.size : Infinity;
    for (const [b, z] of shown) {
      b.size = z.size;
      b.m.position.copy(b.w);
      b.m.scale.setScalar(b.size);
      (b.m.material.uniforms.s!.value as Vector3).copy(w.sunP).sub(b.p).normalize();
      b.m.material.uniforms.a!.value = body;
    }
    if (this.saturn.ring && this.saturn.m.visible) {
      const u = this.saturn.ring.material.uniforms;
      (u.s!.value as Vector3).copy(this.saturn.m.material.uniforms.s!.value as Vector3);
      (u.uC!.value as Vector3).copy(this.saturn.w);
      u.uR!.value = this.saturn.size;
      u.a!.value = body;
    }

    const g = this.sunGlow;
    const glowAt = w.sol ? s : w.at(ORIGIN, this.e);
    g.visible = D < 9000;
    g.position.copy(glowAt);
    const e = this.e.copy(glowAt).sub(cam), d = e.length();
    if (d > 900) g.position.copy(cam).addScaledVector(e, 900 / d);
    g.scale.setScalar(mix(mix(0.16, 0.11, ss(lg(1 * AU), lg(60 * AU), L)), 0.06, ss(lg(300 * AU), lg(2), L)));
    // Near the Sun its corona and the bloom do the glowing; the wide halo matters once it's a star.
    g.material.opacity = (1 - ss(lg(2000), lg(9000), L)) * mix(0.22, 1, ss(lg(40 * AU), lg(600 * AU), L));

    this.sun.visible = w.sol && body > 0.01;
    if (this.sun.visible) {
      // Seen from near Earth the Sun lies beyond the far plane: bring it in along the line of sight,
      // shrunk to match, so it keeps its size on screen and stays hidden behind anything nearer.
      const k = sd > 900 ? 900 / sd : 1;
      this.sun.position.copy(cam).addScaledVector(this.e.copy(s).sub(cam), k);
      const u = this.sun.material.uniforms;
      u.uS!.value = sunR * 5 * k;
      u.uD!.value = 0.2;
      u.uA!.value = body;
      u.uTime!.value = ((performance.now() - this.t0) / 1000) % 10000;
    }

    for (const o of this.orbits) {
      o.l.visible = orb > 0.01;
      w.at(w.sunP, o.l.position);
      o.l.scale.setScalar(AU * w.inv);
      o.m.uniforms.o!.value = o.o * orb;
      o.m.uniforms.uNow!.value = ((((w.t - o.start) / o.P) % 1) + 1) % 1;
    }
    {
      const k = ss(lg(0.0008 * AU), lg(0.003 * AU), L) * (1 - ss(lg(0.02 * AU), lg(0.08 * AU), L));
      const m = this.moonLine;
      m.l.visible = k > 0.01;
      w.at(ORIGIN, m.l.position);
      m.l.scale.setScalar(AU * w.inv);
      m.m.uniforms.o!.value = 0.42 * k;
      m.m.uniforms.uNow!.value = 0.5; // sampled around the instant shown: the Moon sits mid-line
    }

    this.rocks.visible = this.kuiper.visible = orb > 0.01;
    for (const o of [this.rocks, this.kuiper, this.oort]) {
      w.at(w.sunP, o.position);
      o.scale.setScalar(AU * w.inv);
      o.material.size = (o === this.rocks ? 1.1 : 1.3) * w.dpr;
    }
    this.rocks.material.opacity = 0.2 * Math.min(1, Math.min(w.free.w, w.free.h) / 560) * orb * ss(lg(2 * AU), lg(12 * AU), L);
    this.kuiper.material.opacity = 0.45 * orb * ss(lg(12 * AU), lg(60 * AU), L);
    {
      const k = ss(lg(700 * AU), lg(5000 * AU), L) * (1 - ss(lg(1.6), lg(8), L));
      this.oort.visible = k > 0.01;
      this.oort.material.opacity = 0.42 * k;
    }
  }
}
