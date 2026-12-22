// Add or change a moment: what happened, when, and an optional photo that travels with its light.
import { useState, type FormEvent } from 'react';
import { FIRST_LABEL, LABEL_MAX } from '@/lightmap';
import { commit, useApp } from './context';
import { Button, FIELD } from './kit';
import { useStore } from './useStore';
import { WhenField, toWhen, whenDate, type When } from './WhenField';

export function EditMoment() {
  const app = useApp();
  const { store, engine } = app;
  const editing = useStore(store, (s) => s.editing);
  const moments = useStore(store, (s) => s.moments);
  const m = moments[editing];
  /** The first moment is the day the trip follows. */
  const first = editing === 0;
  // A first day nobody named shows as empty, so the hint shows instead.
  const [label, setLabel] = useState(first && m?.label === FIRST_LABEL ? '' : (m?.label ?? ''));
  const [when, setWhen] = useState<When>(() => toWhen(m?.date));
  const [photo, setPhoto] = useState<File | null>(null);
  const [tried, setTried] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    const date = whenDate(when);
    if (!date) return;
    const next = [...moments];
    next[editing] = {
      label: label.trim() || (first ? FIRST_LABEL : 'A moment'),
      date,
      photoUrl: photo ? URL.createObjectURL(photo) : m?.photoUrl,
    };
    commit(app, next);
    store.set({ panel: null });
    // A new first day is a new trip; another moment shows its shell among the stars.
    if (first) engine.current?.play();
    else engine.current?.level('stars');
  };

  const remove = () => {
    commit(app, moments.filter((_, j) => j !== editing));
    store.set({ panel: 'menu' });
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <label className="block">
        <span className="mb-2 block text-small text-soft">What happened?</span>
        <input value={label} onChange={(e) => setLabel(e.currentTarget.value)} maxLength={LABEL_MAX} placeholder={first ? FIRST_LABEL : 'The day we met'} className={FIELD} />
      </label>
      <div>
        {/* Seen, not read out: the fields' own group is named the same. */}
        <p aria-hidden="true" className="mb-2 text-small text-soft">
          When?
        </p>
        <WhenField value={when} onChange={setWhen} legend="When?" showProblem={tried} />
      </div>
      <div>
        <p className="mb-2 text-small text-soft">A photo to send out with it</p>
        <label className="inline-flex min-h-tap cursor-pointer items-center rounded-control border border-edge bg-panel px-4 transition-colors duration-quick ease-out focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink hover:bg-raised">
          {photo || m?.photoUrl ? 'Choose another photo' : 'Choose a photo'}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => setPhoto(e.currentTarget.files?.[0] ?? null)} />
        </label>
        <p className="mt-2 text-caption text-faint">{photo ? photo.name + '. ' : ''}It stays on this device.</p>
      </div>
      <div className="flex gap-2 pt-1">
        {m && !first && <Button onClick={remove}>Remove</Button>}
        <Button kind="primary" type="submit" className="flex-1">
          {first ? 'Save and replay the trip' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
