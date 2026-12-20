// Your light in words: everything the map shows, as text. A view in the panel for anyone, and the whole
// page where the map can't be drawn.
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { Summary } from '@/astro/summary';
import type { Moment } from '@/lightmap';
import { useApp, useOcclude } from './context';
import { Button, Wordmark } from './kit';
import { DURATION, EASE_OUT } from './tokens';
import { useStore } from './useStore';

function Story({ story, level }: { story: Summary; level: 'h2' | 'h3' }) {
  const Heading = level;
  return (
    <div className="space-y-6">
      <p className="text-lead text-soft">{story.lead}</p>
      {story.sections.map((s) => (
        <section key={s.title}>
          <Heading className="mb-2 text-small font-semibold text-soft">{s.title}</Heading>
          {s.text?.map((t) => (
            <p key={t} className="mb-2">
              {t}
            </p>
          ))}
          {s.list && (
            <ul className="divide-y divide-line border-y border-line">
              {s.list.map((l) => (
                <li key={l.what} className="flex flex-wrap justify-between gap-x-4 py-2">
                  <span>{l.what}</span> <span className="text-soft tabular">{l.when}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** The panel's view of it, from the map's own numbers. */
export function InWords() {
  const { store, engine } = useApp();
  const moments = useStore(store, (s) => s.moments);
  // Told from the moment it's opened; it doesn't count on while being read.
  const story = useMemo(() => (moments.length ? engine.current?.inWords() : null), [engine, moments]);
  return story && <Story story={story} level="h3" />;
}

/** The page for a browser that can't draw the map. It works the story out from the star file itself. */
export function WordsPage({ stars }: { stars: () => Promise<ArrayBuffer> }) {
  const { store } = useApp();
  const moments = useStore(store, (s) => s.moments);
  const [story, setStory] = useState<Summary | 'failed' | null>(null);
  const occlude = useOcclude<HTMLElement>();
  const head = useRef<HTMLHeadingElement>(null);

  // The question has gone and focus with it: start reading from the top of the story.
  useEffect(() => {
    if (story) head.current?.focus({ preventScroll: true });
  }, [story]);

  useEffect(() => {
    let gone = false;
    const tell = async (m: readonly Moment[]) => {
      const [file, { tellStory }] = await Promise.all([stars(), import('@/story')]);
      if (!gone) setStory(tellStory(m, file));
    };
    tell(moments).catch(() => !gone && setStory('failed'));
    return () => {
      gone = true;
    };
  }, [moments, stars]);

  return (
    <>
      {/* Over the picture on phones; on desktops it heads the words, and scrolls with them. */}
      <Wordmark className="pointer-events-none fixed top-0 z-chrome px-safe pt-safe desk:hidden" />
      {/* The picture has the top of a phone's screen and the right of a desktop's; the words scroll in the rest. */}
      <motion.main
        ref={occlude}
        data-occlude
        data-scene="words"
        data-scroller
        initial={{ opacity: 0 }}
        // After the question has faded: the two share a place.
        animate={{ opacity: 1, transition: { duration: DURATION.slow, delay: DURATION.calm, ease: EASE_OUT } }}
        className="quiet-scroll fixed inset-x-0 top-still bottom-0 z-chrome overflow-y-auto bg-scene px-safe pt-4 pb-safe dock-bottom desk:inset-y-0 desk:right-auto desk:w-words desk:bg-transparent desk:pt-safe desk:dock-left"
      >
        <Wordmark className="hidden pb-4 desk:block" />
        {story === 'failed' ? (
          <p role="alert">The star data didn’t load. Refresh the page to try again.</p>
        ) : (
          story && (
            <>
              <h1 ref={head} tabIndex={-1} className="mb-3 font-serif text-headline tracking-tight text-balance outline-none">
                {story.head}
              </h1>
              <Story story={story} level="h2" />
              <Button className="mt-6" onClick={() => store.set({ opening: true })}>
                Try another birthday
              </Button>
              <p className="mt-6 text-caption text-faint">
                This browser can’t draw the 3D map, which needs WebGL 2, so here it is in words. Star data:{' '}
                <a className="underline decoration-edge underline-offset-2 hover:decoration-ink" href="https://codeberg.org/astronexus/hyg">
                  HYG database
                </a>
                , CC BY-SA 4.0. Picture: Lightrek, using Earth images from NASA and{' '}
                <a className="underline decoration-edge underline-offset-2 hover:decoration-ink" href="https://www.solarsystemscope.com/textures/">
                  Solar System Scope
                </a>
                , CC BY 4.0.
              </p>
            </>
          )
        )}
      </motion.main>
    </>
  );
}
