// A searchable list of every named star, nearest first, with its distance and whether the first
// moment's light has reached it yet. Choosing one stands on it and looks back at Earth.
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { momentTime } from '@/astro/dates';
import { arrival } from '@/astro/lookback';
import { MOMENT_COLOURS } from '@/astro/units';
import { useApp } from './context';
import { ly } from './format';
import { SearchIcon } from './icons';
import { Dot } from './kit';
import { useStore } from './useStore';

/** Lower case, without accents, for matching. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

type Row = { name: string; d: number; arrived: boolean; text: string; key: string };

/** Names that start with the query first, then a word that does, then any match; nearest first within each. */
export function search<R extends { key: string }>(rows: readonly R[], query: string): R[] {
  const q = fold(query.trim());
  if (!q) return [...rows];
  const rank = (k: string) => (k.startsWith(q) ? 0 : k.split(/[\s-]+/).some((w) => w.startsWith(q)) ? 1 : k.includes(q) ? 2 : 3);
  return rows
    .map((r, i) => ({ r, i, k: rank(r.key) }))
    .filter((x) => x.k < 3)
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((x) => x.r);
}

export function FindStar({ autoFocus }: { autoFocus: boolean }) {
  const { store, engine } = useApp();
  const stars = useStore(store, (s) => s.stars);
  const birth = useStore(store, (s) => s.moments[0]?.date);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();
  // Arrival is worked out against the moment the list opened; it changes by the month, not the second.
  const [now] = useState(() => Date.now());

  const rows = useMemo<Row[]>(() => {
    const b = birth ? momentTime(birth, now) : now;
    return stars.map((s) => ({ ...s, ...arrival(s.d, b, now), key: fold(s.name) }));
  }, [stars, birth, now]);
  const hits = useMemo(() => search(rows, query), [rows, query]);
  const reached = useMemo(() => rows.filter((r) => r.arrived).length, [rows]);
  const at = Math.min(active, hits.length - 1);

  const go = (name: string) => engine.current?.gotoStar(name);
  const show = (i: number) => {
    setActive(i);
    document.getElementById(`${id}-${i}`)?.scrollIntoView({ block: 'nearest' });
  };
  const keyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length) show((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
    } else if (e.key === 'Enter' && hits[at]) {
      e.preventDefault();
      go(hits[at].name);
    } else if (e.key === 'Escape' && query) {
      e.stopPropagation();
      setQuery('');
    }
  };

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-4 bg-panel px-4 pb-3">
        <label className="relative block">
          <span className="sr-only">Search named stars</span>
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-soft">
            <SearchIcon />
          </span>
          <input
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={hits.length ? `${id}-${at}` : undefined}
            autoFocus={autoFocus}
            value={query}
            onChange={(e) => {
              setQuery(e.currentTarget.value);
              setActive(0);
            }}
            onKeyDown={keyDown}
            placeholder={`Search ${stars.length} named stars`}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            className="min-h-tap w-full rounded-control border border-edge bg-sunk pr-3 pl-10 text-ink transition-colors duration-quick placeholder:text-faint focus:border-ink focus:outline-1 focus:-outline-offset-2"
          />
        </label>
        <p className="mt-2 flex items-center gap-2 text-small text-soft">
          <Dot colour={MOMENT_COLOURS[0]!} />
          Your light has reached {reached} of them.
        </p>
      </div>
      <ul role="listbox" id={`${id}-list`} aria-label="Named stars" className="-mx-2">
        {hits.map((s, i) => (
          <li
            key={s.name}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === at}
            onClick={() => go(s.name)}
            onPointerMove={() => i !== at && setActive(i)}
            className="cursor-pointer rounded-control px-2 py-2 transition-colors duration-quick ease-out aria-selected:bg-raised"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="truncate font-serif text-lead">{s.name}</span>
              <span className="shrink-0 text-small text-soft tabular">{ly(s.d)}</span>
            </span>
            <span className="mt-0.5 flex items-center gap-2 text-small text-soft">
              <Dot colour={MOMENT_COLOURS[0]!} hollow={!s.arrived} />
              {s.text}
            </span>
          </li>
        ))}
      </ul>
      {!hits.length && (
        <p className="py-4 text-small text-soft">
          No star here is called “{query.trim()}”. The map names {stars.length} stars, all within 112 light-years.
        </p>
      )}
    </div>
  );
}
