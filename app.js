(() => {
  const STORAGE_KEY = 'brick-organizer-v1';
  const defaultSettings = { provider: 'rebrickable', apiKey: '', apiUrl: '', customToken: '' };
  const $ = (id) => document.getElementById(id);
  const els = {
    setNumber: $('set-number'), loadSet: $('load-set'), setSuggestions: $('set-suggestions'), connectionHint: $('connection-hint'), suggestionHint: $('set-suggestion-hint'), bagSetLabel: $('bag-set-label'), bagList: $('bag-list'),
    addBag: $('add-bag'), partsHeading: $('parts-heading'), partsCount: $('parts-count'), filter: $('filter-input'), sort: $('sort-select'), sortSecondary: $('sort-secondary'), sortDirection: $('sort-direction'),
    grid: $('parts-grid'), empty: $('empty-state'), loading: $('loading-state'), selectionBar: $('selection-bar'), selectionCount: $('selection-count'),
    modeToggle: $('mode-toggle'), missingSummary: $('missing-summary'), printMissing: $('print-missing-button'), shareMissing: $('share-missing-button'),
    selectionHint: $('selection-hint'), selectAll: $('select-all'), facetPanel: $('facet-panel'), facetsContent: $('facets-content'), facetToggle: $('toggle-facets'), colorFacets: $('color-facets'), sizeFacets: $('size-facets'), quantityFacets: $('quantity-facets'),
    assignBag: $('assign-bag'), assign: $('assign-button'), clearSelection: $('clear-selection'), settingsButton: $('settings-button'),
    settingsDialog: $('settings-dialog'), settingsForm: $('settings-form'), provider: $('api-provider'), apiKey: $('api-key'), apiUrl: $('api-url'),
    customToken: $('custom-token'), rebrickableFields: $('rebrickable-fields'), customFields: $('custom-fields'), exportButton: $('export-button'),
    importButton: $('import-button'), importFile: $('import-file'), printButton: $('print-button'), printArea: $('print-area'), toast: $('toast'),
    importQrButton: $('import-qr-button'), qrDialog: $('qr-import-dialog'), qrVideo: $('qr-video'), qrStatus: $('qr-scan-status'), qrImage: $('qr-image-file'),
  };
  let state = { setId: '', setName: '', inventory: [], bags: [], activeBag: 'all' };
  let mode = 'read';
  let settings = { ...defaultSettings };
  let remoteSetSuggestions = [];
  let setSuggestionTimer = null;
  let setSuggestionController = null;
  let activeSetSuggestion = -1;
  let setSuggestionOpen = false;
  let selected = new Set();
  let selectedFacets = { color: new Set(), size: new Set(), quantity: new Set() };
  let lastSelectedKey = null;
  let facetsCollapsed = false;
  let sortDirection = 'asc';
  let toastTimer;
  let touchRangeTimer = null;
  let touchRangePointerId = null;
  let touchRangeOrigin = null;
  let suppressedTouchClickKey = null;
  let suppressedTouchClickTimer = null;
  let qrCameraStream = null;
  let qrAnimationFrame = null;
  let lastScannedQr = '';
  let lastQrScanAt = 0;
  let qrScanSession = 0;
  let nativeQrDetector = null;
  const qrScanCanvas = document.createElement('canvas');

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    state = { ...state, ...saved.state, inventory: saved.state?.inventory || [], bags: saved.state?.bags || [] };
    settings = { ...defaultSettings, ...saved.settings };
  } catch { /* Start fresh if saved data is invalid. */ }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, settings }));
    $('save-status').textContent = 'Saved on this device';
  }
  function renderSetSuggestions() {
    els.setSuggestions.innerHTML = remoteSetSuggestions.map((item, index) => {
      const image = safeImage(item.set_img_url);
      const imageContent = image
        ? `<img src="${escapeHtml(image)}" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false">`
        : '';
      return `<button id="set-suggestion-${index}" class="set-suggestion ${index === activeSetSuggestion ? 'active' : ''}" type="button" role="option" tabindex="-1" aria-selected="${index === activeSetSuggestion}" data-set-suggestion="${escapeHtml(item.set_num)}">
        <span class="set-suggestion-image">${imageContent}<span class="set-suggestion-fallback" ${image ? 'hidden' : ''}>▱</span></span>
        <span class="set-suggestion-copy"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.set_num)} · ${item.year || 'Year unknown'} · ${item.num_parts ?? '?'} parts</small></span>
      </button>`;
    }).join('');
    els.setSuggestions.hidden = !setSuggestionOpen || remoteSetSuggestions.length === 0;
    els.setNumber.setAttribute('aria-expanded', String(!els.setSuggestions.hidden));
    if (activeSetSuggestion >= 0 && !els.setSuggestions.hidden) {
      els.setNumber.setAttribute('aria-activedescendant', `set-suggestion-${activeSetSuggestion}`);
    } else {
      els.setNumber.removeAttribute('aria-activedescendant');
    }
  }
  function closeSetSuggestions() {
    setSuggestionOpen = false;
    activeSetSuggestion = -1;
    renderSetSuggestions();
  }
  function scheduleSetSuggestions(query) {
    clearTimeout(setSuggestionTimer);
    setSuggestionController?.abort();
    setSuggestionController = null;
    remoteSetSuggestions = [];
    activeSetSuggestion = -1;
    const term = query.trim();
    if (settings.provider !== 'rebrickable' || !settings.apiKey.trim() || term.length < 2) {
      setSuggestionOpen = false;
      renderSetSuggestions();
      els.suggestionHint.hidden = true;
      return;
    }
    setSuggestionOpen = true;
    renderSetSuggestions();
    setSuggestionTimer = setTimeout(async () => {
      const controller = new AbortController();
      setSuggestionController = controller;
      try {
        const url = `https://rebrickable.com/api/v3/lego/sets/?search=${encodeURIComponent(term)}&page_size=10`;
        const response = await fetch(url, { headers: { Authorization: `key ${settings.apiKey.trim()}` }, signal: controller.signal });
        if (!response.ok) throw new Error(`Rebrickable API error (${response.status}).`);
        const data = await response.json();
        if (!Array.isArray(data.results)) throw new Error('Unrecognized Rebrickable suggestions response.');
        if (controller.signal.aborted || els.setNumber.value.trim() !== term) return;
        const normalizedTerm = term.toLocaleLowerCase('en');
        remoteSetSuggestions = data.results
          .filter((item) => {
            const setNum = String(item?.set_num || '').toLocaleLowerCase('en');
            const name = String(item?.name || '').toLocaleLowerCase('en');
            return setNum && name && (setNum.startsWith(normalizedTerm) || name.includes(normalizedTerm));
          })
          .slice(0, 10)
          .map((item) => ({
            set_num: String(item.set_num),
            name: String(item.name),
            set_img_url: String(item.set_img_url || ''),
            year: item.year,
            num_parts: item.num_parts,
          }));
        activeSetSuggestion = -1;
        renderSetSuggestions();
        els.suggestionHint.hidden = true;
      } catch (error) {
        if (error.name === 'AbortError' || els.setNumber.value.trim() !== term) return;
        remoteSetSuggestions = [];
        renderSetSuggestions();
        els.suggestionHint.textContent = `Set suggestions unavailable: ${error.message || 'Check the API key and connection.'}`;
        els.suggestionHint.hidden = false;
      } finally {
        if (setSuggestionController === controller) setSuggestionController = null;
      }
    }, 350);
  }
  function chooseSetSuggestion(setId) {
    els.setNumber.value = setId;
    closeSetSuggestions();
    els.setNumber.focus();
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
  function getCountedQuantity(item) { return BrickReading.getCountedQuantity(item); }
  function getMissingParts() { return BrickReading.getMissingParts(state.inventory); }
  function renderReadingCard(item) {
    const image = safeImage(item.image);
    const counted = getCountedQuantity(item) ?? 0;
    const missing = item.quantity - counted;
    const checked = item.countChecked === true;
    const touched = item.countTouched === true;
    const status = checked
      ? (missing ? `${missing} missing` : 'All present')
      : (touched ? 'Count pending' : 'Not checked');
    const validate = !checked && touched
      ? `<button class="count-confirm" type="button" data-count-action="validate" data-count-key="${escapeHtml(item.key)}">Validate count</button>`
      : '';
    const markCorrect = !checked || missing
      ? `<button class="count-confirm" type="button" data-count-action="correct" data-count-key="${escapeHtml(item.key)}">All correct</button>`
      : '';
    return `<article class="part-card reading-card">
      <div class="part-image">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.name)}" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="image-fallback" hidden>▱</span>` : '<span class="image-fallback">▱</span>'}</div>
      <div class="part-details"><p class="part-name">${escapeHtml(item.name)}</p><div class="part-meta"><span class="part-id">ID ${escapeHtml(item.id)}</span><span class="part-qty">× ${item.quantity}</span></div>${item.color ? `<div class="part-color">${escapeHtml(item.color)}</div>` : ''}</div>
      <div class="read-counter"><span class="read-status ${missing ? 'missing' : ''}">${status}</span><div class="count-stepper">
        <button type="button" data-count-action="decrement" data-count-key="${escapeHtml(item.key)}" aria-label="Count one fewer ${escapeHtml(item.name)}" ${counted === 0 ? 'disabled' : ''}>−</button>
        <span>${counted} <small>of ${item.quantity}</small></span>
        <button type="button" data-count-action="increment" data-count-key="${escapeHtml(item.key)}" aria-label="Count one more ${escapeHtml(item.name)}" ${counted >= item.quantity ? 'disabled' : ''}>+</button>
      </div><div class="count-actions">${validate}${markCorrect}</div></div>
    </article>`;
  }
  function render() {
    const readMode = mode === 'read';
    document.body.classList.toggle('read-mode', readMode);
    els.modeToggle.textContent = readMode ? 'Edit inventory' : 'Back to reading';
    els.modeToggle.setAttribute('aria-pressed', String(!readMode));
    els.bagSetLabel.textContent = displaySet();
    els.partsHeading.textContent = state.setId ? (state.setName || `Set ${state.setId}`) : 'Parts';
    const bagSymbols = ['▱', '◇', '△', '○', '☆', '⬡', '◈', '▤', '▣', '⬟'];
    const navItems = [
      { id: 'all', name: 'All parts', symbol: '▦', count: totalQuantity(state.inventory) },
      { id: 'unassigned', name: 'Unsorted', symbol: '○', count: totalQuantity(state.inventory.filter((item) => !item.bagId)) },
      ...state.bags.map((bag, index) => ({ ...bag, symbol: bagSymbols[index % bagSymbols.length], count: totalQuantity(state.inventory.filter((item) => item.bagId === bag.id)) })),
    ];
    els.bagList.innerHTML = navItems.map((bag) => `<div class="bag-row"><button class="bag-item ${state.activeBag === bag.id ? 'active' : ''}" data-bag="${escapeHtml(bag.id)}" type="button"><span class="bag-symbol">${bag.symbol}</span><span class="bag-name" ${!readMode && bag.id !== 'all' && bag.id !== 'unassigned' ? `contenteditable="plaintext-only" data-edit-bag="${escapeHtml(bag.id)}" aria-label="Rename bag" title="Click to rename"` : ''}>${escapeHtml(bag.name)}</span><span class="bag-count">${bag.count}</span></button>${!readMode && state.bags.some((item) => item.id === bag.id) ? `<button class="delete-bag" data-delete-bag="${escapeHtml(bag.id)}" title="Delete ${escapeHtml(bag.name)}" aria-label="Delete ${escapeHtml(bag.name)}">×</button>` : ''}</div>`).join('');
    const options = [`<option value="">Move to…</option>`, `<option value="__create_bag__">Create a new bag…</option>`, `<option value="__unassigned__">Unsorted</option>`, ...state.bags.map((bag) => `<option value="${escapeHtml(bag.id)}">${escapeHtml(bag.name)}</option>`)].join('');
    els.assignBag.innerHTML = options;
    const search = els.filter.value.trim().toLocaleLowerCase('en');
    const inActiveBag = (item) => state.activeBag === 'all' || (state.activeBag === 'unassigned' ? !item.bagId : item.bagId === state.activeBag);
    const bagItems = state.inventory.filter(inActiveBag);
    const facetHtml = (type) => {
      const counts = new Map();
      for (const item of bagItems) {
        const value = facetValue(item, type);
        counts.set(value, (counts.get(value) || 0) + (Number(item.quantity) || 0));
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
    els.selectAll.hidden = readMode || items.length === 0;
    els.selectAll.textContent = allVisibleSelected ? 'Select none' : 'Select all';
    els.selectAll.setAttribute('aria-label', allVisibleSelected ? 'Select no visible parts' : 'Select all visible parts');
    const ascending = sortDirection === 'asc';
    els.sortDirection.textContent = ascending ? '↑' : '↓';
    els.sortDirection.title = `${ascending ? 'Ascending' : 'Descending'} order`;
    els.sortDirection.setAttribute('aria-label', `Reverse sort order (currently ${ascending ? 'ascending' : 'descending'})`);
    const total = totalQuantity(items);
    els.partsCount.textContent = `${total} part${total === 1 ? '' : 's'}`;
    els.grid.innerHTML = items.map((item) => {
      if (readMode) return renderReadingCard(item);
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
    const missing = getMissingParts();
    const missingPieces = totalQuantity(missing.map((item) => ({ quantity: item.missingQuantity })));
    els.missingSummary.textContent = missing.length
      ? `${missingPieces} missing piece${missingPieces === 1 ? '' : 's'} across ${missing.length} part type${missing.length === 1 ? '' : 's'}.`
      : 'No shortages recorded. Tap All correct or count with +/−, then validate.';
    els.printMissing.disabled = missing.length === 0;
    els.shareMissing.disabled = missing.length === 0;
    els.selectionBar.hidden = readMode || selected.size === 0;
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
  function hasConfiguredInventorySource() {
    return settings.provider === 'rebrickable'
      ? Boolean(settings.apiKey.trim())
      : Boolean(settings.apiUrl.trim() && settings.apiUrl.includes('{set}'));
  }
  async function enrichImportedParts(setId, importedItems) {
    const apiItems = await fetchInventory(setId);
    const apiItemByKey = new Map(), apiItemById = new Map();
    for (const item of apiItems) {
      if (!apiItemByKey.has(partKey(item))) apiItemByKey.set(partKey(item), item);
      if (!apiItemById.has(item.id)) apiItemById.set(item.id, item);
    }
    let enriched = 0;
    for (const item of importedItems) {
      const apiItem = apiItemByKey.get(partKey(item)) || apiItemById.get(item.id);
      if (!apiItem) continue;
      item.name = apiItem.name || item.name;
      item.image = apiItem.image || item.image;
      item.color = apiItem.color || item.color;
      item.colorRgb = apiItem.colorRgb || item.colorRgb;
      enriched++;
    }
    if (state.inventory === importedItems) { persist(); render(); }
    return enriched;
  }
  async function loadSet() {
    closeSetSuggestions();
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
    state.bags.push(bag); persist(); render(); els.assignBag.value = bag.id;
  }
  function assignSelected() {
    if (!selected.size) return;
    const target = els.assignBag.value;
    if (!target) { toast('Choose a destination bag.'); return; }
    for (const item of state.inventory) if (selected.has(item.key)) item.bagId = target === '__unassigned__' ? '' : target;
    const count = selected.size; selected.clear(); lastSelectedKey = null; persist(); render(); toast(`Moved ${count} part ${count === 1 ? 'entry' : 'entries'}.`);
  }
  function togglePartSelection(key, range) {
    const shouldSelect = !selected.has(key);
    const visible = [...els.grid.querySelectorAll('[data-select]')];
    const end = visible.findIndex((input) => input.dataset.select === key);
    const start = range && lastSelectedKey ? visible.findIndex((input) => input.dataset.select === lastSelectedKey) : -1;
    if (start >= 0 && end >= 0) {
      for (const input of visible.slice(Math.min(start, end), Math.max(start, end) + 1)) {
        if (shouldSelect) selected.add(input.dataset.select); else selected.delete(input.dataset.select);
      }
    } else if (shouldSelect) selected.add(key);
    else selected.delete(key);
    lastSelectedKey = key;
    render();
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
  function makeQrSvg(urlPrefix, payload) {
    let qr = null, level = '';
    for (const candidateLevel of ['M', 'L']) {
      try {
        const candidate = qrcode(0, candidateLevel);
        candidate.addData(urlPrefix, 'Byte');
        candidate.addData(payload, 'Alphanumeric');
        candidate.make();
        qr = candidate; level = candidateLevel;
        break;
      } catch (error) {
        if (!String(error).startsWith('code length overflow')) throw error;
      }
    }
    if (!qr) throw new Error('This inventory is too large to fit in a QR code.');
    const size = qr.getModuleCount();
    const paths = [];
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        if (qr.isDark(row, column)) paths.push(`M${column} ${row}h1v1h-1z`);
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${size + 8} ${size + 8}" role="img" aria-label="Brick inventory QR code"><rect x="-4" y="-4" width="${size + 8}" height="${size + 8}" fill="#fff"/><path d="${paths.join('')}" fill="#000"/></svg>`;
    return { svg, level, version: (size - 17) / 4 };
  }
  function qrUrlPrefix() {
    if (!['https:', 'http:'].includes(location.protocol)) {
      throw new Error('Print the QR from the hosted site so its link can be opened on another device.');
    }
    const url = new URL(location.href);
    url.hash = '';
    return `${url.href}#qr=`;
  }
  async function printInventory() {
    if (!state.inventory.length) { toast('Load or import a set before printing.'); return; }
    els.printButton.disabled = true;
    try {
      const printState = {
        ...state,
        bags: state.bags.map((bag) => ({ ...bag })),
        inventory: state.inventory.map((item) => ({ ...item })),
      };
      const transfer = await BrickQRTransfer.encode(printState);
      const qr = makeQrSvg(qrUrlPrefix(), transfer.urlPayload);
      const groups = [{ id: '', name: 'Unsorted' }, ...printState.bags].filter((bag) => printState.inventory.some((item) => (item.bagId || '') === bag.id));
      els.printArea.innerHTML = `<header class="print-header"><h1>Set ${escapeHtml(printState.setId || 'no number')}${printState.setName ? ` — ${escapeHtml(printState.setName)}` : ''}</h1><p>${printState.inventory.length} part entries · ${totalQuantity(printState.inventory)} parts · printed ${new Date().toLocaleDateString('en-GB')}</p></header>${groups.map((bag) => {
        const items = printState.inventory.filter((item) => (item.bagId || '') === bag.id);
        return `<section class="print-bag"><h2>${escapeHtml(bag.name)} · ${totalQuantity(items)} parts</h2><table class="print-table"><thead><tr><th>Part</th><th>Part ID</th><th class="print-quantity">Quantity</th></tr></thead><tbody>${items.map((item) => {
          const image = safeImage(item.image);
          return `<tr><td><div class="print-part">${image ? `<img src="${escapeHtml(image)}" alt="">` : '<span class="print-no-image">▱</span>'}<span class="print-name">${escapeHtml(item.name)}</span></div></td><td class="print-id">${escapeHtml(item.id)}${item.color ? `<small>${escapeHtml(item.color)}</small>` : ''}</td><td class="print-quantity">× ${item.quantity}</td></tr>`;
        }).join('')}</tbody><tfoot><tr><td colspan="3" class="print-page-context">Set ${escapeHtml(printState.setId || 'no number')}${printState.setName ? ` — ${escapeHtml(printState.setName)}` : ''} · ${escapeHtml(bag.name)}</td></tr></tfoot></table></section>`;
      }).join('')}<section class="print-qr-page"><h1>Import this set into Brick</h1><p>Scan with your phone camera to open Brick and count the parts on your smartphone. You can also scan from inside Brick. No API key is needed.</p><div class="print-qr-code">${qr.svg}</div><p class="print-qr-meta">Set ${escapeHtml(printState.setId || 'no number')} · ${printState.inventory.length} entries · ${transfer.compressedBytes.toLocaleString('en-GB')} compressed bytes · QR ${qr.version} / ${qr.level}</p></section>`;
      window.print();
    } catch (error) {
      toast(`Could not create the QR print page: ${error.message || 'unsupported browser feature.'}`);
    } finally {
      els.printButton.disabled = false;
    }
  }
  function missingListText(missing) {
    const groups = [{ id: '', name: 'Unsorted' }, ...state.bags];
    const lines = [`Missing parts — Set ${state.setId || 'unnumbered set'}`, ''];
    for (const bag of groups) {
      const items = missing.filter((item) => (item.bagId || '') === bag.id);
      if (!items.length) continue;
      lines.push(bag.name);
      for (const item of items) {
        lines.push(`- ${item.name} (ID ${item.id}${item.color ? `, ${item.color}` : ''}): missing ${item.missingQuantity} of ${item.quantity}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  }
  function printMissingParts() {
    const missing = getMissingParts();
    if (!missing.length) { toast('There are no confirmed missing parts to print.'); return; }
    const groups = [{ id: '', name: 'Unsorted' }, ...state.bags]
      .map((bag) => ({ ...bag, items: missing.filter((item) => (item.bagId || '') === bag.id) }))
      .filter((bag) => bag.items.length);
    const missingPieces = missing.reduce((sum, item) => sum + item.missingQuantity, 0);
    els.printArea.innerHTML = `<header class="print-header"><h1>Missing parts — Set ${escapeHtml(state.setId || 'unnumbered set')}${state.setName ? ` — ${escapeHtml(state.setName)}` : ''}</h1><p>${missingPieces} missing pieces across ${missing.length} part types · printed ${new Date().toLocaleDateString('en-GB')}</p></header>${groups.map((bag) => `<section class="print-bag"><h2>${escapeHtml(bag.name)} · ${bag.items.reduce((sum, item) => sum + item.missingQuantity, 0)} missing</h2><table class="print-table"><thead><tr><th>Part</th><th>Part ID</th><th class="print-quantity">Missing</th></tr></thead><tbody>${bag.items.map((item) => `<tr><td><div class="print-part"><span class="print-no-image">▱</span><span class="print-name">${escapeHtml(item.name)}</span></div></td><td class="print-id">${escapeHtml(item.id)}${item.color ? `<small>${escapeHtml(item.color)}</small>` : ''}</td><td class="print-quantity">× ${item.missingQuantity} of ${item.quantity}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3" class="print-page-context">Set ${escapeHtml(state.setId || 'unnumbered set')} · ${escapeHtml(bag.name)}</td></tr></tfoot></table></section>`).join('')}`;
    window.print();
  }
  async function shareMissingParts() {
    const missing = getMissingParts();
    if (!missing.length) { toast('There are no confirmed missing parts to share.'); return; }
    const title = `Missing parts — Set ${state.setId || 'unnumbered set'}`;
    const text = missingListText(missing);
    try {
      if (navigator.share) {
        await navigator.share({ title, text });
        toast('Missing-parts list shared.');
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        toast('Missing-parts list copied to the clipboard.');
      } else {
        throw new Error('Sharing and clipboard access are unavailable in this browser.');
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
      toast(`Could not share the missing-parts list: ${error.message || 'sharing is unavailable.'}`);
    }
  }
  function updateCount(item, action) {
    BrickReading.updateCount(item, action);
    persist();
    render();
  }
  function stopQrCamera() {
    qrScanSession++;
    if (qrAnimationFrame !== null) cancelAnimationFrame(qrAnimationFrame);
    qrAnimationFrame = null;
    qrCameraStream?.getTracks().forEach((track) => track.stop());
    qrCameraStream = null;
    els.qrVideo.srcObject = null;
  }
  async function importQrText(text, confirmOverwrite = false) {
    const imported = await BrickQRTransfer.decode(text);
    if (confirmOverwrite && state.inventory.length) {
      const setLabel = imported.setId ? `Set ${imported.setId}` : 'This inventory';
      if (!confirm(`Import ${setLabel} and replace the current set, bags, and assignments?`)) {
        toast('QR import cancelled.');
        return;
      }
    }
    stopQrCamera();
    if (els.qrDialog.open) els.qrDialog.close();
    state = imported;
    selected.clear(); lastSelectedKey = null; resetFacets();
    els.setNumber.value = state.setId;
    persist(); render();
    els.connectionHint.textContent = `${state.inventory.length} part entries imported from QR.`;
    if (state.setId && hasConfiguredInventorySource()) {
      try {
        const enriched = await enrichImportedParts(state.setId, state.inventory);
        toast(`QR imported. Part details loaded for ${enriched} of ${state.inventory.length} entries.`);
      } catch (error) {
        toast(`QR imported without API details: ${error.message || 'The API could not be reached.'}`);
      }
    } else {
      toast('QR imported. No API key is needed; part names and photos were not included.');
    }
  }
  async function scanVideoFrame(timestamp) {
    if (!qrCameraStream || !els.qrDialog.open) return;
    if (timestamp - lastQrScanAt < 120) {
      qrAnimationFrame = requestAnimationFrame(scanVideoFrame);
      return;
    }
    lastQrScanAt = timestamp;
    if (els.qrVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && els.qrVideo.videoWidth) {
      let result = null;
      if (nativeQrDetector) {
        try {
          const detections = await nativeQrDetector.detect(els.qrVideo);
          if (detections[0]?.rawValue) result = { data: detections[0].rawValue };
        } catch { nativeQrDetector = null; }
      }
      if (!els.qrDialog.open) return;
      if (!result) {
        const scale = Math.min(1, 1280 / Math.max(els.qrVideo.videoWidth, els.qrVideo.videoHeight));
        const width = Math.round(els.qrVideo.videoWidth * scale), height = Math.round(els.qrVideo.videoHeight * scale);
        if (qrScanCanvas.width !== width || qrScanCanvas.height !== height) {
          qrScanCanvas.width = width; qrScanCanvas.height = height;
        }
        const context = qrScanCanvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(els.qrVideo, 0, 0, qrScanCanvas.width, qrScanCanvas.height);
        const image = context.getImageData(0, 0, qrScanCanvas.width, qrScanCanvas.height);
        result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
      }
      if (result?.data && result.data !== lastScannedQr) {
        lastScannedQr = result.data;
        els.qrStatus.textContent = 'QR found. Importing…';
        try { await importQrText(result.data); return; }
        catch (error) { els.qrStatus.textContent = error.message || 'This QR code could not be imported.'; }
      }
    }
    if (!els.qrDialog.open) return;
    qrAnimationFrame = requestAnimationFrame(scanVideoFrame);
  }
  async function openQrScanner() {
    lastScannedQr = '';
    lastQrScanAt = 0;
    const session = ++qrScanSession;
    els.qrDialog.showModal();
    nativeQrDetector = null;
    if (typeof BarcodeDetector === 'function') {
      try {
        const formats = await BarcodeDetector.getSupportedFormats();
        if (formats.includes('qr_code')) nativeQrDetector = new BarcodeDetector({ formats: ['qr_code'] });
      } catch { /* Use the bundled decoder when native QR detection is unavailable. */ }
    }
    if (session !== qrScanSession || !els.qrDialog.open) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      els.qrStatus.textContent = 'Camera scanning is unavailable here. Choose an image of the QR code instead.';
      return;
    }
    try {
      els.qrStatus.textContent = 'Requesting camera access…';
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
      if (session !== qrScanSession || !els.qrDialog.open) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      qrCameraStream = stream;
      els.qrVideo.srcObject = qrCameraStream;
      await els.qrVideo.play();
      els.qrStatus.textContent = 'Point the camera at a Brick QR code. Camera processing stays on this device.';
      qrAnimationFrame = requestAnimationFrame(scanVideoFrame);
    } catch (error) {
      stopQrCamera();
      els.qrStatus.textContent = `Camera unavailable: ${error.message || 'allow camera access or choose a QR image.'}`;
    }
  }
  async function importQrImage(file) {
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
      if (!result) throw new Error('No QR code found in that image.');
      await importQrText(result.data);
    } catch (error) {
      els.qrStatus.textContent = error.message || 'The QR image could not be read.';
    } finally {
      els.qrImage.value = '';
    }
  }
  function syncSettingsForm() {
    els.provider.value = settings.provider; els.apiKey.value = settings.apiKey; els.apiUrl.value = settings.apiUrl; els.customToken.value = settings.customToken;
    const custom = settings.provider === 'custom'; els.customFields.hidden = !custom; els.rebrickableFields.hidden = custom;
  }

  els.loadSet.addEventListener('click', loadSet);
  els.setNumber.addEventListener('input', () => scheduleSetSuggestions(els.setNumber.value));
  els.setNumber.addEventListener('blur', closeSetSuggestions);
  els.setNumber.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (els.setSuggestions.hidden) return;
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const count = remoteSetSuggestions.length;
      activeSetSuggestion = (activeSetSuggestion + direction + count) % count;
      renderSetSuggestions();
      els.setSuggestions.querySelector(`#set-suggestion-${activeSetSuggestion}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Escape' && !els.setSuggestions.hidden) {
      event.preventDefault();
      closeSetSuggestions();
    } else if (event.key === 'Enter') {
      if (!els.setSuggestions.hidden && activeSetSuggestion >= 0) {
        event.preventDefault();
        chooseSetSuggestion(remoteSetSuggestions[activeSetSuggestion].set_num);
      } else {
        loadSet();
      }
    }
  });
  els.setSuggestions.addEventListener('pointerdown', (event) => {
    if (event.target.closest('[data-set-suggestion]')) event.preventDefault();
  });
  els.setSuggestions.addEventListener('click', (event) => {
    const suggestion = event.target.closest('[data-set-suggestion]');
    if (suggestion) chooseSetSuggestion(suggestion.dataset.setSuggestion);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.set-search-control')) closeSetSuggestions();
  });
  els.addBag.addEventListener('click', addBag);
  els.modeToggle.addEventListener('click', () => {
    mode = mode === 'read' ? 'edit' : 'read';
    selected.clear();
    lastSelectedKey = null;
    render();
  });
  els.printMissing.addEventListener('click', printMissingParts);
  els.shareMissing.addEventListener('click', shareMissingParts);
  els.bagList.addEventListener('click', (event) => {
    const del = event.target.closest('[data-delete-bag]');
    if (del) { deleteBag(del.dataset.deleteBag); return; }
    const name = event.target.closest('[data-edit-bag]');
    if (name) {
      event.stopPropagation();
      return;
    }
    const button = event.target.closest('[data-bag]');
    if (button) { state.activeBag = button.dataset.bag; selected.clear(); lastSelectedKey = null; resetFacets(); render(); }
  });
  els.bagList.addEventListener('input', (event) => {
    const nameElement = event.target.closest('[data-edit-bag]');
    if (!nameElement) return;
    const bag = state.bags.find((item) => item.id === nameElement.dataset.editBag);
    const name = nameElement.textContent.replace(/\s+/g, ' ').trim();
    if (bag && name && name !== bag.name) { bag.name = name; persist(); }
  });
  els.bagList.addEventListener('focusout', (event) => {
    const nameElement = event.target.closest('[data-edit-bag]');
    if (!nameElement) return;
    const bag = state.bags.find((item) => item.id === nameElement.dataset.editBag);
    if (!bag) return;
    nameElement.textContent = bag.name;
  });
  els.facetPanel.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-facet-type]'); if (!chip) return;
    const values = selectedFacets[chip.dataset.facetType];
    const value = chip.dataset.facetValue;
    if (values.has(value)) values.delete(value); else values.add(value);
    render();
    const keys = [...els.grid.querySelectorAll('[data-select]')].map((input) => input.dataset.select);
    keys.forEach((key) => selected.add(key));
    if (keys.length) lastSelectedKey = keys.at(-1);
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
    if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const keys = [...els.grid.querySelectorAll('[data-select]')].map((input) => input.dataset.select);
    if (!keys.length) return;
    event.preventDefault();
    keys.forEach((key) => selected.add(key));
    lastSelectedKey = keys.at(-1) || null;
    render();
  });
  els.grid.addEventListener('dragstart', (event) => {
    if (mode !== 'edit') return;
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
  els.grid.addEventListener('pointerdown', (event) => {
    if (mode !== 'edit' || event.pointerType !== 'touch' || !event.isPrimary) return;
    const card = event.target.closest('.part-card'); if (!card) return;
    const key = card.querySelector('[data-select]').dataset.select;
    touchRangePointerId = event.pointerId;
    touchRangeOrigin = { x: event.clientX, y: event.clientY };
    touchRangeTimer = setTimeout(() => {
      touchRangeTimer = null;
      suppressedTouchClickKey = key;
      clearTimeout(suppressedTouchClickTimer);
      suppressedTouchClickTimer = setTimeout(() => { suppressedTouchClickKey = null; }, 1200);
      togglePartSelection(key, true);
    }, 550);
  });
  document.addEventListener('pointermove', (event) => {
    if (event.pointerId !== touchRangePointerId || !touchRangeTimer || !touchRangeOrigin) return;
    if (Math.hypot(event.clientX - touchRangeOrigin.x, event.clientY - touchRangeOrigin.y) > 12) {
      clearTimeout(touchRangeTimer);
      touchRangeTimer = null;
      touchRangePointerId = null;
      touchRangeOrigin = null;
    }
  });
  document.addEventListener('pointerup', (event) => {
    if (event.pointerId !== touchRangePointerId) return;
    clearTimeout(touchRangeTimer);
    touchRangeTimer = null;
    touchRangePointerId = null;
    touchRangeOrigin = null;
  });
  document.addEventListener('pointercancel', (event) => {
    if (event.pointerId !== touchRangePointerId) return;
    clearTimeout(touchRangeTimer);
    touchRangeTimer = null;
    touchRangePointerId = null;
    touchRangeOrigin = null;
  });
  els.grid.addEventListener('contextmenu', (event) => {
    const key = event.target.closest('.part-card')?.querySelector('[data-select]')?.dataset.select;
    if (key && key === suppressedTouchClickKey) event.preventDefault();
  });
  els.grid.addEventListener('click', (event) => {
    const card = event.target.closest('.part-card'); if (!card) return;
    if (mode === 'read') {
      const control = event.target.closest('[data-count-action]');
      if (!control) return;
      const item = state.inventory.find((part) => part.key === control.dataset.countKey);
      if (item) updateCount(item, control.dataset.countAction);
      return;
    }
    const key = card.querySelector('[data-select]').dataset.select;
    if (suppressedTouchClickKey) {
      const suppress = key === suppressedTouchClickKey;
      clearTimeout(suppressedTouchClickTimer);
      suppressedTouchClickKey = null;
      if (suppress) { event.preventDefault(); return; }
    }
    event.preventDefault();
    togglePartSelection(key, event.shiftKey);
  });
  els.filter.addEventListener('input', render); els.sort.addEventListener('change', render);
  els.sortDirection.addEventListener('click', () => { sortDirection = sortDirection === 'asc' ? 'desc' : 'asc'; render(); });
  els.assignBag.addEventListener('change', () => {
    if (els.assignBag.value !== '__create_bag__') return;
    els.assignBag.value = '';
    addBag();
  });
  els.assign.addEventListener('click', assignSelected);
  els.clearSelection.addEventListener('click', () => { selected.clear(); lastSelectedKey = null; render(); });
  els.settingsButton.addEventListener('click', () => { syncSettingsForm(); els.settingsDialog.showModal(); });
  els.provider.addEventListener('change', () => { const custom = els.provider.value === 'custom'; els.customFields.hidden = !custom; els.rebrickableFields.hidden = custom; });
  els.settingsForm.addEventListener('submit', (event) => {
    if (event.submitter?.value !== 'save') return;
    event.preventDefault();
    settings = { provider: els.provider.value, apiKey: els.apiKey.value.trim(), apiUrl: els.apiUrl.value.trim(), customToken: els.customToken.value.trim() };
    persist(); els.settingsDialog.close();
    scheduleSetSuggestions(els.setNumber.value);
    els.connectionHint.textContent = settings.provider === 'rebrickable' ? (settings.apiKey ? 'Rebrickable API configured.' : 'Add a Rebrickable API key in Settings.') : (settings.apiUrl ? 'Custom API configured.' : 'Configure a custom API URL in Settings.');
    toast('Settings saved.');
  });
  els.exportButton.addEventListener('click', exportMarkdown);
  els.importButton.addEventListener('click', () => els.importFile.click());
  els.importQrButton.addEventListener('click', openQrScanner);
  els.qrDialog.addEventListener('close', stopQrCamera);
  els.qrImage.addEventListener('change', () => importQrImage(els.qrImage.files[0]));
  els.importFile.addEventListener('change', async () => {
    const file = els.importFile.files[0]; if (!file) return;
    try {
      importMarkdown(await file.text());
      const importedItems = state.inventory, importedSetId = state.setId;
      if (!importedSetId || !hasConfiguredInventorySource()) {
        toast('Inventory imported. Configure an API to load part photos.');
      } else {
        try {
          const enriched = await enrichImportedParts(importedSetId, importedItems);
          toast(`Inventory imported. Part details loaded for ${enriched} of ${importedItems.length} entries.`);
        } catch (error) {
          toast(`Inventory imported, but API details could not be loaded: ${error.message || 'Check the API connection.'}`);
        }
      }
    }
    catch (error) { toast(error.message); }
    finally { els.importFile.value = ''; }
  });
  els.printButton.addEventListener('click', printInventory);

  if (state.setId) els.setNumber.value = state.setId;
  renderSetSuggestions();
  els.connectionHint.textContent = settings.provider === 'rebrickable' ? (settings.apiKey ? 'Rebrickable API configured.' : 'Add a Rebrickable API key in Settings.') : (settings.apiUrl ? 'Custom API configured.' : 'Configure a custom API URL in Settings.');
  render();
  const incomingQrPayload = BrickQRTransfer.urlPayloadFromHash(location.hash);
  if (incomingQrPayload) {
    history.replaceState(null, '', `${location.pathname}${location.search}`);
    importQrText(`BRICKQR2:${incomingQrPayload}`, true).catch((error) => {
      toast(`QR link could not be imported: ${error.message || 'invalid transfer.'}`);
    });
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
