import { BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { eq } from '@/astro/frames';
import { lg, ss } from '@/astro/math';
import type { Catalogue } from '@/astro/starfile';
import { starColour } from '@/astro/colour';
import { STAR_FRAG, STAR_VERT } from '../shaders';
import { ADD, V, type World } from '../world';

export function cloud(w: World, pos: Float32Array, attrs: Record<string, Float32Array>, mat: ShaderMaterial): Points {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  for (const k in attrs) g.setAttribute(k, new BufferAttribute(attrs[k]!, attrs[k]!.length / (pos.length / 3)));
  const p = new Points(g, mat);
  p.frustumCulled = false;
  w.scene.add(p);
  return p;
}

/**
 * The real stars. Near Earth they're the night sky, sized by how bright they look from here;
 * further out they become a map. Stars a shell has reached show their own colour; the moment a
 * shell reaches one, it flares in the shell's colour and settles back.
 */
export class Stars {
  /** Shared with the galaxy's points: the target, the scale and the point size. */
  readonly u = {
    uT: { value: V() }, uI: { value: 1 }, uP: { value: 1 }, uK: { value: 0 }, uA: { value: 1 }, uB: { value: 0 },
    uR: { value: null as unknown as Float32Array }, uC: { value: [] as unknown[] },
  };

  /** Extra brightness, so stars stand out as much on a device that draws fewer pixels. */
  gain = 1;

  constructor(private readonly w: World) {
    this.u.uR.value = w.rad;
    this.u.uC.value = w.colours;
  }

  build(c: Catalogue): void {
    const n = c.count, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = eq(c.x[i]!, c.y[i]!, c.z[i]!);
      const d = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      col.set(starColour(c.ci[i]!, 0.75), i * 3); // linear light
      mag[i] = c.mag[i]! - 5 * lg(d / 32.6156); // absolute magnitude
    }
    cloud(this.w, pos, { col, mag }, new ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG }));
  }

  update(): void {
    const { u, w } = this;
    u.uT.value.copy(w.tgt);
    u.uI.value = w.inv;
    u.uK.value = ss(lg(0.15), lg(3), w.L);
    u.uA.value = this.gain * (1 - ss(lg(500), lg(7000), w.L));
    u.uB.value = 3 * (1 - ss(lg(9), lg(90), w.L));
  }
}
