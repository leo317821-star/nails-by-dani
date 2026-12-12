// POST /api/gallery?alt=...  cuerpo = imagen (application/octet-stream): agrega una foto (requiere sesión).
// El orden, las descripciones y las fotos eliminadas se guardan con PUT /api/site («Guardar cambios»).
import { handle, allow, send, readRaw, query, requireSameOrigin, HttpError } from '../lib/http.js';
import { requireAdmin } from '../lib/auth.js';
import { getSite, saveSite, putImage } from '../lib/storage.js';
import { cleanAlt, sniffImage, newId } from '../lib/validate.js';

const MAX_BYTES = 4 * 1024 * 1024; // límite de cuerpo de Vercel ≈ 4,5 MB
const MAX_PHOTOS = 60;

export default handle(async (req, res) => {
  allow(req, ['POST']);
  await requireAdmin(req);
  requireSameOrigin(req);
  const site = await getSite();
  site.gallery ??= [];
  if (site.gallery.length >= MAX_PHOTOS) throw new HttpError(400, `Máximo ${MAX_PHOTOS} fotos.`);

  const alt = cleanAlt(query(req).get('alt') || '');
  const buffer = await readRaw(req, MAX_BYTES);
  const kind = sniffImage(buffer);
  if (!kind) throw new HttpError(400, 'Solo se aceptan imágenes JPG, PNG o WebP.');

  const { url, key } = await putImage(buffer, kind.ext, kind.type);
  const photo = { id: newId(), url, alt, key };
  site.gallery.push(photo);
  await saveSite(site);
  send(res, 201, { photo }, { 'Cache-Control': 'no-store' });
});
