// Small helpers that work both on Vercel's Node runtime and in dev-server.js.

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wraps a handler: maps HttpError to JSON responses and hides unexpected errors.
export function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, { error: err.message });
      console.error(err);
      send(res, 500, { error: 'Error interno del servidor.' });
    }
  };
}

export function allow(req, methods) {
  if (!methods.includes(req.method)) throw new HttpError(405, 'Método no permitido.');
}

async function readStream(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'El archivo es demasiado grande.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req, limit = 200_000) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  let raw;
  if (typeof req.body === 'string') raw = req.body;
  else if (Buffer.isBuffer(req.body)) raw = req.body.toString('utf8');
  else raw = (await readStream(req, limit)).toString('utf8');
  if (raw.length > limit) throw new HttpError(413, 'Solicitud demasiado grande.');
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw new HttpError(400, 'JSON inválido.');
  }
}

export async function readRaw(req, limit) {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > limit) throw new HttpError(413, 'El archivo es demasiado grande.');
    return req.body;
  }
  return readStream(req, limit);
}

export function query(req) {
  return new URL(req.url, 'http://localhost').searchParams;
}

export function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

// Rejects state-changing requests that don't come from this same site.
export function requireSameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!origin || !host) throw new HttpError(403, 'Origen no permitido.');
  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, 'Origen no permitido.');
  }
  if (originHost !== host) throw new HttpError(403, 'Origen no permitido.');
}
