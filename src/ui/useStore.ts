import { useSyncExternalStore } from 'react';
import type { Store } from '@/store';

/** Subscribe a component to one slice of the store. */
export function useStore<T extends object, U>(store: Store<T>, pick: (s: T) => U): U {
  return useSyncExternalStore(store.subscribe, () => pick(store.get()), () => pick(store.get()));
}
