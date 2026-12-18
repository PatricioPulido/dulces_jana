// Dulces Jana · catálogo, pedido y WhatsApp. Sin dependencias.
//
// El catálogo y los ajustes se leen desde Supabase (lo que se edita en /admin).
// Si Supabase no está configurado o no responde, se usa assets/data/products.json.

const WHATSAPP_NUMBER = '56992366502';
const CATALOG_URL = 'assets/data/products.json';
const CART_KEY = 'dj_pedido_v1';
let MIN_DAYS = 3;

const state = { categorias: [], productos: [], filtro: 'todos', cart: loadCart() };

document.addEventListener('DOMContentLoaded', () => {
  setupYear();
  setupHeader();
  setupNav();
  setupLightbox();
  setupDrawer();
  setupDateField();
  loadCatalog()
    .then(({ categorias, productos, ajustes }) => {
      applySettings(ajustes || {});
      state.categorias = categorias;
      state.productos = productos;
      // Limpia del pedido productos que ya no existan en el catálogo
      state.cart = state.cart.filter(i => productos.some(p => p.id === i.id));
      renderFilters();
      renderProducts();
      renderCart();
    })
    .catch(() => {
      document.getElementById('productGrid').innerHTML =
        `<p>No pudimos cargar el catálogo. Escríbenos por <a href="https://wa.me/${WHATSAPP_NUMBER}">WhatsApp</a> y te enviamos las opciones.</p>`;
    });
});

/* ---------------- Datos ---------------- */

async function loadCatalog() {
  const cfg = window.DJ_CONFIG || {};
  if (cfg.supabaseUrl && cfg.supabaseKey) {
    try {
      return await loadFromSupabase(cfg);
    } catch (err) {
      console.warn('Supabase no respondió, uso el catálogo local', err);
    }
  }
  const res = await fetch(CATALOG_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error('catalogo');
  return res.json();
}

async function loadFromSupabase({ supabaseUrl, supabaseKey }) {
  const headers = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` };
  const get = async path => {
    const r = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers });
    if (!r.ok) throw new Error(path);
    return r.json();
  };
  const [categorias, productos, ajustesRows] = await Promise.all([
    get('dulces_categorias?select=id,nombre&order=orden,nombre'),
    get('dulces_productos?select=*&activo=eq.true&order=orden,nombre'),
    get('dulces_ajustes?select=clave,valor')
  ]);
  if (!productos.length) throw new Error('catalogo vacío');
  const ajustes = Object.fromEntries(ajustesRows.map(r => [r.clave, r.valor]));
  return { categorias, productos, ajustes };
}

// Ajustes editables desde el panel: días de anticipación y fotos de portada.
function applySettings(a) {
  const dias = parseInt(a.min_dias, 10);
  if (dias > 0 && dias !== MIN_DAYS) {
    MIN_DAYS = dias;
    document.querySelectorAll('[data-min-dias]').forEach(el => { el.textContent = dias; });
    setupDateField();
  }
  ['hero_principal', 'hero_izquierda', 'hero_derecha'].forEach(key => {
    const foto = a[key];
    const img = document.querySelector(`[data-hero="${key}"]`);
    if (!foto || !foto.imagen || !img) return;
    img.src = foto.imagen;
    img.style.objectPosition = foto.foco || '';
  });
}

function loadCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
}
function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch { /* modo privado */ }
}

const byId = id => state.productos.find(p => p.id === id);
const catName = id => (state.categorias.find(c => c.id === id) || {}).nombre || '';
const cartQty = id => (state.cart.find(i => i.id === id) || {}).qty || 0;
const cartTotal = () => state.cart.reduce((n, i) => n + i.qty, 0);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const focusStyle = p => p.foco && /^\d{1,3}% \d{1,3}%$/.test(p.foco) ? ` style="object-position:${p.foco}"` : '';
const formatCLP = n => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(n);

/* ---------------- Catálogo ---------------- */

function renderFilters() {
  const wrap = document.getElementById('filters');
  const all = [{ id: 'todos', nombre: 'Todos' }, ...state.categorias];
  wrap.innerHTML = all.map(c => `
    <button class="chip${c.id === state.filtro ? ' is-active' : ''}" role="tab"
      aria-selected="${c.id === state.filtro}" data-filter="${esc(c.id)}">${esc(c.nombre)}</button>`).join('');
  wrap.onclick = e => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.filtro = btn.dataset.filter;
    renderFilters();
    renderProducts();
  };
}

function renderProducts() {
  const grid = document.getElementById('productGrid');
  let list = state.filtro === 'todos'
    ? [...state.productos].sort((a, b) => Number(!!b.destacado) - Number(!!a.destacado))
    : state.productos.filter(p => p.categoria === state.filtro);

  grid.innerHTML = list.map((p, i) => `
    <article class="product" style="animation-delay:${Math.min(i, 8) * 40}ms" data-id="${esc(p.id)}">
      <button class="product-media" type="button" data-zoom aria-label="Ampliar foto de ${esc(p.nombre)}">
        <img src="${esc(p.imagen)}" alt="${esc(p.alt || p.nombre)}" loading="lazy" decoding="async"${focusStyle(p)}>
        ${p.etiqueta ? `<span class="product-tag">${esc(p.etiqueta)}</span>` : ''}
      </button>
      <div class="product-body">
        <span class="product-cat">${esc(catName(p.categoria))}</span>
        <h3>${esc(p.nombre)}</h3>
        <p class="product-desc">${esc(p.descripcion)}</p>
        <div class="product-foot">
          <span class="product-price">${p.precio ? 'Desde ' + formatCLP(p.precio) : 'Precio a cotizar'}</span>
          ${addControl(p.id)}
        </div>
      </div>
    </article>`).join('');
}

function addControl(id) {
  const q = cartQty(id);
  if (!q) return `<button class="add-btn" type="button" data-add="${esc(id)}">+ Agregar</button>`;
  return `<div class="qty" role="group" aria-label="Cantidad">
      <button type="button" data-dec="${esc(id)}" aria-label="Quitar uno">−</button>
      <span>${q}</span>
      <button type="button" data-inc="${esc(id)}" aria-label="Agregar uno">+</button>
    </div>`;
}

function refreshProductControl(id) {
  const card = document.querySelector(`.product[data-id="${CSS.escape(id)}"] .product-foot`);
  if (!card) return;
  const old = card.querySelector('.add-btn, .qty');
  old.outerHTML = addControl(id);
}

/* ---------------- Pedido ---------------- */

function setQty(id, qty) {
  const item = state.cart.find(i => i.id === id);
  if (qty <= 0) state.cart = state.cart.filter(i => i.id !== id);
  else if (item) item.qty = qty;
  else state.cart.push({ id, qty });
  saveCart();
  refreshProductControl(id);
  renderCart();
}

document.addEventListener('click', e => {
  const add = e.target.closest('[data-add]');
  const inc = e.target.closest('[data-inc]');
  const dec = e.target.closest('[data-dec]');
  const rm = e.target.closest('[data-remove]');
  if (add) {
    setQty(add.dataset.add, 1);
    toast(`Agregado: ${byId(add.dataset.add)?.nombre}`);
    bumpCount();
  } else if (inc) {
    setQty(inc.dataset.inc, cartQty(inc.dataset.inc) + 1);
    bumpCount();
  } else if (dec) {
    setQty(dec.dataset.dec, cartQty(dec.dataset.dec) - 1);
  } else if (rm) {
    setQty(rm.dataset.remove, 0);
  }
});

function renderCart() {
  const total = cartTotal();
  document.querySelectorAll('[data-cart-count]').forEach(el => {
    el.textContent = total;
    if (el.classList.contains('cart-count')) el.hidden = total === 0;
  });
  document.getElementById('cartBar').hidden = total === 0;
  document.body.classList.toggle('has-cart', total > 0);

  const list = document.getElementById('cartList');
  list.innerHTML = state.cart.map(i => {
    const p = byId(i.id);
    if (!p) return '';
    return `<li class="cart-item">
      <img src="${esc(p.imagen)}" alt="" loading="lazy"${focusStyle(p)}>
      <div>
        <h3>${esc(p.nombre)}</h3>
        ${addControl(p.id)}
      </div>
      <button class="cart-remove" type="button" data-remove="${esc(p.id)}">Quitar</button>
    </li>`;
  }).join('');

  const empty = total === 0;
  document.getElementById('cartEmpty').hidden = !empty;
  document.getElementById('orderForm').hidden = empty;
  document.getElementById('drawerFoot').hidden = empty;
}

function bumpCount() {
  document.querySelectorAll('.cart-count').forEach(el => {
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  });
}

function buildMessage() {
  const form = document.getElementById('orderForm');
  const nombre = form.nombre.value.trim();
  const fecha = form.fecha.value;
  const detalle = form.detalle.value.trim();

  const lines = [`Hola Jana! ${nombre ? `Soy ${nombre} y q` : 'Q'}uiero hacer este pedido:`, ''];
  state.cart.forEach(i => {
    const p = byId(i.id);
    if (p) lines.push(`• ${i.qty} x ${p.nombre}`);
  });
  if (fecha) {
    const [y, m, d] = fecha.split('-');
    lines.push('', `Fecha de entrega: ${d}/${m}/${y}`);
  }
  if (detalle) lines.push('', `Detalles: ${detalle}`);
  lines.push('', '¿Me confirmas precio y disponibilidad? Gracias!');
  return lines.join('\n');
}

function setupDrawer() {
  const drawer = document.getElementById('cartDrawer');
  const backdrop = document.getElementById('drawerBackdrop');
  let lastFocus = null;

  const open = () => {
    lastFocus = document.activeElement;
    backdrop.hidden = false;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    drawer.focus();
  };
  const close = () => {
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    backdrop.hidden = true;
    document.body.classList.remove('no-scroll');
    if (lastFocus) lastFocus.focus();
  };

  document.querySelectorAll('[data-open-cart]').forEach(b => b.addEventListener('click', open));
  document.getElementById('closeCart').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.classList.contains('open')) close(); });

  document.getElementById('sendOrder').addEventListener('click', () => {
    const fecha = document.getElementById('fechaEntrega');
    if (fecha.value && fecha.value < fecha.min) {
      fecha.focus();
      toast(`Necesitamos al menos ${MIN_DAYS} días de anticipación`);
      return;
    }
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(buildMessage())}`;
    window.open(url, '_blank', 'noopener');
  });
}

function setupDateField() {
  const input = document.getElementById('fechaEntrega');
  if (!input) return;
  const d = new Date();
  d.setDate(d.getDate() + MIN_DAYS);
  const pad = n => String(n).padStart(2, '0');
  input.min = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/* ---------------- UI general ---------------- */

function setupYear() {
  const el = document.getElementById('year');
  if (el) el.textContent = new Date().getFullYear();
}

function setupHeader() {
  const header = document.getElementById('siteHeader');
  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

function setupNav() {
  const toggle = document.getElementById('navToggle');
  const nav = document.getElementById('mainNav');
  if (!toggle || !nav) return;
  toggle.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }));
}

function setupLightbox() {
  const box = document.getElementById('lightbox');
  const img = document.getElementById('lightboxImg');
  const close = () => { box.hidden = true; img.src = ''; document.body.classList.remove('no-scroll'); };

  document.addEventListener('click', e => {
    const zoom = e.target.closest('[data-zoom]');
    if (!zoom) return;
    const src = zoom.querySelector('img');
    img.src = src.src;
    img.alt = src.alt;
    box.hidden = false;
    document.body.classList.add('no-scroll');
  });
  document.getElementById('lightboxClose').addEventListener('click', close);
  box.addEventListener('click', e => { if (e.target === box) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
}

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}
