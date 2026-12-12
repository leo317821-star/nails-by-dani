// Nails by Dani — panel de administración
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const clone = (o) => JSON.parse(JSON.stringify(o));

  let saved = null; // last version confirmed by the server
  let draft = null; // editable copy (services, hours, contact, currency, tagline)

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k === 'value') node.value = v;
      else if (k === 'checked') node.checked = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children) if (c !== null && c !== undefined) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return node;
  }

  // ---------- API ----------
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }

  async function api(method, url, body, raw = false) {
    const opts = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
    if (body !== undefined) {
      if (raw) { opts.body = body; opts.headers['Content-Type'] = 'application/octet-stream'; }
      else { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
    }
    let res;
    try {
      res = await fetch(url, opts);
    } catch {
      throw new ApiError(0, 'Sin conexión. Revisa tu internet e inténtalo de nuevo.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && url !== '/api/login') {
      showLogin(saved ? 'Tu sesión terminó. Vuelve a entrar.' : '');
      throw new ApiError(401, data.error);
    }
    if (!res.ok) throw new ApiError(res.status, data.error || 'Algo salió mal.');
    return data;
  }

  // ---------- UI helpers ----------
  let toastTimer;
  function toast(message, isError = false) {
    const t = $('#toast');
    t.textContent = message;
    t.classList.toggle('error', isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, isError ? 6000 : 2600);
  }

  function editablePart(site) {
    return {
      business: { tagline: site.business?.tagline || '' },
      contact: { ...site.contact },
      currency: site.currency,
      hours: clone(site.hours),
      services: clone(site.services),
      gallery: (site.gallery || []).map((g) => ({ id: g.id, url: g.url, alt: g.alt || '' })),
    };
  }

  function isDirty() {
    return JSON.stringify(draft) !== JSON.stringify(editablePart(saved));
  }

  function updateSavebar() {
    $('#savebar').hidden = !isDirty();
  }

  // ---------- Login ----------
  function showLogin(message) {
    $('#panel-view').hidden = true;
    $('#login-view').hidden = false;
    const err = $('#login-error');
    err.hidden = !message;
    err.textContent = message || '';
    $('#login-form [name="user"]').focus();
  }

  function initLogin() {
    const form = $('#login-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type="submit"]', form);
      const err = $('#login-error');
      err.hidden = true;
      btn.disabled = true;
      try {
        await api('POST', '/api/login', { user: form.user.value, password: form.password.value });
        form.password.value = '';
        await loadPanel();
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
  }

  // ---------- Tabs ----------
  function initTabs() {
    const tabs = $$('.tabs [role="tab"]');
    const select = (tab) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        $(`#${t.getAttribute('aria-controls')}`).hidden = !on;
      });
    };
    tabs.forEach((t, i) => {
      t.tabIndex = i === 0 ? 0 : -1;
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        next.focus();
        select(next);
      });
    });
  }

  // ---------- Services ----------
  function renderServices(focusIndex) {
    const list = $('#service-list');
    list.replaceChildren();
    const services = draft.services;
    $('#services-empty').hidden = services.length > 0;
    $$('[data-currency]').forEach((n) => { n.textContent = draft.currency; });

    services.forEach((s, i) => {
      const onInput = (field, parse) => (e) => {
        s[field] = parse(e.target.value);
        updateSavebar();
      };
      const toNumberOrNull = (v) => {
        if (v.trim() === '') return null;
        const n = Number(v.replace(',', '.'));
        return Number.isNaN(n) ? v : n; // the server rejects non-numbers with a clear message
      };
      list.append(
        el('li', { class: 'service-row' },
          el('label', { class: 'f-name' }, el('span', {}, 'Nombre'),
            el('input', { value: s.name, maxlength: 80, placeholder: 'Ej.: Manicure semipermanente', 'aria-label': `Nombre del servicio ${i + 1}`, oninput: onInput('name', (v) => v) })),
          el('label', {}, el('span', {}, `Precio (${draft.currency})`),
            el('input', { value: s.price ?? '', inputmode: 'decimal', placeholder: 'Consultar', 'aria-label': `Precio del servicio ${i + 1}`, oninput: onInput('price', toNumberOrNull) })),
          el('label', {}, el('span', {}, 'Duración (min)'),
            el('input', { value: s.duration ?? '', inputmode: 'numeric', placeholder: 'Opcional', 'aria-label': `Duración en minutos del servicio ${i + 1}`, oninput: onInput('duration', toNumberOrNull) })),
          el('div', { class: 'row-actions' },
            el('button', { type: 'button', class: 'icon-btn', title: 'Subir', 'aria-label': 'Subir', disabled: i === 0, onclick: () => moveService(i, -1) }, '↑'),
            el('button', { type: 'button', class: 'icon-btn', title: 'Bajar', 'aria-label': 'Bajar', disabled: i === services.length - 1, onclick: () => moveService(i, 1) }, '↓'),
            el('button', { type: 'button', class: 'icon-btn danger', title: 'Eliminar', 'aria-label': `Eliminar ${s.name || 'servicio'}`, onclick: () => removeService(i) }, '✕'),
          ),
        ),
      );
    });
    if (focusIndex !== undefined) $$('.service-row')[focusIndex]?.querySelector('input')?.focus();
  }

  function moveService(i, dir) {
    const j = i + dir;
    [draft.services[i], draft.services[j]] = [draft.services[j], draft.services[i]];
    renderServices();
    $$('.service-row')[j]?.querySelectorAll('.icon-btn')[dir < 0 ? 0 : 1]?.focus();
    updateSavebar();
  }

  function removeService(i) {
    const name = draft.services[i].name || 'Servicio';
    draft.services.splice(i, 1);
    renderServices();
    updateSavebar();
    toast(`«${name}» se eliminará al pulsar «Guardar cambios».`);
  }

  // ---------- Hours & contact ----------
  function renderInfo() {
    const list = $('#hours-list');
    list.replaceChildren(
      ...draft.hours.map((h) => {
        const row = el('div', { class: `hour-row${h.open ? '' : ' closed'}` });
        const sync = () => { row.classList.toggle('closed', !h.open); updateSavebar(); };
        row.append(
          el('label', { class: 'day' },
            el('input', { type: 'checkbox', checked: h.open, onchange: (e) => { h.open = e.target.checked; sync(); } }),
            h.day),
          el('input', { type: 'time', value: h.from, 'aria-label': `${h.day}: abre`, oninput: (e) => { h.from = e.target.value; sync(); } }),
          el('span', { class: 'sep' }, 'a'),
          el('input', { type: 'time', value: h.to, 'aria-label': `${h.day}: cierra`, oninput: (e) => { h.to = e.target.value; sync(); } }),
        );
        return row;
      }),
    );

    const bind = (id, get, set) => {
      const input = $(id);
      input.value = get();
      input.oninput = () => { set(input.value); updateSavebar(); };
    };
    bind('#f-whatsapp', () => draft.contact.whatsapp, (v) => { draft.contact.whatsapp = v; });
    bind('#f-phone', () => draft.contact.phoneDisplay, (v) => { draft.contact.phoneDisplay = v; });
    bind('#f-instagram', () => draft.contact.instagram, (v) => { draft.contact.instagram = v; });
    bind('#f-address', () => draft.contact.address, (v) => { draft.contact.address = v; });
    bind('#f-tagline', () => draft.business.tagline, (v) => { draft.business.tagline = v; });
    const cur = $('#f-currency');
    cur.value = draft.currency;
    cur.onchange = () => { draft.currency = cur.value; renderServices(); updateSavebar(); };
  }

  // ---------- Gallery ----------
  // Order, descriptions and removals stay pending until «Guardar cambios».
  function renderGallery(focus) {
    const grid = $('#photo-grid');
    const photos = draft.gallery;
    $('#gallery-empty').hidden = photos.length > 0;
    grid.replaceChildren(
      ...photos.map((p, i) =>
        el('li', { class: 'photo-card' },
          el('img', { src: p.url, alt: p.alt || '', loading: 'lazy' }),
          el('div', { class: 'photo-body' },
            el('input', {
              value: p.alt, maxlength: 140, placeholder: 'Descripción (ej.: uñas vino con foil)', 'aria-label': `Descripción de la foto ${i + 1}`,
              oninput: (e) => { p.alt = e.target.value; updateSavebar(); },
            }),
            el('div', { class: 'photo-actions' },
              el('div', { class: 'move' },
                el('button', { type: 'button', class: 'icon-btn', title: 'Mover antes', 'aria-label': 'Mover antes', disabled: i === 0, onclick: () => movePhoto(i, -1) }, '←'),
                el('button', { type: 'button', class: 'icon-btn', title: 'Mover después', 'aria-label': 'Mover después', disabled: i === photos.length - 1, onclick: () => movePhoto(i, 1) }, '→'),
              ),
              el('button', { type: 'button', class: 'icon-btn danger', title: 'Eliminar foto', 'aria-label': `Eliminar foto ${i + 1}`, onclick: () => removePhoto(i) }, '✕'),
            ),
          ),
        ),
      ),
    );
    if (focus) $$('.photo-card')[focus.index]?.querySelectorAll('.move .icon-btn')[focus.button]?.focus();
  }

  function movePhoto(i, dir) {
    const j = i + dir;
    [draft.gallery[i], draft.gallery[j]] = [draft.gallery[j], draft.gallery[i]];
    renderGallery({ index: j, button: dir < 0 ? 0 : 1 });
    updateSavebar();
  }

  function removePhoto(i) {
    draft.gallery.splice(i, 1);
    renderGallery();
    updateSavebar();
    toast('La foto se eliminará al pulsar «Guardar cambios».');
  }

  // Resize in the browser so uploads stay small and fast (and under Vercel's body limit).
  async function shrink(file, max = 1600, quality = 0.85) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo procesar la imagen.'))), 'image/jpeg', quality));
  }

  function initUpload() {
    const input = $('#upload');
    const status = $('#upload-status');
    input.addEventListener('change', async () => {
      const files = [...input.files];
      input.value = '';
      if (!files.length) return;
      let ok = 0;
      for (const [n, file] of files.entries()) {
        status.hidden = false;
        status.textContent = `Subiendo foto ${n + 1} de ${files.length}…`;
        try {
          const blob = await shrink(file);
          const { photo } = await api('POST', `/api/gallery?alt=${encodeURIComponent('Trabajo de uñas de Nails by Dani')}`, blob, true);
          // Uploads are saved right away; add them to both copies so they don't count as pending changes.
          saved.gallery = [...(saved.gallery || []), photo];
          draft.gallery.push({ id: photo.id, url: photo.url, alt: photo.alt || '' });
          renderGallery();
          ok++;
        } catch (ex) {
          if (ex.status === 401) return;
          toast(`«${file.name}»: ${ex.message}`, true);
        }
      }
      status.hidden = true;
      if (ok) toast(ok === 1 ? 'Foto subida. Puedes escribirle una descripción.' : `${ok} fotos subidas.`);
    });
  }

  // ---------- Save / discard ----------
  function markInvalid(message) {
    // Highlight the field mentioned in a server validation message, when we can tell which one.
    $$('[aria-invalid="true"]').forEach((n) => n.removeAttribute('aria-invalid'));
    const m = message.match(/^Servicio (\d+) — (nombre|precio|duración)/);
    if (m) {
      const row = $$('.service-row')[Number(m[1]) - 1];
      const input = row?.querySelectorAll('input')[{ nombre: 0, precio: 1, 'duración': 2 }[m[2]]];
      $('#t-services').click();
      input?.setAttribute('aria-invalid', 'true');
      input?.focus();
    }
  }

  async function save() {
    const btn = $('#save');
    btn.disabled = true;
    try {
      const site = await api('PUT', '/api/site', draft);
      saved = site;
      draft = editablePart(site);
      renderServices();
      renderInfo();
      renderGallery();
      updateSavebar();
      $$('[aria-invalid="true"]').forEach((n) => n.removeAttribute('aria-invalid'));
      toast('Cambios guardados. Ya se ven en la página.');
    } catch (ex) {
      if (ex.status !== 401) { toast(ex.message, true); markInvalid(ex.message); }
    } finally {
      btn.disabled = false;
    }
  }

  function discard() {
    draft = editablePart(saved);
    renderServices();
    renderInfo();
    renderGallery();
    updateSavebar();
  }

  // ---------- Boot ----------
  async function loadPanel() {
    saved = await api('GET', '/api/site');
    draft = editablePart(saved);
    $('#login-view').hidden = true;
    $('#panel-view').hidden = false;
    renderServices();
    renderInfo();
    renderGallery();
    updateSavebar();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    initLogin();
    initTabs();
    initUpload();
    $('#add-service').addEventListener('click', () => {
      draft.services.push({ id: '', name: '', price: null, duration: null });
      renderServices(draft.services.length - 1);
      updateSavebar();
    });
    $('#save').addEventListener('click', save);
    $('#discard').addEventListener('click', discard);
    $('#logout').addEventListener('click', async () => {
      if (saved && draft && isDirty()) {
        toast('Tienes cambios sin guardar. Pulsa «Guardar cambios» o «Descartar» antes de salir.', true);
        return;
      }
      await api('POST', '/api/logout').catch(() => {});
      saved = draft = null;
      showLogin();
    });
    window.addEventListener('beforeunload', (e) => {
      if (saved && draft && isDirty()) { e.preventDefault(); e.returnValue = ''; }
    });

    try {
      await loadPanel();
    } catch (ex) {
      if (ex.status !== 401) showLogin(ex.message);
    }
  });
})();
