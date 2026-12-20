// Everything that isn't in the bar: moments, finding a star, a star's details, editing a moment and
// what's real. A side panel on desktops; a bottom sheet, dragged down to close, below that.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react';
import type { Panel as View } from '@/store';
import { About } from './About';
import { EditMoment } from './EditMoment';
import { FindStar } from './FindStar';
import { Menu } from './Menu';
import { StarView } from './Star';
import { InWords } from './Words';
import { close, useApp, useMedia, useOcclude, type App } from './context';
import { BackIcon, CloseIcon } from './icons';
import { IconButton } from './kit';
import { DESK, DURATION, EASE_OUT, SHEET_CLOSE, TRAVEL } from './tokens';
import { useStore } from './useStore';

/** Close the panel. Standing on a star, that goes back to the look-back rather than leaving it. */
export function closePanel(app: App, visiting: boolean): void {
  if (visiting) app.store.set({ panel: 'star' });
  else close(app);
}

export function Panel({ visiting }: { visiting: boolean }) {
  const { store } = useApp();
  const view = useStore(store, (s) => s.panel);
  const desk = useMedia(DESK);
  // Standing on a star, its details are the look-back itself, not a panel.
  const show = view && !(view === 'star' && visiting) ? view : null;
  return (
    <AnimatePresence>
      {show && (desk ? <Side key="side" view={show} visiting={visiting} /> : <Sheet key="sheet" view={show} visiting={visiting} />)}
    </AnimatePresence>
  );
}

type Props = { view: Exclude<View, null>; visiting: boolean };

function Side({ view, visiting }: Props) {
  const occlude = useOcclude<HTMLElement>();
  const id = useId();
  return (
    <div className="pointer-events-none fixed inset-y-0 right-0 z-panel flex pt-safe pr-safe pb-safe">
      <motion.aside
        ref={occlude}
        data-occlude
        data-panel
        aria-labelledby={id}
        initial={{ x: TRAVEL.panel, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: TRAVEL.panel, opacity: 0 }}
        transition={{ duration: DURATION.calm, ease: EASE_OUT }}
        className="pointer-events-auto flex w-panel flex-col overflow-hidden rounded-panel border border-line bg-panel dock-right"
      >
        <Body view={view} visiting={visiting} titleId={id} desk />
      </motion.aside>
    </div>
  );
}

function Sheet({ view, visiting }: Props) {
  const app = useApp();
  const occlude = useOcclude<HTMLElement>();
  const drag = useDragControls();
  const id = useId();
  const end = (_: unknown, i: PanInfo) => {
    if (i.offset.y > SHEET_CLOSE.distance || i.velocity.y > SHEET_CLOSE.speed) closePanel(app, visiting);
  };
  return (
    <motion.section
      ref={occlude}
      data-occlude
      data-panel
      aria-labelledby={id}
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={{ duration: DURATION.calm, ease: EASE_OUT }}
      drag="y"
      dragControls={drag}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 1 }}
      onDragEnd={end}
      className="fixed inset-x-0 bottom-0 z-sheet mx-auto flex max-h-sheet flex-col rounded-t-panel border border-b-0 border-line bg-panel pb-home dock-bottom tab:max-w-wide"
    >
      {/* The handle: drag it down to close. */}
      <div onPointerDown={(e) => drag.start(e)} className="flex h-5 shrink-0 cursor-grab touch-none justify-center pt-2" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-edge" />
      </div>
      <Body view={view} visiting={visiting} titleId={id} desk={false} />
    </motion.section>
  );
}

function Body({ view, visiting, titleId, desk }: Props & { titleId: string; desk: boolean }) {
  const app = useApp();
  const star = useStore(app.store, (s) => s.star?.name);
  const editing = useStore(app.store, (s) => s.editing);
  const editingExists = useStore(app.store, (s) => s.editing < s.moments.length);
  const title = useRef<HTMLHeadingElement>(null);

  // Move focus into the panel as it opens or changes view, for keyboards and screen readers. The star
  // finder on a desktop puts it in the search field instead.
  useEffect(() => {
    if (!(view === 'find' && desk)) title.current?.focus({ preventScroll: true });
  }, [view, desk]);

  const back: View = view === 'find' && visiting ? 'star' : view === 'find' || view === 'edit' || view === 'words' || view === 'about' ? 'menu' : null;
  const heading: Record<Props['view'], string> = {
    menu: 'Moments and stars',
    find: 'Find a star',
    star: star ?? '',
    edit: editing === 0 ? 'Your birthday' : editingExists ? 'Change this moment' : 'Add a moment',
    words: 'Your light in words',
    about: 'What’s real here',
  };
  const content: Record<Props['view'], ReactNode> = {
    menu: <Menu />,
    find: <FindStar autoFocus={desk} />,
    star: <StarView />,
    edit: <EditMoment key={editing} />,
    words: <InWords />,
    about: <About />,
  };

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 px-2 pt-2 pb-1">
        {back && (
          <IconButton label="Back" onClick={() => app.store.set({ panel: back })}>
            <BackIcon />
          </IconButton>
        )}
        <h2 ref={title} id={titleId} tabIndex={-1} className={`min-w-0 flex-1 truncate font-serif text-title focus:outline-none ${back ? 'px-1' : 'px-3'}`}>
          {heading[view]}
        </h2>
        <IconButton label="Close" onClick={() => closePanel(app, visiting)}>
          <CloseIcon />
        </IconButton>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={view}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.quick, ease: EASE_OUT }}
          data-scroller
          className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-4"
        >
          {content[view]}
        </motion.div>
      </AnimatePresence>
    </>
  );
}
