// Add or change a moment: what happened, when, and an optional photo that travels with its light.
import { useState, type FormEvent } from 'react';
import { dateProblem, fromDate, toDate, type Parts } from '@/astro/dateEntry';
import { DateField, EMPTY } from './DateField';
import { commit, useApp } from './context';
import { Button } from './kit';
import { useStore } from './useStore';

export function EditMoment() {
  const app = useApp();
  const { store, engine } = app;
  const editing = useStore(store, (s) => s.editing);
  const moments = useStore(store, (s) => s.moments);
  const m = moments[editing];
  const birthday = editing === 0;
  const [label, setLabel] = useState(m?.label ?? '');
  const [parts, setParts] = useState<Parts>(m ? fromDate(m.date) : EMPTY);
  const [photo, setPhoto] = useState<File | null>(null);
  const [tried, setTried] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    const date = toDate(parts);
    if (!date || dateProblem(parts)) return;
    const next = [...moments];
    next[editing] = {
      label: birthday ? (m?.label ?? 'You were born') : label.trim() || 'A moment',
      date,
      photoUrl: photo ? URL.createObjectURL(photo) : m?.photoUrl,
    };
    commit(app, next);
    store.set({ panel: null });
    // A new birthday is a new trip; another moment shows its shell among the stars.
    if (birthday) engine.current?.play();
    else engine.current?.level('stars');
  };

  const remove = () => {
    commit(app, moments.filter((_, j) => j !== editing));
    store.set({ panel: 'menu' });
  };

  const field = 'min-h-tap w-full rounded-control border border-edge bg-sunk px-3 text-ink placeholder:text-faint transition-colors duration-quick focus:border-ink focus:outline-1 focus:-outline-offset-2';

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      {!birthday && (
        <label className="block">
          <span className="mb-2 block text-small text-soft">What happened?</span>
          <input value={label} onChange={(e) => setLabel(e.currentTarget.value)} maxLength={28} placeholder="The day we met" className={field} />
        </label>
      )}
      <DateField value={parts} onChange={setParts} legend={birthday ? 'When were you born?' : 'When?'} forBirthday={birthday} showProblem={tried} />
      <div>
        <p className="mb-2 text-small text-soft">A photo to send out with it</p>
        <label className="inline-flex min-h-tap cursor-pointer items-center rounded-control border border-edge bg-panel px-4 transition-colors duration-quick ease-out focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink hover:bg-raised">
          {photo || m?.photoUrl ? 'Choose another photo' : 'Choose a photo'}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => setPhoto(e.currentTarget.files?.[0] ?? null)} />
        </label>
        <p className="mt-2 text-caption text-faint">{photo ? photo.name + '. ' : ''}It stays on this device.</p>
      </div>
      <div className="flex gap-2 pt-1">
        {m && !birthday && <Button onClick={remove}>Remove</Button>}
        <Button kind="primary" type="submit" className="flex-1">
          {birthday ? 'Save and replay the trip' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
