// The trip's sound, made in the browser: a low bed of tones, and one soft note for each thing the light
// passes. No recordings and no files. Everything is scheduled on the audio clock, so the same score can be
// played live or rendered to a file (tests/e2e/sound.spec.ts). Keep this module free of imports and
// of TypeScript that isn't just types: that test runs it on its own.

/** A world or spacecraft, the edge of the Oort cloud, or a star. */
export type Kind = 'world' | 'edge' | 'star';

// D major pentatonic: any of its notes sound well together, so passes that fall close together never clash.
const D4 = 293.66, E4 = 329.63, FS4 = 369.99, A4 = 440, B4 = 493.88;
/** Rising as the light gets further out. The stars start again a little lower, and end higher. */
export const NOTES: Record<Kind, readonly number[]> = {
  world: [D4, E4, FS4, A4, B4, D4 * 2, E4 * 2, FS4 * 2],
  edge: [D4 / 2],
  star: [A4, D4 * 2, E4 * 2, FS4 * 2, A4 * 2, B4 * 2, D4 * 4, E4 * 4, FS4 * 4],
};

/** The note for the `n`th thing of its kind, from 0. */
export const noteFor = (kind: Kind, n: number): number => NOTES[kind][Math.min(n, NOTES[kind].length - 1)]!;

/** The bed's chord: frequency, loudness, and how slowly each tone swells and fades (Hz). */
const BED = [
  [D4 / 4, 0.34, 0.043],
  [A4 / 4, 0.24, 0.061],
  [D4 / 2, 0.17, 0.037],
  [A4 / 2, 0.07, 0.053],
] as const;
/** Tones that join as the view opens onto the whole galaxy. */
const OPEN = [
  [D4, 0.05, 0.047],
  [FS4, 0.034, 0.059],
  [A4, 0.026, 0.041],
] as const;

/**
 * Noise from -1 to 1 that is the same every time. A note rings louder or softer with the room it's heard in,
 * and a new random room for each trip would sometimes all but swallow one.
 */
function noise(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s / 2147483647) * 2 - 1;
  };
}
/** Of sixty rooms tried, with five birthdays at 44.1 and 48 kHz, the one where the faintest note stands out most. */
const ROOM = 5;

export class Score {
  private readonly out: GainNode;
  private readonly room: ConvolverNode;
  private readonly bed: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private side = 1;
  private readonly ctx: BaseAudioContext;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    // A limiter last, so notes that fall together can't clip. Browsers make up for what one takes away by
    // turning everything up (here by about 5 dB), so the levels are trimmed after it.
    const limit = new DynamicsCompressorNode(ctx, { threshold: -14, knee: 10, ratio: 6, attack: 0.004, release: 0.3 });
    limit.connect(new GainNode(ctx, { gain: 0.5 })).connect(ctx.destination);
    this.out = new GainNode(ctx, { gain: 0 });
    this.out.connect(limit);
    this.room = new ConvolverNode(ctx, { buffer: this.hall(3.6) });
    const wet = new GainNode(ctx, { gain: 0.38 });
    this.room.connect(wet).connect(this.out);
    this.tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 240, Q: 0.4 });
    this.bed = new GainNode(ctx, { gain: 0 });
    this.tone.connect(this.bed).connect(this.out);
    this.bed.connect(new GainNode(ctx, { gain: 0.25 })).connect(this.room);
  }

  /** A large, soft room: noise that dies away, duller as it goes. */
  private hall(secs: number): AudioBuffer {
    const { sampleRate } = this.ctx, n = Math.floor(secs * sampleRate);
    const buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate }), next = noise(ROOM);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        low += (next() - low) * (0.5 - 0.42 * k);
        d[i] = low * (1 - k) ** 3.2 * Math.min(1, i / (0.02 * sampleRate));
      }
    }
    return buf;
  }

  private play<N extends AudioScheduledSourceNode>(node: N, at: number, stop?: number): N {
    node.start(at);
    if (stop === undefined) this.sources.push(node);
    else node.stop(stop);
    return node;
  }

  /** A slow pair of tones a hair apart, so they beat gently, with a swell of their own. */
  private drone(freq: number, gain: number, swell: number, at: number, rise: number): void {
    const { ctx } = this;
    const level = new GainNode(ctx, { gain: 0 });
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(gain, at + rise);
    level.connect(this.tone);
    for (const cents of [-4, 4]) this.play(new OscillatorNode(ctx, { type: 'triangle', frequency: freq, detune: cents }), at).connect(new GainNode(ctx, { gain: 0.5 })).connect(level);
    this.play(new OscillatorNode(ctx, { frequency: swell }), at).connect(new GainNode(ctx, { gain: gain * 0.35 })).connect(level.gain);
  }

  /** Bring the bed in. */
  start(at: number): void {
    const { ctx } = this;
    this.out.gain.setValueAtTime(1, at);
    for (const [f, g, s] of BED) this.drone(f, g, s, at, 0.1);
    // A breath of air under it: soft noise, looped.
    const { sampleRate } = ctx, n = sampleRate * 6;
    const air = new AudioBuffer({ numberOfChannels: 1, length: n, sampleRate }), d = air.getChannelData(0), next = noise(ROOM);
    for (let i = 0, v = 0; i < n; i++) d[i] = v = (v + next() * 0.05) * 0.985;
    // Join the ends, or the loop would click.
    for (let i = 0, m = Math.floor(sampleRate / 2); i < m; i++) d[i] = d[i]! * (i / m) + d[n - m + i]! * (1 - i / m);
    this.play(new AudioBufferSourceNode(ctx, { buffer: air, loop: true, loopEnd: 5.5 }), at)
      .connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 420, Q: 0.6 }))
      .connect(new GainNode(ctx, { gain: 0.22 }))
      .connect(this.bed);
    this.bed.gain.setValueAtTime(0, at);
    this.bed.gain.linearRampToValueAtTime(0.2, at + 4);
  }

  /** One soft note as something is passed. The bed brightens a little each time. */
  pass(kind: Kind, n: number, at: number): void {
    const { ctx } = this, f = noteFor(kind, n), deep = kind === 'edge';
    this.side = -this.side;
    const pan = new StereoPannerNode(ctx, { pan: deep ? 0 : this.side * 0.28 });
    pan.connect(new GainNode(ctx, { gain: 0.5 })).connect(this.out);
    pan.connect(this.room);
    const peak = deep ? 0.2 : 0.15 * (D4 / f) ** 0.35; // higher notes sound louder, so play them softer
    const rise = deep ? 0.7 : 0.03, ring = deep ? 5 : 2.4;
    for (const [times, share, fall] of [[1, 1, 1], [2.002, deep ? 0.35 : 0.2, 0.55], [3.005, 0.06, 0.25]] as const) {
      const env = new GainNode(ctx, { gain: 0 });
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(peak * share, at + rise);
      env.gain.setTargetAtTime(0, at + rise, (ring * fall) / 4.5);
      this.play(new OscillatorNode(ctx, { frequency: f * times }), at, at + rise + ring).connect(env).connect(pan);
    }
    this.tone.frequency.setTargetAtTime(this.tone.frequency.value + 22, at, 1.5);
  }

  /** Open out as the view pulls back to the whole galaxy. */
  open(at: number): void {
    for (const [f, g, s] of OPEN) this.drone(f, g, s, at, 6);
    this.tone.frequency.setTargetAtTime(1300, at + 0.5, 2.6);
  }

  /** Fade everything out over `secs`, then free it. */
  end(at: number, secs: number): void {
    this.out.gain.cancelScheduledValues(at);
    this.out.gain.setValueAtTime(this.out.gain.value, at);
    this.out.gain.setTargetAtTime(0, at, secs / 5);
    for (const s of this.sources) s.stop(at + secs);
    this.sources.length = 0;
  }
}
