import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { timingSafeEqual, createHash } from 'node:crypto';
import { HttpError } from './http.js';

const COOKIE = 'nbd_session';
const MAX_AGE = 7 * 24 * 60 * 60; // 7 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new HttpError(500, 'Falta SESSION_SECRET (mínimo 32 caracteres).');
  return new TextEncoder().encode(s);
}

function sameText(a, b) {
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

export async function checkCredentials(user, password) {
  const expectedUser = process.env.ADMIN_USER;
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!expectedUser || !hash) throw new HttpError(500, 'Faltan ADMIN_USER o ADMIN_PASSWORD_HASH.');
  const userOk = sameText(user, expectedUser);
  const passOk = await bcrypt.compare(String(password), hash); // always run, even if the user is wrong
  return userOk && passOk;
}

function cookieAttrs(maxAge) {
  const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function sessionCookie(user) {
  const token = await new SignJWT({ sub: user })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  return `${COOKIE}=${token}; ${cookieAttrs(MAX_AGE)}`;
}

export function clearCookie() {
  return `${COOKIE}=; ${cookieAttrs(0)}`;
}

function readCookie(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return null;
}

export async function requireAdmin(req) {
  const token = readCookie(req);
  if (!token) throw new HttpError(401, 'Sesión no iniciada.');
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
    return payload.sub;
  } catch {
    throw new HttpError(401, 'Sesión expirada. Vuelve a iniciar sesión.');
  }
}
