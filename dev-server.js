// Servidor local para probar el sitio sin Vercel: node dev-server.js
// Sirve los archivos estáticos y ejecuta las mismas funciones de /api.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

// Load .env.local (simple KEY=VALUE lines, no variable expansion).
const envFile = path.join(ROOT, '.env.local');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
}

const { LOCAL_UPLOADS } = await import('./lib/storage.js');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};
const PUBLIC_DIRS = ['css', 'js', 'img', 'fonts', 'admin'];
const vercelConfig = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const globalHeaders = vercelConfig.headers.find((h) => h.source === '/(.*)').headers;

async function serveFile(res, file) {
  try {
    const info = await stat(file);
    if (!info.isFile()) return false;
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(await readFile(file));
    return true;
  } catch {
    return false;
  }
}

function resolveStatic(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return path.join(ROOT, 'index.html');
  if (urlPath === '/admin' || urlPath === '/admin/') return path.join(ROOT, 'admin', 'index.html');
  if (urlPath.startsWith('/uploads/')) return path.join(LOCAL_UPLOADS, path.basename(urlPath));
  const parts = urlPath.split('/').filter(Boolean);
  if (!PUBLIC_DIRS.includes(parts[0])) return null;
  const file = path.normalize(path.join(ROOT, ...parts));
  return file.startsWith(ROOT + path.sep) ? file : null;
}

const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  for (const { key, value } of globalHeaders) res.setHeader(key, value);

  const api = urlPath.match(/^\/api\/([a-z-]+)$/);
  if (api) {
    const file = path.join(ROOT, 'api', `${api[1]}.js`);
    if (!existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
    const mod = await import(pathToFileURL(file).href);
    return mod.default(req, res);
  }

  const file = resolveStatic(urlPath);
  if (file && (await serveFile(res, file))) return;
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('No encontrado');
});

server.listen(PORT, () => console.log(`Nails by Dani → http://localhost:${PORT}  (panel: /admin)`));
