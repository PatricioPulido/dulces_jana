// Panel de administración de Dulces Jana.
// Usa Supabase (auth + tablas dulces_* + bucket "dulces-jana").
// Las fotos se achican y convierten en el navegador antes de subir, para que
// el sitio cargue rápido sin importar el tamaño de la foto original.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const BUCKET = 'dulces-jana';
const MAX_SIDE = 1600;     // px del lado más largo al guardar
const MIN_GOOD_SIDE = 700; // bajo esto avisamos que la foto puede verse borrosa
const HERO_SLOTS = [
  { key: 'hero_principal', label: 'Principal', ratio: '4 / 5' },
  { key: 'hero_izquierda', label: 'Izquierda', ratio: '3 / 4' },
  { key: 'hero_derecha', label: 'Derecha', ratio: '3 / 4' }
];

const $ = sel => document.querySelector(sel);
const cfg = window.DJ_CONFIG || {};
const state = { categorias: [], productos: [], ajustes: {}, editing: null };
let sb;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const imgUrl = src => !src ? '' : /^(https?:|blob:|data:)/.test(src) ? src : `../${src}`;
const slugify = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'item';
const validFoco = f => typeof f === 'string' && /^\d{1,3}% \d{1,3}%$/.test(f) ? f : '50% 50%';

let toastTimer;
function toast(msg, isError = false) {
  const el = $('#toast');
  // Un <dialog> abierto tapa todo lo demás: el aviso tiene que ir dentro de él
  (document.querySelector('dialog[open]') || document.body).appendChild(el);
  el.textContent = msg;
  el.classList.toggle('is-error', isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), isError ? 5000 : 2200);
}

function show(view) {
  ['#noConfig', '#loginView', '#notAdmin', '#appView'].forEach(id => { $(id).hidden = id !== view; });
  $('#logoutBtn').hidden = !(view === '#appView' || view === '#notAdmin');
}

/* ---------------- Inicio y sesión ---------------- */

init();

async function init() {
  if (!cfg.supabaseUrl || !cfg.supabaseKey) return show('#noConfig');
  sb = createClient(cfg.supabaseUrl, cfg.supabaseKey);

  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    $('#loginError').textContent = '';
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) $('#loginError').textContent = 'Correo o contraseña incorrectos.';
    else afterLogin();
  });
  $('#logoutBtn').addEventListener('click', async () => { await sb.auth.signOut(); show('#loginView'); });

  setupTabs();
  setupEditor();
  setupSettings();

  const { data } = await sb.auth.getSession();
  if (data.session) afterLogin(); else show('#loginView');
}

async function afterLogin() {
  const { data: esAdmin, error } = await sb.rpc('dulces_es_admin');
  if (error || !esAdmin) return show('#notAdmin');
  show('#appView');
  await loadAll();
}

async function loadAll() {
  const [c, p, a] = await Promise.all([
    sb.from('dulces_categorias').select('*').order('orden').order('nombre'),
    sb.from('dulces_productos').select('*').order('orden').order('nombre'),
    sb.from('dulces_ajustes').select('*')
  ]);
  const err = c.error || p.error || a.error;
  if (err) return toast('No se pudo cargar: ' + err.message, true);
  state.categorias = c.data;
  state.productos = p.data;
  state.ajustes = Object.fromEntries(a.data.map(r => [r.clave, r.valor]));
  renderProducts();
  renderSettings();
}

function setupTabs() {
  document.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('is-active', b === btn));
    document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== btn.dataset.tab; });
  }));
}

/* ---------------- Fotos ---------------- */

// Achica la foto (respetando la orientación del celular) y la convierte a WebP
// (o JPEG si el navegador no sabe hacer WebP, como algunos Safari).
async function processImage(file) {
  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('formato'));
      img.src = URL.createObjectURL(file);
    });
  }
  const w0 = source.width, h0 = source.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
  const w = Math.round(w0 * scale), h = Math.round(h0 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  if (source.close) source.close();

  const toBlob = (type, q) => new Promise(r => canvas.toBlob(r, type, q));
  let blob = await toBlob('image/webp', 0.84);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.86);
  return { blob, width: w0, height: h0 };
}

async function uploadImage(blob, folder, name) {
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${folder}/${slugify(name)}-${Date.now().toString(36)}.${ext}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, {
    contentType: blob.type, cacheControl: '31536000', upsert: false
  });
  if (error) throw error;
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// Borra una foto anterior del bucket (las fotos originales del repo no se tocan).
async function removeOldImage(url) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  if (!url || !url.includes(marker)) return;
  const path = decodeURIComponent(url.split(marker)[1]);
  await sb.storage.from(BUCKET).remove([path]);
}

// Campo de foto: muestra la foto completa, un punto para elegir el centro
// de interés y vistas previas con los recortes que usa el sitio.
function photoField(container, { imagen, foco, ratios, onChange }) {
  const value = { imagen, foco: validFoco(foco), pending: null };
  container.innerHTML = `
    <div class="focus-pick" tabindex="0" aria-label="Toca para elegir qué parte de la foto se ve siempre">
      <img alt="">
      <span class="focus-dot"></span>
      <span class="focus-empty">Sin foto</span>
    </div>
    <div class="previews">
      ${ratios.map(r => `<figure><div class="pv" style="aspect-ratio:${r.ratio}"><img alt=""></div><figcaption>${esc(r.label)}</figcaption></figure>`).join('')}
    </div>
    <p class="hint">Toca o arrastra sobre la foto para elegir el centro. Las vistas previas muestran cómo se verá.</p>
    <p class="warn" hidden></p>
    <label class="btn file-btn">Cambiar foto<input type="file" accept="image/*" hidden></label>`;

  const pick = container.querySelector('.focus-pick');
  const big = pick.querySelector('img');
  const dot = pick.querySelector('.focus-dot');
  const warn = container.querySelector('.warn');
  const pvs = [...container.querySelectorAll('.pv img')];

  const paint = () => {
    const src = value.pending ? value.pending.preview : imgUrl(value.imagen);
    pick.classList.toggle('is-empty', !src);
    [big, ...pvs].forEach(img => { if (src) img.src = src; else img.removeAttribute('src'); });
    pvs.forEach(img => { img.style.objectPosition = value.foco; });
    const [x, y] = value.foco.split(' ');
    dot.style.left = x; dot.style.top = y;
  };

  const setFromPointer = e => {
    const r = big.getBoundingClientRect();
    const x = Math.round(Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100)));
    const y = Math.round(Math.min(100, Math.max(0, (e.clientY - r.top) / r.height * 100)));
    value.foco = `${x}% ${y}%`;
    paint();
    onChange && onChange(value);
  };
  let dragging = false;
  pick.addEventListener('pointerdown', e => {
    if (pick.classList.contains('is-empty')) return;
    dragging = true; pick.setPointerCapture(e.pointerId); setFromPointer(e);
  });
  pick.addEventListener('pointermove', e => { if (dragging) setFromPointer(e); });
  pick.addEventListener('pointerup', () => { dragging = false; });
  pick.addEventListener('pointercancel', () => { dragging = false; });

  container.querySelector('input[type=file]').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { blob, width, height } = await processImage(file);
      if (value.pending) URL.revokeObjectURL(value.pending.preview);
      value.pending = { blob, preview: URL.createObjectURL(blob) };
      value.foco = '50% 50%';
      const small = Math.max(width, height) < MIN_GOOD_SIDE;
      warn.hidden = !small;
      warn.textContent = small ? `La foto es pequeña (${width}×${height}). Puede verse algo borrosa; si tienes una más grande, mejor.` : '';
      paint();
      onChange && onChange(value);
    } catch {
      toast('No se pudo leer esa foto. Prueba con JPG o PNG.', true);
    }
  });

  paint();
  return value;
}

/* ---------------- Productos ---------------- */

const catName = id => (state.categorias.find(c => c.id === id) || {}).nombre || 'Sin categoría';

function renderProducts() {
  const list = $('#productList');
  const visibles = state.productos.filter(p => p.activo).length;
  $('#productCount').textContent = `${state.productos.length} productos · ${visibles} visibles`;
  list.innerHTML = state.productos.map((p, i) => `
    <li class="pitem${p.activo ? '' : ' is-off'}" data-id="${esc(p.id)}">
      <img src="${esc(imgUrl(p.imagen))}" alt="" style="object-position:${validFoco(p.foco)}" loading="lazy">
      <div class="pinfo">
        <strong>${esc(p.nombre)}</strong>
        <span class="muted">${esc(catName(p.categoria))}${p.destacado ? ' · ★ destacado' : ''}${p.activo ? '' : ' · oculto'}</span>
      </div>
      <div class="pactions">
        <button class="icon" type="button" data-move="-1" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="icon" type="button" data-move="1" aria-label="Bajar" ${i === state.productos.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="btn small" type="button" data-edit>Editar</button>
      </div>
    </li>`).join('');
}

function setupEditor() {
  const dlg = $('#editor');
  const form = $('#productForm');
  let photo;

  $('#productList').addEventListener('click', async e => {
    const li = e.target.closest('.pitem');
    if (!li) return;
    const p = state.productos.find(x => x.id === li.dataset.id);
    if (e.target.closest('[data-edit]')) openEditor(p);
    const mv = e.target.closest('[data-move]');
    if (mv) await moveProduct(p, Number(mv.dataset.move));
  });
  $('#newProduct').addEventListener('click', () => openEditor(null));
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());

  function openEditor(p) {
    state.editing = p;
    $('#editorTitle').textContent = p ? 'Editar producto' : 'Nuevo producto';
    form.categoria.innerHTML = state.categorias.map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('');
    form.nombre.value = p?.nombre || '';
    form.categoria.value = p?.categoria || state.categorias[0]?.id || '';
    form.descripcion.value = p?.descripcion || '';
    form.etiqueta.value = p?.etiqueta || '';
    form.precio.value = p?.precio ?? '';
    form.alt.value = p?.alt || '';
    form.activo.checked = p ? p.activo : true;
    form.destacado.checked = !!p?.destacado;
    $('#deleteProduct').hidden = !p;
    photo = photoField($('#productPhoto'), {
      imagen: p?.imagen, foco: p?.foco,
      ratios: [{ label: 'Catálogo', ratio: '4 / 5' }, { label: 'Pedido', ratio: '1 / 1' }]
    });
    dlg.showModal();
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('#saveProduct');
    const p = state.editing;
    if (!photo.imagen && !photo.pending) return toast('Agrega una foto antes de guardar.', true);
    btn.disabled = true; btn.textContent = 'Guardando…';
    try {
      const nombre = form.nombre.value.trim();
      const id = p ? p.id : uniqueId(slugify(nombre));
      let imagen = photo.imagen;
      if (photo.pending) imagen = await uploadImage(photo.pending.blob, 'productos', id);
      const row = {
        id, nombre,
        categoria: form.categoria.value,
        descripcion: form.descripcion.value.trim(),
        etiqueta: form.etiqueta.value.trim() || null,
        precio: form.precio.value ? Number(form.precio.value) : null,
        alt: form.alt.value.trim() || nombre,
        activo: form.activo.checked,
        destacado: form.destacado.checked,
        imagen, foco: photo.foco,
        orden: p ? p.orden : Math.max(0, ...state.productos.map(x => x.orden || 0)) + 1
      };
      const { error } = await sb.from('dulces_productos').upsert(row);
      if (error) throw error;
      if (photo.pending && p && p.imagen !== imagen) removeOldImage(p.imagen).catch(() => {});
      dlg.close();
      toast('Guardado. Ya se ve en el sitio.');
      await loadAll();
    } catch (err) {
      toast('No se pudo guardar: ' + (err.message || err), true);
    } finally {
      btn.disabled = false; btn.textContent = 'Guardar';
    }
  });

  $('#deleteProduct').addEventListener('click', async () => {
    const p = state.editing;
    if (!p || !confirm(`¿Eliminar "${p.nombre}"? Si solo quieres esconderlo, desmarca "Visible en el sitio".`)) return;
    const { error } = await sb.from('dulces_productos').delete().eq('id', p.id);
    if (error) return toast('No se pudo eliminar: ' + error.message, true);
    removeOldImage(p.imagen).catch(() => {});
    dlg.close();
    toast('Producto eliminado.');
    await loadAll();
  });
}

function uniqueId(base) {
  let id = base, n = 2;
  while (state.productos.some(p => p.id === id)) id = `${base}-${n++}`;
  return id;
}

async function moveProduct(p, dir) {
  const list = state.productos;
  const i = list.indexOf(p), j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  renderProducts();
  // Renumera todo para que el orden quede limpio
  const updates = list.map((x, k) => ({ ...x, orden: k + 1 }));
  const { error } = await sb.from('dulces_productos').upsert(updates.map(({ updated_at, ...x }) => x));
  if (error) { toast('No se pudo ordenar: ' + error.message, true); return loadAll(); }
  list.forEach((x, k) => { x.orden = k + 1; });
}

/* ---------------- Portada y ajustes ---------------- */

async function saveSetting(clave, valor) {
  const { error } = await sb.from('dulces_ajustes').upsert({ clave, valor });
  if (error) throw error;
  state.ajustes[clave] = valor;
}

function renderSettings() {
  $('#diasForm').dias.value = state.ajustes.min_dias || 3;

  const wrap = $('#heroSlots');
  wrap.innerHTML = HERO_SLOTS.map(s => `
    <div class="hero-slot" data-slot="${s.key}">
      <h3>${esc(s.label)}</h3>
      <div class="photo-field"></div>
      <button class="btn primary small" type="button" data-save-hero hidden>Guardar foto</button>
    </div>`).join('');
  const defaults = {
    hero_principal: 'assets/img/web/donitas-frambuesa.webp',
    hero_izquierda: 'assets/img/web/alfajores-mensaje.webp',
    hero_derecha: 'assets/img/web/caja-regalo-2.webp'
  };
  HERO_SLOTS.forEach(s => {
    const el = wrap.querySelector(`[data-slot="${s.key}"]`);
    const cur = state.ajustes[s.key] || { imagen: defaults[s.key], foco: '50% 50%' };
    const saveBtn = el.querySelector('[data-save-hero]');
    const photo = photoField(el.querySelector('.photo-field'), {
      imagen: cur.imagen, foco: cur.foco,
      ratios: [{ label: 'Así se ve', ratio: s.ratio }],
      onChange: () => { saveBtn.hidden = false; }
    });
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true; saveBtn.textContent = 'Guardando…';
      try {
        let imagen = photo.imagen;
        if (photo.pending) imagen = await uploadImage(photo.pending.blob, 'portada', s.key);
        await saveSetting(s.key, { imagen, foco: photo.foco });
        if (photo.pending && cur.imagen !== imagen) removeOldImage(cur.imagen).catch(() => {});
        photo.imagen = imagen; photo.pending = null;
        cur.imagen = imagen;
        saveBtn.hidden = true;
        toast('Portada actualizada.');
      } catch (err) {
        toast('No se pudo guardar: ' + (err.message || err), true);
      } finally {
        saveBtn.disabled = false; saveBtn.textContent = 'Guardar foto';
      }
    });
  });

  $('#catList').innerHTML = state.categorias.map(c => {
    const n = state.productos.filter(p => p.categoria === c.id).length;
    return `<li data-cat="${esc(c.id)}">
      <input value="${esc(c.nombre)}" maxlength="40" aria-label="Nombre de la categoría">
      <span class="muted">${n} prod.</span>
      <button class="btn small" type="button" data-rename>Guardar</button>
      <button class="icon" type="button" data-delcat aria-label="Eliminar categoría" ${n ? 'disabled title="Tiene productos"' : ''}>✕</button>
    </li>`;
  }).join('');
}

function setupSettings() {
  $('#diasForm').addEventListener('submit', async e => {
    e.preventDefault();
    const dias = parseInt(e.target.dias.value, 10);
    try { await saveSetting('min_dias', dias); toast(`Listo: ${dias} días de anticipación.`); }
    catch (err) { toast('No se pudo guardar: ' + err.message, true); }
  });

  $('#catForm').addEventListener('submit', async e => {
    e.preventDefault();
    const nombre = e.target.nombre.value.trim();
    let id = slugify(nombre), n = 2;
    while (state.categorias.some(c => c.id === id)) id = `${slugify(nombre)}-${n++}`;
    const orden = Math.max(0, ...state.categorias.map(c => c.orden || 0)) + 1;
    const { error } = await sb.from('dulces_categorias').insert({ id, nombre, orden });
    if (error) return toast('No se pudo agregar: ' + error.message, true);
    e.target.reset();
    toast('Categoría agregada.');
    await loadAll();
  });

  $('#catList').addEventListener('click', async e => {
    const li = e.target.closest('[data-cat]');
    if (!li) return;
    const id = li.dataset.cat;
    if (e.target.closest('[data-rename]')) {
      const nombre = li.querySelector('input').value.trim();
      if (!nombre) return;
      const { error } = await sb.from('dulces_categorias').update({ nombre }).eq('id', id);
      if (error) return toast('No se pudo guardar: ' + error.message, true);
      toast('Categoría actualizada.');
      await loadAll();
    }
    if (e.target.closest('[data-delcat]')) {
      if (!confirm('¿Eliminar esta categoría?')) return;
      const { error } = await sb.from('dulces_categorias').delete().eq('id', id);
      if (error) return toast('No se pudo eliminar: ' + error.message, true);
      await loadAll();
    }
  });
}
