// POST /api/login — inicia sesión del panel.
import { handle, allow, send, readJson, clientIp, requireSameOrigin, HttpError } from '../lib/http.js';
import { checkCredentials, sessionCookie } from '../lib/auth.js';
import { getFailures, addFailure, clearFailures } from '../lib/storage.js';

const MAX_FAILS = 5;

export default handle(async (req, res) => {
  allow(req, ['POST']);
  requireSameOrigin(req);
  const ip = clientIp(req);
  if ((await getFailures(ip)) >= MAX_FAILS) {
    throw new HttpError(429, 'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.');
  }
  const { user, password } = await readJson(req, 2_000);
  if (typeof user !== 'string' || typeof password !== 'string' || !user || !password) {
    throw new HttpError(400, 'Escribe usuario y contraseña.');
  }
  if (!(await checkCredentials(user.trim(), password))) {
    const fails = await addFailure(ip);
    const left = MAX_FAILS - fails;
    throw new HttpError(401, left > 0 ? `Usuario o contraseña incorrectos. Te quedan ${left} intentos.` : 'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.');
  }
  await clearFailures(ip);
  send(res, 200, { ok: true }, { 'Set-Cookie': await sessionCookie(user.trim()), 'Cache-Control': 'no-store' });
});
