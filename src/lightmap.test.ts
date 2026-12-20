import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSaved, save } from './lightmap';

/** A stand-in for the browser's localStorage. */
function storage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('saved moments', () => {
  it('is nothing on a first visit', () => {
    vi.stubGlobal('localStorage', storage());
    expect(loadSaved()).toBeNull();
  });

  it('round-trips, keeping only label and date', () => {
    vi.stubGlobal('localStorage', storage());
    save([{ label: 'You were born', date: '2002-03-14', photoUrl: 'blob:x' }]);
    expect(loadSaved()).toEqual([{ label: 'You were born', date: '2002-03-14' }]);
  });

  it('moves moments saved under the old name over, once', () => {
    const s = storage({ 'oldlight-moments': '[{"label":"You were born","date":"1990-07-01"}]' });
    vi.stubGlobal('localStorage', s);
    expect(loadSaved()).toEqual([{ label: 'You were born', date: '1990-07-01' }]);
    expect(s.keys()).toEqual(['lightrek-moments']);
  });
});
