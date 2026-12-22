import { AdditiveBlending, Mesh, NormalBlending, ShaderMaterial, SphereGeometry, Vector3, type Texture } from 'three';
import { mix, ss } from '@/astro/math';
import { RE } from '@/astro/units';
import { AIR_FRAG, AIR_VERT, CLOUD_FRAG, EARTH_FRAG, WORLD_VERT } from '../shaders';
import { solid } from '../textures';
import { ORIGIN, V, type World } from '../world';

/** Cities lit by electricity: none before about 1880, most of today's lights by about 1960. */
const LIT = [Date.UTC(1880, 0, 1), Date.UTC(1960, 0, 1)] as const;

/** The atmosphere's scale height in Earth radii: exaggerated about sixfold so the limb reads on screen. */
const AIR_H = 0.0075;
/** Height of the cloud layer, likewise exaggerated so its shadow shows near the terminator. */
const CLOUD_H = 0.006;
const UP = new Vector3(0, 1, 0);

/**
 * Earth: day and night surfaces with sun glint on water, a separate drifting cloud layer that
 * casts soft shadows, and an atmosphere with a thin blue limb and a warm terminator.
 */
export class Earth {
  private readonly u;
  private readonly surface: Mesh;
  private readonly clouds: Mesh;
  private readonly air: Mesh;
  private readonly airU;

  constructor(private readonly w: World) {
    this.u = {
      tA: { value: solid(14, 38, 66, 0) as Texture },
      tB: { value: solid(0, 0, 0, 0) as Texture },
      sW: { value: w.sunD },
      sO: { value: V(1, 0, 0) },
      drift: { value: 0 },
      hC: { value: CLOUD_H },
      uLights: { value: 2.4 },
    };
    this.surface = new Mesh(new SphereGeometry(1, 160, 112), new ShaderMaterial({ uniforms: this.u, vertexShader: WORLD_VERT, fragmentShader: EARTH_FRAG }));
    this.clouds = new Mesh(
      new SphereGeometry(1 + CLOUD_H, 128, 96),
      new ShaderMaterial({ uniforms: this.u, vertexShader: WORLD_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false, blending: NormalBlending }),
    );
    this.airU = { uC: { value: V() }, sW: { value: w.sunD }, uR: { value: 1 }, uH: { value: AIR_H }, uK: { value: 3.4 } };
    this.air = new Mesh(
      new SphereGeometry(1 + 7 * AIR_H, 128, 96),
      new ShaderMaterial({ uniforms: this.airU, vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending }),
    );
    w.scene.add(this.surface, this.clouds, this.air);
  }

  /** A: day colour + water mask. B: clouds + night lights. */
  setTextures(a: Texture, b: Texture | null): void {
    this.u.tA.value = a;
    if (b) this.u.tB.value = b;
  }

  update(): void {
    const w = this.w;
    const er = Math.min(w.earthCap, Math.max(RE * w.inv, mix(6.5, 5.6, w.grow) * w.px * w.body));
    const on = w.sol && w.body > 0.01;
    const close = RE * w.inv;
    this.surface.visible = on;
    this.clouds.visible = on && close > 0.002;
    this.air.visible = on && close > 0.004;
    if (!on) return;
    w.at(ORIGIN, this.surface.position);
    this.surface.rotation.y = w.turn;
    this.surface.scale.setScalar(er);
    this.clouds.position.copy(this.surface.position);
    this.clouds.rotation.y = w.turn;
    this.clouds.scale.setScalar(er);
    this.air.position.copy(this.surface.position);
    this.air.scale.setScalar(er);
    this.u.drift.value = w.cloudDrift;
    this.u.sO.value.copy(w.sunD).applyAxisAngle(UP, -w.turn);
    // Seen from afar Earth is a pale blue dot; the city lights fade as it shrinks. Before electric light there were none.
    this.u.uLights.value = 2.4 * ss(0.004, 0.02, close) * ss(LIT[0], LIT[1], w.t);
    this.airU.uC.value.copy(this.surface.position);
    this.airU.uR.value = er;
  }
}
