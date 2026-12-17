// The parts of the page the engine rewrites as the map moves, without React: the caption, the date
// beside the time slider and the slider itself. Components hand their elements over with a ref callback
// wherever they're mounted, and get the current text at once. The interface blocks the map has to keep
// clear of are registered here too.
import type { Line } from '@/astro/headline';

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
  private head = '';
  private sub: readonly Line[] = [];
  private when = 'Today';
  private scrubAt = 800;
  private readonly heads = new Set<HTMLElement>();
  private readonly subs = new Set<HTMLElement>();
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

  readonly headRef = this.bind(this.heads, (el) => (el.textContent = this.head));
  readonly subRef = this.bind(this.subs, (el) => fill(el, this.sub));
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

  /** The caption: a headline and a line under it. */
  caption(head: string, sub: readonly Line[]): void {
    this.head = head;
    this.sub = sub;
    for (const el of this.heads) el.textContent = head;
    for (const el of this.subs) fill(el, sub);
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
