import { randomBytes } from 'node:crypto';
import { HttpError } from './http.js';

export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const CURRENCIES = ['CUP', 'USD', 'MLC', 'EUR'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function fail(msg) {
  throw new HttpError(400, msg);
}

function text(value, field, { min = 0, max }) {
  const v = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (v.length < min) fail(`${field}: es obligatorio.`);
  if (v.length > max) fail(`${field}: máximo ${max} caracteres.`);
  return v;
}

function optionalNumber(value, field, { min, max, integer = false }) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) fail(`${field}: debe ser un número.`);
  if (integer && !Number.isInteger(n)) fail(`${field}: debe ser un número entero.`);
  if (n < min || n > max) fail(`${field}: debe estar entre ${min} y ${max}.`);
  return integer ? n : Math.round(n * 100) / 100;
}

export function newId() {
  return randomBytes(6).toString('hex');
}

// Validates the editable part of the site (everything except the gallery).
export function cleanSiteInput(input, current) {
  if (!input || typeof input !== 'object') fail('Datos inválidos.');

  const business = {
    name: current.business?.name || 'Nails by Dani',
    tagline: text(input.business?.tagline, 'Eslogan', { max: 140 }),
  };

  const whatsapp = String(input.contact?.whatsapp ?? '').replace(/\D/g, '');
  if (whatsapp.length < 8 || whatsapp.length > 15) fail('WhatsApp: escribe el número con código de país (8 a 15 dígitos).');
  const instagram = text(input.contact?.instagram, 'Instagram', { max: 30 }).replace(/^@/, '');
  if (instagram && !/^[A-Za-z0-9._]+$/.test(instagram)) fail('Instagram: solo letras, números, puntos y guiones bajos.');
  const contact = {
    whatsapp,
    phoneDisplay: text(input.contact?.phoneDisplay, 'Teléfono', { min: 1, max: 30 }),
    instagram,
    address: text(input.contact?.address, 'Dirección', { min: 1, max: 200 }),
  };

  const currency = CURRENCIES.includes(input.currency) ? input.currency : fail('Moneda no válida.');

  if (!Array.isArray(input.hours) || input.hours.length !== 7) fail('Horario inválido.');
  const hours = DAYS.map((day, i) => {
    const h = input.hours[i] || {};
    const open = Boolean(h.open);
    const from = TIME.test(h.from) ? h.from : fail(`${day}: hora de apertura inválida.`);
    const to = TIME.test(h.to) ? h.to : fail(`${day}: hora de cierre inválida.`);
    if (open && to <= from) fail(`${day}: la hora de cierre debe ser después de la apertura.`);
    return { day, open, from, to };
  });

  if (!Array.isArray(input.services)) fail('Servicios inválidos.');
  if (input.services.length > 80) fail('Máximo 80 servicios.');
  const seen = new Set();
  const services = input.services.map((s, i) => {
    const label = `Servicio ${i + 1}`;
    let id = typeof s?.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(s.id) ? s.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    return {
      id,
      name: text(s?.name, `${label} — nombre`, { min: 1, max: 80 }),
      price: optionalNumber(s?.price, `${label} — precio`, { min: 0, max: 10_000_000 }),
      duration: optionalNumber(s?.duration, `${label} — duración`, { min: 1, max: 600, integer: true }),
    };
  });

  return { ...current, business, contact, currency, hours, services };
}

// Gallery changes from the panel: new order, descriptions and removals.
// Only photos that already exist can appear (new ones come in through /api/gallery).
export function cleanGalleryInput(input, current) {
  if (input === undefined) return { gallery: current, removed: [] };
  if (!Array.isArray(input)) fail('Galería inválida.');
  const byId = new Map(current.map((g) => [g.id, g]));
  const kept = new Set();
  const gallery = input.map((g) => {
    const item = byId.get(g?.id);
    if (!item) fail('Una de las fotos ya no existe. Recarga la página.');
    if (kept.has(item.id)) fail('Foto repetida en la galería.');
    kept.add(item.id);
    return { ...item, alt: cleanAlt(g.alt) };
  });
  return { gallery, removed: current.filter((g) => !kept.has(g.id)) };
}

export function cleanAlt(value) {
  return text(value, 'Descripción de la foto', { max: 140 });
}

// Detects the real image type from the file's first bytes.
export function sniffImage(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', type: 'image/png' };
  }
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { ext: 'webp', type: 'image/webp' };
  }
  return null;
}
