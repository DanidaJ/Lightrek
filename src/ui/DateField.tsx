// Day, month and year as three short fields, in the order the reader's locale writes dates. Typing
// moves on by itself, a separator key moves on too, backspace in an empty field steps back, and a
// whole date pasted into any field fills all three. Under them, the date as read, or what's wrong.
import { useId, useRef, useState, useSyncExternalStore, type ClipboardEvent, type KeyboardEvent } from 'react';
import { dateTime } from '@/astro/dates';
import { dateProblem, localeOrder, parseDate, toDate, type Order, type Parts } from '@/astro/dateEntry';

type Key = keyof Parts;

const FIELD: Record<Key, { label: string; placeholder: string; max: number; width: string; auto: string }> = {
  d: { label: 'Day', placeholder: 'DD', max: 2, width: 'w-16', auto: 'bday-day' },
  m: { label: 'Month', placeholder: 'MM', max: 9, width: 'w-18', auto: 'bday-month' },
  y: { label: 'Year', placeholder: 'YYYY', max: 4, width: 'w-22', auto: 'bday-year' },
};

const ORDER: Record<Order, Key[]> = { dmy: ['d', 'm', 'y'], mdy: ['m', 'd', 'y'], ymd: ['y', 'm', 'd'] };
const SEPARATORS = new Set(['/', '.', '-', ' ', ',']);

const subscribe = () => () => {};
/** The reader's date order; day first on the server and in the first render, so hydration matches. */
const useOrder = (): Order => useSyncExternalStore(subscribe, () => localeOrder(), () => 'dmy' as const);

/** Whether a field is full enough to move on from: two digits, or one that can't start a longer number. */
function done(k: Key, v: string): boolean {
  if (k === 'y') return false;
  if (!/^\d+$/.test(v)) return false;
  return v.length >= 2 || Number(v) > (k === 'd' ? 3 : 1);
}

const READ = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const EMPTY: Parts = { d: '', m: '', y: '' };

/** What's in a form's date fields on the page itself, or null if nothing is. */
export function readDateFields(form: HTMLElement): Parts | null {
  const of = (k: Key) => form.querySelector<HTMLInputElement>(`input[data-part="${k}"]`)?.value ?? '';
  const p = { d: of('d'), m: of('m'), y: of('y') };
  return p.d || p.m || p.y ? p : null;
}

export function DateField({
  value,
  onChange,
  legend,
  showLegend = true,
  forBirthday = false,
  showProblem = false,
  onEnter,
}: {
  value: Parts;
  onChange(p: Parts): void;
  legend: string;
  showLegend?: boolean;
  /** Lets the browser offer a saved birthday. */
  forBirthday?: boolean;
  /** Show what's wrong even before the reader has left the fields, after a submit. */
  showProblem?: boolean;
  onEnter?(): void;
}) {
  const id = useId();
  const order = useOrder();
  const keys = ORDER[order];
  const refs = useRef<Partial<Record<Key, HTMLInputElement | null>>>({});
  const [left, setLeft] = useState(false);
  /** Move to a field: its text selected (so typing replaces it), or the caret at its start or end. */
  const focus = (k: Key | undefined, caret?: 'start' | 'end') => {
    const el = k && refs.current[k];
    if (!el) return;
    el.focus();
    if (caret) {
      const at = caret === 'end' ? el.value.length : 0;
      el.setSelectionRange(at, at);
    }
  };
  const next = (k: Key) => keys[keys.indexOf(k) + 1];
  const prev = (k: Key) => keys[keys.indexOf(k) - 1];

  const change = (k: Key, raw: string) => {
    // Digits only, except that the month may be a name.
    const v = k === 'm' ? raw.replace(/[^\da-z]/gi, '').slice(0, FIELD.m.max) : raw.replace(/\D/g, '').slice(0, FIELD[k].max);
    onChange({ ...value, [k]: v });
    if (done(k, v)) focus(next(k));
  };

  const keyDown = (k: Key, e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget, at = el.selectionStart ?? 0, whole = !!el.value && at === 0 && el.selectionEnd === el.value.length;
    if (SEPARATORS.has(e.key)) {
      e.preventDefault();
      if (value[k]) focus(next(k));
    } else if (e.key === 'Backspace' && !el.value && prev(k)) {
      e.preventDefault();
      focus(prev(k), 'end');
    } else if (e.key === 'ArrowLeft' && at === 0 && !whole && prev(k)) {
      e.preventDefault();
      focus(prev(k), 'end');
    } else if (e.key === 'ArrowRight' && at === el.value.length && next(k)) {
      e.preventDefault();
      focus(next(k), 'start');
    } else if (e.key === 'Enter' && onEnter) {
      e.preventDefault();
      onEnter();
    }
  };

  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const p = parseDate(e.clipboardData.getData('text'), order);
    if (!p) return;
    e.preventDefault();
    onChange(p);
    focus(keys[keys.length - 1], 'end');
  };

  const date = toDate(value);
  const problem = dateProblem(value);
  const touched = !!(value.d || value.m || value.y);
  // The date as read once it's whole; what's wrong only once the reader has left the fields, or tried to go on.
  const say = date && !problem ? READ.format(dateTime(date)) : (left && touched) || showProblem ? problem : null;
  const bad = !!problem && say === problem;

  return (
    <fieldset
      className="min-w-0"
      aria-describedby={`${id}-say`}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setLeft(true);
      }}
      onFocus={() => setLeft(false)}
    >
      <legend className={showLegend ? 'mb-2 text-small text-soft' : 'sr-only'}>{legend}</legend>
      <div className="flex items-end gap-2">
        {keys.map((k) => {
          const f = FIELD[k];
          return (
            <label key={k} className="flex flex-col gap-1">
              <span className="text-caption text-soft">{f.label}</span>
              <input
                ref={(el) => {
                  refs.current[k] = el;
                }}
                data-part={k}
                value={value[k]}
                onChange={(e) => change(k, e.currentTarget.value)}
                onKeyDown={(e) => keyDown(k, e)}
                onPaste={paste}
                onFocus={(e) => e.currentTarget.select()}
                inputMode="numeric"
                autoComplete={forBirthday ? f.auto : 'off'}
                placeholder={f.placeholder}
                maxLength={f.max}
                aria-invalid={bad || undefined}
                enterKeyHint={k === keys[keys.length - 1] ? 'go' : 'next'}
                className={`${f.width} min-h-tap rounded-control border bg-sunk px-3 text-center text-lead tabular text-ink placeholder:text-faint ${bad ? 'border-ink' : 'border-edge'} transition-colors duration-quick focus:border-ink focus:outline-1 focus:-outline-offset-2`}
              />
            </label>
          );
        })}
      </div>
      <p id={`${id}-say`} aria-live="polite" className={`mt-2 min-h-5 text-small ${bad ? 'text-ink' : 'text-soft'}`}>
        {say}
      </p>
    </fieldset>
  );
}
