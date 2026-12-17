// Download the source images listed in sources.ts into assets-src/ (skips files already there).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { SOURCES, SRC_DIR } from './sources.ts';

mkdirSync(SRC_DIR, { recursive: true });
for (const s of Object.values(SOURCES)) {
  const to = new URL(s.file, SRC_DIR);
  if (existsSync(to)) continue;
  process.stdout.write(`${s.file} … `);
  const r = await fetch(s.url, { headers: { 'user-agent': 'old-light-build' } });
  if (!r.ok) throw new Error(`${s.url}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  writeFileSync(to, b);
  console.log(`${(b.length / 1048576).toFixed(1)} MB`);
}
console.log('Sources ready in assets-src/.');
