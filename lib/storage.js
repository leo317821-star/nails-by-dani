// Storage layer.
// - In production (Vercel): site data in Upstash Redis, photos in Vercel Blob.
// - Locally (no env vars): JSON file and photos under .local-data/.
import { readFile, writeFile, mkdir, rename, unlink } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError } from './http.js';
import seed from './seed.json' with { type: 'json' };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_DIR = path.join(ROOT, '.local-data');
const LOCAL_SITE = path.join(LOCAL_DIR, 'site.json');
export const LOCAL_UPLOADS = path.join(LOCAL_DIR, 'uploads');

const SITE_KEY = 'nbd:site';

const redisUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
const onVercel = Boolean(process.env.VERCEL);

let redisPromise;
function redis() {
  if (!redisUrl || !redisToken) {
    if (onVercel) throw new HttpError(500, 'Falta configurar Upstash Redis en Vercel.');
    return null;
  }
  redisPromise ??= import('@upstash/redis').then(({ Redis }) => new Redis({ url: redisUrl, token: redisToken }));
  return redisPromise;
}

function loadSeed() {
  return structuredClone(seed);
}

export async function getSite() {
  const r = redis();
  if (r) {
    const site = await (await r).get(SITE_KEY);
    return site ?? loadSeed();
  }
  try {
    return JSON.parse(await readFile(LOCAL_SITE, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return loadSeed();
    throw err;
  }
}

export async function saveSite(site) {
  const r = redis();
  if (r) {
    await (await r).set(SITE_KEY, site);
    return;
  }
  await mkdir(LOCAL_DIR, { recursive: true });
  const tmp = `${LOCAL_SITE}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(tmp, JSON.stringify(site, null, 2));
  await rename(tmp, LOCAL_SITE);
}

// ---- Photos ----

export async function putImage(buffer, ext, contentType) {
  const name = `${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`;
  if (blobToken) {
    const { put } = await import('@vercel/blob');
    const blob = await put(`galeria/${name}`, buffer, { access: 'public', contentType, token: blobToken });
    return { url: blob.url, key: blob.url };
  }
  if (onVercel) throw new HttpError(500, 'Falta configurar Vercel Blob para subir fotos.');
  await mkdir(LOCAL_UPLOADS, { recursive: true });
  await writeFile(path.join(LOCAL_UPLOADS, name), buffer);
  return { url: `/uploads/${name}`, key: `local:${name}` };
}

export async function deleteImage(key) {
  if (!key) return; // seed photos ship with the site and are only unlisted
  if (key.startsWith('local:')) {
    const name = path.basename(key.slice(6));
    await unlink(path.join(LOCAL_UPLOADS, name)).catch(() => {});
    return;
  }
  if (blobToken) {
    const { del } = await import('@vercel/blob');
    await del(key, { token: blobToken });
  }
}

// ---- Login rate limiting ----

const memoryFails = new Map();
const LOCK_SECONDS = 15 * 60;

export async function getFailures(id) {
  const r = redis();
  if (r) return Number((await (await r).get(`nbd:fail:${id}`)) || 0);
  const entry = memoryFails.get(id);
  if (!entry || entry.until < Date.now()) return 0;
  return entry.count;
}

export async function addFailure(id) {
  const r = redis();
  if (r) {
    const client = await r;
    const count = await client.incr(`nbd:fail:${id}`);
    if (count === 1) await client.expire(`nbd:fail:${id}`, LOCK_SECONDS);
    return count;
  }
  const entry = memoryFails.get(id);
  const fresh = !entry || entry.until < Date.now();
  const next = { count: fresh ? 1 : entry.count + 1, until: fresh ? Date.now() + LOCK_SECONDS * 1000 : entry.until };
  memoryFails.set(id, next);
  return next.count;
}

export async function clearFailures(id) {
  const r = redis();
  if (r) return (await r).del(`nbd:fail:${id}`);
  memoryFails.delete(id);
}
