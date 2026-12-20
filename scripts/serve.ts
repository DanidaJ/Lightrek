// A tiny static file server for tests: node scripts/serve.ts <folder> <port>
// Text, scripts and WebAssembly are sent compressed, as any real host does, so loading can be measured.
import { createServer } from 'node:http';
import { brotliCompressSync, constants } from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

const [dir = 'out', port = '3100'] = process.argv.slice(2);
const root = resolve(dir);
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.webp': 'image/webp',
};
const PACKED = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.wasm']);

/** Compressed files, until they change on disk. */
const packed = new Map<string, { at: number; body: Buffer }>();
async function pack(file: string): Promise<Buffer> {
  const at = (await stat(file)).mtimeMs, had = packed.get(file);
  if (had?.at === at) return had.body;
  const body = brotliCompressSync(await readFile(file), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
  packed.set(file, { at, body });
  return body;
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  let file = normalize(join(root, path));
  if (file !== root && !file.startsWith(root + sep)) return void res.writeHead(403).end();
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
  } catch {
    if (!extname(file)) file += '.html';
  }
  try {
    const br = PACKED.has(extname(file)) && String(req.headers['accept-encoding']).includes('br');
    const body = br ? await pack(file) : await readFile(file);
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': body.length, 'cache-control': 'no-store', ...(br && { 'content-encoding': 'br' }),
    }).end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
}).listen(Number(port), '127.0.0.1', () => console.log(`Serving ${root} at http://127.0.0.1:${port}`));
