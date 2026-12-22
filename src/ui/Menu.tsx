// The panel's first view: time (where the bar has no room for it), the moments, finding a star, and
// what's real.
import type { ReactNode } from 'react';
import { dayText } from '@/astro/dates';
import { MAX_MOMENTS, MOMENT_COLOURS } from '@/astro/units';
import { Time } from './Bar';
import { useApp } from './context';
import { PlusIcon, ReplayIcon, SearchIcon } from './icons';
import { Button, Dot } from './kit';
import { useStore } from './useStore';

const KEYS = [
  ['Arrows', 'Turn the map'],
  ['+ and −', 'Zoom in and out'],
  ['1 to 5', 'Earth, Planets, Stars, Milky Way, Universe'],
  ['Space', 'Start or skip the trip'],
  ['Esc', 'Close this, or step off a star'],
] as const;

function Section({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`border-t border-line py-4 first:border-t-0 first:pt-1 ${className}`}>
      <h3 className="mb-2 text-small font-semibold text-soft">{title}</h3>
      {children}
    </section>
  );
}

export function Menu() {
  const { store, engine } = useApp();
  const moments = useStore(store, (s) => s.moments);
  const count = useStore(store, (s) => s.stars.length);
  return (
    <>
      {/* The bar holds the time slider from tablet width up, and Replay on desktops. */}
      <Section title="Time" className="desk:hidden">
        <Time className="mb-2 tab:hidden" />
        <Button onClick={() => engine.current?.play()}>
          <ReplayIcon />
          Replay the trip
        </Button>
      </Section>
      <Section title="Moments">
        <p className="mb-2 text-small text-soft">Each one sends out its own shell of light.</p>
        <ul className="-mx-2">
          {moments.map((m, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => engine.current?.openEdit(i)}
                className="flex min-h-tap w-full cursor-pointer items-center gap-3 rounded-control px-2 py-2 text-left transition-colors duration-quick ease-out hover:bg-raised"
              >
                <Dot colour={MOMENT_COLOURS[i]!} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.label}</span>
                  <span className="block text-small text-soft">{dayText(m.date)}</span>
                </span>
                <span className="text-small text-soft">Change</span>
              </button>
            </li>
          ))}
        </ul>
        {moments.length < MAX_MOMENTS && (
          <Button kind="quiet" className="-mx-2 mt-1 px-2!" onClick={() => engine.current?.openEdit(moments.length)}>
            <PlusIcon />
            Add a moment
          </Button>
        )}
      </Section>
      <Section title="Stars">
        <button
          type="button"
          onClick={() => store.set({ panel: 'find' })}
          className="flex min-h-tap w-full cursor-pointer items-center gap-3 rounded-control border border-edge bg-sunk px-3 text-left text-soft transition-colors duration-quick ease-out hover:text-ink"
        >
          <SearchIcon />
          Find a star{count ? `, from ${count} named ones` : ''}
        </button>
      </Section>
      <Section title="About this map">
        <div className="-mx-2 flex flex-wrap">
          <Button kind="quiet" className="px-2!" onClick={() => store.set({ panel: 'words' })}>
            Your light in words
          </Button>
          <Button kind="quiet" className="px-2!" onClick={() => engine.current?.openAbout()}>
            What’s real here
          </Button>
        </div>
      </Section>
      <Section title="Keys" className="hidden mouse:block">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-small">
          {KEYS.map(([key, does]) => (
            <div key={key} className="contents">
              <dt className="text-ink">{key}</dt>
              <dd className="text-soft">{does}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </>
  );
}
