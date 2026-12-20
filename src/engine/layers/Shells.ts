import { Color, DoubleSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { ss } from '@/astro/math';
import { SHELL_FRAG, SHELL_VERT } from '../shaders';
import { ADD, ORIGIN, type World } from '../world';

/** How each shell is drawn: the birthday reads first, other moments stay quieter. */
const LOOK = [
  { k: 1, rim: 3.2, cut: 0.32 },
  { k: 0.4, rim: 1, cut: 0.16 },
] as const;

/** Relative luminance of a linear colour. */
const lum = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** One sphere of light per moment, its radius the years since that date: a thin film of light. */
export class Shells {
  private readonly meshes: Mesh<SphereGeometry, ShaderMaterial>[];
  /** Per moment: brighter colours (yellow, mint) are turned down so none outshines the birthday. */
  private readonly weight: number[];
  /** A shell is large enough on screen for the shimmer of its film to show. */
  film = false;

  constructor(private readonly w: World) {
    const geo = new SphereGeometry(1, 128, 96);
    const first = lum(w.colours[0]!);
    this.weight = w.colours.map((c, i) => LOOK[i ? 1 : 0].k * (i ? Math.min(1, (first / lum(c)) ** 0.85) : 1));
    this.meshes = w.colours.map((c, i) => {
      const l = LOOK[i ? 1 : 0];
      const m = new Mesh(
        geo,
        new ShaderMaterial({
          ...ADD,
          side: DoubleSide,
          uniforms: { c: { value: c }, k: { value: this.weight?.[i] ?? l.k }, uRim: { value: l.rim }, uCut: { value: l.cut }, uTime: { value: 0 }, uFloor: { value: 0.05 }, uFilm: { value: 1 }, uPlane: { value: w.ringN } },
          vertexShader: SHELL_VERT,
          fragmentShader: SHELL_FRAG,
        }),
      );
      m.frustumCulled = false;
      w.scene.add(m);
      return m;
    });
  }

  update(): void {
    const w = this.w;
    this.film = false;
    this.meshes.forEach((s, i) => {
      const r = i < w.times.length ? w.R(i) : -9;
      const f = r * w.inv;
      w.rad[i] = r;
      s.visible = f > 0.004 && f < 25;
      if (!s.visible) return;
      w.at(ORIGIN, s.position);
      s.scale.setScalar(f);
      const u = s.material.uniforms;
      u.k!.value = this.weight[i]! * (1 - ss(4, 25, f));
      u.uFloor!.value = 0.05 + 0.4 * ss(2, 10, f);
      u.uFilm!.value = 1 - ss(1.5, 8, f);
      u.uTime!.value = w.clock % 10000;
      this.film ||= f > 0.04;
    });
  }
}
