import type { Metadata, Viewport } from 'next';
import { Hanken_Grotesk, Newsreader } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const serif = Newsreader({ subsets: ['latin'], axes: ['opsz'], variable: '--font-newsreader', display: 'swap' });
// Only the map's labels are italic, and the opening has none, so this one can wait until they're written.
const italic = Newsreader({ subsets: ['latin'], style: 'italic', axes: ['opsz'], variable: '--font-newsreader-italic', display: 'swap', preload: false });
const sans = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-hanken', display: 'swap' });

export const metadata: Metadata = {
  title: 'Lightrek: how far your light has travelled',
  description:
    'A 3D journey from Earth to the Milky Way that shows how far light has travelled since any day you choose: a birthday, a wedding, the Moon landing. Enter a date, ride the light past the Moon, planets and stars, zoom out to the whole galaxy, add more moments as extra shells, and visit a star to look back at Earth.',
};

// 'cover' lets the map run under a notch and home bar; the interface keeps clear of them with safe-area insets.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#050f13' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${italic.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
