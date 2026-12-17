import {
  HalfFloatType, LinearFilter, Matrix3, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  WebGLRenderTarget, type Texture, type WebGLRenderer,
} from 'three';
import { GX, GY, GZ, gal, rd } from '@/astro/frames';
import { lg, mix, ss } from '@/astro/math';
import { starColour } from '@/astro/colour';
import { GAL } from '@/astro/units';
import { lcg } from '../rng';
import { GALAXY_FRAG, GALAXY_VERT, VOLUME_FRAG, VOLUME_SHOW_FRAG, VOLUME_SHOW_VERT, VOLUME_VERT } from '../shaders';
import { ADD, V, type World } from '../world';
import { cloud, type Stars } from './Stars';

/** The face-on map stores linear light divided by this (scripts/galaxy.ts). */
const EMAX = 3;
/** A direction in the scene frame → galactic (X, Y, Z), as in `gal()`. */
const TO_GAL = new Matrix3().set(GY.x, GY.y, GY.z, -GX.x, -GX.y, -GX.z, GZ.x, GZ.y, GZ.z);

/** Galactic kpc of a scene point in light-years. */
function kpc(p: { x: number; y: number; z: number }, out: { x: number; y: number; z: number }): void {
  out.x = (p.x * GY.x + p.y * GY.y + p.z * GY.z) / GAL;
  out.y = 8.2 - (p.x * GX.x + p.y * GX.y + p.z * GX.z) / GAL;
  out.z = (p.x * GZ.x + p.y * GZ.y + p.z * GZ.z) / GAL;
}

/**
 * The Milky Way: a ray-marched volume (disc, arms, dust, bulge and bar) drawn at reduced resolution
 * and added to the scene, stars scattered through it, a denser field of stars around the Sun that
 * thickens as the view pulls back, the Magellanic Clouds and a faint sphere of distant galaxies.
 */
export class Galaxy {
  /** Points across the whole galaxy, and the far sky; shares the stars' placement uniforms. */
  private readonly u;
  /** The field of stars around the Sun. */
  private readonly uf;
  private readonly vol = {
    uMap: { value: null as Texture | null }, uCam: { value: V() }, uProjInv: { value: null as unknown },
    uRot: { value: new Matrix3() }, uN: { value: 48 }, uNear: { value: 0.01 }, uPix: { value: 0.001 },
    uGain: { value: 0.9 }, uDust: { value: 5 }, uEmax: { value: EMAX }, uRes: { value: 0 },
  };
  private readonly show = { uV: { value: null as Texture | null }, uA: { value: 0 } };
  private readonly rt = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly volScene = new Scene();
  private readonly volCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly volMesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private built = false;
  private readonly cam = V();

  constructor(private readonly w: World, stars: Stars) {
    this.u = { uT: stars.u.uT, uI: stars.u.uI, uP: stars.u.uP, uA: { value: 0 }, uF: { value: 0 } };
    this.uf = { uT: stars.u.uT, uI: stars.u.uI, uP: stars.u.uP, uA: { value: 0 }, uF: { value: 0 } };
    this.vol.uProjInv.value = w.cam.projectionMatrixInverse;
    this.show.uV.value = this.rt.texture;
    const plane = new PlaneGeometry(2, 2);
    this.volMesh = new Mesh(plane, new ShaderMaterial({ uniforms: this.vol, vertexShader: VOLUME_VERT, fragmentShader: VOLUME_FRAG, blending: NoBlending, depthTest: false, depthWrite: false }));
    this.volMesh.frustumCulled = false;
    this.volScene.add(this.volMesh);
    this.quad = new Mesh(plane, new ShaderMaterial({ ...ADD, uniforms: this.show, vertexShader: VOLUME_SHOW_VERT, fragmentShader: VOLUME_SHOW_FRAG, depthTest: false }));
    this.quad.frustumCulled = false;
    this.quad.renderOrder = -10;
    this.quad.visible = false;
    w.scene.add(this.quad);
  }

  get loaded(): boolean {
    return this.built;
  }

  /** `map`: the face-on map (KTX2). `img`: a small picture of the whole galaxy's light, to scatter stars by. */
  build(map: Texture, img: HTMLImageElement): void {
    const w = this.w;
    this.vol.uMap.value = map;

    const S = img.width, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const cx = cv.getContext('2d', { willReadFrequently: true })!;
    cx.drawImage(img, 0, 0, S, S);
    const px = cx.getImageData(0, 0, S, S).data;
    const lum = (i: number) => (px[i * 4]! + px[i * 4 + 1]! + px[i * 4 + 2]!) / 765;
    const cell = (X: number, Y: number) => Math.min(S - 1, Math.max(0, Math.floor((X / 37 + 0.5) * S))) + Math.min(S - 1, Math.max(0, Math.floor((0.5 - Y / 37) * S))) * S;
    let sum = 0;
    const cdf = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) cdf[i] = sum += lum(i) ** 1.35;
    const rnd = lcg(9);
    const gau = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.1;
    const dec = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

    // Stars across the whole galaxy, scattered by its light, thicker towards the centre.
    const N = Math.round(95000 * w.tier.points), extra = 3400;
    const pos = new Float32Array((N + extra) * 3), col = new Float32Array((N + extra) * 3), far = new Float32Array(N + extra);
    const put = (arr: Float32Array, i: number, p: { x: number; y: number; z: number }) => {
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    };
    for (let i = 0; i < N; i++) {
      const u = rnd() * sum;
      let a = 0, b = S * S - 1;
      while (a < b) {
        const m = (a + b) >> 1;
        if (cdf[m]! < u) a = m + 1;
        else b = m;
      }
      const X = (((a % S) + rnd()) / S * 2 - 1) * 18.5;
      const Y = -((Math.floor(a / S) + rnd()) / S * 2 - 1) * 18.5;
      const r = Math.hypot(X, Y);
      if (Math.hypot(X, Y - 8.2) < 0.15) {
        i--; // the field stars fill our own neighbourhood
        continue;
      }
      put(pos, i, gal(X, Y, gau() * (0.16 + 0.95 * Math.exp(-r / 1.5))));
      const l = 0.55 + 0.6 * rnd();
      for (let c = 0; c < 3; c++) col[i * 3 + c] = dec(Math.min(1, (px[a * 4 + c]! / 255) * l + 0.14));
    }
    const blob = (c: { x: number; y: number; z: number }, k: number) => {
      const o = V(gau(), gau(), gau()).multiplyScalar(k);
      return { x: c.x + o.x, y: c.y + o.y, z: c.z + o.z };
    };
    const LMC = rd(80.9, -69.8, 163000), SMC = rd(13.2, -72.8, 203000);
    const cloudCol = [dec(0.6), dec(0.68), dec(0.8)], farCol = [dec(0.8), dec(0.76), dec(0.7)];
    for (let i = N; i < N + extra; i++) {
      if (i < N + 1700) {
        put(pos, i, blob(LMC, 5200));
        col.set(cloudCol, i * 3);
      } else if (i < N + 2500) {
        put(pos, i, blob(SMC, 3600));
        col.set(cloudCol, i * 3);
      } else {
        put(pos, i, V(gau(), gau(), gau()).normalize().multiplyScalar(4e7));
        far[i] = 0.3 + rnd();
        col.set(farCol, i * 3);
      }
    }
    cloud(w, pos, { col, far }, new ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: GALAXY_VERT, fragmentShader: GALAXY_FRAG }));

    // The field around the Sun, out to about 13,000 light-years, following the arms. Seen from
    // a few hundred light-years it is a scatter; pulling back, it thickens into the disc.
    const NF = Math.round(120000 * w.tier.points), RF = 4;
    const fpos = new Float32Array(NF * 3), fcol = new Float32Array(NF * 3), ffar = new Float32Array(NF);
    for (let i = 0; i < NF; ) {
      const X = (rnd() * 2 - 1) * RF, Y = 8.2 + (rnd() * 2 - 1) * RF, r = Math.hypot(X, Y - 8.2);
      if (r > RF || r < 0.03) continue;
      if (rnd() > (0.06 + 2.4 * lum(cell(X, Y)) ** 2) * (1 - ss(RF * 0.55, RF, r))) continue;
      put(fpos, i, gal(X, Y, gau() * 0.3));
      const c = starColour(Math.min(1.9, Math.max(-0.3, 0.7 + gau() * 0.45)), 0.75), l = 0.35 + 0.75 * rnd() ** 2;
      fcol.set([c[0] * l, c[1] * l, c[2] * l], i * 3);
      i++;
    }
    cloud(w, fpos, { col: fcol, far: ffar }, new ShaderMaterial({ ...ADD, uniforms: this.uf, vertexShader: GALAXY_VERT, fragmentShader: GALAXY_FRAG }));
    this.built = true;
  }

  /** The volume's own target, a share of the drawing buffer. */
  setSize(width: number, height: number): void {
    const s = this.w.tier.volumeScale;
    this.rt.setSize(Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s)));
  }

  update(): void {
    const { u, uf, w } = this;
    const G = ss(lg(900), lg(14000), w.L);
    const room = w.room();
    const uK = ss(lg(0.15), lg(3), w.L);
    u.uA.value = mix(mix(0.35, 0.15, uK), 0.6 * room, G);
    u.uF.value = 0.55 * ss(lg(12000), lg(60000), w.L);
    uf.uA.value = 1.3 * ss(lg(120), lg(1500), w.L) * (1 - ss(lg(9000), lg(40000), w.L)) * mix(1, room, G);
    // The glow of unresolved stars: none near home, where the sky is the real stars; it gathers as
    // the view pulls back past a thousand light-years, while the field of stars thickens.
    this.show.uA.value = this.built ? ss(lg(2500), lg(40000), w.L) : 0;
    this.quad.visible = this.built && this.show.uA.value > 0.001;
  }

  /** Ray-march the volume into its target; the scene then adds it behind everything else. */
  render(gl: WebGLRenderer): void {
    if (!this.quad.visible) return;
    const { w, vol } = this;
    kpc(this.cam.copy(w.cam.position).multiplyScalar(w.D).add(w.tgt), vol.uCam.value);
    vol.uRot.value.setFromMatrix4(w.cam.matrixWorld).premultiply(TO_GAL);
    vol.uN.value = w.tier.volumeSteps;
    vol.uNear.value = Math.max(1e-5, (0.02 * w.D) / GAL);
    // Light within about D of the camera is drawn as the field of stars, not as glow.
    vol.uRes.value = ((1.2 * w.D) / GAL) * (1 - ss(lg(8000), lg(50000), w.L));
    vol.uPix.value = (2 * Math.tan((w.cam.fov * Math.PI) / 360)) / this.rt.height;
    const prev = gl.getRenderTarget();
    gl.setRenderTarget(this.rt);
    gl.render(this.volScene, this.volCam);
    gl.setRenderTarget(prev);
  }

  dispose(): void {
    this.rt.dispose();
    this.volMesh.material.dispose();
    this.quad.material.dispose();
    this.quad.geometry.dispose();
  }
}
