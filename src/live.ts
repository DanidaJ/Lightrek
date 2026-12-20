// The parts of the page the engine rewrites as the map moves, without React: the caption, the age
// counting up in the trip, the date beside the time slider and the slider itself. Components hand their elements over with a ref callback
// wherever they're mounted, and get the current text at once. The interface blocks the map has to keep
// clear of are registered here too.
import type { Headline, Line } from '@/astro/headline';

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

export class Live {
  private said: Headline = { id: '', head: '', sub: [] };
  private age: number | null = null;
  private when = 'Today';
  private scrubAt = 800;
  private readonly captions = new Set<HTMLElement>();
  private readonly ages = new Set<HTMLElement>();
  private readonly whens = new Set<HTMLElement>();
  private readonly scrubs = new Set<HTMLInputElement>();
  /** Interface blocks: the map centres in the space they leave and keeps labels off them. */
  readonly occluders = new Set<HTMLElement>();
  /** Called when a block comes or goes, so the engine can watch its size and lay out again. */
  onOccluders: (() => void) | null = null;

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
  /** The age in the trip. The element holds one child for the number, and shows while data-on is set. */
  readonly ageRef = this.bind(this.ages, (el) => this.tell(el));
  readonly whenRef = this.bind(this.whens, (el) => (el.textContent = this.when));
  readonly scrubRef = this.bind<HTMLInputElement>(this.scrubs, (el) => (el.value = String(this.scrubAt)));
  readonly occludeRef = this.bind(this.occluders, () => {}, () => this.onOccluders?.());

  /** Stop counting a block that is leaving, as its exit starts rather than when it's gone. */
  release(el: HTMLElement): void {
    if (this.occluders.delete(el)) this.onOccluders?.();
  }

  /** Count a block again: one called back while it was still on its way out. */
  claim(el: HTMLElement): void {
    if (el.isConnected && !this.occluders.has(el)) {
      this.occluders.add(el);
      this.onOccluders?.();
    }
  }

  /** The caption: a headline and a line under it. On a new subject it cross-fades; otherwise it's rewritten in place. */
  caption(h: Headline): void {
    const fade = h.id !== this.said.id && this.said.id !== '';
    this.said = h;
    for (const el of this.captions) this.say(el, fade);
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

  /** The age counting up, or null for none. It keeps its last number while it fades out. */
  setAge(age: number | null): void {
    if (age === this.age) return;
    this.age = age;
    for (const el of this.ages) this.tell(el);
  }

  private tell(el: HTMLElement): void {
    el.toggleAttribute('data-on', this.age !== null);
    if (this.age !== null) el.firstElementChild!.textContent = String(this.age);
  }

  setWhen(s: string): void {
    if (s === this.when) return;
    this.when = s;
    for (const el of this.whens) el.textContent = s;
  }

  /** Move the time sliders, except one being dragged unless `force`. */
  setScrub(v: number, force: boolean): void {
    this.scrubAt = Math.round(v * 10) / 10;
    const s = String(this.scrubAt);
    for (const el of this.scrubs) if ((force || document.activeElement !== el) && el.value !== s) el.value = s;
  }
}
