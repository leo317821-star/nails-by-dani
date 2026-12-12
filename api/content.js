// GET /api/content — datos públicos del sitio.
import { handle, allow, send } from '../lib/http.js';
import { getSite } from '../lib/storage.js';

export default handle(async (req, res) => {
  allow(req, ['GET']);
  const site = await getSite();
  send(res, 200, site, { 'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=60' });
});
