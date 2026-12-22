// The interface's few building blocks. Neutral throughout: colour is kept for moments.
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { useApp } from './context';

type Kind = 'primary' | 'secondary' | 'quiet';

const KIND: Record<Kind, string> = {
  primary: 'bg-ink text-scene font-semibold hover:bg-label',
  secondary: 'bg-panel text-ink border border-edge hover:bg-raised',
  quiet: 'text-soft hover:text-ink hover:bg-raised',
};

const BASE =
  'inline-flex min-h-tap items-center justify-center gap-2 rounded-control px-4 transition-colors duration-quick ease-out ' +
  'disabled:cursor-default disabled:opacity-60 cursor-pointer select-none whitespace-nowrap';

export function Button({ kind = 'secondary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind }) {
  return <button type="button" {...p} className={`${BASE} ${KIND[kind]} ${className}`} />;
}

/** A square button with an icon and a spoken label. */
export function IconButton({ label, children, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...p}
      className={`inline-grid size-tap shrink-0 cursor-pointer place-items-center rounded-control text-soft transition-colors duration-quick ease-out hover:bg-raised hover:text-ink ${className}`}
    >
      {children}
    </button>
  );
}

/** A moment's colour, as a dot. Filled when its light has arrived somewhere, a ring when it's still coming. */
export function Dot({ colour, hollow = false, className = '' }: { colour: string; hollow?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ '--c': colour } as CSSProperties}
      className={`inline-block size-2.5 shrink-0 rounded-full border-2 border-(--c) ${hollow ? '' : 'bg-(--c)'} ${className}`}
    />
  );
}

/** A one-line text field. */
export const FIELD = 'min-h-tap w-full rounded-control border border-edge bg-sunk px-3 text-ink placeholder:text-faint transition-colors duration-quick focus:border-ink focus:outline-1 focus:-outline-offset-2';

/** The wordmark, as the way home. Its tap area reaches past the letters without moving anything round it. */
export function Wordmark({ className = '' }: { className?: string }) {
  const app = useApp();
  return (
    <p className={`font-serif text-lead font-medium on-sky ${className}`}>
      <button
        type="button"
        aria-label="Lightrek, home"
        onClick={(e) => {
          // Let go of focus first, so it moves on to the home screen rather than staying here as this fades out.
          e.currentTarget.blur();
          app.home();
        }}
        className="pointer-events-auto -mx-2 -my-2.5 block w-fit cursor-pointer rounded-control px-2 py-2.5 transition-colors duration-quick ease-out hover:bg-raised"
      >
        Lightrek
      </button>
    </p>
  );
}
