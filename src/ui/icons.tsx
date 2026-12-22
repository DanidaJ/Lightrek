// A few line icons, drawn on a 20-unit grid in the current text colour.
import type { SVGProps } from 'react';

const Svg = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p} />
);

export const MenuIcon = () => (
  <Svg>
    <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
  </Svg>
);
export const CloseIcon = () => (
  <Svg>
    <path d="M5 5l10 10M15 5L5 15" />
  </Svg>
);
export const BackIcon = () => (
  <Svg>
    <path d="M12 4.5L6.5 10l5.5 5.5" />
  </Svg>
);
export const DownIcon = ({ className = '' }: { className?: string }) => (
  <Svg className={className}>
    <path d="M5.5 8l4.5 4.5L14.5 8" />
  </Svg>
);
export const SearchIcon = () => (
  <Svg>
    <circle cx="8.75" cy="8.75" r="5.25" />
    <path d="M12.75 12.75l3.75 3.75" />
  </Svg>
);
export const ReplayIcon = () => (
  <Svg>
    <path d="M4.2 8.2A6 6 0 1 1 4 11.6" />
    <path d="M3.5 4v4.4h4.4" />
  </Svg>
);
export const PlusIcon = () => (
  <Svg>
    <path d="M10 4v12M4 10h12" />
  </Svg>
);
export const SoundIcon = ({ on }: { on: boolean }) => (
  <Svg>
    <path d="M3.5 7.9v4.2h2.6l3.7 3V4.9l-3.7 3z" />
    {on ? <path d="M12.6 7.6a3.4 3.4 0 0 1 0 4.8M14.9 5.4a6.5 6.5 0 0 1 0 9.2" /> : <path d="M13 8l4 4M17 8l-4 4" />}
  </Svg>
);
