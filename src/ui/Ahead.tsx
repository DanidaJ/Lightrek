// Puts the engine's code in the page's head, to download alongside everything else. It's imported from an
// effect in App, so without this it would only be asked for once the page's own code had run.
import { Suspense } from 'react';
import dynamic from 'next/dynamic';

const Engine = dynamic(() => import('@/engine/Engine').then(() => () => null));

/** Draws nothing. The boundary keeps the page from waiting for it. */
export const Ahead = () => (
  <Suspense fallback={null}>
    <Engine />
  </Suspense>
);
