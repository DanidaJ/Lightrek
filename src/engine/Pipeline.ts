import { BloomEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing';
import { HalfFloatType, NoToneMapping, SRGBColorSpace, type Camera, type Scene, type WebGLRenderer } from 'three';
import type { Tier } from './Quality';

/**
 * Khronos PBR Neutral without its toe. Colours below 0.8 pass through untouched, so the deep
 * teal background and faint light keep their exact values; brighter light rolls off smoothly
 * and desaturates towards white, the way a hot star or the Sun's core should.
 */
const NEUTRAL = /* glsl */ `
vec3 neutral(vec3 c){
  const float start=.8,desat=.15,d=1.-start;
  float peak=max(c.r,max(c.g,c.b));
  if(peak<start)return c;
  float np=1.-d*d/(peak+d-start);
  c*=np/peak;
  float g=1.-1./(desat*(peak-np)+1.);
  return mix(c,vec3(np),g);
}
void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
  outputColor=vec4(neutral(max(inputColor.rgb,0.)),inputColor.a);
}
`;

class NeutralToneMapping extends Effect {
  constructor() {
    super('NeutralToneMapping', NEUTRAL);
  }
}

/**
 * Scene → half-float target → bloom on light above 1.0 → neutral tone mapping → sRGB with dithering.
 * Only things meant to glow are drawn brighter than 1.0, so bloom stays on emissive light.
 */
export class Pipeline {
  readonly composer: EffectComposer;
  readonly bloom: BloomEffect;

  constructor(gl: WebGLRenderer, scene: Scene, cam: Camera, tier: Tier) {
    gl.toneMapping = NoToneMapping;
    gl.outputColorSpace = SRGBColorSpace;
    this.composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: tier.msaa });
    this.composer.outputBuffer.samples = 0;
    this.composer.addPass(new RenderPass(scene, cam));
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.25, intensity: 0.6, radius: 0.7, levels: 7 });
    const pass = new EffectPass(cam, this.bloom, new NeutralToneMapping());
    pass.dithering = true;
    this.composer.addPass(pass);
  }

  /**
   * Draw the scene with smoothed edges, or without, which is much cheaper where many faint points overlap.
   * The composer keeps two buffers but draws the scene into the first and the effects straight to the
   * screen, so the second is free to be the plain one, and changing over is only a swap.
   */
  smooth(on: boolean): void {
    const c = this.composer, { inputBuffer: a, outputBuffer: b } = c;
    if (a.samples === b.samples || a.samples > 0 === on) return;
    c.inputBuffer = b;
    c.outputBuffer = a;
  }

  /** Give up smoothed edges for good, and the memory they take. */
  plain(): void {
    for (const b of [this.composer.inputBuffer, this.composer.outputBuffer]) {
      if (!b.samples) continue;
      b.samples = 0;
      b.dispose();
    }
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h, false);
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  dispose(): void {
    this.composer.dispose();
  }
}
