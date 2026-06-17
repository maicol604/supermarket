// ==========================================
// State
// ==========================================
const state = {
  query: '',
  allProducts: [],        // deduped products from last search
  productsBySm: new Map(), // supermarket_id -> products[]
  loading: false,
  cart: new Map(),        // key -> { product, quantity, active }
  filters: {
    1: { text: '', category: '' },
    2: { text: '', category: '' }
  }
};

const LS_KEY = 'supermarket_cart_v1';

// ==========================================
// API
// ==========================================
const API_BASE = 'http://0.0.0.0:8000';

async function searchProducts(q, limit = 100) {
  const url = new URL(`${API_BASE}/api/products`);
  url.searchParams.set('q', q);
  url.searchParams.set('page', '1');
  url.searchParams.set('limit', String(limit));
  const res = await fetch(url.toString(), {
    headers: { 'Accept': 'application/json' }
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${res.statusText}`);
  return res.json();
}

// ==========================================
// Persistence
// ==========================================
function loadCart() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach(([key, item]) => {
        state.cart.set(key, item);
      });
    }
  } catch (e) {
    console.warn('Failed to load cart', e);
  }
}

function saveCart() {
  try {
    const arr = Array.from(state.cart.entries());
    localStorage.setItem(LS_KEY, JSON.stringify(arr));
  } catch (e) {
    console.warn('Failed to save cart', e);
  }
}

// ==========================================
// Helpers
// ==========================================
function productKey(p) {
  return `${p.supermarket_id}::${p.name}`;
}

function formatPrice(n) {
  if (n == null || isNaN(n)) return '—';
  return `€${n.toFixed(2)}`;
}

function dedupeProducts(list) {
  const seen = new Set();
  return list.filter(p => {
    const key = productKey(p);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function groupBySupermarket(list) {
  const map = new Map();
  list.forEach(p => {
    if (!map.has(p.supermarket_id)) {
      map.set(p.supermarket_id, []);
    }
    map.get(p.supermarket_id).push(p);
  });
  return map;
}

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('opacity-0', 'pointer-events-none');
  el.classList.add('opacity-100');
  setTimeout(() => {
    el.classList.remove('opacity-100');
    el.classList.add('opacity-0', 'pointer-events-none');
  }, 2200);
}

// ==========================================
// Filtering
// ==========================================
function getFilteredProducts(smId) {
  const products = state.productsBySm.get(smId) || [];
  const f = state.filters[smId];
  const text = (f.text || '').toLowerCase().trim();
  const cat = f.category || '';

  return products.filter(p => {
    if (text) {
      const haystack = `${p.name} ${p.raw_name || ''} ${p.category || ''}`.toLowerCase();
      if (!haystack.includes(text)) return false;
    }
    if (cat && p.category !== cat) return false;
    return true;
  });
}

function getCategoriesForSm(smId) {
  const products = state.productsBySm.get(smId) || [];
  const cats = new Set();
  products.forEach(p => { if (p.category) cats.add(p.category); });
  return Array.from(cats).sort();
}

// ==========================================
// Cart operations
// ==========================================
function addToCart(product) {
  const key = productKey(product);
  if (state.cart.has(key)) {
    showToast('Este producto ya está en tu lista');
    return;
  }
  state.cart.set(key, { product: JSON.parse(JSON.stringify(product)), quantity: 1, active: true });
  saveCart();
  renderCart();
  syncCheckboxes();
  showToast('Añadido a la lista de compras');
}

function removeFromCart(key) {
  state.cart.delete(key);
  saveCart();
  renderCart();
  syncCheckboxes();
}

function updateQuantity(key, delta) {
  const item = state.cart.get(key);
  if (!item) return;
  item.quantity = Math.max(1, item.quantity + delta);
  saveCart();
  renderCart();
}

function toggleActive(key) {
  const item = state.cart.get(key);
  if (!item) return;
  item.active = !item.active;
  saveCart();
  renderCart();
}

function isInCart(product) {
  return state.cart.has(productKey(product));
}

// ==========================================
// Rendering: products
// ==========================================
function renderProductCard(p) {
  const key = productKey(p);
  const checked = isInCart(p) ? 'checked' : '';
  const unitLabel = p.unit_amount ? `${p.unit_amount}${p.unit || ''}` : (p.unit || '');
  const imgHtml = p.image_url
    ? `<img src="${escapeHtml(p.image_url)}" alt="" class="product-thumb w-14 h-14 rounded-lg object-cover bg-slate-100 border border-slate-100 shrink-0" loading="lazy" data-tooltip-img="${escapeHtml(p.image_url)}">`
    : `<div class="w-14 h-14 rounded-lg bg-slate-100 border border-slate-100 shrink-0 flex items-center justify-center text-slate-300"><svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"/></svg></div>`;

  const pricePerUnitHtml = p.price_per_unit
    ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-700 border border-amber-200">${formatPrice(p.price_per_unit)}<span class="font-normal text-amber-600">/${escapeHtml(p.unit || 'ud')}</span></span>`
    : '';

  return `
    <label class="product-card flex items-start gap-3 p-3 rounded-xl border border-slate-100 bg-white hover:bg-slate-50 cursor-pointer select-none" data-pkey="${escapeHtml(key)}">
      ${imgHtml}
      <div class="flex-1 min-w-0">
        <div class="flex items-start gap-2">
          <input type="checkbox" class="product-check mt-1 w-4 h-4 shrink-0 accent-indigo-600" data-key="${escapeHtml(key)}" ${checked}>
          <div class="flex-1 min-w-0 pointer-events-none">
            <p class="text-sm font-medium text-slate-800 leading-snug">${escapeHtml(p.raw_name || p.name)}</p>
            <div class="flex items-center gap-2 mt-1.5 flex-wrap">
              <span class="text-sm font-bold text-slate-900">${formatPrice(p.price)}</span>
              ${unitLabel ? `<span class="text-xs text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">${escapeHtml(unitLabel)}</span>` : ''}
            </div>
            <div class="flex items-center gap-2 mt-1.5 flex-wrap">
              ${pricePerUnitHtml}
            </div>
            <p class="text-xs text-slate-400 mt-1">${escapeHtml(p.category || '')}</p>
          </div>
        </div>
      </div>
    </label>
  `;
}

function renderLists() {
  const smIds = [1, 2];
  smIds.forEach(smId => {
    const products = getFilteredProducts(smId);
    const listEl = document.getElementById(`sm${smId}-list`);
    const countEl = document.getElementById(`sm${smId}-count`);
    if (listEl) {
      listEl.innerHTML = products.length
        ? products.map(renderProductCard).join('')
        : `<div class="text-center py-10 text-sm text-slate-400">Sin resultados</div>`;
    }
    if (countEl) countEl.textContent = products.length;
  });
  syncCheckboxes();
}

function populateCategorySelects() {
  const smIds = [1, 2];
  smIds.forEach(smId => {
    const select = document.getElementById(`sm${smId}-category`);
    if (!select) return;
    const currentVal = select.value;
    const cats = getCategoriesForSm(smId);
    select.innerHTML = `<option value="">Todas las categorías</option>` +
      cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    select.value = currentVal;
  });
}

function renderResultsMeta() {
  const totalShown = [1, 2].reduce((sum, smId) => sum + (getFilteredProducts(smId).length), 0);
  const el = document.getElementById('results-count');
  if (el) el.textContent = `Mostrando ${totalShown} de ${state.allProducts.length} resultados`;
}

function syncCheckboxes() {
  document.querySelectorAll('.product-check').forEach(cb => {
    const key = cb.getAttribute('data-key');
    cb.checked = state.cart.has(key);
  });
}

// ==========================================
// Rendering: cart
// ==========================================
function renderCart() {
  const listEl = document.getElementById('cart-list');
  const countEl = document.getElementById('cart-count');
  const totalsEl = document.getElementById('cart-totals');
  const grandEl = document.getElementById('cart-grand-total');

  if (!listEl || !countEl || !totalsEl || !grandEl) return;

  const items = Array.from(state.cart.values());
  countEl.textContent = items.length;

  if (items.length === 0) {
    listEl.innerHTML = `
      <div class="flex flex-col items-center justify-center py-12 text-center">
        <svg class="w-10 h-10 text-slate-300 mb-3" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007ZM8.625 10.5a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm7.5 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"/>
        </svg>
        <p class="text-sm text-slate-400">Tu lista está vacía</p>
        <p class="text-xs text-slate-400 mt-1">Selecciona productos para empezar</p>
      </div>
    `;
    totalsEl.innerHTML = '';
    grandEl.textContent = formatPrice(0);
    return;
  }

  // Group by supermarket
  const bySm = new Map();
  items.forEach(item => {
    const smId = item.product.supermarket_id;
    const smName = item.product.supermarket_name;
    if (!bySm.has(smId)) bySm.set(smId, { name: smName, items: [] });
    bySm.get(smId).items.push(item);
  });

  let html = '';
  for (const [, group] of bySm) {
    html += `<div class="space-y-2">`;
    html += `<h3 class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">${escapeHtml(group.name)}</h3>`;
    for (const item of group.items) {
      const key = productKey(item.product);
      const disabledClass = item.active ? '' : 'disabled';
      const btnBase = 'qty-btn w-7 h-7 inline-flex items-center justify-center rounded-lg border text-sm font-medium transition-colors';
      const activeBtn = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
      const toggleColor = item.active ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200';
      const toggleText = item.active ? 'Activo' : 'Desactivado';

      const cartImg = item.product.image_url
        ? `<img src="${escapeHtml(item.product.image_url)}" alt="" class="product-thumb w-12 h-12 rounded-lg object-cover bg-slate-100 border border-slate-100 shrink-0" loading="lazy" data-tooltip-img="${escapeHtml(item.product.image_url)}">`
        : `<div class="w-12 h-12 rounded-lg bg-slate-100 border border-slate-100 shrink-0 flex items-center justify-center text-slate-300"><svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"/></svg></div>`;

      const ppu = item.product.price_per_unit
        ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700 border border-amber-200">${formatPrice(item.product.price_per_unit)}/${escapeHtml(item.product.unit || 'ud')}</span>`
        : '';

      html += `
        <div class="cart-item ${disabledClass} p-3 rounded-xl border border-slate-100 bg-slate-50/50 transition-opacity" data-ckey="${escapeHtml(key)}">
          <div class="flex items-start gap-3">
            ${cartImg}
            <div class="flex-1 min-w-0">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <a href="${escapeHtml(item.product.url)}" target="_blank" rel="noopener noreferrer" class="text-sm font-medium text-slate-800 leading-snug hover:text-indigo-600 hover:underline">${escapeHtml(item.product.raw_name || item.product.name)}</a>
                  <div class="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span class="text-xs text-slate-400">${formatPrice(item.product.price)} c/u</span>
                    ${ppu}
                  </div>
                  <p class="text-xs text-slate-400">${escapeHtml(item.product.category || '')}</p>
                </div>
                <button class="cart-remove text-slate-400 hover:text-red-500 transition-colors p-1 shrink-0" title="Eliminar" data-ckey="${escapeHtml(key)}">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12"/></svg>
                </button>
              </div>
              <div class="flex items-center justify-between mt-2">
                <div class="flex items-center gap-2">
                  <button class="cart-qty ${btnBase} ${activeBtn}" data-ckey="${escapeHtml(key)}" data-delta="-1">−</button>
                  <span class="text-sm font-semibold text-slate-800 w-5 text-center">${item.quantity}</span>
                  <button class="cart-qty ${btnBase} ${activeBtn}" data-ckey="${escapeHtml(key)}" data-delta="1">+</button>
                </div>
                <div class="flex items-center gap-2">
                  <button class="cart-toggle text-xs font-medium px-2.5 py-1 rounded-lg border ${toggleColor} transition-colors" data-ckey="${escapeHtml(key)}">
                    ${toggleText}
                  </button>
                  <span class="text-xs font-semibold ${item.active ? 'text-slate-700' : 'text-slate-400 line-through'}">
                    ${formatPrice(item.product.price * item.quantity)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }
    html += `</div>`;
  }

  listEl.innerHTML = html;

  let grandTotal = 0;
  let totalsHtml = '';
  for (const [, group] of bySm) {
    const smTotal = group.items
      .filter(i => i.active)
      .reduce((sum, i) => sum + i.product.price * i.quantity, 0);
    grandTotal += smTotal;
    totalsHtml += `
      <div class="flex items-center justify-between text-sm">
        <span class="text-slate-500">${escapeHtml(group.name)}</span>
        <span class="font-medium text-slate-700">${formatPrice(smTotal)}</span>
      </div>
    `;
  }
  totalsEl.innerHTML = totalsHtml;
  grandEl.textContent = formatPrice(grandTotal);
}

// ==========================================
// Download cart image
// ==========================================
async function downloadCartImage() {
  if (state.cart.size === 0) {
    showToast('La lista está vacía');
    return;
  }

  const section = document.getElementById('cart-section');
  if (!section) return;

  const clone = section.cloneNode(true);
  clone.style.position = 'fixed';
  clone.style.top = '0';
  clone.style.left = '-9999px';
  clone.style.width = section.offsetWidth + 'px';
  clone.style.maxHeight = 'none';
  clone.style.height = 'auto';
  clone.style.overflow = 'visible';
  clone.style.zIndex = '-1';

  const list = clone.querySelector('#cart-list');
  if (list) {
    list.style.maxHeight = 'none';
    list.style.overflow = 'visible';
    list.style.height = 'auto';
  }

  document.body.appendChild(clone);

  // Force eager load on all images and wait for them
  const images = Array.from(clone.querySelectorAll('img'));
  images.forEach(img => {
    img.loading = 'eager';
    img.removeAttribute('loading');
  });

  await Promise.all(
    images.map(img =>
      new Promise(resolve => {
        if (img.complete && img.naturalWidth > 0) return resolve();
        img.onload = () => resolve();
        img.onerror = () => resolve();
        setTimeout(() => resolve(), 3000);
      })
    )
  );

  try {
    const canvas = await html2canvas(clone, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      imageTimeout: 0,
      backgroundColor: '#ffffff',
      logging: false,
      width: clone.offsetWidth,
      height: clone.scrollHeight
    });

    const link = document.createElement('a');
    link.download = `lista-compras-${new Date().toISOString().slice(0,10)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Lista descargada');
  } catch (err) {
    console.error('html2canvas error:', err);
    showToast('Error al generar imagen');
  } finally {
    clone.remove();
  }
}

// ==========================================
// Event delegation
// ==========================================
function setupEventDelegation() {
  // Product checkboxes
  ['sm1-list', 'sm2-list'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', (e) => {
      const cb = e.target.closest('.product-check');
      if (!cb) return;
      const key = cb.getAttribute('data-key');
      if (cb.checked) {
        // Find product in current filtered results
        let product = null;
        for (const p of state.allProducts) {
          if (productKey(p) === key) { product = p; break; }
        }
        if (product) addToCart(product);
      } else {
        removeFromCart(key);
      }
    });
  });

  // Cart buttons
  const cartList = document.getElementById('cart-list');
  if (cartList) {
    cartList.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const key = btn.getAttribute('data-ckey');
      if (!key) return;

      if (btn.classList.contains('cart-remove')) {
        removeFromCart(key);
        showToast('Producto eliminado');
        return;
      }
      if (btn.classList.contains('cart-qty')) {
        const delta = parseInt(btn.getAttribute('data-delta'), 10);
        updateQuantity(key, delta);
        return;
      }
      if (btn.classList.contains('cart-toggle')) {
        toggleActive(key);
        return;
      }
    });
  }
}

// ==========================================
// Reactive filters
// ==========================================
function setupFilterListeners() {
  const smIds = [1, 2];
  smIds.forEach(smId => {
    const searchInput = document.getElementById(`sm${smId}-search`);
    const catSelect = document.getElementById(`sm${smId}-category`);

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.filters[smId].text = e.target.value;
        renderLists();
        renderResultsMeta();
      });
    }

    if (catSelect) {
      catSelect.addEventListener('change', (e) => {
        state.filters[smId].category = e.target.value;
        renderLists();
        renderResultsMeta();
      });
    }
  });
}

// ==========================================
// Search flow
// ==========================================
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const emptyState = document.getElementById('empty-state');
const resultsArea = document.getElementById('results-area');
const clearBtn = document.getElementById('clear-results');

async function doSearch(q) {
  if (!q.trim()) return;
  state.query = q.trim();
  state.loading = true;

  emptyState.classList.add('hidden');
  resultsArea.classList.remove('hidden');
  document.getElementById('sm1-list').innerHTML = '<div class="flex justify-center py-10"><div class="loader"></div></div>';
  document.getElementById('sm2-list').innerHTML = '<div class="flex justify-center py-10"><div class="loader"></div></div>';

  try {
    const data = await searchProducts(state.query, 100);
    const rawProducts = data.data || [];
    state.allProducts = dedupeProducts(rawProducts);
    state.productsBySm = groupBySupermarket(state.allProducts);

    // Reset filters
    state.filters = { 1: { text: '', category: '' }, 2: { text: '', category: '' } };
    document.getElementById('sm1-search').value = '';
    document.getElementById('sm2-search').value = '';

    // Update titles
    const sm1 = state.productsBySm.get(1);
    const sm2 = state.productsBySm.get(2);
    const sm1Title = document.getElementById('sm1-title');
    const sm2Title = document.getElementById('sm2-title');
    if (sm1 && sm1[0]) sm1Title.textContent = sm1[0].supermarket_name;
    if (sm2 && sm2[0]) sm2Title.textContent = sm2[0].supermarket_name;

    populateCategorySelects();
    renderLists();
    renderResultsMeta();
  } catch (err) {
    console.error(err);
    document.getElementById('sm1-list').innerHTML = `<div class="text-center py-10 text-sm text-red-500">Error al cargar resultados</div>`;
    document.getElementById('sm2-list').innerHTML = `<div class="text-center py-10 text-sm text-red-500">Error al cargar resultados</div>`;
    showToast('Error al buscar productos');
  } finally {
    state.loading = false;
  }
}

if (searchForm) {
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    doSearch(searchInput.value);
  });
}

if (clearBtn) {
  clearBtn.addEventListener('click', () => {
    searchInput.value = '';
    state.query = '';
    state.allProducts = [];
    state.productsBySm = new Map();
    state.filters = { 1: { text: '', category: '' }, 2: { text: '', category: '' } };
    document.getElementById('sm1-search').value = '';
    document.getElementById('sm2-search').value = '';
    emptyState.classList.remove('hidden');
    resultsArea.classList.add('hidden');
  });
}

// ==========================================
// Image tooltip
// ==========================================
function setupImageTooltip() {
  const tooltip = document.getElementById('img-tooltip');
  const tooltipImg = tooltip ? tooltip.querySelector('img') : null;
  if (!tooltip || !tooltipImg) return;

  document.addEventListener('mouseenter', (e) => {
    const thumb = e.target.closest('[data-tooltip-img]');
    if (!thumb) return;
    tooltipImg.src = thumb.getAttribute('data-tooltip-img');
    tooltip.classList.remove('hidden');
  }, true);

  document.addEventListener('mousemove', (e) => {
    if (tooltip.classList.contains('hidden')) return;
    const pad = 16;
    const maxX = window.innerWidth - 200;
    const maxY = window.innerHeight - 200;
    let x = e.clientX + pad;
    let y = e.clientY + pad;
    if (x > maxX) x = e.clientX - 200 - pad;
    if (y > maxY) y = e.clientY - 200 - pad;
    tooltip.style.left = x + 'px';
    tooltip.style.top = y + 'px';
  });

  document.addEventListener('mouseleave', (e) => {
    const thumb = e.target.closest('[data-tooltip-img]');
    if (!thumb) return;
    tooltip.classList.add('hidden');
  }, true);
}

// ==========================================
// Init
// ==========================================
loadCart();
renderCart();

// Show results area if cart has saved items so the list is visible
if (state.cart.size > 0) {
  if (emptyState) emptyState.classList.add('hidden');
  if (resultsArea) resultsArea.classList.remove('hidden');
}

setupEventDelegation();
setupFilterListeners();
setupImageTooltip();

const downloadBtn = document.getElementById('download-cart');
if (downloadBtn) {
  downloadBtn.addEventListener('click', downloadCartImage);
}

const urlParams = new URLSearchParams(window.location.search);
const initialQ = urlParams.get('q');
if (initialQ) {
  searchInput.value = initialQ;
  doSearch(initialQ);
}
