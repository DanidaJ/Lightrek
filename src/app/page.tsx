import { preload } from 'react-dom';
import { App } from '@/ui/App';
import { DECODER_FILES, FIRST } from '@/loading';

export default function Page() {
  // Asked for from the first bytes of the page, so nothing Earth needs waits for the code that uses it.
  for (const f of [FIRST.earth, FIRST.stars, ...DECODER_FILES.map((f) => FIRST.decoder + f)]) preload(f, { as: 'fetch', crossOrigin: 'anonymous', fetchPriority: 'low' });
  return <App />;
}
