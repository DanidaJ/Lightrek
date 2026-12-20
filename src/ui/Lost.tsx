// The browser took the graphics away and hasn't given them back. Rare, and a reload fixes it.
import { motion } from 'motion/react';
import { Button } from './kit';
import { DURATION, EASE_OUT } from './tokens';

export function Lost() {
  return (
    <motion.div
      role="alert"
      className="fixed inset-0 z-sheet m-auto h-fit w-full max-w-measure p-edge text-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: DURATION.calm, ease: EASE_OUT }}
    >
      <p className="font-serif text-title">The map has stopped</p>
      <p className="mt-2 text-soft">The browser stopped the graphics it’s drawn with. Your dates are saved.</p>
      <Button kind="primary" autoFocus className="mt-4" onClick={() => location.reload()}>
        Start it again
      </Button>
    </motion.div>
  );
}
