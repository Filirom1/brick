(() => {
  const STORAGE_KEY = 'brick-organizer-v1';
  const defaultSettings = { provider: 'rebrickable', apiKey: '', apiUrl: '', customToken: '' };
  const $ = (id) => document.getElementById(id);
  const els = {
    setNumber: $('set-number'), loadSet: $('load-set'), connectionHint: $('connection-hint'), bagSetLabel: $('bag-set-label'), bagList: $('bag-list'),
    addBag: $('add-bag'), partsHeading: $('parts-heading'), partsCount: $('parts-count'), filter: $('filter-input'), sort: $('sort-select'), sortSecondary: $('sort-secondary'), sortDirection: $('sort-direction'),
    grid: $('parts-grid'), empty: $('empty-state'), loading: $('loading-state'), selectionBar: $('selection-bar'), selectionCount: $('selection-count'),
    selectionHint: $('selection-hint'), selectAll: $('select-all'), facetPanel: $('facet-panel'), facetsContent: $('facets-content'), facetToggle: $('toggle-facets'), colorFacets: $('color-facets'), sizeFacets: $('size-facets'), quantityFacets: $('quantity-facets'),
    assignBag: $('assign-bag'), assign: $('assign-button'), clearSelection: $('clear-selection'), settingsButton: $('settings-button'),
    settingsDialog: $('settings-dialog'), settingsForm: $('settings-form'), provider: $('api-provider'), apiKey: $('api-key'), apiUrl: $('api-url'),
    customToken: $('custom-token'), rebrickableFields: $('rebrickable-fields'), customFields: $('custom-fields'), exportButton: $('export-button'),
    importButton: $('import-button'), importFile: $('import-file'), printButton: $('print-button'), printArea: $('print-area'), toast: $('toast'),
  };
  let state = { setId: '', setName: '', inventory: [], bags: [], activeBag: 'all' };
  let settings = { ...defaultSettings };
  let selected = new Set();
  let selectedFacets = { color: new Set(), size: new Set(), quantity: new Set() };
  let lastSelectedKey = null;
  let facetsCollapsed = false;
  let sortDirection = 'asc';
  let toastTimer;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    state = { ...state, ...saved.state, inventory: saved.state?.inventory || [], bags: saved.state?.bags || [] };
    settings = { ...defaultSettings, ...saved.settings };
  } catch { /* Start fresh if saved data is invalid. */ }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, settings }));
    $('save-status').textContent = 'Saved on this device';
  }
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('visible'), 2800);
  }
  function escapeHtml(value = '') {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }
  function safeImage(value) {
    try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
  }
  function partKey(item) { return `${item.id}::${item.colorId ?? ''}`; }
  function totalQuantity(items) { return items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0); }
  function estimatePartSize(name) {
    const match = String(name).match(/\b(\d{1,2})\s*[x×]\s*(\d{1,2})(?:\s*[x×]\s*(\d{1,2}))?\b/i);
    if (!match) return null;
    const dimensions = match.slice(1).filter(Boolean).map(Number);
    return { label: dimensions.join(' × '), volume: dimensions.reduce((product, value) => product * value, 1), longest: Math.max(...dimensions) };
  }
  function quantityBand(quantity) { return quantity === 1 ? 'one' : quantity <= 5 ? 'few' : 'many'; }
  function resetFacets() { selectedFacets = { color: new Set(), size: new Set(), quantity: new Set() }; }
  function facetValue(item, type) {
    if (type === 'color') return item.color || '__missing__';
    if (type === 'size') return estimatePartSize(item.name)?.label || '__missing__';
    return quantityBand(item.quantity);
  }
  function facetLabel(type, value) {
    if (value === '__missing__') return type === 'color' ? 'No color data' : 'Not detected';
    if (type === 'quantity') return value === 'one' ? '1 part' : value === 'few' ? '2–5 parts' : '6+ parts';
    return value;
  }
  function displaySet() { return state.setId ? `${state.setId}${state.setName ? ` · ${state.setName}` : ''}` : 'No set loaded'; }
  function render() {
    els.bagSetLabel.textContent = displaySet();
    els.partsHeading.textContent = state.setId ? (state.setName || `Set ${state.setId}`) : 'Parts';
    const navItems = [
      { id: 'all', name: 'All parts', symbol: '▦', count: state.inventory.length },
      { id: 'unassigned', name: 'Unsorted', symbol: '○', count: state.inventory.filter((item) => !item.bagId).length },
      ...state.bags.map((bag) => ({ ...bag, symbol: '▱', count: state.inventory.filter((item) => item.bagId === bag.id).length })),
    ];
    els.bagList.innerHTML = navItems.map((bag) => `<div class="bag-row"><button class="bag-item ${state.activeBag === bag.id ? 'active' : ''}" data-bag="${escapeHtml(bag.id)}" type="button"><span class="bag-symbol">${bag.symbol}</span><span class="bag-name">${escapeHtml(bag.name)}</span><span class="bag-count">${bag.count}</span></button>${state.bags.some((item) => item.id === bag.id) ? `<button class="delete-bag" data-delete-bag="${escapeHtml(bag.id)}" title="Delete ${escapeHtml(bag.name)}" aria-label="Delete ${escapeHtml(bag.name)}">×</button>` : ''}</div>`).join('');
    const options = [`<option value="">Move to…</option>`, `<option value="__unassigned__">Unsorted</option>`, ...state.bags.map((bag) => `<option value="${escapeHtml(bag.id)}">${escapeHtml(bag.name)}</option>`)].join('');
    els.assignBag.innerHTML = options;
    const search = els.filter.value.trim().toLocaleLowerCase('en');
    const inActiveBag = (item) => state.activeBag === 'all' || (state.activeBag === 'unassigned' ? !item.bagId : item.bagId === state.activeBag);
    const bagItems = state.inventory.filter(inActiveBag);
    const facetHtml = (type) => {
      const counts = new Map();
      for (const item of bagItems) {
        const value = facetValue(item, type);
        counts.set(value, (counts.get(value) || 0) + 1);
      }
      let values = [...counts.entries()];
      const compareNames = (a, b) => a[0] === '__missing__' ? 1 : b[0] === '__missing__' ? -1 : facetLabel(type, a[0]).localeCompare(facetLabel(type, b[0]), 'en', { numeric: type === 'size' });
      values.sort((a, b) => b[1] - a[1] || compareNames(a, b));
      const maxCount = Math.max(1, ...values.map(([, count]) => count));
      return values.map(([value, count]) => {
        const active = selectedFacets[type].has(value);
        const width = Math.round(count / maxCount * 100);
        const rgb = type === 'color' ? bagItems.find((item) => facetValue(item, type) === value)?.colorRgb : '';
        const swatch = rgb && /^[0-9a-f]{6}$/i.test(rgb) ? `<i class="facet-swatch" style="--swatch:#${rgb}" aria-hidden="true"></i>` : '';
        return `<button class="facet-chip ${active ? 'active' : ''}" type="button" data-facet-type="${type}" data-facet-value="${escapeHtml(value)}" aria-pressed="${active}"><span class="facet-chip-top">${swatch}<span class="facet-label">${escapeHtml(facetLabel(type, value))}</span><span class="facet-count">${count}</span></span><span class="facet-meter"><i style="width:${width}%"></i></span></button>`;
      }).join('');
    }; 
    els.facetPanel.hidden = bagItems.length === 0;
    els.selectionHint.hidden = state.inventory.length === 0;
    els.colorFacets.innerHTML = facetHtml('color');
    els.sizeFacets.innerHTML = facetHtml('size');
    els.quantityFacets.innerHTML = facetHtml('quantity');
    els.facetsContent.hidden = facetsCollapsed;
    els.facetToggle.textContent = facetsCollapsed ? 'Expand +' : 'Collapse −';
    els.facetToggle.setAttribute('aria-expanded', String(!facetsCollapsed));
    els.facetToggle.setAttribute('aria-label', facetsCollapsed ? 'Expand facets' : 'Collapse facets');
    let items = bagItems.filter((item) => {
      const text = `${item.id} ${item.name} ${item.color}`.toLocaleLowerCase('en');
      const matchesSearch = text.includes(search);
      const matchesFacets = Object.entries(selectedFacets).every(([type, values]) => !values.size || values.has(facetValue(item, type)));
      return matchesSearch && matchesFacets;
    });
    const direction = sortDirection === 'asc' ? 1 : -1;
    for (const option of els.sortSecondary.options) option.disabled = Boolean(option.value && option.value === els.sort.value);
    if (els.sortSecondary.value === els.sort.value) els.sortSecondary.value = '';
    const criteria = [els.sort.value, els.sortSecondary.value].filter(Boolean);
    items.sort((a, b) => {
      for (const criterion of criteria) {
        let comparison = 0;
        if (criterion === 'size') {
          const sizeA = estimatePartSize(a.name), sizeB = estimatePartSize(b.name);
          if (!sizeA && sizeB) return 1;
          if (sizeA && !sizeB) return -1;
          if (!sizeA && !sizeB) continue;
          comparison = sizeA.volume - sizeB.volume || sizeA.longest - sizeB.longest;
        } else if (criterion === 'quantity') comparison = a.quantity - b.quantity;
        else if (criterion === 'id') comparison = a.id.localeCompare(b.id, 'en', { numeric: true });
        else if (criterion === 'color') comparison = a.color.localeCompare(b.color, 'en');
        else comparison = a.name.localeCompare(b.name, 'en');
        if (comparison) return comparison * direction;
      }
      return a.name.localeCompare(b.name, 'en');
    });
    const allVisibleSelected = items.length > 0 && items.every((item) => selected.has(item.key));
    els.selectAll.hidden = items.length === 0;
    els.selectAll.textContent = allVisibleSelected ? 'Select none' : 'Select all';
    els.selectAll.setAttribute('aria-label', allVisibleSelected ? 'Select no visible parts' : 'Select all visible parts');
    const ascending = sortDirection === 'asc';
    els.sortDirection.textContent = ascending ? '↑' : '↓';
    els.sortDirection.title = `${ascending ? 'Ascending' : 'Descending'} order`;
    els.sortDirection.setAttribute('aria-label', `Reverse sort order (currently ${ascending ? 'ascending' : 'descending'})`);
    const total = totalQuantity(items);
    els.partsCount.textContent = `${total} part${total === 1 ? '' : 's'}`;
    els.grid.innerHTML = items.map((item) => {
      const image = safeImage(item.image);
      const checked = selected.has(item.key);
      return `<article class="part-card ${checked ? 'selected' : ''}" draggable="true" title="Drag to move · Shift-click to select a range">
        <input class="card-select" type="checkbox" data-select="${escapeHtml(item.key)}" aria-label="Select ${escapeHtml(item.name)}" ${checked ? 'checked' : ''}>
        <div class="part-image">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.name)}" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="image-fallback" hidden>▱</span>` : '<span class="image-fallback">▱</span>'}</div>
        <div class="part-details"><p class="part-name">${escapeHtml(item.name)}</p><div class="part-meta"><span class="part-id">ID ${escapeHtml(item.id)}</span><span class="part-qty">× ${item.quantity}</span></div>${item.color ? `<div class="part-color">${escapeHtml(item.color)}</div>` : ''}</div>
      </article>`;
    }).join('');
    const hasInventory = state.inventory.length > 0;
    els.empty.hidden = hasInventory || els.loading.hidden === false;
    els.grid.hidden = !hasInventory;
    els.selectionBar.hidden = selected.size === 0;
    els.selectionCount.textContent = selected.size;
  }
  function normalizePart(row) {
    const part = row.part || row;
    const color = row.color || {};
    const id = String(part.part_num ?? part.id ?? row.part_num ?? row.id ?? '').trim();
    if (!id) return null;
    const colorId = color.id ?? row.color_id ?? '';
    const normalized = {
      id,
      name: String(part.name ?? row.name ?? `Part ${id}`),
      quantity: Math.max(1, Number(row.quantity ?? row.qty ?? 1) || 1),
      image: String(part.part_img_url ?? part.image_url ?? row.part_img_url ?? row.image ?? ''),
      color: String(color.name ?? row.color_name ?? ''),
      colorId: String(colorId),
      colorRgb: String(color.rgb ?? row.color_rgb ?? '').replace(/^#/, ''),
      bagId: '',
    };
    normalized.key = partKey(normalized);
    return normalized;
  }
  async function fetchInventory(setId) {
    let url, headers = {};
    if (settings.provider === 'rebrickable') {
      if (!settings.apiKey.trim()) throw new Error('Add your Rebrickable API key in Settings.');
      url = `https://rebrickable.com/api/v3/lego/sets/${encodeURIComponent(setId)}/parts/?page_size=1000`;
      headers.Authorization = `key ${settings.apiKey.trim()}`;
    } else {
      if (!settings.apiUrl.trim()) throw new Error('Configure your custom API URL in Settings.');
      if (!settings.apiUrl.includes('{set}')) throw new Error('The custom URL must include the {set} placeholder.');
      url = settings.apiUrl.replaceAll('{set}', encodeURIComponent(setId));
      if (settings.customToken.trim()) headers.Authorization = `Bearer ${settings.customToken.trim()}`;
    }
    const all = [];
    const apiOrigin = new URL(url).origin;
    let next = url;
    let pages = 0;
    while (next && pages < 30) {
      const response = await fetch(next, { headers });
      if (!response.ok) {
        let detail = '';
        try { const body = await response.json(); detail = body.detail || body.message || ''; } catch { /* no JSON error body */ }
        throw new Error(detail || `API error (${response.status}). Check the set number, API key, and CORS permissions.`);
      }
      const data = await response.json();
      const rows = Array.isArray(data) ? data : (data.results || data.parts || data.items || []);
      if (!Array.isArray(rows)) throw new Error('Unrecognized response format: expected a list of parts.');
      all.push(...rows);
      next = Array.isArray(data) || !data.next ? null : new URL(data.next, next).href;
      if (next && new URL(next).origin !== apiOrigin) throw new Error('The API returned a next page on another domain; request stopped.');
      pages++;
    }
    if (!all.length) throw new Error('No parts found for this set.');
    const merged = new Map();
    for (const row of all) {
      const item = normalizePart(row);
      if (!item) continue;
      if (merged.has(item.key)) merged.get(item.key).quantity += item.quantity;
      else merged.set(item.key, item);
    }
    return [...merged.values()];
  }
  async function loadSet() {
    const setId = els.setNumber.value.trim();
    if (!setId) { toast('Enter a set number.'); els.setNumber.focus(); return; }
    els.loadSet.disabled = true;
    els.loading.hidden = false;
    els.empty.hidden = true;
    els.grid.hidden = true;
    try {
      const inventory = await fetchInventory(setId);
      state = { setId, setName: '', inventory, bags: [], activeBag: 'all' };
      selected.clear(); lastSelectedKey = null; resetFacets(); persist(); render();
      els.connectionHint.textContent = `${inventory.length} part entries loaded · select parts to sort them.`;
      toast(`Loaded ${inventory.length} part entries for ${setId}.`);
    } catch (error) {
      els.empty.hidden = state.inventory.length > 0;
      els.grid.hidden = state.inventory.length === 0;
      toast(error.message || 'Could not reach the API.');
    } finally {
      els.loading.hidden = true;
      els.loadSet.disabled = false;
      render();
    }
  }
  function addBag() {
    if (!state.setId && !state.inventory.length) { toast('Load or import a set before creating a bag.'); return; }
    const suggested = `Bag ${state.bags.length + 1}`;
    const name = prompt('Bag name', suggested)?.trim();
    if (!name) return;
    const bag = { id: `bag-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name };
    state.bags.push(bag); state.activeBag = bag.id; selected.clear(); lastSelectedKey = null; resetFacets(); persist(); render();
  }
  function assignSelected() {
    if (!selected.size) return;
    const target = els.assignBag.value;
    if (!target) { toast('Choose a destination bag.'); return; }
    for (const item of state.inventory) if (selected.has(item.key)) item.bagId = target === '__unassigned__' ? '' : target;
    const count = selected.size; selected.clear(); lastSelectedKey = null; persist(); render(); toast(`Moved ${count} part ${count === 1 ? 'entry' : 'entries'}.`);
  }
  function deleteBag(id) {
    const bag = state.bags.find((item) => item.id === id);
    if (!bag || !confirm(`Delete “${bag.name}”? Its parts will return to “Unsorted”.`)) return;
    state.inventory.forEach((item) => { if (item.bagId === id) item.bagId = ''; });
    state.bags = state.bags.filter((item) => item.id !== id);
    if (state.activeBag === id) state.activeBag = 'all';
    resetFacets(); selected.clear(); lastSelectedKey = null;
    persist(); render();
  }
  function markdownEscape(value) { return String(value || '').replaceAll('\\', '\\\\').replaceAll('|', '\\|').replace(/[\r\n]+/g, ' '); }
  function exportMarkdown() {
    if (!state.setId && !state.inventory.length) { toast('Nothing to export.'); return; }
    const lines = [`# ${markdownEscape(state.setId || 'Unnumbered set')}`, ''];
    const groups = [{ id: '', name: 'Unsorted' }, ...state.bags];
    for (const bag of groups) {
      const items = state.inventory.filter((item) => (item.bagId || '') === bag.id);
      if (!items.length) continue;
      lines.push(`## ${markdownEscape(bag.name)}`);
      for (const item of items) lines.push(`- [ ] \`${markdownEscape(item.id)}\` × ${item.quantity}`);
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${(state.setId || 'lego').replace(/[^\w.-]/g, '_')}.md` });
    link.click(); URL.revokeObjectURL(link.href); toast('Markdown exported.');
  }
  function importMarkdown(content) {
    let setId = '', setName = '', currentBag = '', currentName = '';
    const inventory = new Map(); const bags = [];
    for (const raw of content.split(/\r?\n/)) {
      const heading = raw.match(/^#\s+(?:(?:set|boîte):\s*)?(.+)$/i);
      if (heading) {
        const meta = heading[1].split(/\s+—\s+/);
        setId = meta.shift().trim(); setName = meta.join(' — ').trim(); continue;
      }
      const bagHeading = raw.match(/^##\s+(?:(?:bag|sachet):\s*)?(.+)$/i);
      if (bagHeading) {
        currentName = bagHeading[1].trim();
        if (/^(?:unsorted|à trier)$/i.test(currentName)) currentBag = '';
        else {
          let bag = bags.find((item) => item.name === currentName);
          if (!bag) { bag = { id: `bag-import-${bags.length + 1}`, name: currentName }; bags.push(bag); }
          currentBag = bag.id;
        }
        continue;
      }
      const line = raw.match(/^\s*-\s+\[[ xX]\]\s+`([^`]+)`\s+(?:×|x)\s*(\d+)(?:\s+—\s+(.+))?\s*$/);
      if (!line) continue;
      const id = line[1].trim(), quantity = Math.max(1, Number(line[2]) || 1);
      const item = { id, name: `Part ${id}`, quantity, image: '', color: '', colorId: '', colorRgb: '', bagId: currentBag };
      item.key = `${partKey(item)}@${currentBag}`;
      if (inventory.has(item.key)) inventory.get(item.key).quantity += quantity;
      else inventory.set(item.key, item);
    }
    if (!inventory.size) throw new Error('No parts recognized. This does not look like a Brick Markdown export.');
    state = { setId, setName, inventory: [...inventory.values()], bags, activeBag: 'all' };
    selected.clear(); lastSelectedKey = null; resetFacets(); els.setNumber.value = setId; persist(); render();
    els.connectionHint.textContent = `${state.inventory.length} part entries imported from Markdown.`;
  }
  function printInventory() {
    if (!state.inventory.length) { toast('Load or import a set before printing.'); return; }
    const groups = [{ id: '', name: 'Unsorted' }, ...state.bags].filter((bag) => state.inventory.some((item) => (item.bagId || '') === bag.id));
    els.printArea.innerHTML = `<header class="print-header"><h1>Set ${escapeHtml(state.setId || 'no number')}${state.setName ? ` — ${escapeHtml(state.setName)}` : ''}</h1><p>${state.inventory.length} part entries · ${totalQuantity(state.inventory)} parts · printed ${new Date().toLocaleDateString('en-GB')}</p></header>${groups.map((bag) => {
      const items = state.inventory.filter((item) => (item.bagId || '') === bag.id);
      return `<section class="print-bag"><h2>${escapeHtml(bag.name)} · ${totalQuantity(items)} parts</h2><table class="print-table"><thead><tr><th>Part</th><th>Part ID</th><th class="print-quantity">Quantity</th></tr></thead><tbody>${items.map((item) => {
        const image = safeImage(item.image);
        return `<tr><td><div class="print-part">${image ? `<img src="${escapeHtml(image)}" alt="">` : '<span class="print-no-image">▱</span>'}<span class="print-name">${escapeHtml(item.name)}</span></div></td><td class="print-id">${escapeHtml(item.id)}${item.color ? `<small>${escapeHtml(item.color)}</small>` : ''}</td><td class="print-quantity">× ${item.quantity}</td></tr>`;
      }).join('')}</tbody><tfoot><tr><td colspan="3" class="print-page-context">Set ${escapeHtml(state.setId || 'no number')}${state.setName ? ` — ${escapeHtml(state.setName)}` : ''} · ${escapeHtml(bag.name)}</td></tr></tfoot></table></section>`;
    }).join('')}`;
    window.print();
  }
  function syncSettingsForm() {
    els.provider.value = settings.provider; els.apiKey.value = settings.apiKey; els.apiUrl.value = settings.apiUrl; els.customToken.value = settings.customToken;
    const custom = settings.provider === 'custom'; els.customFields.hidden = !custom; els.rebrickableFields.hidden = custom;
  }

  els.loadSet.addEventListener('click', loadSet);
  els.setNumber.addEventListener('keydown', (event) => { if (event.key === 'Enter') loadSet(); });
  els.addBag.addEventListener('click', addBag);
  els.bagList.addEventListener('click', (event) => {
    const del = event.target.closest('[data-delete-bag]');
    if (del) { deleteBag(del.dataset.deleteBag); return; }
    const button = event.target.closest('[data-bag]');
    if (button) { state.activeBag = button.dataset.bag; selected.clear(); lastSelectedKey = null; resetFacets(); render(); }
  });
  els.facetPanel.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-facet-type]'); if (!chip) return;
    const values = selectedFacets[chip.dataset.facetType];
    const value = chip.dataset.facetValue;
    if (values.has(value)) values.delete(value); else values.add(value);
    render();
  });
  els.facetToggle.addEventListener('click', () => { facetsCollapsed = !facetsCollapsed; render(); });
  els.selectAll.addEventListener('click', () => {
    const keys = [...els.grid.querySelectorAll('[data-select]')].map((input) => input.dataset.select);
    const clear = keys.length > 0 && keys.every((key) => selected.has(key));
    for (const key of keys) if (clear) selected.delete(key); else selected.add(key);
    lastSelectedKey = clear ? null : (keys.at(-1) || null);
    render();
  });
  document.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'a') return;
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const keys = [...els.grid.querySelectorAll('[data-select]')].map((input) => input.dataset.select);
    if (!keys.length) return;
    event.preventDefault();
    keys.forEach((key) => selected.add(key));
    lastSelectedKey = keys.at(-1) || null;
    render();
  });
  els.grid.addEventListener('dragstart', (event) => {
    const card = event.target.closest('.part-card'); if (!card || !event.dataTransfer) return;
    const key = card.querySelector('[data-select]').dataset.select;
    const keys = selected.has(key) ? [...selected] : [key];
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', JSON.stringify(keys));
    card.classList.add('dragging');
  });
  els.grid.addEventListener('dragend', (event) => event.target.closest('.part-card')?.classList.remove('dragging'));
  els.bagList.addEventListener('dragover', (event) => {
    const target = event.target.closest('[data-bag]');
    if (!target || target.dataset.bag === 'all') return;
    event.preventDefault(); event.dataTransfer.dropEffect = 'move'; target.classList.add('drag-over');
  });
  els.bagList.addEventListener('dragleave', (event) => event.target.closest('[data-bag]')?.classList.remove('drag-over'));
  els.bagList.addEventListener('drop', (event) => {
    const target = event.target.closest('[data-bag]');
    if (!target || target.dataset.bag === 'all') return;
    event.preventDefault(); target.classList.remove('drag-over');
    let keys;
    try { keys = JSON.parse(event.dataTransfer.getData('text/plain')); } catch { keys = []; }
    if (!Array.isArray(keys)) keys = [];
    const destination = target.dataset.bag === 'unassigned' ? '' : target.dataset.bag;
    let moved = 0;
    for (const item of state.inventory) if (keys.includes(item.key)) { item.bagId = destination; selected.delete(item.key); moved++; }
    if (!moved) return;
    lastSelectedKey = null; persist(); render(); toast(`Moved ${moved} part entr${moved === 1 ? 'y' : 'ies'}.`);
  });
  els.grid.addEventListener('click', (event) => {
    const card = event.target.closest('.part-card'); if (!card) return;
    const checkbox = card.querySelector('[data-select]');
    const key = checkbox.dataset.select;
    const shouldSelect = !selected.has(key);
    const visible = [...els.grid.querySelectorAll('[data-select]')];
    const end = visible.findIndex((input) => input.dataset.select === key);
    const start = event.shiftKey && lastSelectedKey ? visible.findIndex((input) => input.dataset.select === lastSelectedKey) : -1;
    event.preventDefault();
    if (start >= 0 && end >= 0) {
      for (const input of visible.slice(Math.min(start, end), Math.max(start, end) + 1)) {
        if (shouldSelect) selected.add(input.dataset.select); else selected.delete(input.dataset.select);
      }
    } else if (shouldSelect) selected.add(key);
    else selected.delete(key);
    lastSelectedKey = key;
    render();
  });
  els.filter.addEventListener('input', render); els.sort.addEventListener('change', render);
  els.sortDirection.addEventListener('click', () => { sortDirection = sortDirection === 'asc' ? 'desc' : 'asc'; render(); });
  els.assign.addEventListener('click', assignSelected);
  els.clearSelection.addEventListener('click', () => { selected.clear(); lastSelectedKey = null; render(); });
  els.settingsButton.addEventListener('click', () => { syncSettingsForm(); els.settingsDialog.showModal(); });
  els.provider.addEventListener('change', () => { const custom = els.provider.value === 'custom'; els.customFields.hidden = !custom; els.rebrickableFields.hidden = custom; });
  els.settingsForm.addEventListener('submit', (event) => {
    if (event.submitter?.value !== 'save') return;
    event.preventDefault();
    settings = { provider: els.provider.value, apiKey: els.apiKey.value.trim(), apiUrl: els.apiUrl.value.trim(), customToken: els.customToken.value.trim() };
    persist(); els.settingsDialog.close();
    els.connectionHint.textContent = settings.provider === 'rebrickable' ? (settings.apiKey ? 'Rebrickable API configured.' : 'Add a Rebrickable API key in Settings.') : (settings.apiUrl ? 'Custom API configured.' : 'Configure a custom API URL in Settings.');
    toast('Settings saved.');
  });
  els.exportButton.addEventListener('click', exportMarkdown);
  els.importButton.addEventListener('click', () => els.importFile.click());
  els.importFile.addEventListener('change', async () => {
    const file = els.importFile.files[0]; if (!file) return;
    try { importMarkdown(await file.text()); toast('Inventory imported.'); }
    catch (error) { toast(error.message); }
    finally { els.importFile.value = ''; }
  });
  els.printButton.addEventListener('click', printInventory);

  if (state.setId) els.setNumber.value = state.setId;
  els.connectionHint.textContent = settings.provider === 'rebrickable' ? (settings.apiKey ? 'Rebrickable API configured.' : 'Add a Rebrickable API key in Settings.') : (settings.apiUrl ? 'Custom API configured.' : 'Configure a custom API URL in Settings.');
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
