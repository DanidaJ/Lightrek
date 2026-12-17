import type { NextConfig } from 'next';

// A static site: nothing needs a server until the gift link.
const config: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  images: { unoptimized: true },
  // The development badge would sit over the map's controls in screenshots.
  devIndicators: false,
  // TypeScript 7 ships only the native compiler, so type-check through its CLI.
  experimental: { useTypeScriptCli: true },
};

export default config;
