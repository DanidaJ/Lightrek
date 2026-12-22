// The parts of the page that are rewritten as things happen, without React: how much has loaded, the
// caption, the years counting up in the trip, the date beside the time slider and the slider itself.
// Components hand their elements over with a ref callback wherever they're mounted, and get the current
// text at once. The interface blocks the map has to keep clear of are registered here too.
import type { Headline, Line } from '@/astro/headline';
import { aloud, bigYears } from '@/astro/wording';

type Ref<E extends HTMLElement> = (el: E | null) => (() => void) | undefined;

function fill(el: HTMLElement, lines: readonly Line[]): void {
  el.replaceChildren(
    ...lines.map((x) => {
      if (typeof x === 'string') return x;
      const b = document.createElement('b');
      b.textContent = x.b;
      return b;
    }),
  );
}

/** A new caption is read out once it has been up this long (ms), so passing through several reads only the last. */
const SETTLE = 700;

export class Live {
  private said: Headline = { id: '', head: '', sub: [] };
  private age: number | null = null;
  private when = 'Today';
  private scrubAt = 800;
  private loaded = 0;
  private readonly captions = new Set<HTMLElement>();
  private readonly ages = new Set<HTMLElement>();
  private readonly whens = new Set<HTMLElement>();
  private readonly scrubs = new Set<HTMLInputElement>();
  private readonly bars = new Set<HTMLElement>();
  private readonly percents = new Set<HTMLElement>();
  private readonly voices = new Set<HTMLElement>();
  private spoken = '';
  private speaking: ReturnType<typeof setTimeout> | undefined;
  /** Interface blocks: the map centres in the space they leave and keeps labels off them. */
  readonly occluders = new Set<HTMLElement>();
  /** Told when a block comes or goes. */
  private readonly watchers = new Set<() => void>();

  /** Hear of blocks coming and going, to watch their sizes and lay out again. Returns a function to stop. */
  watch(f: () => void): () => void {
    this.watchers.add(f);
    return () => this.watchers.delete(f);
  }

  private moved(): void {
    for (const f of this.watchers) f();
  }

  private bind<E extends HTMLElement>(set: Set<E>, write: (el: E) => void, then?: () => void): Ref<E> {
    return (el) => {
      if (!el) return undefined;
      set.add(el);
      write(el);
      then?.();
      return () => {
        set.delete(el);
        then?.();
      };
    };
  }

  /** A caption: two layers of words laid over each other, so one can fade out as the next fades in. */
  readonly captionRef = this.bind(this.captions, (el) => this.say(el, false));
  /** The years since the light left, in the trip: "24 years later". It shows while data-on is set. */
  readonly ageRef = this.bind(this.ages, (el) => this.tell(el));
  /** A live region, for screen readers. */
  readonly voiceRef = this.bind(this.voices, (el) => (el.textContent = this.spoken));
  readonly whenRef = this.bind(this.whens, (el) => (el.textContent = this.when));
  readonly scrubRef = this.bind<HTMLInputElement>(this.scrubs, (el) => {
    el.value = String(this.scrubAt);
    el.setAttribute('aria-valuetext', this.when);
  });
  /** A progress bar: it gets its value, and --p from 0 to 1 to draw itself with. */
  readonly progressRef = this.bind(this.bars, (el) => this.fillBar(el));
  readonly percentRef = this.bind(this.percents, (el) => (el.textContent = this.percent));
  readonly occludeRef = this.bind(this.occluders, () => {}, () => this.moved());

  /** Stop counting a block that is leaving, as its exit starts rather than when it's gone. */
  release(el: HTMLElement): void {
    if (this.occluders.delete(el)) this.moved();
  }

  /** Count a block again: one called back while it was still on its way out. */
  claim(el: HTMLElement): void {
    if (el.isConnected && !this.occluders.has(el)) {
      this.occluders.add(el);
      this.moved();
    }
  }

  private get percent(): string {
    return Math.floor(this.loaded * 100) + '%';
  }

  private fillBar(el: HTMLElement): void {
    el.style.setProperty('--p', this.loaded.toFixed(4));
    el.setAttribute('aria-valuenow', String(Math.floor(this.loaded * 100)));
  }

  /** How much of what the map needs has arrived, 0 to 1. */
  setLoaded(share: number): void {
    this.loaded = share;
    for (const el of this.bars) this.fillBar(el);
    for (const el of this.percents) el.textContent = this.percent;
  }

  /**
   * The caption: a headline and a line under it. On a new subject it cross-fades; otherwise it's rewritten
   * in place. A new subject is also read out, once it has settled; or `now`, if someone asked for it; or
   * only its `head`, when captions follow each other faster than both lines can be read.
   */
  caption(h: Headline, read: 'settled' | 'now' | 'head' = 'settled'): void {
    const fresh = h.id !== this.said.id, fade = fresh && this.said.id !== '';
    this.said = h;
    for (const el of this.captions) this.say(el, fade);
    if (!fresh) return;
    clearTimeout(this.speaking);
    const all = () => this.speak(`${this.said.head}. ${aloud(this.said.sub.map((x) => (typeof x === 'string' ? x : x.b)).join(''))}`);
    if (read === 'head') this.speak(h.head + '.');
    else if (read === 'now') all();
    else this.speaking = setTimeout(all, SETTLE);
  }

  private speak(text: string): void {
    this.spoken = text;
    for (const el of this.voices) el.textContent = text;
  }

  private say(el: HTMLElement, fade: boolean): void {
    const layers = [...el.children] as HTMLElement[];
    const up = layers.find((l) => l.hasAttribute('data-on'));
    const next = fade && up ? layers.find((l) => l !== up)! : (up ?? layers[0]!);
    const [head, sub] = next.children as unknown as [HTMLElement, HTMLElement];
    head.textContent = this.said.head;
    fill(sub, this.said.sub);
    if (next === up) return;
    up?.removeAttribute('data-on');
    up?.setAttribute('aria-hidden', 'true');
    next.removeAttribute('aria-hidden');
    next.setAttribute('data-on', '');
  }

  /** The years counting up, or null for none. It keeps its last number while it fades out. */
  setAge(age: number | null): void {
    if (age === this.age) return;
    this.age = age;
    for (const el of this.ages) this.tell(el);
  }

  private tell(el: HTMLElement): void {
    el.toggleAttribute('data-on', this.age !== null);
    if (this.age !== null) el.textContent = bigYears(this.age) + ' later';
  }

  setWhen(s: string): void {
    if (s === this.when) return;
    this.when = s;
    for (const el of this.whens) el.textContent = s;
    for (const el of this.scrubs) el.setAttribute('aria-valuetext', s);
  }

  /** Move the time sliders, except one being dragged unless `force`. */
  setScrub(v: number, force: boolean): void {
    this.scrubAt = Math.round(v * 10) / 10;
    const s = String(this.scrubAt);
    for (const el of this.scrubs) if ((force || document.activeElement !== el) && el.value !== s) el.value = s;
  }
}
