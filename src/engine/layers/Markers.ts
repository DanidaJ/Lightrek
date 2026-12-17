import { AdditiveBlending, BufferAttribute, BufferGeometry, Line, LineBasicMaterial, Sprite, SpriteMaterial, type SpriteMaterialParameters, type Texture } from 'three';
import type { Vec3 } from '@/astro/frames';
import { VOYAGER_LAUNCHED } from '@/astro/ephemeris';
import { lg, ss } from '@/astro/math';
import { AU } from '@/astro/units';
import { dot, glow, here } from '../textures';
import { ORIGIN, type World } from '../world';

const mark = (w: World, map: Texture, o: SpriteMaterialParameters = {}) => {
  const s = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false, ...o }));
  s.renderOrder = 5;
  w.scene.add(s);
  return s;
};

/** The look-back line from a star to Earth. Created first: it is drawn between the rings and the rest. */
export class LookBack {
  readonly line: Line<BufferGeometry, LineBasicMaterial>;
  private readonly pos = new BufferAttribute(new Float32Array(6), 3);

  constructor(private readonly w: World) {
    const g = new BufferGeometry();
    g.setAttribute('position', this.pos);
    this.line = new Line(g, new LineBasicMaterial({ color: '#f4efe4', transparent: true, opacity: 0.55 }));
    this.line.frustumCulled = false;
    w.scene.add(this.line);
  }

  /** From Earth to p, in light-years. */
  set(p: Vec3): void {
    this.pos.setXYZ(0, 0, 0, 0);
    this.pos.setXYZ(1, p.x, p.y, p.z);
    this.pos.needsUpdate = true;
  }

  update(): void {
    const w = this.w;
    this.line.visible = w.visiting;
    if (!w.visiting) return;
    w.at(ORIGIN, this.line.position);
    this.line.scale.setScalar(w.inv);
  }
}

/** "You are here", Voyager 1's dot and the glow round a picked star. Always drawn on top. */
export class Markers {
  private readonly here: Sprite;
  private readonly voyager: Sprite;
  private readonly pick: Sprite;

  constructor(private readonly w: World) {
    this.here = mark(w, here());
    this.voyager = mark(w, dot(), { color: '#dfe9e4' });
    this.pick = mark(w, glow('214,230,255', 0.14), { blending: AdditiveBlending });
  }

  private pin(m: Sprite, p: Vec3, on: boolean, size: number): void {
    m.visible = on;
    if (!on) return;
    this.w.at(p, m.position);
    m.scale.setScalar(size * this.w.px);
  }

  update(): void {
    const w = this.w;
    this.pin(this.here, ORIGIN, w.D > 700 && !w.visiting, 24);
    this.here.material.opacity = ss(lg(700), lg(1500), w.L);
    this.pin(this.voyager, w.voy, w.sol && w.D > 150 * AU && w.D < 9000 * AU && w.t > VOYAGER_LAUNCHED, 5);
    this.pin(this.pick, w.picked ? w.picked.p : ORIGIN, !!w.picked && w.D > 0.3 && w.D < 2500, w.visiting ? 64 : 34);
  }
}
