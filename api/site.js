// GET /api/site: datos actuales para el panel (requiere sesión).
// PUT /api/site: guarda en una sola petición servicios, horario, contacto, moneda
//                y los cambios de la galería: orden, descripciones y fotos eliminadas (requiere sesión).
import { handle, allow, send, readJson, requireSameOrigin } from '../lib/http.js';
import { requireAdmin } from '../lib/auth.js';
import { getSite, saveSite, deleteImage } from '../lib/storage.js';
import { cleanSiteInput, cleanGalleryInput } from '../lib/validate.js';

export default handle(async (req, res) => {
  allow(req, ['GET', 'PUT']);
  await requireAdmin(req);
  const noStore = { 'Cache-Control': 'no-store' };
  if (req.method === 'GET') return send(res, 200, await getSite(), noStore);

  requireSameOrigin(req);
  const input = await readJson(req);
  const current = await getSite();
  const next = cleanSiteInput(input, current);
  const { gallery, removed } = cleanGalleryInput(input.gallery, current.gallery || []);
  next.gallery = gallery;
  await saveSite(next);

  // Delete removed photo files only after the new data is saved.
  await Promise.all(
    removed.map((p) => deleteImage(p.key).catch((err) => console.error('No se pudo borrar el archivo', err))),
  );
  send(res, 200, next, noStore);
});
