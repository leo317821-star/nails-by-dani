// POST /api/logout — cierra la sesión.
import { handle, allow, send, requireSameOrigin } from '../lib/http.js';
import { clearCookie } from '../lib/auth.js';

export default handle(async (req, res) => {
  allow(req, ['POST']);
  requireSameOrigin(req);
  send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie(), 'Cache-Control': 'no-store' });
});
