// Nails by Dani: página pública
(() => {
  'use strict';

  const WA_MESSAGE = 'Hola Dani, me gustaría reservar una cita.';
  const DAY_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = v;
      else node.setAttribute(k, v);
    }
    for (const child of children) {
      if (child === null || child === undefined) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  // ---------- Formatting ----------
  function formatPrice(price, currency) {
    if (price === null || price === undefined) return null;
    return `${new Intl.NumberFormat('es', { maximumFractionDigits: 2 }).format(price)} ${currency}`;
  }

  function formatDuration(min) {
    if (!min) return null;
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h && m) return `≈ ${h} h ${m} min`;
    if (h) return `≈ ${h} h`;
    return `≈ ${m} min`;
  }

  const timeFormat = new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' });
  function formatTime(t) {
    const [h, m] = t.split(':').map(Number);
    return timeFormat.format(Date.UTC(2000, 0, 1, h, m));
  }

  // ---------- Render ----------
  function waLink(number, text = WA_MESSAGE) {
    return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
  }

  function renderContact(site) {
    const c = site.contact;
    $$('[data-wa]').forEach((a) => { a.href = waLink(c.whatsapp, a.dataset.waText); });
    $$('[data-tel]').forEach((a) => { a.href = `tel:+${c.whatsapp}`; });
    $$('[data-ig]').forEach((a) => {
      const target = a.closest('li') || a;
      target.hidden = !c.instagram;
      if (c.instagram) a.href = `https://instagram.com/${encodeURIComponent(c.instagram)}`;
    });
    $$('[data-field="phone"]').forEach((n) => { n.textContent = c.phoneDisplay; });
    $$('[data-field="instagram"]').forEach((n) => { n.textContent = `@${c.instagram}`; });
    $$('[data-field="address"]').forEach((n) => { n.textContent = c.address; });
    $$('[data-field="tagline"]').forEach((n) => { if (site.business?.tagline) n.textContent = site.business.tagline; });
    $$('[data-field="currency"]').forEach((n) => { n.textContent = site.currency; });
  }

  function renderServices(site) {
    const list = $('#services-list');
    if (!list) return;
    list.replaceChildren();
    // Sin ningún precio cargado no se muestra la columna de precios, solo la duración.
    const hasPrices = site.services.some((s) => formatPrice(s.price, site.currency));
    $('#servicios-title').textContent = hasPrices ? 'Servicios y precios' : 'Servicios';
    $('#note-priced').hidden = !hasPrices;
    $('#note-unpriced').hidden = hasPrices || !site.services.length;
    const hasDurations = site.services.some((s) => s.duration);
    $$('[data-durations]').forEach((n) => { n.hidden = !hasDurations; });
    if (!site.services.length) {
      list.append(el('li', { class: 'menu-empty' }, 'Pronto publicaremos nuestros servicios. Escríbenos por WhatsApp.'));
      return;
    }
    for (const s of site.services) {
      const price = formatPrice(s.price, site.currency);
      const duration = formatDuration(s.duration);
      if (!hasPrices) {
        list.append(
          el('li', { class: 'menu-item' },
            el('div', { class: 'menu-row' },
              el('span', { class: 'menu-name' }, s.name),
              duration ? el('span', { class: 'menu-meta' }, duration) : null,
            ),
          ),
        );
        continue;
      }
      list.append(
        el('li', { class: 'menu-item' },
          el('div', { class: 'menu-row' },
            el('span', { class: 'menu-name' }, s.name),
            el('span', { class: 'menu-dots', 'aria-hidden': 'true' }),
            el('span', { class: price ? 'menu-price' : 'menu-price muted' }, price || 'Consultar'),
          ),
          duration ? el('p', { class: 'menu-meta' }, duration) : null,
        ),
      );
    }
  }

  let galleryData = [];
  function renderGallery(site) {
    const list = $('#gallery-list');
    if (!list) return;
    galleryData = site.gallery || [];
    list.replaceChildren(
      ...galleryData.map((g, i) =>
        el('li', {},
          el('button', { type: 'button', class: 'gallery-item', 'data-index': i, 'aria-label': `Ampliar foto: ${g.alt || 'trabajo de uñas'}` },
            el('img', { src: g.url, alt: g.alt || 'Trabajo de uñas de Nails by Dani', width: g.width, height: g.height, loading: 'lazy', decoding: 'async' }),
          ),
        ),
      ),
    );
  }

  function havanaNow() {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', { timeZone: 'America/Havana', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date())
        .map((p) => [p.type, p.value]),
    );
    return { dayIndex: DAY_KEYS.indexOf(parts.weekday), time: `${parts.hour}:${parts.minute}` };
  }

  function renderHours(site) {
    const list = $('#hours-list');
    if (!list) return;
    const hours = site.hours;
    const now = havanaNow();

    // Group consecutive days with the same schedule.
    const groups = [];
    hours.forEach((h, i) => {
      const key = h.open ? `${h.from}-${h.to}` : 'closed';
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.end = i;
      else groups.push({ key, start: i, end: i, h });
    });

    list.replaceChildren(
      ...groups.map((g) => {
        const label = g.start === g.end ? hours[g.start].day
          : g.end - g.start === 1 ? `${hours[g.start].day} y ${hours[g.end].day.toLowerCase()}`
          : `${hours[g.start].day} a ${hours[g.end].day.toLowerCase()}`;
        const value = g.h.open ? `${formatTime(g.h.from)} – ${formatTime(g.h.to)}` : 'Cerrado';
        const isToday = now.dayIndex >= g.start && now.dayIndex <= g.end;
        return el('div', { class: isToday ? 'today' : null }, el('dt', {}, label), el('dd', {}, value));
      }),
    );

    const status = $('#open-status');
    const today = hours[now.dayIndex];
    if (status && today) {
      const open = today.open && now.time >= today.from && now.time < today.to;
      status.textContent = open ? 'Abierto ahora' : 'Cerrado ahora';
      status.className = `status ${open ? 'open' : 'closed'}`;
      status.hidden = false;
    }
  }

  function renderJsonLd(site) {
    const node = $('#jsonld');
    if (!node) return;
    try {
      const data = JSON.parse(node.textContent);
      data.telephone = `+${site.contact.whatsapp}`;
      data.address.streetAddress = site.contact.address;
      data.sameAs = site.contact.instagram ? [`https://instagram.com/${site.contact.instagram}`] : [];
      const map = { Lunes: 'Mo', Martes: 'Tu', 'Miércoles': 'We', Jueves: 'Th', Viernes: 'Fr', 'Sábado': 'Sa', Domingo: 'Su' };
      data.openingHours = site.hours.filter((h) => h.open).map((h) => `${map[h.day]} ${h.from}-${h.to}`);
      node.textContent = JSON.stringify(data);
    } catch { /* keep static data */ }
  }

  function render(site) {
    renderContact(site);
    renderServices(site);
    renderGallery(site);
    renderHours(site);
    renderJsonLd(site);
  }

  async function load() {
    try {
      const res = await fetch('/api/content', { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(res.status);
      render(await res.json());
    } catch {
      // API unavailable: keep the static content already in the HTML.
      $$('[data-wa]').forEach((a) => { a.href = waLink('5356136763', a.dataset.waText); });
      galleryData = $$('#gallery-list img').map((img) => ({ url: img.getAttribute('src'), alt: img.alt }));
      $$('#gallery-list .gallery-item').forEach((b, i) => b.setAttribute('data-index', i));
    }
  }

  // ---------- Header & nav ----------
  function initNav() {
    const header = $('.site-header');
    const toggle = $('.nav-toggle');
    const nav = $('#site-nav');
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    const label = $('#nav-toggle-label');
    const setOpen = (open) => {
      nav.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      label.textContent = open ? 'Cerrar menú' : 'Abrir menú';
    };
    const close = () => setOpen(false);
    toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }

  // ---------- Lightbox ----------
  function initLightbox() {
    const box = $('#lightbox');
    const img = $('img', box);
    const caption = $('figcaption', box);
    let index = 0;
    let lastFocus = null;

    const show = (i) => {
      if (!galleryData.length) return;
      index = (i + galleryData.length) % galleryData.length;
      img.src = galleryData[index].url;
      img.alt = galleryData[index].alt || '';
      caption.textContent = galleryData[index].alt || '';
    };
    const open = (i) => {
      lastFocus = document.activeElement;
      show(i);
      box.hidden = false;
      document.body.style.overflow = 'hidden';
      $('.lb-close', box).focus();
    };
    const close = () => {
      box.hidden = true;
      document.body.style.overflow = '';
      lastFocus?.focus();
    };

    $('#gallery-list').addEventListener('click', (e) => {
      const btn = e.target.closest('.gallery-item');
      if (btn) open(Number(btn.dataset.index) || 0);
    });
    $('.lb-close', box).addEventListener('click', close);
    $('.lb-prev', box).addEventListener('click', () => show(index - 1));
    $('.lb-next', box).addEventListener('click', () => show(index + 1));
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    document.addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(index - 1);
      if (e.key === 'ArrowRight') show(index + 1);
      if (e.key === 'Tab') { // keep focus inside the dialog
        const items = $$('button', box);
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('#year').textContent = new Date().getFullYear();
    initNav();
    initLightbox();
    load();
  });
})();
