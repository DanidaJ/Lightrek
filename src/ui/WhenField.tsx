// When a moment was: a date from the year 1000 on, or, for anything older, so many years ago, back to the
// formation of Earth. The two ways keep what was typed in each, so switching back loses nothing.
import { useId, useState } from 'react';
import { agoDate, agoOf, agoText } from '@/astro/dates';
import { AGO_UNITS, agoProblem, agoYears, dateProblem, fromDate, toAgo, toDate, type Ago, type AgoUnit, type Parts } from '@/astro/dateEntry';
import { DateField, EMPTY } from './DateField';
import { DownIcon } from './icons';

export type When = { mode: 'date' | 'ago'; parts: Parts; ago: Ago };

const UNIT_NAMES: Record<AgoUnit, string> = { years: 'years', thousand: 'thousand years', million: 'million years', billion: 'billion years' };

/** The fields for a stored moment's date, or empty ones. */
export function toWhen(date?: string): When {
  const n = date ? agoOf(date) : null;
  if (n !== null) return { mode: 'ago', parts: EMPTY, ago: toAgo(n) };
  return { mode: 'date', parts: date ? fromDate(date) : EMPTY, ago: { n: '', unit: 'thousand' } };
}

/** The moment to store, or null while the fields don't make one. */
export function whenDate(w: When): string | null {
  if (w.mode === 'date') return dateProblem(w.parts) ? null : toDate(w.parts);
  return agoProblem(w.ago) ? null : agoDate(agoYears(w.ago)!);
}

/** "How long ago": a number, what it counts, and the reading of it underneath. */
function AgoField({ value, onChange, legend, showProblem, onEnter }: { value: Ago; onChange(a: Ago): void; legend: string; showProblem: boolean; onEnter?(): void }) {
  const id = useId();
  const [left, setLeft] = useState(false);
  const problem = agoProblem(value), years = agoYears(value);
  const say = !problem && years !== null ? agoText(years) : (left && !!value.n) || showProblem ? problem : null;
  const bad = !!problem && say === problem;
  const box = `min-h-tap rounded-control border bg-sunk px-3 text-lead text-ink placeholder:text-faint ${bad ? 'border-ink' : 'border-edge'} transition-colors duration-quick focus:border-ink focus:outline-1 focus:-outline-offset-2`;
  return (
    <fieldset
      className="min-w-0"
      aria-describedby={`${id}-say`}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setLeft(true);
      }}
      onFocus={() => setLeft(false)}
    >
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-soft">How many</span>
          <input
            data-part="n"
            value={value.n}
            onChange={(e) => onChange({ ...value, n: e.currentTarget.value.replace(/[^\d.,]/g, '').slice(0, 13) })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && onEnter) {
                e.preventDefault();
                onEnter();
              }
            }}
            onFocus={(e) => e.currentTarget.select()}
            inputMode="decimal"
            autoComplete="off"
            placeholder="300"
            aria-invalid={bad || undefined}
            enterKeyHint="go"
            className={`${box} w-28 text-center tabular`}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-soft">Of</span>
          <span className="relative">
            <select value={value.unit} onChange={(e) => onChange({ ...value, unit: e.currentTarget.value as AgoUnit })} className={`${box} cursor-pointer appearance-none pr-10`}>
              {(Object.keys(AGO_UNITS) as AgoUnit[]).map((u) => (
                <option key={u} value={u}>
                  {UNIT_NAMES[u]}
                </option>
              ))}
            </select>
            <DownIcon className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-soft" />
          </span>
        </label>
        <span className="pb-3 text-lead text-soft">ago</span>
      </div>
      <p id={`${id}-say`} aria-live="polite" className={`mt-2 min-h-5 text-small ${bad ? 'text-ink' : 'text-soft'}`}>
        {say}
      </p>
    </fieldset>
  );
}

/** A choice of the two ways to say when, then that way's fields. */
export function WhenField({
  value,
  onChange,
  legend,
  showProblem = false,
  onEnter,
}: {
  value: When;
  onChange(w: When): void;
  legend: string;
  showProblem?: boolean;
  onEnter?(): void;
}) {
  const tab = (mode: When['mode'], text: string) => (
    <button
      type="button"
      aria-pressed={value.mode === mode}
      onClick={() => onChange({ ...value, mode })}
      className="min-h-9 cursor-pointer rounded-[calc(var(--radius-control)-2px)] px-3 text-small text-soft transition-colors duration-quick ease-out hover:text-ink aria-pressed:bg-raised aria-pressed:font-semibold aria-pressed:text-ink"
    >
      {text}
    </button>
  );
  return (
    <div>
      <div role="group" aria-label="Say when as" className="mb-3 inline-flex gap-0.5 rounded-control border border-edge p-0.5">
        {tab('date', 'A date')}
        {tab('ago', 'Years ago')}
      </div>
      {value.mode === 'date' ? (
        <DateField value={value.parts} onChange={(parts) => onChange({ ...value, parts })} legend={legend} showLegend={false} showProblem={showProblem} onEnter={onEnter} />
      ) : (
        <AgoField value={value.ago} onChange={(ago) => onChange({ ...value, ago })} legend={legend} showProblem={showProblem} onEnter={onEnter} />
      )}
    </div>
  );
}
