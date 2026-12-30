(() => {
  const STORAGE_KEY = 'brick-organizer-v1';
  const ID_FORMAT = 'element-id-v1';
  const QR_FRAGMENT_STORAGE = 'brick-qr-fragment-';
  const SPARES_FILTER_ID = '__spares__';
  const PARTS_ZOOM_STORAGE_KEY = 'brick-parts-zoom-v1';
  const SORT_PREFERENCES_STORAGE_KEY = 'brick-sort-preferences-v1';
  const MIN_PARTS_ZOOM = 60;
  const MAX_PARTS_ZOOM = 160;
  const PARTS_ZOOM_STEP = 10;
  const defaultSettings = { provider: 'rebrickable', apiKey: '', apiUrl: '', customToken: '' };
  const OCR_MIN_CONFIDENCE = 60;
  const $ = (id) => document.getElementById(id);
  const els = {
    setNumber: $('set-number'), loadSet: $('load-set'), loadSetLabel: $('load-set-label'), setSuggestions: $('set-suggestions'), setDetails: $('set-details'), setName: $('set-name'), setInstructions: $('set-instructions'), connectionHint: $('connection-hint'), apiKeyBanner: $('api-key-banner'), configureApiKey: $('configure-api-key'), suggestionHint: $('set-suggestion-hint'), bagSetLabel: $('bag-set-label'), bagList: $('bag-list'),
    addBag: $('add-bag'), partsHeading: $('parts-heading'), partsCount: $('parts-count'), filter: $('filter-input'), sort: $('sort-select'), sortSecondary: $('sort-secondary'), sortTertiary: $('sort-tertiary'), sortDirection: $('sort-direction'),
    partsZoom: $('parts-zoom'), partsZoomValue: $('parts-zoom-value'), zoomToggle: $('zoom-toggle'), zoomOut: $('zoom-out'), zoomIn: $('zoom-in'),
    grid: $('parts-grid'), empty: $('empty-state'), emptyTitle: $('empty-state-title'), emptyText: $('empty-state-text'), emptyClearFilters: $('empty-clear-filters'), loading: $('loading-state'), selectionBar: $('selection-bar'), selectionCount: $('selection-count'), addPartButton: $('add-part-button'), addChoiceDialog: $('add-choice-dialog'), ocrDialog: $('ocr-dialog'), ocrImage: $('ocr-image-file'), ocrStatus: $('ocr-status'), ocrReviewList: $('ocr-review-list'), addOcrParts: $('add-ocr-parts'), closeOcrDialog: $('close-ocr-dialog'), cancelOcr: $('cancel-ocr'), addPartDialog: $('add-part-dialog'), addPartForm: $('add-part-form'), addPartId: $('add-part-id'), addPartQuantity: $('add-part-quantity'), addPartPreviewImage: $('add-part-preview-image'), addPartPreviewPlaceholder: $('add-part-preview-placeholder'), addPartError: $('add-part-error'), addPartSubmit: $('add-part-submit'), addPartSubmitLabel: $('add-part-submit-label'), cancelAddPart: $('cancel-add-part'), cancelAddPartAction: $('cancel-add-part-action'), updateSelected: $('update-selected'), updateSelectedDialog: $('update-selected-dialog'), updateSelectedForm: $('update-selected-form'), updateSelectedFields: $('update-selected-fields'), cancelUpdateSelected: $('cancel-update-selected'), cancelUpdateSelectedAction: $('cancel-update-selected-action'), removeSelected: $('remove-selected'),
    modeToggle: $('mode-toggle'), modeSwitch: $('mode-switch'), missingSummary: $('missing-summary'), shareMissing: $('share-missing-button'),
    selectAll: $('select-all'), facetPanel: $('facet-panel'), facetsContent: $('facets-content'), facetToggle: $('toggle-facets'), clearFacets: $('clear-facets'), colorFacets: $('color-facets'), sizeFacets: $('size-facets'), quantityFacets: $('quantity-facets'), designFacets: $('design-facets'),
    finderWidth: $('finder-width'), finderLength: $('finder-length'), finderHeight: $('finder-height'),
    finderWidthSlider: $('finder-width-slider'), finderLengthSlider: $('finder-length-slider'), finderHeightSlider: $('finder-height-slider'),
    finderHeightBrickEquivalent: $('finder-height-brick-equivalent'),
    finderControls: $('finder-controls'),
    finderFilterControls: $('finder-filter-controls'),
    finderColorSection: $('finder-color-section'), finderColorPalette: $('finder-color-palette'), closeFinderColors: $('close-finder-colors'),
    finderPreview: $('part-finder-preview'), clearFinder: $('clear-part-finder'), finderSummary: $('part-finder-summary'),
    toggleFinder: $('toggle-part-finder'), finderContent: $('part-finder-content'),
    assignBag: $('assign-bag'), assign: $('assign-button'), clearSelection: $('clear-selection'), settingsButton: $('settings-button'),
    settingsDialog: $('settings-dialog'), settingsForm: $('settings-form'), provider: $('api-provider'), apiKey: $('api-key'), apiUrl: $('api-url'),
    setResetDialog: $('set-reset-dialog'), inventoryReconcileDialog: $('inventory-reconcile-dialog'), setCelebrationDialog: $('set-celebration-dialog'),
    customToken: $('custom-token'), rebrickableFields: $('rebrickable-fields'), customFields: $('custom-fields'), exportButton: $('export-button'),
    importButton: $('import-button'), importFile: $('import-file'), importQrButton: $('import-qr-button'), qrDialog: $('qr-import-dialog'), qrVideo: $('qr-video'), qrStatus: $('qr-scan-status'), qrTransferStatus: $('qr-transfer-status'), qrTransferStatusTitle: $('qr-transfer-status-title'), qrTransferStatusDetail: $('qr-transfer-status-detail'), qrImage: $('qr-image-file'), printButton: $('print-button'), printArea: $('print-area'), toast: $('toast'),
  };
  let state = { setId: '', setName: '', inventory: [], bags: [], activeBag: 'all' };
  let mode = new URLSearchParams(window.location.search).get('mode') === 'edit' ? 'edit' : 'read';
  const defaultBagForMode = () => mode === 'read' ? 'all' : 'unassigned';
  let partsZoom = 100;
  let settings = { ...defaultSettings };
  let selectedOtherFacets = { color: new Set(), design: new Set() };
  let facetOtherValues = { color: new Set(), design: new Set() };
  let remoteSetSuggestions = [];
  let setSuggestionTimer = null;
  let setSuggestionController = null;
  let activeSetSuggestion = -1;
  let setSuggestionOpen = false;
  let selected = new Set();
  let selectedFacets = { color: new Set(), size: new Set(), quantity: new Set(), design: new Set() };
  let finderColorKey = '';
  let finderSurface = '';
  let finderGeometry = '';
  let finderFeatures = new Set();
  let finderCollapsed = true;
  let lastSelectedKey = null;
  let addPartPreviewRequest = 0;
  let addPartCheckInProgress = false;
  let tesseractLibraryPromise = null;
  let tesseractWorkerPromise = null;
  let paddleOcrWorker = null;
  let paddleOcrRequestId = 0;
  const paddleOcrRequests = new Map();
  let tesseractLibrarySetupMs = 0;
  let tesseractWorkerSetupMs = 0;
  let tesseractSetupReported = false;
  let ocrCameraStream = null;
  let ocrCameraSession = 0;
  let ocrCameraTimer = null;
  let ocrCameraScanPromise = null;
  let latestOcrCameraResult = null;
  const ocrElementPhotoChecks = new Map();
  const liveOcrNearbySuppressed = new Set();
  const liveOcrPhotoSuppressed = new Set();
  let ocrImageSession = 0;
  let ocrPreviewUrl = null;
  let pdfJsPromise = null;
  let resolveOcrPdfPageCount = null;
  let queuedOcrPhotos = [];
  let ocrPhotoCandidates = new Map();
  let ocrPhotoReferenceCount = 0;
  let ocrPhotoNearbySuppressed = 0;
  let ocrPhotoPhotoSuppressed = 0;
  let ocrPhotoAnalyzedCount = 0;
  let ocrPhotoBaseSize = null;
  let ocrPhotoZoom = 1;
  let ocrPhotoPinchStart = null;
  let completedBagIds = new Set();
  let bagCompletionInitialized = false;
  let facetsCollapsed = true;
  let statusFilter = 'all';
  const statusMatchers = {
    all: () => true,
    checked: (item) => item.countChecked === true,
    unchecked: (item) => item.countChecked !== true,
    complete: (item) => item.countChecked === true && BrickReading.getCountedQuantity(item) === item.quantity,
    missing: (item) => item.countChecked === true && BrickReading.getCountedQuantity(item) < item.quantity,
  };
  let sortDirection = 'desc';
  let toastTimer;
  let touchRangeTimer = null;
  let touchRangePointerId = null;
  let touchRangeOrigin = null;
  let suppressedTouchClickKey = null;
  let suppressedTouchClickTimer = null;
  let storedInventoryNeedsRefresh = false;
  let qrCameraStream = null;
  let qrAnimationFrame = null;
  let lastScannedQr = '';
  let lastQrScanAt = 0;
  let qrScanSession = 0;
  let nativeQrDetector = null;
  const qrScanCanvas = document.createElement('canvas');

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved.idFormat === ID_FORMAT) {
      state = { ...state, ...saved.state, inventory: saved.state?.inventory || [], bags: saved.state?.bags || [] };
    } else {
      storedInventoryNeedsRefresh = Boolean(saved.state?.inventory?.length);
    }
    settings = { ...defaultSettings, ...saved.settings };
    const savedZoom = Number(localStorage.getItem(PARTS_ZOOM_STORAGE_KEY));
    if (savedZoom >= MIN_PARTS_ZOOM && savedZoom <= MAX_PARTS_ZOOM) partsZoom = savedZoom;
    const savedSort = JSON.parse(localStorage.getItem(SORT_PREFERENCES_STORAGE_KEY) || 'null');
    if (savedSort && typeof savedSort === 'object') {
      if ([...els.sort.options].some((option) => option.value === savedSort.primary)) els.sort.value = savedSort.primary;
      if ([...els.sortSecondary.options].some((option) => option.value === savedSort.secondary)) els.sortSecondary.value = savedSort.secondary;
      if ([...els.sortTertiary.options].some((option) => option.value === savedSort.tertiary)) els.sortTertiary.value = savedSort.tertiary;
      if (savedSort.direction === 'asc' || savedSort.direction === 'desc') sortDirection = savedSort.direction;
    }
  } catch { /* Start fresh if saved data is invalid. */ }
  state.activeBag = defaultBagForMode();

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ idFormat: ID_FORMAT, state, settings }));
    $('save-status').textContent = 'Saved on this device';
  }
  function setPartsZoom(value, save = false) {
    const numericValue = Number(value);
    const valueFromInput = Number.isFinite(numericValue) ? numericValue : 100;
    partsZoom = Math.max(MIN_PARTS_ZOOM, Math.min(MAX_PARTS_ZOOM,
      Math.round((valueFromInput - MIN_PARTS_ZOOM) / PARTS_ZOOM_STEP) * PARTS_ZOOM_STEP + MIN_PARTS_ZOOM));
    const isMobile = window.innerWidth <= 600;
    const isCompact = window.innerWidth <= 780;
    const scale = partsZoom / 100;
    const baseWidth = isMobile ? 120 : isCompact ? 145 : 180;
    const baseImageHeight = isMobile ? 110 : isCompact ? 115 : 135;
    document.documentElement.style.setProperty('--parts-card-min-width', `${Math.max(isMobile ? 80 : 90, baseWidth * scale)}px`);
    document.documentElement.style.setProperty('--parts-image-height', `${Math.max(66, baseImageHeight * scale)}px`);
    document.documentElement.style.setProperty('--parts-image-max-height', `${Math.max(54, 110 * scale)}px`);
    els.partsZoom.value = String(partsZoom);
    els.partsZoomValue.textContent = `${partsZoom}%`;
    els.partsZoom.setAttribute('aria-valuetext', `${partsZoom}%`);
    els.zoomOut.disabled = partsZoom <= MIN_PARTS_ZOOM;
    els.zoomIn.disabled = partsZoom >= MAX_PARTS_ZOOM;
    if (save) localStorage.setItem(PARTS_ZOOM_STORAGE_KEY, String(partsZoom));
  }
  function persistSortPreferences() {
    localStorage.setItem(SORT_PREFERENCES_STORAGE_KEY, JSON.stringify({
      primary: els.sort.value,
      secondary: els.sortSecondary.value,
      tertiary: els.sortTertiary.value,
      direction: sortDirection,
    }));
  }
  setPartsZoom(partsZoom);
  window.addEventListener('resize', () => setPartsZoom(partsZoom));
  function setConnectionHint(message) {
    els.connectionHint.textContent = message;
    els.connectionHint.hidden = !message;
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
    if (term.length < 2) {
      setSuggestionOpen = false;
      renderSetSuggestions();
      els.suggestionHint.hidden = true;
      return;
    }
    if (settings.provider !== 'rebrickable' || !settings.apiKey.trim()) {
      setSuggestionOpen = false;
      renderSetSuggestions();
      els.suggestionHint.textContent = settings.provider !== 'rebrickable'
        ? 'Set suggestions are available with the Rebrickable provider.'
        : 'Add a Rebrickable API key in Settings to see set suggestions.';
      els.suggestionHint.hidden = false;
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
  function elementIdImageUrl(id) {
    return `https://cdn.rebrickable.com/media/parts/elements/${encodeURIComponent(id)}.jpg`;
  }
  function hasOcrElementPhoto(id) {
    if (ocrElementPhotoChecks.has(id)) return ocrElementPhotoChecks.get(id);
    const check = new Promise((resolve) => {
      const image = new Image();
      let settled = false;
      const timeout = setTimeout(() => finish(false), 5000);
      const finish = (found) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        image.onload = null;
        image.onerror = null;
        resolve(found);
      };
      image.onload = () => finish(true);
      image.onerror = () => finish(false);
      image.src = elementIdImageUrl(id);
    });
    ocrElementPhotoChecks.set(id, check);
    return check;
  }
  function partImageCandidates(item) {
    const candidates = [];
    const add = (value) => {
      const url = safeImage(value);
      if (url && !candidates.includes(url)) candidates.push(url);
    };
    add(item.image);
    for (const id of [String(item.id || ''), ...(item.elementIds || []).map(String)]) {
      if (/^\d+$/.test(id)) add(`https://cdn.rebrickable.com/media/parts/elements/${encodeURIComponent(id)}.jpg`);
    }
    return candidates;
  }
  function partImageUrl(item) { return partImageCandidates(item)[0] || ''; }
  function imageCandidatesAttribute(candidates) {
    return `data-image-candidates="${escapeHtml(JSON.stringify(candidates))}"`;
  }
  function partKey(item) { return `${item.id}::${item.colorId ?? ''}`; }
  function partIdLabel(id) {
    const value = String(id ?? '');
    return value.startsWith('P') ? value : `#${value}`;
  }
  function totalQuantity(items) { return items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0); }
  function isWhiteColor(item) {
    const name = String(item.color || '').trim().toLocaleLowerCase('en');
    if (name) return /\b(?:white|blanc)\b/.test(name);
    return String(item.colorRgb || '').replace(/^#/, '').toLocaleLowerCase('en') === 'ffffff'
      || String(item.colorId || '') === '1';
  }
  function renderFinderColors(inventory) {
    const colors = new Map();
    for (const item of inventory) {
      const key = BrickPartFinder.colorKey(item);
      if (key && !colors.has(key)) colors.set(key, { name: item.color || key, rgb: item.colorRgb });
    }
    const options = [...colors.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, 'en'));
    if (!colors.has(finderColorKey)) finderColorKey = '';
    els.finderColorPalette.innerHTML = `<button class="finder-color-choice finder-color-any ${finderColorKey ? '' : 'active'}" type="button" data-finder-color="" aria-pressed="${!finderColorKey}"><i></i><span>Any color</span><b aria-hidden="true">✓</b></button>${options.map(([key, color]) => {
      const rgb = /^[\da-f]{6}$/i.test(String(color.rgb || '').replace(/^#/, '')) ? `#${String(color.rgb).replace(/^#/, '')}` : '#d0cec8';
      const active = key === finderColorKey;
      return `<button class="finder-color-choice ${active ? 'active' : ''}" type="button" data-finder-color="${escapeHtml(key)}" aria-pressed="${active}"><i style="--finder-swatch:${rgb}"></i><span>${escapeHtml(color.name || key)}</span><b aria-hidden="true">✓</b></button>`;
    }).join('')}`;
    return colors;
  }
  function finderQuery() {
    const dimension = (input) => {
      if (!input.value) return null;
      const value = Number(input.value);
      return Number.isInteger(value) && value >= 1 && value <= 99 ? value : null;
    };
    return {
      width: dimension(els.finderWidth),
      length: dimension(els.finderLength),
      height: dimension(els.finderHeight),
      colorKey: finderColorKey,
      surface: finderSurface,
      geometry: finderGeometry,
      features: [...finderFeatures],
    };
  }
  function brickHeightEquivalent(plates) {
    const wholeBricks = Math.floor(plates / 3), remainder = plates % 3;
    const fraction = remainder === 1 ? '1/3' : remainder === 2 ? '2/3' : '';
    if (wholeBricks && fraction) return `${wholeBricks} ${fraction} bricks`;
    if (wholeBricks) return `${wholeBricks} ${wholeBricks === 1 ? 'brick' : 'bricks'}`;
    return `${fraction || '0'} brick`;
  }
  function renderFinderPreview(query, colors) {
    const color = colors.get(query.colorKey);
    const colorRgb = String(color?.rgb || '').replace(/^#/, '');
    const fill = /^[\da-f]{6}$/i.test(colorRgb) ? `#${colorRgb}` : (query.colorKey ? '#d0cec8' : '#f8d13c');
    const width = query.width || 1, length = query.length || 1, height = query.height || 1;
    const block = BrickPartFinder.fitBlock(width, length, height, 250, 130, 66);
    const frontX = 180 + (block.depthX - block.width) / 2;
    const frontY = 102 + (block.height + block.depthY + block.widthY) / 2;
    const frontTopLeft = { x: frontX, y: frontY - block.height };
    const frontTopRight = { x: frontX + block.width, y: frontY - block.widthY - block.height };
    const frontBottomRight = { x: frontX + block.width, y: frontY - block.widthY };
    const frontBottomLeft = { x: frontX, y: frontY };
    const backTopLeft = { x: frontTopLeft.x - block.depthX, y: frontTopLeft.y - block.depthY };
    const backTopRight = { x: frontTopRight.x - block.depthX, y: frontTopRight.y - block.depthY };
    const backBottomLeft = { x: frontBottomLeft.x - block.depthX, y: frontBottomLeft.y - block.depthY };
    const pointList = (points) => points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
    const unit = block.width / width, studRadius = unit * 0.2, studDepth = unit * 0.16;
    const studCenters = (count) => Array.from({ length: Math.min(count, 12) }, (_, index) =>
      (index + 0.5) * count / Math.min(count, 12),
    );
    const columns = query.surface === 'partial' ? [width / 2] : studCenters(width);
    const rows = query.surface === 'partial' ? [length / 2] : studCenters(length);
    const studs = query.surface === 'smooth' ? '' : columns.flatMap((column) => rows.map((row) => {
      const cx = frontX + column * unit - row * unit * 0.42;
      const cy = frontY - block.height - column * unit * 0.16 - row * unit * 0.28;
      const rx = studRadius, ry = studRadius * 0.58;
      return `<g class="finder-stud">
        <path d="M ${(cx - rx).toFixed(2)} ${(cy - studDepth).toFixed(2)} A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 0 1 ${(cx + rx).toFixed(2)} ${(cy - studDepth).toFixed(2)} L ${(cx + rx).toFixed(2)} ${cy.toFixed(2)} A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 0 1 ${(cx - rx).toFixed(2)} ${cy.toFixed(2)} Z" fill="${fill}" stroke="#00000030" stroke-width="1"/>
        <ellipse cx="${cx.toFixed(2)}" cy="${(cy - studDepth).toFixed(2)}" rx="${rx.toFixed(2)}" ry="${ry.toFixed(2)}" fill="${fill}" stroke="#ffffff85" stroke-width="1.2"/>
        <ellipse cx="${cx.toFixed(2)}" cy="${(cy - studDepth).toFixed(2)}" rx="${(rx * 0.43).toFixed(2)}" ry="${(ry * 0.43).toFixed(2)}" fill="#00000018"/>
      </g>`;
    })).join('');
    const colorLabel = color?.name || 'Any color';
    const heightEquivalent = brickHeightEquivalent(height);
    const focusedView = els.finderPreview.querySelector('.finder-brick-drawing:focus')?.dataset.pieceView;
    const expanded = !els.finderColorSection.hidden;
    const buttonAttrs = `class="finder-brick-drawing" data-piece-view="3d" role="button" tabindex="0" aria-controls="finder-color-section" aria-expanded="${expanded}" aria-label="${escapeHtml(`3D brick, ${width} studs wide, ${length} studs long, ${height} plates high (${heightEquivalent}). Click to choose color. Current color: ${colorLabel}.`)}"`;
    els.finderPreview.innerHTML = `<svg class="finder-preview-svg" viewBox="0 0 360 190" role="group" aria-label="Three-dimensional piece preview">
      <defs>
        <linearGradient id="finder-top-shade" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity=".06"/></linearGradient>
        <linearGradient id="finder-front-shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity=".06"/></linearGradient>
      </defs>
      <g ${buttonAttrs}>
        <polygon points="${pointList([frontTopLeft, frontBottomLeft, backBottomLeft, backTopLeft])}" fill="${fill}" stroke="#00000026" stroke-linejoin="round" stroke-width="1.5"/>
        <polygon points="${pointList([frontTopRight, backTopRight, backTopLeft, frontTopLeft])}" fill="${fill}" stroke="#00000020" stroke-linejoin="round" stroke-width="1.5"/>
        <polygon points="${pointList([frontTopLeft, frontBottomLeft, backBottomLeft, backTopLeft])}" fill="#000" opacity=".13" pointer-events="none"/>
        <polygon points="${pointList([frontTopRight, backTopRight, backTopLeft, frontTopLeft])}" fill="url(#finder-top-shade)" pointer-events="none"/>
        <polygon points="${pointList([frontTopLeft, frontTopRight, frontBottomRight, frontBottomLeft])}" fill="${fill}" stroke="#00000026" stroke-linejoin="round" stroke-width="1.5"/>
        <polygon points="${pointList([frontTopLeft, frontTopRight, frontBottomRight, frontBottomLeft])}" fill="url(#finder-front-shade)" pointer-events="none"/>
        ${studs}
      </g>
    </svg><span class="finder-preview-label"><strong>${width} × ${length} × ${height}</strong><small>studs × studs × ${height} plates (${heightEquivalent}) · ${escapeHtml(colorLabel)}</small></span>`;
    if (focusedView) els.finderPreview.querySelector(`[data-piece-view="${focusedView}"]`)?.focus({ preventScroll: true });
  }
  function isFinderActive(query) {
    return query.width != null || query.length != null || query.height != null || Boolean(query.colorKey)
      || Boolean(query.surface || query.geometry || query.features.length);
  }
  function finderBadge(match) {
    if (!match) return '';
    if (match.kind === 'facet') return '';
    const label = match.kind === 'exact' ? 'Exact match' : 'Similar';
    return `<span class="finder-match-badge ${match.kind}">${label}</span>`;
  }
  function quantityBand(quantity) { return quantity === 1 ? 'one' : quantity <= 5 ? 'few' : 'many'; }
  function resetFacets() {
    selectedFacets = { color: new Set(), size: new Set(), quantity: new Set(), design: new Set() };
    selectedOtherFacets = { color: new Set(), design: new Set() };
    facetOtherValues = { color: new Set(), design: new Set() };
  }
  function facetValue(item, type) {
    if (type === 'color') return item.color || '__missing__';
    if (type === 'size') return BrickPartFinder.sizeBand(item.name) || '__missing__';
    if (type === 'design') return item.designId || item.id;
    return quantityBand(item.quantity);
  }
  function facetLabel(type, value) {
    if (value === '__other__') return 'Other';
    if (value === '__missing__') return type === 'color' ? 'No color data' : 'Not detected';
    if (type === 'quantity') return value === 'one' ? '1 part' : value === 'few' ? '2–5 parts' : '6+ parts';
    if (type === 'size') return value[0].toLocaleUpperCase('en') + value.slice(1);
    return value;
  }
  function displaySet() { return state.setId ? `${state.setId}${state.setName ? ` · ${state.setName}` : ''}` : 'No set loaded'; }
  function legoInstructionsUrl(setId) {
    const legoSetNumber = String(setId).trim().replace(/-\d+$/, '');
    return `https://www.lego.com/en-us/service/buildinginstructions/${encodeURIComponent(legoSetNumber)}`;
  }
  function isFallbackPartName(item) { return item.name === `Part ${item.id}`; }
  function getCountedQuantity(item) { return BrickReading.getCountedQuantity(item); }
  function getProgressInventory() {
    return mode === 'edit' && state.activeBag === SPARES_FILTER_ID
      ? state.inventory.filter((item) => item.isSpare === true)
      : state.inventory.filter((item) => !item.isSpare);
  }
  function getMissingParts() {
    return BrickReading.getMissingParts(getProgressInventory());
  }
  function updateMissingSummary() {
    const inventory = getProgressInventory();
    const missing = BrickReading.getMissingParts(inventory);
    const missingPieces = totalQuantity(missing.map((item) => ({ quantity: item.missingQuantity })));
    const remainingPieces = BrickReading.getRemainingQuantity(inventory);
    const complete = BrickReading.isInventoryComplete(inventory);
    els.missingSummary.classList.toggle('complete', complete);
    els.missingSummary.classList.toggle('missing', missingPieces > 0);
    els.missingSummary.textContent = remainingPieces > 0
      ? `${remainingPieces} piece${remainingPieces === 1 ? '' : 's'} left to count${missingPieces > 0 ? ` · ${missingPieces} piece${missingPieces === 1 ? '' : 's'} missing` : ''}.`
      : missingPieces > 0
        ? `${missingPieces} piece${missingPieces === 1 ? '' : 's'} missing.`
        : complete
          ? `All ${totalQuantity(inventory)} pieces counted · none missing.`
          : 'No pieces to count.';
    const inventoryDone = BrickReading.isInventoryChecked(inventory);
    els.shareMissing.disabled = inventory.length === 0;
    $('share-missing-label').textContent = missing.length > 0 ? 'Share missing list' : inventoryDone ? 'Share inventory done' : 'Share inventory status';
  }
  function inventoryForBag(bagId) {
    const regularInventory = state.inventory.filter((item) => !item.isSpare);
    if (bagId === 'all') return regularInventory;
    if (bagId === 'unassigned') return regularInventory.filter((item) => !item.bagId);
    return regularInventory.filter((item) => item.bagId === bagId);
  }
  function renderBagNavigation(animateCompletion = false) {
    const readMode = mode === 'read';
    const regularInventory = state.inventory.filter((item) => !item.isSpare);
    const spareItems = state.inventory.filter((item) => item.isSpare === true);
    const bagSymbols = ['▱', '◇', '△', '○', '☆', '⬡', '◈', '▤', '▣', '⬟'];
    const navItems = [
      { id: 'unassigned', name: 'Unsorted', symbol: '○', items: regularInventory.filter((item) => !item.bagId) },
      ...state.bags.map((bag, index) => ({
        ...bag,
        symbol: bagSymbols[index % bagSymbols.length],
        items: regularInventory.filter((item) => item.bagId === bag.id),
      })),
      { id: 'all', name: 'All parts', symbol: '▦', items: regularInventory },
      ...(!readMode && spareItems.length ? [{ id: SPARES_FILTER_ID, name: 'Spare parts', symbol: '✦', items: spareItems }] : []),
    ].map((bag) => {
      const complete = readMode && BrickReading.isInventoryComplete(bag.items);
      return {
        ...bag,
        count: totalQuantity(bag.items),
        complete,
        checkedMissing: readMode && !complete && BrickReading.isInventoryChecked(bag.items),
      };
    });
    const nextCompletedBagIds = new Set(navItems.filter((bag) => bag.complete).map((bag) => bag.id));
    const justCompleted = animateCompletion && bagCompletionInitialized
      ? new Set([...nextCompletedBagIds].filter((id) => !completedBagIds.has(id)))
      : new Set();
    completedBagIds = nextCompletedBagIds;
    bagCompletionInitialized = true;
    els.bagList.innerHTML = navItems.map((bag) => {
      const status = bag.complete ? 'complete' : bag.checkedMissing ? 'checked with missing parts' : '';
      return `<div class="bag-row ${bag.id === SPARES_FILTER_ID ? 'spare-filter-row' : ''}"><button class="bag-item ${state.activeBag === bag.id ? 'active' : ''}${bag.complete ? ' complete' : ''}${bag.checkedMissing ? ' checked-missing' : ''}${justCompleted.has(bag.id) ? ' just-completed' : ''}" data-bag="${escapeHtml(bag.id)}" type="button" aria-label="${escapeHtml(`${bag.name}, ${bag.count} parts${status ? `, ${status}` : ''}`)}"><span class="bag-symbol">${bag.symbol}</span><span class="bag-name" ${!readMode && state.bags.some((item) => item.id === bag.id) ? `contenteditable="plaintext-only" data-edit-bag="${escapeHtml(bag.id)}" aria-label="Rename bag" title="Click to rename"` : ''}>${escapeHtml(bag.name)}</span><span class="bag-count">${bag.count}</span></button>${!readMode && state.bags.some((item) => item.id === bag.id) ? `<button class="delete-bag" data-delete-bag="${escapeHtml(bag.id)}" title="Delete ${escapeHtml(bag.name)}" aria-label="Delete ${escapeHtml(bag.name)}">×</button>` : ''}</div>`;
    }).join('');
    const options = [`<option value="">Move to…</option>`, `<option value="__create_bag__">Create a new bag…</option>`, `<option value="__unassigned__">Unsorted</option>`, ...state.bags.map((bag) => `<option value="${escapeHtml(bag.id)}">${escapeHtml(bag.name)}</option>`)].join('');
    els.assignBag.innerHTML = options;
  }
  function clearFinderCriteria() {
    els.finderWidth.value = '';
    els.finderLength.value = '';
    els.finderHeight.value = '';
    finderColorKey = '';
    els.finderColorSection.hidden = true;
    finderSurface = '';
    finderGeometry = '';
    finderFeatures.clear();
    finderDimensions.forEach((dimension) => {
      dimension.input.value = '';
      syncFinderDimension(dimension);
    });
  }
  function scrollToNextBagPart() {
    requestAnimationFrame(() => {
      const card = [...els.grid.querySelectorAll('.reading-card')].find((candidate) =>
        !candidate.classList.contains('count-complete'),
      );
      if (!card) return;
      card.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
      });
      card.classList.remove('reading-card-next');
      void card.offsetWidth;
      card.classList.add('reading-card-next');
      setTimeout(() => card.classList.remove('reading-card-next'), 1100);
    });
  }
  function scrollToTop() {
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }
  function addConfettiPieces(layer, count) {
    const colors = ['#ffd43b', '#c7352b', '#4d8c5a', '#56a5d8', '#f08c46', '#a76bdd'];
    const pieces = document.createDocumentFragment();
    for (let index = 0; index < count; index++) {
      const piece = document.createElement('i');
      piece.className = 'celebration-confetti-piece';
      piece.style.setProperty('--confetti-x', `${Math.random() * 100}%`);
      piece.style.setProperty('--confetti-delay', `${Math.random() * 0.45}s`);
      piece.style.setProperty('--confetti-duration', `${1.3 + Math.random() * 1.25}s`);
      piece.style.setProperty('--confetti-drift', `${Math.random() * 220 - 110}px`);
      piece.style.setProperty('--confetti-rotation', `${Math.round(Math.random() * 900 - 450)}deg`);
      piece.style.setProperty('--confetti-color', colors[index % colors.length]);
      pieces.append(piece);
    }
    layer.replaceChildren(pieces);
  }
  function celebrateBagCompletion(bagName) {
    scrollToTop();
    const overlay = document.createElement('div');
    overlay.className = 'bag-celebration-overlay';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');
    const message = document.createElement('strong');
    message.className = 'bag-celebration-message';
    message.textContent = `${bagName} complete!`;
    overlay.append(message);
    addConfettiPieces(overlay, 48);
    document.body.append(overlay);
    setTimeout(() => overlay.remove(), 2700);
  }
  function celebrateSetCompletion() {
    scrollToTop();
    const inventory = state.inventory.filter((item) => !item.isSpare);
    const setLabel = state.setId ? `Set ${state.setId}${state.setName ? ` · ${state.setName}` : ''}` : 'Your set';
    $('set-celebration-message').textContent = `${setLabel} · all ${totalQuantity(inventory)} pieces counted, none missing.`;
    addConfettiPieces($('set-celebration-confetti'), 130);
    els.setCelebrationDialog.showModal();
  }
  function renderReadingCard(item, match) {
    const imageCandidates = partImageCandidates(item);
    const image = imageCandidates[0] || '';
    const counted = getCountedQuantity(item) ?? 0;
    const missing = item.quantity - counted;
    const checked = item.countChecked === true;
    const confirmCount = `<button class="count-validate${checked ? ' validated' : ''}" type="button" data-count-action="validate" data-count-key="${escapeHtml(item.key)}" aria-label="${checked ? 'Count validated' : 'Validate count'} for ${escapeHtml(item.name)}: ${missing} missing" title="${checked ? 'Count validated' : 'Validate counted quantity'}" ${checked ? 'disabled' : ''}><span aria-hidden="true">✓</span></button>`;
    const countStatus = checked ? (missing ? ' count-validated count-missing' : ' count-validated count-complete') : '';
    return `<article class="part-card reading-card${countStatus}" data-part-key="${escapeHtml(item.key)}">
      <div class="part-image">${image ? `<img src="${escapeHtml(image)}" ${imageCandidatesAttribute(imageCandidates)} alt="${escapeHtml(item.name)}" loading="lazy"><span class="image-fallback" hidden>▱</span>` : '<span class="image-fallback">▱</span>'}</div>
      <div class="part-details">${isFallbackPartName(item) ? '' : `<p class="part-name">${finderBadge(match)}${escapeHtml(item.name)}</p>`}<div class="part-meta"><span class="part-id">${escapeHtml(partIdLabel(item.id))}</span><span class="part-qty">× ${item.quantity}</span></div>${item.color ? `<div class="part-color">${escapeHtml(item.color)}</div>` : ''}${renderPartLinks(item)}</div>
      <div class="read-counter"><div class="count-stepper">
        <button type="button" data-count-action="decrement" data-count-key="${escapeHtml(item.key)}" aria-label="Count one fewer ${escapeHtml(item.name)}" ${counted === 0 ? 'disabled' : ''}>−</button>
        <span class="count-progress ${missing ? 'missing' : 'complete'}">${counted}<small>/${item.quantity}</small></span>
        <button type="button" data-count-action="increment" data-count-key="${escapeHtml(item.key)}" aria-label="Count one more ${escapeHtml(item.name)}" ${counted >= item.quantity ? 'disabled' : ''}>+</button>
        ${confirmCount}
      </div></div>
    </article>`;
  }
  function partIdentifiers(item) {
    const identifiers = new Map();
    const add = (value, label) => {
      const id = String(value || '').trim();
      if (id && !identifiers.has(id)) identifiers.set(id, label);
    };
    const id = String(item.id || '').trim();
    if (id.startsWith('P')) add(id.slice(1), id);
    else add(id, `#${id}`);
    for (const elementId of item.elementIds || []) add(elementId, `#${elementId}`);
    if (item.designId) add(item.designId, `P${item.designId}`);
    return [...identifiers].map(([value, label]) => ({ value, label }));
  }
  function partSearchText(item) {
    return [item.id, ...(item.elementIds || []), item.designId, item.name, item.color]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('en');
  }
  function renderPartLinks(item) {
    const identifiers = partIdentifiers(item);
    if (!identifiers.length) return '';
    const sites = [
      ['LEGO', 'https://www.lego.com/en-us/pick-and-build/pick-a-brick?query='],
      ['Brickset', 'https://brickset.com/parts?query='],
      ['BrickOwl', 'https://www.brickowl.com/search/catalog?query='],
      ['BrickLink', 'https://www.bricklink.com/v2/search.page?q='],
    ];
    return `<details class="part-link-details"><summary>Where to buy</summary><div class="part-links">${sites.flatMap(([name, base]) => identifiers.map((id) =>
      `<a href="${base}${encodeURIComponent(id.value)}" target="_blank" rel="noopener noreferrer" title="Search ${name} for ${escapeHtml(id.value)}">${name} ${escapeHtml(id.label)}</a>`,
    )).join('')}</div></details>`;
  }
  function render() {
    const readMode = mode === 'read';
    const spareItems = state.inventory.filter((item) => item.isSpare === true);
    if (readMode && state.activeBag === SPARES_FILTER_ID) state.activeBag = defaultBagForMode();
    const regularInventory = state.inventory.filter((item) => !item.isSpare);
    if (state.activeBag === SPARES_FILTER_ID && !spareItems.length) state.activeBag = defaultBagForMode();
    const visibleInventory = !readMode && state.activeBag === SPARES_FILTER_ID ? spareItems : regularInventory;
    const onlyHiddenSpares = !regularInventory.length && spareItems.length > 0 && readMode;
    els.emptyTitle.textContent = onlyHiddenSpares ? 'Only spare parts' : 'Ready to sort?';
    els.emptyText.textContent = onlyHiddenSpares
      ? 'Switch to Edit inventory and choose Spare parts under the bags to view them.'
      : 'Choose Edit inventory to load a set or import a Markdown file.';
    els.apiKeyBanner.hidden = !visibleInventory.some(isFallbackPartName) || settings.provider !== 'rebrickable' || Boolean(settings.apiKey.trim());
    document.body.classList.toggle('read-mode', readMode);
    if (!readMode) statusFilter = 'all';
    els.modeToggle.checked = !readMode;
    els.setNumber.readOnly = readMode;
    els.setNumber.setAttribute('aria-readonly', String(readMode));
    els.modeSwitch.classList.toggle('editing', !readMode);
    els.bagSetLabel.textContent = displaySet();
    els.setDetails.hidden = !state.setId;
    els.setName.textContent = state.setName || `Set ${state.setId}`;
    els.setInstructions.href = legoInstructionsUrl(state.setId);
    els.partsHeading.textContent = state.setId
      ? state.setName
        ? `${state.setName} #${state.setId}`
        : `Set #${state.setId}`
      : 'Parts';
    renderBagNavigation();
    const search = els.filter.value.trim().toLocaleLowerCase('en');
    const colorOptions = renderFinderColors(visibleInventory);
    const dimensionLimits = BrickPartFinder.dimensionLimits(visibleInventory);
    finderDimensions.forEach((dimension) => {
      dimension.max = dimensionLimits[dimension.key];
      syncFinderDimension(dimension);
    });
    els.finderFilterControls.querySelectorAll('[data-finder-surface]').forEach((button) => {
      const active = button.dataset.finderSurface === finderSurface;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    els.finderFilterControls.querySelectorAll('[data-finder-geometry]').forEach((button) => {
      const active = button.dataset.finderGeometry === finderGeometry;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    els.finderFilterControls.querySelectorAll('[data-finder-feature]').forEach((checkbox) => {
      checkbox.checked = finderFeatures.has(checkbox.dataset.finderFeature);
    });
    const query = finderQuery();
    const finderActive = isFinderActive(query);
    const finderMatches = new Map(BrickPartFinder.findMatches(visibleInventory, query, colorOptions).map((match) => [match.item, match]));
    els.clearFinder.hidden = !finderActive;
    const hasFinderDimensions = query.width != null || query.length != null || query.height != null;
    els.finderPreview.hidden = !hasFinderDimensions && !query.colorKey;
    if (!finderActive) els.finderColorSection.hidden = true;
    if (!els.finderPreview.hidden) renderFinderPreview(query, colorOptions);
    const inActiveBag = (item) => state.activeBag === SPARES_FILTER_ID
      ? item.isSpare === true
      : state.activeBag === 'all' || (state.activeBag === 'unassigned' ? !item.bagId : item.bagId === state.activeBag);
    const bagItems = visibleInventory.filter(inActiveBag);
    const facetHtml = (type) => {
      const facetItems = bagItems.filter((item) => {
        return partSearchText(item).includes(search) && (!finderActive || finderMatches.has(item)) && Object.entries(selectedFacets).every(([selectedType, values]) =>
          selectedType === type || !values.size || values.has(facetValue(item, selectedType)),
        );
      });
      const counts = new Map();
      for (const item of facetItems) {
        const value = facetValue(item, type);
        counts.set(value, (counts.get(value) || 0) + (Number(item.quantity) || 0));
      }
      const visibleValues = new Set([...counts.keys(), ...selectedFacets[type]]);
      let values = [...visibleValues].map((value) => [value, counts.get(value) || 0])
        .filter(([value, count]) => (count > 10 || selectedFacets[type].has(value)) && !selectedOtherFacets[type]?.has(value));
      const compareNames = (a, b) => a[0] === '__missing__' ? 1 : b[0] === '__missing__' ? -1 : facetLabel(type, a[0]).localeCompare(facetLabel(type, b[0]), 'en', { numeric: type === 'size' });
      const sizeOrder = ['micro', 'tiny', 'small', 'medium', 'large', 'big', 'huge', '__missing__'];
      values.sort((a, b) => type === 'size'
        ? sizeOrder.indexOf(a[0]) - sizeOrder.indexOf(b[0])
        : b[1] - a[1] || compareNames(a, b));
      if (type === 'design' && values.length > 20) {
        const displayedValues = new Set(values.filter(([value]) => selectedFacets.design.has(value)).slice(0, 20).map(([value]) => value));
        for (const [value] of values) {
          if (displayedValues.size >= 20) break;
          displayedValues.add(value);
        }
        values = values.filter(([value]) => displayedValues.has(value));
      }
      if (type === 'color' || type === 'design') {
        const individualValues = new Set(values.map(([value]) => value));
        const otherValues = new Set([...counts.keys()].filter((value) => !individualValues.has(value)));
        for (const value of selectedOtherFacets[type]) otherValues.add(value);
        facetOtherValues[type] = otherValues;
        if (otherValues.size) {
          const otherCount = [...otherValues].reduce((sum, value) => sum + (counts.get(value) || 0), 0);
          values.push(['__other__', otherCount]);
        }
      }
      if (type === 'color') {
        const colors = values
          .filter(([value]) => value !== '__other__' && value !== '__missing__')
          .map(([value, count]) => {
            const representative = facetItems.find((item) => facetValue(item, type) === value)
              || bagItems.find((item) => facetValue(item, type) === value);
            return { value, count, name: facetLabel(type, value), rgb: representative?.colorRgb || '' };
          });
        const orderedColors = BrickPartFinder.colorSpectrumOrder(colors);
        const selectedIndexes = orderedColors
          .map((color, index) => selectedFacets.color.has(color.value) ? index : -1)
          .filter((index) => index >= 0);
        const start = selectedIndexes.length ? selectedIndexes[0] : 0;
        const end = selectedIndexes.length ? selectedIndexes.at(-1) : Math.max(0, orderedColors.length - 1);
        const rangeLabel = !orderedColors.length
          ? 'No color data'
          : !selectedFacets.color.size
            ? 'All colors'
          : selectedOtherFacets.color.size && !selectedIndexes.length
            ? 'Other colors'
            : selectedIndexes.length && end - start + 1 === selectedIndexes.length
              ? `${orderedColors[start].name} – ${orderedColors[end].name}`
              : selectedFacets.color.has('__missing__')
                ? 'No color data'
                : `${selectedIndexes.length} colors selected`;
        const palette = orderedColors.map((color) => {
          const rgb = /^[\da-f]{6}$/i.test(String(color.rgb).replace(/^#/, '')) ? `#${String(color.rgb).replace(/^#/, '')}` : '#d0cec8';
          const active = selectedFacets.color.has(color.value);
          return `<button class="color-palette-item ${active ? 'active' : ''}" type="button" data-facet-type="color" data-facet-value="${escapeHtml(color.value)}" aria-pressed="${active}" title="${escapeHtml(`${color.name}: ${color.count}`)}" aria-label="${escapeHtml(`${color.name}: ${color.count} pieces`)}"><i style="--swatch:${rgb}" aria-hidden="true"></i><b>${color.count}</b></button>`;
        }).join('');
        const spectrum = orderedColors.length
          ? `linear-gradient(90deg,${orderedColors.map((color, index) => {
            const rgb = /^[\da-f]{6}$/i.test(String(color.rgb).replace(/^#/, '')) ? `#${String(color.rgb).replace(/^#/, '')}` : '#d0cec8';
            const stop = orderedColors.length > 1 ? `${index / (orderedColors.length - 1) * 100}%` : '';
            return `${rgb} ${stop}`;
          }).join(',')})`
          : 'linear-gradient(90deg,#d0cec8,#d0cec8)';
        const other = values.find(([value]) => value === '__other__');
        const missing = values.find(([value]) => value === '__missing__');
        const otherHtml = other
          ? `<button class="facet-chip ${selectedOtherFacets.color.size ? 'active' : ''}" type="button" data-facet-type="color" data-facet-value="__other__" aria-pressed="${Boolean(selectedOtherFacets.color.size)}"><span class="facet-chip-top"><span class="facet-label">Other colors</span><span class="facet-count">${other[1]}</span></span><span class="facet-meter"><i style="width:${Math.round(other[1] / Math.max(1, ...values.map(([, count]) => count)) * 100)}%"></i></span></button>`
          : '';
        const missingHtml = missing
          ? `<button class="facet-chip" type="button" data-facet-type="color" data-facet-value="__missing__" aria-pressed="${selectedFacets.color.has('__missing__')}"><span class="facet-chip-top"><span class="facet-label">No color data</span><span class="facet-count">${missing[1]}</span></span></button>`
          : '';
        const sliderDisabled = orderedColors.length < 2;
        return `<div class="color-facet-visual"><div class="color-range-label"><span>Color range</span><strong>${escapeHtml(rangeLabel)}</strong></div><div class="color-range-control" style="--color-spectrum:${spectrum}"><input type="range" data-color-range="start" min="0" max="${Math.max(0, orderedColors.length - 1)}" value="${start}" aria-label="Start color" ${sliderDisabled ? 'disabled' : ''}><input type="range" data-color-range="end" min="0" max="${Math.max(0, orderedColors.length - 1)}" value="${end}" aria-label="End color" ${sliderDisabled ? 'disabled' : ''}></div><div class="color-palette" aria-label="Dominant colors">${palette}</div>${otherHtml}${missingHtml}</div>`;
      }
      if (type === 'design') {
        const designs = values.filter(([value]) => value !== '__other__' && value !== '__missing__');
        const palette = designs.map(([value, count]) => {
          const representative = facetItems.find((item) => facetValue(item, type) === value)
            || bagItems.find((item) => facetValue(item, type) === value);
          const image = representative ? safeImage(partImageUrl(representative)) : '';
          const active = selectedFacets.design.has(value);
          return `<button class="design-palette-item ${active ? 'active' : ''}" type="button" data-facet-type="design" data-facet-value="${escapeHtml(value)}" aria-pressed="${active}" aria-label="${escapeHtml(`Design ${facetLabel(type, value)}: ${count} pieces`)}" title="${count} pieces">${image ? `<img class="design-palette-image" src="${escapeHtml(image)}" ${imageCandidatesAttribute(partImageCandidates(representative))} alt="" loading="lazy">` : '<span class="design-palette-placeholder" aria-hidden="true">▱</span>'}<b>${count}</b></button>`;
        }).join('');
        const other = values.find(([value]) => value === '__other__');
        const otherHtml = other
          ? `<button class="design-palette-item design-palette-other ${selectedOtherFacets.design.size ? 'active' : ''}" type="button" data-facet-type="design" data-facet-value="__other__" aria-pressed="${Boolean(selectedOtherFacets.design.size)}" aria-label="Other designs: ${other[1]} pieces" title="${other[1]} pieces"><span class="design-palette-placeholder">Other</span><b>${other[1]}</b></button>`
          : '';
        return `<div class="design-facet-visual"><div class="design-facet-palette">${palette}${otherHtml}</div></div>`;
      }
      const maxCount = Math.max(1, ...values.map(([, count]) => count));
      return values.map(([value, count]) => {
        const active = value === '__other__'
          ? selectedOtherFacets[type].size > 0
          : selectedFacets[type].has(value);
        const width = Math.round(count / maxCount * 100);
        const representative = facetItems.find((item) => facetValue(item, type) === value)
          || bagItems.find((item) => facetValue(item, type) === value);
        const rgb = type === 'color' ? representative?.colorRgb : '';
        const swatch = rgb && /^[0-9a-f]{6}$/i.test(rgb) ? `<i class="facet-swatch" style="--swatch:#${rgb}" aria-hidden="true"></i>` : '';
        const representativeImage = representative ? safeImage(partImageUrl(representative)) : '';
        const image = type === 'design' && representativeImage
          ? `<img class="design-facet-image" src="${escapeHtml(representativeImage)}" ${imageCandidatesAttribute(partImageCandidates(representative))} alt="" loading="lazy">`
          : '';
        return `<button class="facet-chip ${active ? 'active' : ''}" type="button" data-facet-type="${type}" data-facet-value="${escapeHtml(value)}" aria-pressed="${active}">${image}<span class="facet-chip-top">${swatch}<span class="facet-label">${escapeHtml(facetLabel(type, value))}</span><span class="facet-count">${count}</span></span><span class="facet-meter"><i style="width:${width}%"></i></span></button>`;
      }).join('');
    }; 
    const facetGroups = [
      [els.colorFacets, $('color-facet-group'), 'color'],
      [els.sizeFacets, $('size-facet-group'), 'size'],
      [els.quantityFacets, $('quantity-facet-group'), 'quantity'],
      [els.designFacets, $('design-facet-group'), 'design'],
    ];
    for (const [container, group, type] of facetGroups) {
      container.innerHTML = facetHtml(type);
      group.hidden = !container.childElementCount;
    }
    els.facetPanel.hidden = facetGroups.every(([, group]) => group.hidden);
    els.clearFacets.hidden = !Object.values(selectedFacets).some((values) => values.size);
    els.facetsContent.hidden = facetsCollapsed;
    document.querySelectorAll('#status-filter [data-status]').forEach((button) => {
      const active = button.dataset.status === statusFilter;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    els.facetToggle.setAttribute('aria-expanded', String(!facetsCollapsed));
    els.facetToggle.setAttribute('aria-label', facetsCollapsed ? 'Expand facets' : 'Collapse facets');
    let items = bagItems.filter((item) => {
      const matchesSearch = partSearchText(item).includes(search);
      const matchesFacets = Object.entries(selectedFacets).every(([type, values]) => !values.size || values.has(facetValue(item, type)));
      return matchesSearch && matchesFacets && statusMatchers[statusFilter](item) && (!finderActive || finderMatches.has(item));
    });
    const exactCount = items.filter((item) => finderMatches.get(item)?.kind === 'exact').length;
    const similarCount = items.filter((item) => finderMatches.get(item)?.kind === 'similar').length;
    els.finderSummary.hidden = !finderActive;
    const hasDimensionOrColorFilter = query.width != null || query.length != null || query.height != null || Boolean(query.colorKey);
    els.finderSummary.textContent = !finderActive
      ? ''
      : !hasDimensionOrColorFilter
        ? items.length
          ? `${items.length} piece${items.length === 1 ? '' : 's'} match the selected shape filters.`
          : 'No pieces match the selected shape filters.'
      : items.length
        ? `${exactCount} exact match${exactCount === 1 ? '' : 'es'} · ${similarCount} similar piece${similarCount === 1 ? '' : 's'}`
        : 'No exact or similar pieces match. Try changing the dimensions or color.';
    const direction = sortDirection === 'asc' ? 1 : -1;
    const partSizeOrder = ['micro', 'tiny', 'small', 'medium', 'large', 'big', 'huge'];
    const sortControls = [els.sort, els.sortSecondary, els.sortTertiary];
    for (const [index, control] of sortControls.entries()) {
      const previousValues = sortControls.slice(0, index).map((previous) => previous.value).filter(Boolean);
      for (const option of control.options) option.disabled = Boolean(option.value && previousValues.includes(option.value));
      if (previousValues.includes(control.value)) control.value = '';
    }
    const criteria = sortControls.map((control) => control.value).filter(Boolean);
    items.sort((a, b) => {
      if (finderActive) {
        const matchA = finderMatches.get(a), matchB = finderMatches.get(b);
        const matchOrder = (matchA.kind === matchB.kind ? 0 : matchA.kind === 'exact' ? -1 : 1);
        if (matchOrder) return matchOrder;
        if (matchA.score !== matchB.score) return matchA.score - matchB.score;
      }
      for (const criterion of criteria) {
        let comparison = 0;
        if (criterion === 'size') {
          const sizeA = BrickPartFinder.sizeBand(a.name), sizeB = BrickPartFinder.sizeBand(b.name);
          if (!sizeA && sizeB) return 1;
          if (sizeA && !sizeB) return -1;
          if (!sizeA && !sizeB) continue;
          comparison = partSizeOrder.indexOf(sizeA) - partSizeOrder.indexOf(sizeB);
        } else if (criterion === 'quantity') comparison = a.quantity - b.quantity;
        else if (criterion === 'design') comparison = String(a.designId || a.id).localeCompare(String(b.designId || b.id), 'en', { numeric: true });
        else if (criterion === 'id') comparison = a.id.localeCompare(b.id, 'en', { numeric: true });
        else if (criterion === 'color') {
          const whiteA = isWhiteColor(a), whiteB = isWhiteColor(b);
          if (whiteA !== whiteB) return whiteA ? -1 : 1;
          comparison = a.color.localeCompare(b.color, 'en');
        } else comparison = a.name.localeCompare(b.name, 'en');
        if (comparison) {
          return comparison * direction;
        }
      }
      return a.name.localeCompare(b.name, 'en');
    });
    const ascending = sortDirection === 'asc';
    els.sortDirection.textContent = ascending ? '↑' : '↓';
    els.sortDirection.title = `${ascending ? 'Ascending' : 'Descending'} order`;
    els.sortDirection.setAttribute('aria-label', `Reverse sort order (currently ${ascending ? 'ascending' : 'descending'})`);
    const total = totalQuantity(items);
    els.partsCount.textContent = `${total} part${total === 1 ? '' : 's'}`;
    const renderCard = (item) => {
      if (readMode) return renderReadingCard(item, finderMatches.get(item));
      const imageCandidates = partImageCandidates(item);
      const image = imageCandidates[0] || '';
      const checked = selected.has(item.key);
      return `<article class="part-card ${checked ? 'selected' : ''}" draggable="true" title="Drag to move · Shift-click to select a range">
        <input class="card-select" type="checkbox" data-select="${escapeHtml(item.key)}" aria-label="Select ${escapeHtml(item.name)}" ${checked ? 'checked' : ''}>
        <div class="part-image">${image ? `<img src="${escapeHtml(image)}" ${imageCandidatesAttribute(imageCandidates)} alt="${escapeHtml(item.name)}" loading="lazy"><span class="image-fallback" hidden>▱</span>` : '<span class="image-fallback">▱</span>'}</div>
        <div class="part-details">${isFallbackPartName(item) ? '' : `<p class="part-name">${finderBadge(finderMatches.get(item))}${escapeHtml(item.name)}</p>`}<div class="part-meta"><span class="part-id">${escapeHtml(partIdLabel(item.id))}</span><span class="part-qty">× ${item.quantity}</span></div>${item.color ? `<div class="part-color">${escapeHtml(item.color)}</div>` : ''}${renderPartLinks(item)}</div>
      </article>`;
    };
    els.grid.innerHTML = items.map(renderCard).join('');
    const hasInventory = visibleInventory.length > 0;
    const noFilterResults = bagItems.length > 0 && items.length === 0;
    const emptyBag = hasInventory && bagItems.length === 0;
    if (noFilterResults) {
      els.emptyTitle.textContent = 'No parts match these filters';
      els.emptyText.textContent = 'Your inventory is still here. Clear the search and filters to show these parts.';
    } else if (emptyBag) {
      els.emptyTitle.textContent = 'This bag is empty';
      els.emptyText.textContent = 'Choose another bag to view its parts.';
    } else {
      els.emptyTitle.textContent = onlyHiddenSpares ? 'Only spare parts' : 'Ready to sort?';
      els.emptyText.textContent = onlyHiddenSpares
        ? 'Switch to Edit inventory and choose Spare parts under the bags to view them.'
        : 'Choose Edit inventory to load a set or import a Markdown file.';
    }
    els.emptyClearFilters.hidden = !noFilterResults;
    els.empty.hidden = items.length > 0 || els.loading.hidden === false;
    els.grid.hidden = !hasInventory;
    updateMissingSummary();
    els.selectionBar.hidden = readMode;
    updateSelectionControls();
  }
  async function fetchInventory(setId) {
    let url, headers = {};
    if (settings.provider === 'rebrickable') {
      if (!settings.apiKey.trim()) throw new Error('Add your Rebrickable API key in Settings.');
      url = `https://rebrickable.com/api/v3/lego/sets/${encodeURIComponent(setId)}/parts/?page_size=1000&inc_minifig_parts=1`;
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
      const item = BrickPartNormalization.normalize(row);
      if (merged.has(item.key)) {
        const existing = merged.get(item.key);
        existing.quantity += item.quantity;
        existing.elementIds = [...new Set([...(existing.elementIds || []), ...item.elementIds])];
        if (!existing.designId) existing.designId = item.designId;
        if (!existing.image && item.image) existing.image = item.image;
      }
      else merged.set(item.key, item);
    }
    return [...merged.values()];
  }
  async function fetchSetName(setId) {
    const apiKey = settings.apiKey.trim();
    if (settings.provider !== 'rebrickable' || !apiKey) return '';
    const response = await fetch(`https://rebrickable.com/api/v3/lego/sets/${encodeURIComponent(setId)}/`, {
      headers: { Authorization: `key ${apiKey}` },
    });
    if (!response.ok) throw new Error(`Set details API error (${response.status}).`);
    const details = await response.json();
    if (typeof details.name !== 'string') throw new Error('Set details response did not include a name.');
    return details.name;
  }
  function confirmSetReset(setId) {
    $('set-reset-warning').textContent = `Loading set ${setId} will replace the current inventory, local quantity changes, added or removed parts, and bags.`;
    return new Promise((resolve) => {
      const cancel = $('cancel-set-reset');
      const confirm = $('confirm-set-reset');
      let accepted = false;
      const close = (value) => {
        accepted = value;
        els.setResetDialog.close();
      };
      const onCancel = (event) => {
        event.preventDefault();
        close(false);
      };
      const onClose = () => {
        cancel.removeEventListener('click', cancelClick);
        confirm.removeEventListener('click', confirmClick);
        els.setResetDialog.removeEventListener('cancel', onCancel);
        resolve(accepted);
      };
      const cancelClick = () => close(false);
      const confirmClick = () => close(true);
      cancel.addEventListener('click', cancelClick);
      confirm.addEventListener('click', confirmClick);
      els.setResetDialog.addEventListener('cancel', onCancel);
      els.setResetDialog.addEventListener('close', onClose, { once: true });
      els.setResetDialog.showModal();
    });
  }
  function openInventoryReconciliation(setId, differences) {
    const dialog = els.inventoryReconcileDialog;
    const list = $('inventory-reconcile-list');
    const applyButton = $('apply-inventory-reconcile');
    $('inventory-reconcile-intro').textContent = `${differences.length} part entries differ between your local inventory and the official inventory for set ${setId}.`;
    list.innerHTML = differences.map(({ key, item, localQuantity, officialQuantity, difference }) => {
      const image = partImageUrl(item);
      const change = difference > 0 ? `+${difference}` : `−${Math.abs(difference)}`;
      const deltaClass = difference > 0 ? 'positive' : 'negative';
      const details = [partIdLabel(item.id), item.color].filter(Boolean).join(' · ');
      return `<label class="inventory-reconcile-row">
        <input type="checkbox" data-reconcile-key="${escapeHtml(key)}" aria-label="Use official inventory for ${escapeHtml(item.name)}">
        <span class="inventory-reconcile-image">${image ? `<img src="${escapeHtml(image)}" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false">` : ''}<span ${image ? 'hidden' : ''} aria-hidden="true">▱</span></span>
        <span class="inventory-reconcile-part"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(details)}</small></span>
        <span class="inventory-reconcile-quantities"><span>Local<strong>× ${localQuantity}</strong></span><span aria-hidden="true">→</span><span>Official<strong>× ${officialQuantity}</strong></span></span>
        <span class="inventory-reconcile-delta ${deltaClass}">${change}</span>
      </label>`;
    }).join('');
    applyButton.disabled = true;
    return new Promise((resolve) => {
      let result = { action: 'keep' };
      const keepButton = $('keep-local-inventory');
      const closeButton = $('close-inventory-reconcile');
      const resetButton = $('reset-to-official-inventory');
      const selectionToggle = $('toggle-inventory-reconcile-selection');
      const updateSelectionControls = () => {
        const inputs = [...list.querySelectorAll('input[type="checkbox"]')];
        const checkedCount = inputs.filter((input) => input.checked).length;
        applyButton.disabled = checkedCount === 0;
        selectionToggle.textContent = checkedCount === inputs.length ? 'Select none' : 'Select all';
        selectionToggle.disabled = inputs.length === 0;
      };
      const toggleSelection = () => {
        const inputs = [...list.querySelectorAll('input[type="checkbox"]')];
        const selectAll = inputs.some((input) => !input.checked);
        for (const input of inputs) input.checked = selectAll;
        updateSelectionControls();
      };
      const keep = () => dialog.close();
      const reset = () => {
        result = { action: 'reset' };
        dialog.close();
      };
      const apply = () => {
        const keys = [...list.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.dataset.reconcileKey);
        if (!keys.length) return;
        result = { action: 'reconcile', keys };
        dialog.close();
      };
      const onClose = () => {
        keepButton.removeEventListener('click', keep);
        closeButton.removeEventListener('click', keep);
        resetButton.removeEventListener('click', reset);
        applyButton.removeEventListener('click', apply);
        selectionToggle.removeEventListener('click', toggleSelection);
        list.removeEventListener('change', updateSelectionControls);
        resolve(result);
      };
      keepButton.addEventListener('click', keep);
      closeButton.addEventListener('click', keep);
      resetButton.addEventListener('click', reset);
      applyButton.addEventListener('click', apply);
      selectionToggle.addEventListener('click', toggleSelection);
      list.addEventListener('change', updateSelectionControls);
      updateSelectionControls();
      dialog.addEventListener('close', onClose, { once: true });
      dialog.showModal();
    });
  }
  function hasConfiguredInventorySource() {
    return settings.provider === 'rebrickable'
      ? Boolean(settings.apiKey.trim())
      : Boolean(settings.apiUrl.trim() && settings.apiUrl.includes('{set}'));
  }
  function connectionHintText() {
    if (storedInventoryNeedsRefresh) return 'Stored inventory ignored because its IDs are unverified. Reload the set or import Element ID Markdown.';
    if (settings.provider === 'rebrickable') return '';
    return settings.apiUrl ? 'Custom API configured.' : 'Configure an API in Settings to load inventory details.';
  }
  async function enrichImportedParts(setId, importedItems) {
    const apiItems = await fetchInventory(setId);
    const apiItemByKey = new Map(), apiItemById = new Map(), apiItemByDesign = new Map();
    for (const item of apiItems) {
      if (!apiItemByKey.has(partKey(item))) apiItemByKey.set(partKey(item), item);
      for (const id of item.elementIds || [item.id]) if (!apiItemById.has(id)) apiItemById.set(id, item);
      if (item.designId && !apiItemByDesign.has(`${item.designId}::${item.colorId}`)) {
        apiItemByDesign.set(`${item.designId}::${item.colorId}`, item);
      }
    }
    let enriched = 0;
    for (const item of importedItems) {
      const apiItem = apiItemByKey.get(partKey(item))
        || (item.elementIds || [item.id]).map((id) => apiItemById.get(id)).find(Boolean)
        || apiItemById.get(item.id)
        || apiItemByDesign.get(`${item.designId || item.id}::${item.colorId}`);
      if (!apiItem) continue;
      item.name = apiItem.name || item.name;
      item.image = apiItem.image || item.image;
      item.color = apiItem.color || item.color;
      item.colorRgb = apiItem.colorRgb || item.colorRgb;
      item.designId = apiItem.designId || item.designId;
      item.elementIds = [...new Set([item.id, ...(item.elementIds || []), ...(apiItem.elementIds || [])])];
      enriched++;
    }
    if (state.inventory === importedItems) { persist(); render(); }
    return enriched;
  }
  async function loadSet() {
    closeSetSuggestions();
    const setId = els.setNumber.value.trim();
    if (!setId) { toast('Enter a set number.'); els.setNumber.focus(); return; }
    const sameSet = state.setId === setId;
    if (!sameSet && (state.setId || state.inventory.length || state.bags.length)) {
      if (!await confirmSetReset(setId)) {
        els.setNumber.value = state.setId;
        return;
      }
    }
    els.loadSet.disabled = true;
    els.loadSet.classList.add('is-loading');
    els.loadSet.setAttribute('aria-busy', 'true');
    els.loadSetLabel.textContent = 'Loading…';
    els.loading.hidden = false;
    els.empty.hidden = true;
    els.grid.hidden = true;
    try {
      const [inventoryResult, nameResult] = await Promise.allSettled([
        fetchInventory(setId),
        fetchSetName(setId),
      ]);
      if (inventoryResult.status === 'rejected') throw inventoryResult.reason;
      const apiInventory = inventoryResult.value;
      const setName = nameResult.status === 'fulfilled' ? nameResult.value : '';
      const nameWarning = nameResult.status === 'rejected'
        ? `Set name unavailable: ${nameResult.reason?.message || 'check the API connection.'}`
        : '';
      const bags = sameSet ? state.bags : [];
      let manualInventoryEdits = sameSet ? state.manualInventoryEdits || {} : {};
      let inventory = apiInventory;
      if (sameSet) {
        const differences = BrickInventoryEdits.getInventoryDifferences(apiInventory, state.inventory);
        if (differences.length) {
          const choice = await openInventoryReconciliation(setId, differences);
          if (choice.action === 'keep') return;
          if (choice.action === 'reset') {
            manualInventoryEdits = {};
            inventory = BrickInventoryEdits.applyToApiInventory(apiInventory, state.inventory, bags, {});
          } else {
            const reconciled = BrickInventoryEdits.reconcileInventory(
              apiInventory,
              state.inventory,
              bags,
              choice.keys,
            );
            inventory = reconciled.inventory;
            manualInventoryEdits = reconciled.edits;
          }
        } else {
          inventory = BrickInventoryEdits.applyToApiInventory(apiInventory, state.inventory, bags, manualInventoryEdits);
        }
      }
      state = {
        setId,
        setName: setName || (sameSet ? state.setName : ''),
        inventory,
        bags,
        activeBag: sameSet ? state.activeBag : defaultBagForMode(),
        manualInventoryEdits,
      };
      selected.clear(); lastSelectedKey = null; resetFacets(); persist(); render();
      setConnectionHint(nameWarning || `${inventory.length} part entries loaded · select parts to sort them.`);
      toast(`Loaded ${inventory.length} part entries for ${setId}.`);
    } catch (error) {
      els.empty.hidden = state.inventory.length > 0;
      els.grid.hidden = state.inventory.length === 0;
      toast(error.message || 'Could not reach the API.');
    } finally {
      els.loading.hidden = true;
      els.loadSet.disabled = false;
      els.loadSet.classList.remove('is-loading');
      els.loadSet.removeAttribute('aria-busy');
      els.loadSetLabel.textContent = 'Load';
      render();
    }
  }
  function addPartByElementId(value, quantity) {
    const [result] = addPartsByElementId([{ id: value, quantity }]);
    toast(result.addedToExisting
      ? `Increased #${result.item.id} by ${quantity} to ${result.item.quantity}.`
      : `Added ${quantity} of #${result.item.id}.`);
  }
  function addPartsByElementId(parts) {
    const targetBag = state.bags.some((bag) => bag.id === state.activeBag) ? state.activeBag : '';
    const results = parts.map(({ id, quantity }) => {
      const result = BrickInventoryEdits.addByElementId(
        state.inventory,
        id,
        targetBag,
        state.manualInventoryEdits,
        quantity,
      );
      state.manualInventoryEdits = result.edits;
      return result;
    });
    if (state.activeBag === SPARES_FILTER_ID) state.activeBag = 'unassigned';
    selected.clear();
    lastSelectedKey = null;
    resetFacets();
    persist();
    render();
    return results;
  }
  function missingOcrParts(scanned) {
    return BrickOcrParsing.missingParts(scanned, state.inventory);
  }
  function knownInventoryElementIds() {
    return new Set(state.inventory.flatMap((item) =>
      item.isSpare ? [] : [item.id, ...(item.elementIds || [])].map(String),
    ).filter((id) => /^\d{6,}$/.test(id)));
  }
  function updateOcrAddButton() {
    const rows = [...els.ocrReviewList.querySelectorAll('.ocr-review-row')];
    const selectedRows = rows.filter((row) => row.querySelector('[data-ocr-selected]').checked);
    const valid = selectedRows.every((row) => {
      const quantity = Number(row.querySelector('[data-ocr-quantity]').value);
      return Number.isSafeInteger(quantity) && quantity > 0;
    });
    els.addOcrParts.disabled = selectedRows.length === 0 || !valid;
  }
  function captureOcrCandidateEdits() {
    return new Map([...els.ocrReviewList.querySelectorAll('.ocr-review-row')].map((row) => [
      row.dataset.id,
      {
        selected: row.querySelector('[data-ocr-selected]').checked,
        quantity: row.querySelector('[data-ocr-quantity]').value,
      },
    ]));
  }
  function restoreOcrCandidateEdits(edits) {
    for (const row of els.ocrReviewList.querySelectorAll('.ocr-review-row')) {
      const edit = edits.get(row.dataset.id);
      if (!edit) continue;
      row.querySelector('[data-ocr-selected]').checked = edit.selected;
      row.querySelector('[data-ocr-quantity]').value = edit.quantity;
    }
    updateOcrAddButton();
  }
  function formatOcrDuration(durationMs) {
    const seconds = durationMs / 1000;
    if (seconds < 60) return `${seconds.toFixed(1)} s`;
    return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
  }
  function formatOcrTiming(timings) {
    if (!timings) return '';
    const { totalMs, modelSetupMs, orientationMs, rotationMs, recognitionMs, parseMs, backend, profile, detMs, recMs, boxesCount, crossOriginIsolated, hardwareConcurrency, stageInstrumentationAvailable } = timings;
    const stageBreakdown = stageInstrumentationAvailable
      ? `detection ${formatOcrDuration(detMs)}, recognition ${formatOcrDuration(recMs)}, boxes ${boxesCount}`
      : 'detection/recognition stage metrics unavailable';
    const modelBackends = backend
      ? `detection ${backend.detection}, recognition ${backend.recognition}`
      : 'unavailable';
    return `Analysis completed in ${formatOcrDuration(totalMs)} (profile ${profile}, providers ${modelBackends}, ${stageBreakdown}, cross-origin isolated ${crossOriginIsolated}, hardware threads ${hardwareConcurrency ?? 'unknown'}, model setup ${formatOcrDuration(modelSetupMs)}, orientation ${formatOcrDuration(orientationMs)}, image rotation ${formatOcrDuration(rotationMs)}, OCR ${formatOcrDuration(recognitionMs)}, parse/display ${formatOcrDuration(parseMs)}). `;
  }
  function renderOcrCandidates(candidates, unrecognized, referenceCount, timings = null, options = {}) {
    const { manualQuantity = false, nearbySuppressed = 0, photoSuppressed = 0, photoCount = 0 } = options;
    const elapsed = formatOcrTiming(timings);
    const photoSummary = photoCount > 1 ? `Across ${photoCount} photos, ` : '';
    const rejectedSummary = [
      nearbySuppressed ? `${nearbySuppressed} near-existing ID${nearbySuppressed === 1 ? ' was' : 's were'} ignored as likely OCR errors` : '',
      photoSuppressed ? `${photoSuppressed} ID${photoSuppressed === 1 ? ' had' : 's had'} no catalog photo and ${photoSuppressed === 1 ? 'was' : 'were'} ignored` : '',
    ].filter(Boolean).join('; ');
    const highQuantities = manualQuantity ? 0 : candidates.filter((part) => part.scannedQuantity > 100).length;
    const lowConfidence = candidates.filter((part) => part.confidence < OCR_MIN_CONFIDENCE).length;
    const knownIds = knownInventoryElementIds();
    const newIdCount = candidates.filter(({ id }) => !knownIds.has(id)).length;
    const quantityDifferenceCount = manualQuantity ? 0 : candidates.length - newIdCount;
    const suspiciousCount = candidates.filter(({ id }) =>
      BrickOcrParsing.nearbyElementId(id, knownIds) || (id.length === 7 && !/^[46]/.test(id)),
    ).length;
    els.ocrReviewList.innerHTML = candidates.map(({ id, quantity, scannedQuantity, confidence }) => {
      const lowConfidenceRead = confidence < OCR_MIN_CONFIDENCE;
      const highQuantity = !manualQuantity && scannedQuantity > 100;
      const nearbyId = BrickOcrParsing.nearbyElementId(id, knownIds);
      const suspiciousPrefix = id.length === 7 && !/^[46]/.test(id);
      const needsReview = lowConfidenceRead || highQuantity || nearbyId || suspiciousPrefix;
      const warning = [
        lowConfidenceRead ? `OCR confidence is ${Math.round(confidence)}% — verify this reference.` : '',
        highQuantity ? 'Scanned total is over 100 — verify this quantity.' : '',
        nearbyId ? `One digit away from existing Element ID #${nearbyId}.` : '',
        suspiciousPrefix ? 'Seven-digit IDs usually start with 4 or 6.' : '',
      ].filter(Boolean).join(' ');
      return `<label class="ocr-review-row ${needsReview ? 'needs-review' : ''} ${manualQuantity ? 'has-image' : ''}" data-id="${escapeHtml(id)}">
        <input type="checkbox" data-ocr-selected ${needsReview ? '' : 'checked'}>
        ${manualQuantity ? `<span class="ocr-candidate-image"><img src="${escapeHtml(elementIdImageUrl(id))}" alt="Photo for Element ID ${escapeHtml(id)}" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span hidden aria-hidden="true">▱</span></span>` : ''}
        <span class="ocr-review-id">#${escapeHtml(id)}</span>
        <span class="ocr-review-quantity"><span>${manualQuantity ? 'Quantity (enter manually)' : 'Quantity to add'}</span><input type="number" min="1" step="1" value="${manualQuantity ? 1 : quantity}" data-ocr-quantity aria-label="Quantity for Element ID ${escapeHtml(id)}"></span>
        ${needsReview ? `<span class="ocr-quantity-warning">${escapeHtml(warning)}</span>` : ''}
      </label>`;
    }).join('');
    if (manualQuantity && !candidates.length) {
      els.ocrStatus.textContent = `${elapsed}${photoSummary}no new Element IDs found${rejectedSummary ? `; ${rejectedSummary}` : ''}.`;
    } else if (manualQuantity) {
      els.ocrStatus.textContent = `${elapsed}${photoSummary}found ${candidates.length} new Element ID${candidates.length === 1 ? '' : 's'} to review${rejectedSummary ? `; ${rejectedSummary}` : ''}.`;
    } else if (!referenceCount) {
      els.ocrStatus.textContent = `${elapsed}No numeric references were recognized. ${unrecognized} row${unrecognized === 1 ? '' : 's'} could not be read.`;
    } else if (!candidates.length) {
      els.ocrStatus.textContent = `${elapsed}${referenceCount} references read; no new IDs or quantities to add. ${unrecognized} row${unrecognized === 1 ? '' : 's'} could not be read.`;
    } else {
      els.ocrStatus.textContent = `${elapsed}${referenceCount} references read: ${newIdCount} new Element ID${newIdCount === 1 ? '' : 's'} and ${quantityDifferenceCount} quantity difference${quantityDifferenceCount === 1 ? '' : 's'} to review. ${suspiciousCount ? `${suspiciousCount} suspicious ID${suspiciousCount === 1 ? ' is' : 's are'} unchecked. ` : ''}${lowConfidence ? `${lowConfidence} low-confidence reference${lowConfidence === 1 ? ' is' : 's are'} unchecked. ` : ''}${highQuantities ? `${highQuantities} scanned total${highQuantities === 1 ? ' is' : 's are'} over 100 and unchecked. ` : ''}${unrecognized} row${unrecognized === 1 ? '' : 's'} could not be read.`;
    }
    updateOcrAddButton();
  }
  function resetOcrPhotoPreview() {
    if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    ocrPreviewUrl = null;
    ocrPhotoBaseSize = null;
    ocrPhotoZoom = 1;
    ocrPhotoPinchStart = null;
    const preview = $('ocr-photo-preview');
    preview.hidden = true;
    preview.classList.remove('is-processing');
    preview.removeAttribute('aria-busy');
    preview.style.width = '';
    preview.style.height = '';
    preview.scrollLeft = 0;
    preview.scrollTop = 0;
    $('ocr-photo-content').style.width = '';
    $('ocr-photo-content').style.height = '';
    $('ocr-photo-zoom-controls').hidden = true;
    const image = $('ocr-photo-image');
    image.onload = null;
    image.removeAttribute('src');
    const overlay = $('ocr-photo-overlay');
    overlay.width = 0;
    overlay.height = 0;
  }
  function showOcrPhotoPreview(picture, processing = true) {
    resetOcrPhotoPreview();
    const preview = $('ocr-photo-preview');
    const image = $('ocr-photo-image');
    ocrPreviewUrl = URL.createObjectURL(picture);
    preview.hidden = false;
    preview.style.width = '100%';
    preview.style.height = '180px';
    preview.classList.toggle('is-processing', processing);
    if (processing) preview.setAttribute('aria-busy', 'true');
    else preview.removeAttribute('aria-busy');
    image.onload = () => {
      const maxWidth = preview.parentElement?.clientWidth || window.innerWidth;
      const scale = Math.min(maxWidth / image.naturalWidth, (window.innerHeight * 0.42) / image.naturalHeight);
      ocrPhotoBaseSize = {
        width: Math.round(image.naturalWidth * scale),
        height: Math.round(image.naturalHeight * scale),
      };
      preview.style.width = `${ocrPhotoBaseSize.width}px`;
      preview.style.height = `${ocrPhotoBaseSize.height}px`;
      $('ocr-photo-zoom-controls').hidden = false;
      setOcrPhotoZoom(1);
    };
    image.src = ocrPreviewUrl;
  }
  function setOcrPhotoZoom(zoom, anchor = null) {
    if (!ocrPhotoBaseSize) return;
    const preview = $('ocr-photo-preview');
    const oldWidth = ocrPhotoBaseSize.width * ocrPhotoZoom;
    const oldHeight = ocrPhotoBaseSize.height * ocrPhotoZoom;
    const sourceX = anchor?.x ?? preview.clientWidth / 2;
    const sourceY = anchor?.y ?? preview.clientHeight / 2;
    const targetX = anchor?.targetX ?? sourceX;
    const targetY = anchor?.targetY ?? sourceY;
    const imageX = Number.isFinite(anchor?.imageX)
      ? anchor.imageX
      : oldWidth ? (preview.scrollLeft + sourceX) / oldWidth : 0.5;
    const imageY = Number.isFinite(anchor?.imageY)
      ? anchor.imageY
      : oldHeight ? (preview.scrollTop + sourceY) / oldHeight : 0.5;
    ocrPhotoZoom = Math.max(1, Math.min(4, zoom));
    const content = $('ocr-photo-content');
    content.style.width = `${Math.round(ocrPhotoBaseSize.width * ocrPhotoZoom)}px`;
    content.style.height = `${Math.round(ocrPhotoBaseSize.height * ocrPhotoZoom)}px`;
    $('ocr-photo-zoom-value').value = `${Math.round(ocrPhotoZoom * 100)}%`;
    $('ocr-photo-zoom-out').disabled = ocrPhotoZoom <= 1;
    $('ocr-photo-zoom-in').disabled = ocrPhotoZoom >= 4;
    $('ocr-photo-zoom-fit').disabled = ocrPhotoZoom === 1;
    preview.scrollLeft = imageX * preview.scrollWidth - targetX;
    preview.scrollTop = imageY * preview.scrollHeight - targetY;
  }
  function finishOcrPhotoPreview() {
    $('ocr-photo-preview').classList.remove('is-processing');
    $('ocr-photo-preview').removeAttribute('aria-busy');
  }
  function loadTesseractLibrary() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!tesseractLibraryPromise) {
      const startedAt = performance.now();
      tesseractLibraryPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
        script.onload = () => {
          tesseractLibrarySetupMs = performance.now() - startedAt;
          window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Tesseract.js did not initialize.'));
        };
        script.onerror = () => reject(new Error('Could not load the OCR library from the CDN.'));
        document.head.append(script);
      }).catch((error) => {
        tesseractLibraryPromise = null;
        throw error;
      });
    }
    return tesseractLibraryPromise;
  }
  async function getTesseractWorker(timings = null) {
    const Tesseract = await loadTesseractLibrary();
    if (!tesseractWorkerPromise) {
      const startedAt = performance.now();
      tesseractWorkerPromise = Tesseract.createWorker('eng', 1, {
        workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
        langPath: 'https://tessdata.projectnaptha.com/4.0.0',
        gzip: true,
        legacyCore: true,
        legacyLang: true,
        logger: ({ status, progress }) => {
          if (!els.ocrDialog.open) return;
          const percentage = Number.isFinite(progress) ? ` ${Math.round(progress * 100)}%` : '';
          els.ocrStatus.textContent = `${status || 'Reading page'}${percentage}`;
        },
      })
        .then((worker) => {
          tesseractWorkerSetupMs = performance.now() - startedAt;
          return worker;
        })
        .catch((error) => {
          tesseractWorkerPromise = null;
          throw error;
        });
    }
    const worker = await tesseractWorkerPromise;
    if (timings && !tesseractSetupReported) {
      timings.modelSetupMs += tesseractLibrarySetupMs + tesseractWorkerSetupMs;
      tesseractSetupReported = true;
    }
    return worker;
  }
  async function readOcrPicture(picture, timings = null) {
    const worker = await getTesseractWorker(timings);
    const startedAt = performance.now();
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789xX',
      tessedit_pageseg_mode: '11',
    });
    const result = await worker.recognize(picture, {}, { text: true, blocks: true });
    if (timings) timings.recognitionMs += performance.now() - startedAt;
    return result.data;
  }
  function getPdfJs() {
    if (!pdfJsPromise) {
      const base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build';
      pdfJsPromise = import(`${base}/pdf.min.mjs`)
        .then((pdfjs) => {
          pdfjs.GlobalWorkerOptions.workerSrc = `${base}/pdf.worker.min.mjs`;
          return pdfjs;
        })
        .catch((error) => {
          pdfJsPromise = null;
          throw new Error(`Could not load the PDF reader: ${error.message || 'PDF.js is unavailable.'}`);
        });
    }
    return pdfJsPromise;
  }
  function askOcrPdfPageCount(fileName, totalPages) {
    const dialog = $('ocr-pdf-pages-dialog');
    const input = $('ocr-pdf-last-pages');
    $('ocr-pdf-pages-intro').textContent = `${fileName} has ${totalPages} pages. How many pages from the end should PaddleOCR analyze?`;
    input.value = '';
    input.max = String(totalPages);
    return new Promise((resolve) => {
      resolveOcrPdfPageCount = resolve;
      dialog.showModal();
      input.focus();
    });
  }
  function finishOcrPdfPageCount(count) {
    if (!resolveOcrPdfPageCount) return;
    const resolve = resolveOcrPdfPageCount;
    resolveOcrPdfPageCount = null;
    $('ocr-pdf-pages-dialog').close();
    resolve(count);
  }
  async function queueOcrPdfPages(file) {
    const pdfjs = await getPdfJs();
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    let pdf;
    try {
      pdf = await loadingTask.promise;
      const pageCount = await askOcrPdfPageCount(file.name, pdf.numPages);
      if (pageCount === null) return;
      const firstPage = pdf.numPages - pageCount + 1;
      for (let pageNumber = firstPage; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(4, 2560 / Math.max(baseViewport.width, baseViewport.height));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error(`Could not render PDF page ${pageNumber}.`);
        try {
          await page.render({ canvasContext: context, viewport }).promise;
          const image = await new Promise((resolve, reject) => {
            canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error(`Could not convert PDF page ${pageNumber} to an image.`)), 'image/png');
          });
          queuedOcrPhotos.push(image);
        } finally {
          page.cleanup();
          canvas.width = 0;
          canvas.height = 0;
        }
      }
    } finally {
      if (pdf) await pdf.destroy();
      else await loadingTask.destroy();
    }
  }
  function getPaddleOcrWorker() {
    if (paddleOcrWorker) return paddleOcrWorker;
    const worker = new Worker(new URL('./ocr/paddle-worker.js', document.baseURI), { type: 'module' });
    worker.addEventListener('message', ({ data }) => {
      const request = paddleOcrRequests.get(data.id);
      if (!request) return;
      if (data.type === 'status') {
        request.onStatus(data.message);
        return;
      }
      paddleOcrRequests.delete(data.id);
      if (data.type === 'result') request.resolve({ result: data.result, timings: data.timings, diagnostics: data.diagnostics });
      else request.reject(new Error(data.message || 'PaddleOCR could not read the page.'));
    });
    worker.addEventListener('error', (event) => {
      const error = new Error(event.message || 'The PaddleOCR worker failed.');
      for (const request of paddleOcrRequests.values()) request.reject(error);
      paddleOcrRequests.clear();
      worker.terminate();
      if (paddleOcrWorker === worker) paddleOcrWorker = null;
    });
    paddleOcrWorker = worker;
    return worker;
  }
  async function runPaddleOcrWorker(picture, mode, session) {
    const image = picture instanceof HTMLCanvasElement
      ? await createImageBitmap(picture)
      : await picture.arrayBuffer();
    if (session !== ocrImageSession || !els.ocrDialog.open) {
      if (image instanceof ImageBitmap) image.close();
      return null;
    }
    const worker = getPaddleOcrWorker();
    const id = ++paddleOcrRequestId;
    return new Promise((resolve, reject) => {
      paddleOcrRequests.set(id, {
        resolve,
        reject,
        onStatus: (message) => {
          if (session === ocrImageSession && els.ocrDialog.open) els.ocrStatus.textContent = message;
        },
      });
      worker.postMessage({ id, mode, image }, [image]);
    });
  }
  function readPaddleOcrPicture(picture, session) {
    return runPaddleOcrWorker(picture, 'recognize', session);
  }
  async function detectPaddleOcrRotation(picture, session) {
    const response = await runPaddleOcrWorker(picture, 'orient', session);
    if (!response) return null;
    const rotation = response.result;
    return {
      rotation: Number.isFinite(rotation) && [0, 90, 180, 270].includes(rotation) ? rotation : null,
      timings: response.timings,
    };
  }
  async function analyzePaddleOcrPhoto(picture, session) {
    const analysisStartedAt = performance.now();
    const timings = {
      modelSetupMs: 0,
      orientationMs: 0,
      rotationMs: 0,
      recognitionMs: 0,
      parseMs: 0,
      profile: 'standard',
    };
    let detectedDegrees = null;
    let rotationError = null;
    try {
      const orientation = await detectPaddleOcrRotation(picture, session);
      if (orientation) {
        detectedDegrees = orientation.rotation;
        timings.modelSetupMs += orientation.timings.modelSetupMs;
        timings.orientationMs += orientation.timings.operationMs;
      }
    } catch (error) {
      rotationError = error;
    }
    if (session !== ocrImageSession || !els.ocrDialog.open) return null;
    const degrees = detectedDegrees ?? 0;
    els.ocrStatus.textContent = detectedDegrees === null
      ? `Page rotation not detected${rotationError ? ` (${rotationError.message || 'orientation detection failed'})` : ''}; reading in the current orientation…`
      : `Correcting page rotation (${degrees}°) and reading…`;
    const rotationStartedAt = performance.now();
    const rotated = await rotateOcrPicture(picture, degrees, true);
    timings.rotationMs = performance.now() - rotationStartedAt;
    const paddleRead = await readPaddleOcrPicture(rotated.picture, session);
    if (session !== ocrImageSession || !els.ocrDialog.open) return null;
    timings.modelSetupMs += paddleRead.timings.modelSetupMs;
    timings.recognitionMs = paddleRead.timings.operationMs;
    timings.backend = paddleRead.timings.backend;
    const diagnostics = paddleRead.diagnostics || {};
    timings.detMs = diagnostics.stages?.detMs ?? 0;
    timings.recMs = diagnostics.stages?.recMs ?? 0;
    timings.boxesCount = diagnostics.stages?.boxesCount ?? 0;
    timings.stageInstrumentationAvailable = diagnostics.stages?.instrumented === true;
    timings.crossOriginIsolated = diagnostics.crossOriginIsolated === true;
    timings.hardwareConcurrency = diagnostics.hardwareConcurrency;
    const parseStartedAt = performance.now();
    const data = BrickOcrParsing.fromPaddleResult(paddleRead.result);
    await logOcrImageDimensions(picture, rotated.picture, data);
    const ids = BrickOcrParsing.parseElementIds(data.text || '');
    const knownIds = knownInventoryElementIds();
    const newIds = [];
    let nearbySuppressed = 0;
    for (const id of ids) {
      if (knownIds.has(id)) continue;
      if (BrickOcrParsing.nearbyElementId(id, knownIds)) nearbySuppressed += 1;
      else newIds.push(id);
    }
    const photoChecks = await Promise.all(newIds.map(async (id) => [id, await hasOcrElementPhoto(id)]));
    if (session !== ocrImageSession || !els.ocrDialog.open) return null;
    const validIds = photoChecks.filter(([, found]) => found).map(([id]) => id);
    const photoSuppressed = photoChecks.length - validIds.length;
    const candidates = scoredOcrParts(
      data,
      validIds.map((id) => ({ id, quantity: 1, scannedQuantity: 1 })),
    );
    drawOcrHighlights(
      { parts: candidates },
      ocrIdAssociations(data, validIds),
      rotated,
      $('ocr-photo-overlay'),
      undefined,
      undefined,
      false,
    );
    timings.parseMs = performance.now() - parseStartedAt;
    timings.totalMs = performance.now() - analysisStartedAt;
    console.info('[OCR timing]', timings);
    return { candidates, referenceCount: ids.length, nearbySuppressed, photoSuppressed, timings };
  }
  async function logOcrImageDimensions(originalPicture, ocrPicture, data) {
    const source = await createImageBitmap(originalPicture, { imageOrientation: 'from-image' });
    let bitmap;
    try {
      bitmap = await createImageBitmap(ocrPicture, { imageOrientation: 'from-image' });
      const heights = ocrWords(data)
        .filter((word) => word.bbox && /^\d{6,8}$/.test(String(word.text || '').trim()))
        .map((word) => word.bbox.y1 - word.bbox.y0)
        .sort((a, b) => a - b);
      const medianHeight = heights.length ? heights[Math.floor(heights.length / 2)] : 'n/a';
      console.log(`[OCR pixels] original ${source.width}x${source.height}; processed ${bitmap.width}x${bitmap.height}; median OCR ID box height ${medianHeight}px`);
    } finally {
      source.close();
      bitmap?.close();
    }
  }
  async function detectOcrRotation(picture, timings = null) {
    const worker = await getTesseractWorker(timings);
    const startedAt = performance.now();
    const { orientation_degrees: orientation, orientation_confidence: confidence } = (await worker.detect(picture)).data;
    if (timings) timings.orientationMs += performance.now() - startedAt;
    if (![0, 90, 180, 270].includes(orientation) || !Number.isFinite(confidence) || confidence < 7) return null;
    return (360 - orientation) % 360;
  }
  async function rotateOcrPicture(picture, degrees, reuseOriginalWhenUpright = false) {
    const bitmap = await createImageBitmap(picture, { imageOrientation: 'from-image' });
    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    const normalizedDegrees = ((degrees % 360) + 360) % 360;
    if (reuseOriginalWhenUpright && normalizedDegrees === 0) {
      bitmap.close();
      return {
        picture,
        width: originalWidth,
        height: originalHeight,
        originalWidth,
        originalHeight,
        degrees: normalizedDegrees,
      };
    }
    const sideways = normalizedDegrees % 180 !== 0;
    const canvas = document.createElement('canvas');
    canvas.width = sideways ? bitmap.height : bitmap.width;
    canvas.height = sideways ? bitmap.width : bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close();
      throw new Error('Could not prepare the image for OCR.');
    }
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((normalizedDegrees * Math.PI) / 180);
    context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    bitmap.close();
    return { picture: canvas, width: canvas.width, height: canvas.height, originalWidth, originalHeight, degrees: normalizedDegrees };
  }
  function ocrWords(data) {
    if (Array.isArray(data.words)) return data.words;
    return (data.blocks || []).flatMap((block) =>
      (block.paragraphs || []).flatMap((paragraph) =>
        (paragraph.lines || []).flatMap((line) => line.words || []),
      ),
    );
  }
  function scoredOcrParts(data, parts) {
    const confidenceById = new Map();
    for (const word of ocrWords(data)) {
      const confidence = Number(word.confidence);
      if (!Number.isFinite(confidence)) continue;
      for (const id of String(word.text || '').match(/\d{6,}/g) || []) {
        confidenceById.set(id, Math.max(confidenceById.get(id) || 0, confidence));
      }
    }
    return parts.map((part) => ({ ...part, confidence: confidenceById.get(part.id) || 0 }));
  }
  function ocrIdAssociations(data, ids) {
    const wanted = new Set(ids);
    const found = new Map();
    for (const word of ocrWords(data)) {
      if (!word.bbox) continue;
      for (const id of String(word.text || '').match(/\d{6,}/g) || []) {
        if (wanted.has(id) && !found.has(id)) found.set(id, { id, idBox: word.bbox });
      }
    }
    return [...found.values()];
  }
  function drawOcrHighlights(parsed, associations, rotated, canvas, outputWidth = rotated.originalWidth, outputHeight = rotated.originalHeight, showQuantity = true) {
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.scale(canvas.width / rotated.originalWidth, canvas.height / rotated.originalHeight);
    const parts = new Map(parsed.parts.map((part) => [part.id, part]));
    const missingIds = new Set(missingOcrParts(parsed.parts).map((part) => part.id));
    const originalPoint = (x, y) => {
      if (rotated.degrees === 90) return { x: y, y: rotated.originalHeight - x };
      if (rotated.degrees === 180) return { x: rotated.originalWidth - x, y: rotated.originalHeight - y };
      if (rotated.degrees === 270) return { x: rotated.originalWidth - y, y: x };
      return { x, y };
    };
    const originalBox = (box) => {
      const corners = [
        originalPoint(box.x0, box.y0),
        originalPoint(box.x1, box.y0),
        originalPoint(box.x0, box.y1),
        originalPoint(box.x1, box.y1),
      ];
      const left = Math.min(...corners.map((point) => point.x));
      const top = Math.min(...corners.map((point) => point.y));
      const right = Math.max(...corners.map((point) => point.x));
      const bottom = Math.max(...corners.map((point) => point.y));
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    };
    for (const association of associations) {
      const part = parts.get(association.id);
      if (!part) continue;
      const idBox = originalBox(association.idBox);
      const quantityBox = showQuantity && association.quantityBox ? originalBox(association.quantityBox) : idBox;
      const box = {
        left: Math.min(idBox.left, quantityBox.left),
        top: Math.min(idBox.top, quantityBox.top),
        right: Math.max(idBox.right, quantityBox.right),
        bottom: Math.max(idBox.bottom, quantityBox.bottom),
      };
      box.height = box.bottom - box.top;
      const isNew = missingIds.has(association.id);
      const lowConfidence = part.confidence < OCR_MIN_CONFIDENCE;
      const color = lowConfidence ? '#d27635' : isNew ? '#e3ba28' : '#4c9a63';
      const label = showQuantity ? `${association.quantity}x #${association.id}` : `#${association.id}`;
      const fontSize = Math.max(12, Math.min(48, box.height * 1.2));
      context.font = `bold ${fontSize}px Arial`;
      const labelWidth = context.measureText(label).width + 8;
      const labelHeight = fontSize + 6;
      const padding = Math.max(6, box.height * 0.25);
      const frameLeft = Math.max(0, box.left - padding);
      const frameTop = Math.max(0, box.top - padding - labelHeight - 2);
      const frameRight = Math.min(rotated.originalWidth, Math.max(box.right + padding, frameLeft + labelWidth + 8));
      const frameBottom = Math.min(rotated.originalHeight, box.bottom + padding);
      context.strokeStyle = color;
      context.lineWidth = Math.max(3, box.height * 0.08);
      context.strokeRect(frameLeft, frameTop, Math.max(12, frameRight - frameLeft), Math.max(12, frameBottom - frameTop));
      const badgeWidth = Math.min(rotated.originalWidth - frameLeft, labelWidth);
      context.fillStyle = color;
      context.fillRect(frameLeft, frameTop, badgeWidth, labelHeight);
      context.fillStyle = isNew && !lowConfidence ? '#292824' : '#fff';
      context.textBaseline = 'top';
      context.fillText(label, frameLeft + 4, frameTop + 3, Math.max(0, badgeWidth - 8));
    }
    context.restore();
  }
  function stopOcrCamera({ preservePendingScan = false } = {}) {
    if (!preservePendingScan) {
      ocrCameraSession += 1;
      ocrCameraScanPromise = null;
    }
    if (ocrCameraTimer !== null) clearTimeout(ocrCameraTimer);
    ocrCameraTimer = null;
    ocrCameraStream?.getTracks().forEach((track) => track.stop());
    ocrCameraStream = null;
    const video = $('ocr-camera-video');
    if (video) video.srcObject = null;
    const liveView = $('ocr-live-view');
    if (liveView) {
      liveView.hidden = true;
      liveView.classList.remove('is-processing');
    }
    $('start-ocr-camera').hidden = false;
    $('review-ocr-camera').hidden = true;
  }
  async function captureOcrFrame() {
    const video = $('ocr-camera-video');
    const scale = Math.min(1, 2560 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Camera image processing is unavailable.');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const picture = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not capture a camera frame.')), 'image/jpeg', 0.9);
    });
    return {
      picture,
      width: canvas.width,
      height: canvas.height,
      sourceWidth: video.videoWidth,
      sourceHeight: video.videoHeight,
    };
  }
  async function scanOcrCamera(session) {
    if (session !== ocrCameraSession || !ocrCameraStream || !els.ocrDialog.open) return;
    try {
      const frame = await captureOcrFrame();
      $('ocr-live-view').classList.add('is-processing');
      let degrees = null;
      let rotationError = null;
      try {
        degrees = await detectOcrRotation(frame.picture);
      } catch (error) {
        rotationError = error;
      }
      if (session !== ocrCameraSession || !els.ocrDialog.open) return;
      const rotated = await rotateOcrPicture(frame.picture, degrees ?? 0);
      const data = await readOcrPicture(rotated.picture);
      $('ocr-live-view').classList.remove('is-processing');
      if (session !== ocrCameraSession || !els.ocrDialog.open) return;
      const ids = BrickOcrParsing.parseElementIds(data.text || '');
      const knownIds = knownInventoryElementIds();
      const newIds = [];
      for (const id of ids) {
        if (knownIds.has(id)) continue;
        if (BrickOcrParsing.nearbyElementId(id, knownIds)) {
          liveOcrNearbySuppressed.add(id);
          continue;
        }
        newIds.push(id);
      }
      const photoChecks = await Promise.all(newIds.map(async (id) => [id, await hasOcrElementPhoto(id)]));
      if (session !== ocrCameraSession || !els.ocrDialog.open) return;
      const validIds = photoChecks.filter(([, found]) => found).map(([id]) => id);
      for (const [id, found] of photoChecks) {
        if (!found) liveOcrPhotoSuppressed.add(id);
      }
      const currentParts = scoredOcrParts(data, validIds.map((id) => ({ id, quantity: 1, scannedQuantity: 1 })));
      const accumulatedParts = new Map((latestOcrCameraResult?.parts || []).map((part) => [part.id, part]));
      const newlyFound = [];
      for (const part of currentParts) {
        const previous = accumulatedParts.get(part.id);
        if (!previous) newlyFound.push(part);
        if (!previous || part.confidence > previous.confidence) accumulatedParts.set(part.id, part);
      }
      const parsed = { parts: [...accumulatedParts.values()], unrecognized: 0 };
      latestOcrCameraResult = parsed;
      if (newlyFound.length) {
        const edits = captureOcrCandidateEdits();
        renderOcrCandidates(parsed.parts, 0, parsed.parts.length, null, {
          manualQuantity: true,
          nearbySuppressed: liveOcrNearbySuppressed.size,
          photoSuppressed: liveOcrPhotoSuppressed.size,
        });
        restoreOcrCandidateEdits(edits);
      }
      const video = $('ocr-camera-video');
      drawOcrHighlights(
        { parts: currentParts },
        ocrIdAssociations(data, validIds),
        rotated,
        $('ocr-camera-overlay'),
        video.videoWidth,
        video.videoHeight,
        false,
      );
      const orientationMessage = degrees === null
        ? `Rotation not detected${rotationError ? ` (${rotationError.message})` : ''}; using current camera orientation. `
        : `Rotation corrected ${degrees}°. `;
      const ignored = [
        liveOcrNearbySuppressed.size ? `${liveOcrNearbySuppressed.size} near-existing ID${liveOcrNearbySuppressed.size === 1 ? '' : 's'} ignored` : '',
        liveOcrPhotoSuppressed.size ? `${liveOcrPhotoSuppressed.size} ID${liveOcrPhotoSuppressed.size === 1 ? ' has' : 's have'} no catalog photo` : '',
      ].filter(Boolean).join('; ');
      els.ocrStatus.textContent = `${orientationMessage}Live scan: ${parsed.parts.length} unique ID${parsed.parts.length === 1 ? '' : 's'} with catalog photos collected; proposals stay below when an ID leaves the frame, and quantities are not read. Camera ${frame.sourceWidth}×${frame.sourceHeight}, OCR frame ${frame.width}×${frame.height}${ignored ? ` (${ignored})` : ''}.`;
    } catch (error) {
      $('ocr-live-view').classList.remove('is-processing');
      if (session === ocrCameraSession) {
        els.ocrStatus.textContent = `Live scan stopped: ${error.message || 'OCR is unavailable.'}`;
        stopOcrCamera();
      }
    }
    if (session === ocrCameraSession && ocrCameraStream) {
      ocrCameraTimer = setTimeout(() => {
        ocrCameraScanPromise = scanOcrCamera(session);
      }, 1200);
    }
  }
  async function startOcrCamera() {
    if (queuedOcrPhotos.length || ocrPhotoAnalyzedCount) {
      els.ocrStatus.textContent = 'Finish reviewing the queued or analyzed page photos before starting live scan.';
      return;
    }
    ocrImageSession += 1;
    stopOcrCamera();
    resetOcrPhotoPreview();
    latestOcrCameraResult = null;
    liveOcrNearbySuppressed.clear();
    liveOcrPhotoSuppressed.clear();
    if (!navigator.mediaDevices?.getUserMedia) {
      els.ocrStatus.textContent = 'Camera scanning is unavailable here. Choose a photo instead.';
      return;
    }
    const session = ++ocrCameraSession;
    els.ocrStatus.textContent = 'Requesting camera access…';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 2560 },
          height: { ideal: 1920 },
        },
      });
      if (session !== ocrCameraSession || !els.ocrDialog.open) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      ocrCameraStream = stream;
      const video = $('ocr-camera-video');
      video.srcObject = stream;
      await video.play();
      const liveView = $('ocr-live-view');
      liveView.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
      const overlay = $('ocr-camera-overlay');
      overlay.width = video.videoWidth;
      overlay.height = video.videoHeight;
      overlay.getContext('2d')?.clearRect(0, 0, overlay.width, overlay.height);
      liveView.hidden = false;
      $('start-ocr-camera').hidden = true;
      $('review-ocr-camera').hidden = false;
      els.ocrStatus.textContent = 'Point the camera at the page and hold it steady.';
      ocrCameraScanPromise = scanOcrCamera(session);
    } catch (error) {
      stopOcrCamera();
      els.ocrStatus.textContent = `Camera unavailable: ${error.message || 'allow camera access or choose a photo.'}`;
    }
  }
  async function validateElementIdWithRebrickable(elementId) {
    const apiKey = settings.provider === 'rebrickable' ? settings.apiKey.trim() : '';
    if (!apiKey) return;
    const url = `https://rebrickable.com/api/v3/lego/elements/${encodeURIComponent(elementId)}/`;
    const response = await fetch(url, { headers: { Authorization: `key ${apiKey}` } });
    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = body.detail || body.message || '';
      } catch { /* no JSON error body */ }
      if (response.status === 404) throw new Error(`Element ID ${elementId} was not found on Rebrickable.`);
      throw new Error(detail || `Could not validate Element ID ${elementId} with Rebrickable (API error ${response.status}).`);
    }
    const data = await response.json();
    if (!data || typeof data !== 'object' || String(data.element_id || '').trim() !== elementId) {
      throw new Error('Rebrickable returned an unexpected Element ID.');
    }
  }
  function updateAddPartPreview() {
    const elementId = els.addPartId.value.trim();
    const requestId = ++addPartPreviewRequest;
    const image = els.addPartPreviewImage;
    image.hidden = true;
    els.addPartPreviewPlaceholder.hidden = false;
    if (!/^\d+$/.test(elementId)) {
      image.removeAttribute('src');
      return;
    }
    image.alt = 'Part image preview';
    image.onload = () => {
      if (requestId !== addPartPreviewRequest || els.addPartId.value.trim() !== elementId) return;
      image.hidden = false;
      els.addPartPreviewPlaceholder.hidden = true;
    };
    image.onerror = () => {
      if (requestId !== addPartPreviewRequest || els.addPartId.value.trim() !== elementId) return;
      image.hidden = true;
      els.addPartPreviewPlaceholder.hidden = false;
    };
    image.src = elementIdImageUrl(elementId);
  }
  function removeSelectedParts() {
    const keys = new Set(selected);
    const matching = state.inventory.filter((item) => keys.has(item.key));
    if (!matching.length) return;
    if (!confirm(`Remove ${matching.length} selected part ${matching.length === 1 ? 'entry' : 'entries'} from this inventory?`)) return;
    const result = BrickInventoryEdits.removeByKeys(state.inventory, keys, state.manualInventoryEdits);
    state.inventory = result.inventory;
    state.manualInventoryEdits = result.edits;
    selected.clear();
    lastSelectedKey = null;
    resetFacets();
    persist();
    render();
    toast(`Removed ${result.removed.length} part ${result.removed.length === 1 ? 'entry' : 'entries'}.`);
  }
  function openUpdateSelectedDialog() {
    const items = state.inventory.filter((item) => selected.has(item.key));
    if (!items.length) return;
    els.updateSelectedFields.innerHTML = items.map((item) => `
      <label class="quantity-update-row">
        <span class="quantity-update-part"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(partIdLabel(item.id))} · Current: × ${item.quantity}</small></span>
        <input type="number" min="1" step="1" inputmode="numeric" value="${item.quantity}" data-update-quantity-key="${escapeHtml(item.key)}" aria-label="Quantity for ${escapeHtml(item.name)}" required>
      </label>
    `).join('');
    els.updateSelectedDialog.showModal();
    els.updateSelectedFields.querySelector('input')?.focus();
  }
  function saveUpdatedQuantities(event) {
    event.preventDefault();
    const inputs = [...els.updateSelectedFields.querySelectorAll('[data-update-quantity-key]')];
    if (!inputs.every((input) => input.reportValidity())) return;
    let edits = state.manualInventoryEdits;
    let changed = 0;
    for (const input of inputs) {
      const quantity = Number(input.value);
      if (!Number.isSafeInteger(quantity) || quantity < 1) return;
      const result = BrickInventoryEdits.setQuantityByKey(
        state.inventory,
        input.dataset.updateQuantityKey,
        quantity,
        edits,
      );
      edits = result.edits;
      if (result.changed) changed += 1;
    }
    state.manualInventoryEdits = edits;
    els.updateSelectedDialog.close();
    if (!changed) {
      toast('Quantities unchanged.');
      return;
    }
    resetFacets();
    persist();
    render();
    toast(`Updated ${changed} selected part ${changed === 1 ? 'quantity' : 'quantities'}.`);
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
    const count = selected.size;
    selected.clear(); lastSelectedKey = null; resetFacets(); persist(); render(); toast(`Moved ${count} part ${count === 1 ? 'entry' : 'entries'}.`);
  }
  function updateSelectionControls() {
    const inputs = els.grid.querySelectorAll('[data-select]');
    let allVisibleSelected = inputs.length > 0;
    for (const input of inputs) {
      if (!selected.has(input.dataset.select)) {
        allVisibleSelected = false;
        break;
      }
    }
    els.selectAll.hidden = mode === 'read' || inputs.length === 0;
    els.selectAll.title = allVisibleSelected ? 'Select none' : 'Select all';
    els.selectAll.setAttribute('aria-label', allVisibleSelected ? 'Select no visible parts' : 'Select all visible parts');
    const hasSelection = selected.size > 0;
    const selectedPieceCount = state.inventory.reduce((count, item) => count + (selected.has(item.key) ? item.quantity : 0), 0);
    els.selectionCount.textContent = selectedPieceCount;
    els.selectionBar.classList.toggle('has-selection', hasSelection);
    els.updateSelected.disabled = mode === 'read' || !hasSelection;
    els.removeSelected.disabled = mode === 'read' || !hasSelection;
    els.clearSelection.disabled = !hasSelection;
    els.assignBag.disabled = !hasSelection;
    els.assign.disabled = !hasSelection;
  }
  function updateSelectedCard(input) {
    const isSelected = selected.has(input.dataset.select);
    input.checked = isSelected;
    input.closest('.part-card')?.classList.toggle('selected', isSelected);
  }
  function togglePartSelection(key, range) {
    const shouldSelect = !selected.has(key);
    const visible = [...els.grid.querySelectorAll('[data-select]')];
    const end = visible.findIndex((input) => input.dataset.select === key);
    const start = range && lastSelectedKey ? visible.findIndex((input) => input.dataset.select === lastSelectedKey) : -1;
    let affected;
    if (start >= 0 && end >= 0) {
      affected = visible.slice(Math.min(start, end), Math.max(start, end) + 1);
      for (const input of affected) {
        if (shouldSelect) selected.add(input.dataset.select); else selected.delete(input.dataset.select);
      }
    } else {
      if (shouldSelect) selected.add(key);
      else selected.delete(key);
      affected = end >= 0 ? [visible[end]] : [];
    }
    for (const input of affected) updateSelectedCard(input);
    lastSelectedKey = key;
    updateSelectionControls();
  }
  function enterEditWithSelectedPart(key) {
    if (mode !== 'read') return;
    mode = 'edit';
    selected.clear();
    selected.add(key);
    lastSelectedKey = key;
    const url = new URL(window.location.href);
    url.searchParams.set('mode', 'edit');
    history.pushState({ mode }, '', url);
    render();
  }
  function deleteBag(id) {
    const bag = state.bags.find((item) => item.id === id);
    if (!bag || !confirm(`Delete “${bag.name}”? Its parts will return to “Unsorted”.`)) return;
    state.inventory.forEach((item) => { if (item.bagId === id) item.bagId = ''; });
    state.bags = state.bags.filter((item) => item.id !== id);
    if (state.activeBag === id) state.activeBag = defaultBagForMode();
    resetFacets(); selected.clear(); lastSelectedKey = null;
    persist(); render();
  }
  function exportMarkdown() {
    const inventory = state.inventory.filter((item) => item.isSpare !== true);
    if (!inventory.length) {
      toast(state.inventory.length ? 'There are no regular parts to export.' : 'Nothing to export.');
      return;
    }
    const markdown = BrickMarkdownTransfer.serialize({
      ...state,
      inventory,
      instructionsUrl: state.setId ? legoInstructionsUrl(state.setId) : '',
    });
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${(state.setId || 'lego').replace(/[^\w.-]/g, '_')}.md` });
    link.click(); URL.revokeObjectURL(link.href); toast('Markdown exported.');
  }
  function importMarkdown(content) {
    state = BrickMarkdownTransfer.deserialize(content);
    state.manualInventoryEdits = {};
    state.activeBag = defaultBagForMode();
    selected.clear(); lastSelectedKey = null; resetFacets(); els.setNumber.value = state.setId; persist(); render();
    setConnectionHint(`${state.inventory.length} part entries imported from Markdown.`);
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
    if (!qr) {
      const error = new Error('This transfer exceeds the maximum capacity of one QR code.');
      error.code = 'QR_TOO_LARGE';
      throw error;
    }
    const size = qr.getModuleCount();
    const version = (size - 17) / 4;
    const paths = [];
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        if (qr.isDark(row, column)) paths.push(`M${column} ${row}h1v1h-1z`);
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${size + 8} ${size + 8}" role="img" aria-label="Brick inventory QR code"><rect x="-4" y="-4" width="${size + 8}" height="${size + 8}" fill="#fff"/><path d="${paths.join('')}" fill="#000"/></svg>`;
    return { svg, level, version, sizeMm: BrickQRTransfer.printSizeMm(version) };
  }
  function qrUrlBase() {
    if (!['https:', 'http:'].includes(location.protocol)) {
      throw new Error('Print the QR from the hosted site so its link can be opened on another device.');
    }
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    return url.href;
  }
  function qrUrlPrefix() { return `${qrUrlBase()}#qr=`; }
  async function waitForPrintImages() {
    const waits = [...els.printArea.querySelectorAll('img')].map(async (image) => {
      image.loading = 'eager';
      while (!image.complete) {
        await new Promise((resolve) => {
          image.addEventListener('load', resolve, { once: true });
          image.addEventListener('error', resolve, { once: true });
        });
      }
      if (image.naturalWidth) await image.decode();
    });
    let timeout;
    const loaded = await Promise.race([
      Promise.allSettled(waits).then(() => true),
      new Promise((resolve) => { timeout = setTimeout(() => resolve(false), 15000); }),
    ]);
    clearTimeout(timeout);
    if (!loaded) toast('Some images are still loading; printing anyway.');
  }
  const CHECK_COLUMNS = 14;
  const checkHead = '<th class="print-check">&#10003;</th>'.repeat(CHECK_COLUMNS);
  const checkCells = '<td class="print-check"></td>'.repeat(CHECK_COLUMNS);
  const checkFooter = `<tr class="print-sign-row"><td colspan="3" class="print-sign-label">Initials</td>${checkCells}</tr>`;
  const finalSignature = '<section class="print-final-signature"><h2>Date, Name, Surname, Signature</h2></section>';
  async function printInventory() {
    const inventory = state.inventory.filter((item) => item.isSpare !== true);
    if (!inventory.length) {
      toast(state.inventory.length ? 'There are no regular parts to print.' : 'Load or import a set before printing.');
      return;
    }
    els.printButton.disabled = true;
    try {
      const printState = {
        ...state,
        bags: state.bags.map((bag) => ({ ...bag })),
        inventory: inventory.map((item) => ({ ...item })),
      };
      const transfer = await BrickQRTransfer.encode(printState);
      const wholeQrPrefix = qrUrlPrefix();
      let qrCodes;
      try {
        qrCodes = [{
          ...makeQrSvg(wholeQrPrefix, transfer.urlPayload),
          url: `${wholeQrPrefix}${transfer.urlPayload}`,
          index: 1,
          total: 1,
          mode: 'whole',
          entryCount: printState.inventory.length,
          compressedBytes: transfer.compressedBytes,
        }];
      } catch (error) {
        if (error.code !== 'QR_TOO_LARGE') throw error;
        let lastError = error;
        for (const chunkLength of [4000, 3800, 3600, 3400, 3200, 2800, 2400, 2000, 1600]) {
          try {
            qrCodes = BrickQRTransfer.splitPayload(transfer.urlPayload, chunkLength).map((fragment) => {
              const prefix = `${qrUrlBase()}#qrpart=${fragment.id}$${fragment.index}$${fragment.total}$`;
              return {
                ...makeQrSvg(prefix, fragment.payload),
                url: `${prefix}${fragment.payload}`,
                index: fragment.index,
                total: fragment.total,
                mode: 'fragment',
                entryCount: printState.inventory.length,
                compressedBytes: transfer.compressedBytes,
              };
            });
            break;
          } catch (fragmentError) {
            if (fragmentError.code !== 'QR_TOO_LARGE') throw fragmentError;
            lastError = fragmentError;
          }
        }
        if (!qrCodes) throw lastError;
      }
      const groups = [{ id: '', name: 'Unsorted' }, ...printState.bags]
        .filter((bag) => printState.inventory.some((item) => (item.bagId || '') === bag.id));
      const renderQrPage = (qr) => {
        const title = qr.mode === 'bag' ? `Import ${escapeHtml(qr.bagName)} into Brick` : 'Import this set into Brick';
        const instructions = qr.mode === 'bag'
          ? `Use your phone's camera or QR app to open every bag link in Brick. This is bag ${qr.index} of ${qr.total}.`
          : qr.mode === 'fragment'
            ? `Open every QR link with your phone's camera or QR app. Parts are reassembled in Brick. Part ${qr.index} of ${qr.total}.`
            : 'Open this QR with your phone camera or QR app to open Brick and count the parts.';
        const linkLabel = qr.mode === 'bag'
          ? 'Open this bag in Brick'
          : qr.mode === 'fragment'
            ? `Open part ${qr.index} in Brick`
            : 'Open this set in Brick';
        const indexLabel = qr.mode === 'bag' ? `Bag ${qr.index}/${qr.total}` : `Part ${qr.index}/${qr.total}`;
        const sequence = qr.total > 1 ? ` · ${indexLabel}` : '';
        return `<section class="print-qr-page"><h1>${title}</h1><p>${instructions}</p><div class="print-qr-code" style="--qr-size:${qr.sizeMm}mm">${qr.svg}</div><p class="print-qr-link"><a href="${escapeHtml(qr.url)}" target="_blank" rel="noopener">${linkLabel}</a></p><p class="print-qr-meta">Set ${escapeHtml(printState.setId || 'no number')} · ${qr.entryCount} entries · ${qr.compressedBytes.toLocaleString('en-GB')} compressed bytes · QR ${qr.version} / ${qr.level} · ${qr.sizeMm} mm${sequence}</p></section>`;
      };
      const qrPages = qrCodes.map(renderQrPage).join('');
      els.printArea.innerHTML = `<nav class="print-preview-actions" aria-label="Print preview"><p>Print preview · close the print dialog to open a QR link.</p><div><button id="print-again" class="button button-quiet" type="button">Print again</button><button id="close-print-preview" class="button button-primary" type="button">Back to inventory</button></div></nav><header class="print-header"><h1>Set ${escapeHtml(printState.setId || 'no number')}${printState.setName ? ` — ${escapeHtml(printState.setName)}` : ''}</h1><p>${printState.inventory.length} part entries · ${totalQuantity(printState.inventory)} parts · printed ${new Date().toLocaleDateString('en-GB')}</p></header>${groups.map((bag) => {
        const items = printState.inventory.filter((item) => (item.bagId || '') === bag.id);
        const bagQrPage = '';
        return `<section class="print-bag"><h2>${escapeHtml(bag.name)} · ${totalQuantity(items)} parts</h2><table class="print-table"><thead><tr><th>Part</th><th>ID</th><th class="print-quantity">Quantity</th>${checkHead}</tr></thead><tbody>${items.map((item) => {
          const imageCandidates = partImageCandidates(item);
          const image = imageCandidates[0] || '';
          return `<tr><td><div class="print-part">${image ? `<img src="${escapeHtml(image)}" ${imageCandidatesAttribute(imageCandidates)} alt="">` : '<span class="print-no-image">▱</span>'}${isFallbackPartName(item) ? '' : `<span class="print-name">${escapeHtml(item.name)}</span>`}</div></td><td class="print-id">${escapeHtml(partIdLabel(item.id))}${item.color ? `<small>${escapeHtml(item.color)}</small>` : ''}</td><td class="print-quantity">× ${item.quantity}</td>${checkCells}</tr>`;
        }).join('')}</tbody><tfoot>${checkFooter}<tr><td colspan="${3 + CHECK_COLUMNS}" class="print-page-context">Set ${escapeHtml(printState.setId || 'no number')}${printState.setName ? ` — ${escapeHtml(printState.setName)}` : ''} · ${escapeHtml(bag.name)}</td></tr></tfoot></table>${bagQrPage}</section>`;
      }).join('')}${finalSignature}${qrPages}`;
      $('print-again').addEventListener('click', () => window.print());
      $('close-print-preview').addEventListener('click', () => {
        history.back();
      });
      toast('Preparing images for printing…');
      await waitForPrintImages();
      const printUrl = new URL(window.location.href);
      if (printUrl.searchParams.get('mode') !== 'print') {
        printUrl.searchParams.set('mode', 'print');
        history.pushState({ mode: 'print' }, '', printUrl);
      }
      document.body.classList.add('print-preview');
      window.print();
    } catch (error) {
      toast(`Could not create the QR print page: ${error.message || 'unsupported browser feature.'}`);
    } finally {
      els.printButton.disabled = false;
    }
  }
  function missingListText(missing) {
    const groups = [{ id: '', name: 'Unsorted' }, ...state.bags];
    const setLabel = `Set ${state.setId || 'unnumbered set'}${state.setName ? ` — ${state.setName}` : ''}`;
    const lines = [`Missing parts — ${setLabel}`, ''];
    for (const bag of groups) {
      const items = missing.filter((item) => (item.bagId || '') === bag.id);
      if (!items.length) continue;
      lines.push(bag.name);
      for (const item of items) {
        lines.push(`- ${item.name} (${partIdLabel(item.id)}${item.color ? `, ${item.color}` : ''}): missing ${item.missingQuantity} of ${item.quantity}`);
        const image = partImageUrl(item);
        if (image) lines.push(`  Photo: ${image}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  }
  async function missingPartImageFiles(missing) {
    if (typeof File !== 'function' || typeof navigator.canShare !== 'function'
      || !navigator.canShare({ files: [new File([], 'missing-part.jpg', { type: 'image/jpeg' })] })) {
      return { files: [], failed: missing.length };
    }
    const results = await Promise.allSettled(missing.map(async (item, index) => {
      const image = partImageUrl(item);
      if (!image) return null;
      const response = await fetch(image);
      if (!response.ok) throw new Error(`Could not load the image for ${item.name}.`);
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw new Error(`The image for ${item.name} is not a supported image.`);
      const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[blob.type] || 'jpg';
      const id = String(item.id).replace(/[^a-z\d_-]/gi, '-');
      return new File([blob], `missing-${index + 1}-${id}.${extension}`, { type: blob.type });
    }));
    const files = results.flatMap((result) => result.status === 'fulfilled' && result.value ? [result.value] : []);
    return {
      files,
      failed: missing.length - files.length,
    };
  }
  async function shareMissingParts() {
    const missing = getMissingParts();
    const inventory = getProgressInventory();
    if (!inventory.length) { toast('There is no inventory to share.'); return; }
    const setLabel = `Set ${state.setId || 'unnumbered set'}${state.setName ? ` — ${state.setName}` : ''}`;
    const remaining = BrickReading.getRemainingQuantity(inventory);
    const unfinished = !BrickReading.isInventoryChecked(inventory);
    const warning = unfinished ? `⚠ Warning: inventory not finished — ${remaining} piece${remaining === 1 ? '' : 's'} still left to count.` : '';
    const done = !missing.length;
    const title = unfinished ? `Inventory NOT finished — ${setLabel}` : done ? `Inventory done — ${setLabel}` : `Missing parts — ${setLabel}`;
    const body = done ? `${unfinished ? 'Inventory status' : 'Inventory done'} — ${setLabel}\n${unfinished ? 'No missing parts confirmed so far.' : 'All parts checked, none missing.'}` : missingListText(missing);
    const text = warning ? `${warning}\n\n${body}` : body;
    if (warning) toast(warning);
    try {
      if (done) {
        if (navigator.share) await navigator.share({ title, text });
        else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
        else throw new Error('Sharing and clipboard access are unavailable in this browser.');
        toast(`${unfinished ? 'Inventory status' : 'Inventory completion'} ${navigator.share ? 'shared' : 'copied to the clipboard'}.`);
      } else if (navigator.share) {
        const { files, failed } = await missingPartImageFiles(missing);
        const shareData = { title, text };
        const photosAttached = files.length > 0 && Boolean(navigator.canShare?.({ files }));
        if (photosAttached) shareData.files = files;
        await navigator.share(shareData);
        toast(photosAttached
          ? failed ? 'Missing-parts list shared; some photos could not be attached.' : 'Missing-parts list and photos shared.'
          : 'Missing-parts list shared with photo links where available.');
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
  function updateCount(item, action, card) {
    const setWasComplete = BrickReading.isInventoryComplete(state.inventory.filter((part) => !part.isSpare));
    const completedBagsBefore = new Map(state.bags.map((bag) => [
      bag.id,
      BrickReading.isInventoryComplete(inventoryForBag(bag.id)),
    ]));
    BrickReading.updateCount(item, action);
    const counted = getCountedQuantity(item) ?? 0;
    const missing = item.quantity - counted;
    const checked = item.countChecked === true;
    card.classList.toggle('count-validated', checked);
    card.classList.toggle('count-missing', checked && missing > 0);
    card.classList.toggle('count-complete', checked && missing === 0);
    const progress = card.querySelector('.count-progress');
    progress.firstChild.nodeValue = String(counted);
    progress.classList.toggle('missing', missing > 0);
    progress.classList.toggle('complete', missing === 0);
    card.querySelector('[data-count-action="decrement"]').disabled = counted === 0;
    card.querySelector('[data-count-action="increment"]').disabled = counted >= item.quantity;
    const validate = card.querySelector('[data-count-action="validate"]');
    validate.classList.toggle('validated', checked);
    validate.disabled = checked;
    validate.setAttribute('aria-label', `${checked ? 'Count validated' : 'Validate count'} for ${item.name}: ${missing} missing`);
    validate.title = checked ? 'Count validated' : 'Validate counted quantity';
    if (action === 'validate') {
      card.classList.remove('count-just-validated');
      void card.offsetWidth;
      card.classList.add('count-just-validated');
      setTimeout(() => card.classList.remove('count-just-validated'), 850);
    } else {
      card.classList.remove('count-just-validated');
    }
    renderBagNavigation(true);
    persist();
    updateMissingSummary();
    const setIsComplete = BrickReading.isInventoryComplete(state.inventory.filter((part) => !part.isSpare));
    const completedBag = state.bags.find((bag) =>
      !completedBagsBefore.get(bag.id) && BrickReading.isInventoryComplete(inventoryForBag(bag.id)),
    );
    if (!setWasComplete && setIsComplete) celebrateSetCompletion();
    else if (completedBag) celebrateBagCompletion(completedBag.name);
  }
  function receiveQrFragment(fragment) {
    const storageKey = `${QR_FRAGMENT_STORAGE}${fragment.id}`;
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    const transfer = saved || { id: fragment.id, total: fragment.total, parts: Array(fragment.total).fill(null) };
    if (transfer.id !== fragment.id || transfer.total !== fragment.total || !Array.isArray(transfer.parts) || transfer.parts.length !== fragment.total) {
      throw new Error('The saved QR parts do not match this transfer.');
    }
    const existing = transfer.parts[fragment.index - 1];
    if (existing && existing !== fragment.payload) throw new Error('Conflicting data was received for this QR part.');
    transfer.parts[fragment.index - 1] = fragment.payload;
    const received = transfer.parts.filter(Boolean).length;
    if (received < transfer.total) {
      localStorage.setItem(storageKey, JSON.stringify(transfer));
      return { received, total: transfer.total, nextIndex: transfer.parts.findIndex((payload) => !payload) + 1, payload: '' };
    }
    const parts = transfer.parts.map((payload, index) => ({
      id: transfer.id,
      index: index + 1,
      total: transfer.total,
      payload,
    }));
    const payload = BrickQRTransfer.assembleFragments(parts);
    localStorage.removeItem(storageKey);
    return { received, total: transfer.total, payload };
  }
  function receiveQrBagPart(part) {
    const storageKey = `${QR_FRAGMENT_STORAGE}bag-${part.id}`;
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    const transfer = saved || { id: part.id, total: part.total, parts: Array(part.total).fill(null) };
    if (transfer.id !== part.id || transfer.total !== part.total || !Array.isArray(transfer.parts) || transfer.parts.length !== part.total) {
      throw new Error('The saved bag QRs do not match this transfer.');
    }
    const existing = transfer.parts[part.index - 1];
    if (existing && existing !== part.payload) throw new Error('Conflicting data was received for this bag QR.');
    transfer.parts[part.index - 1] = part.payload;
    localStorage.setItem(storageKey, JSON.stringify(transfer));
    const received = transfer.parts.filter(Boolean).length;
    if (received < transfer.total) {
      return {
        received,
        total: transfer.total,
        nextIndex: transfer.parts.findIndex((payload) => !payload) + 1,
        parts: null,
        storageKey,
      };
    }
    return {
      received,
      total: transfer.total,
      storageKey,
      parts: transfer.parts.map((payload, index) => ({ id: transfer.id, index: index + 1, total: transfer.total, payload })),
    };
  }
  function showQrTransferProgress(received, label = 'QR') {
    const title = `Waiting for ${label} part ${received.nextIndex} of ${received.total}`;
    const detail = `${received.received} of ${received.total} QR parts received. Scan or open part ${received.nextIndex} next.`;
    els.qrTransferStatusTitle.textContent = title;
    els.qrTransferStatusDetail.textContent = detail;
    els.qrTransferStatus.hidden = false;
    if (els.qrDialog.open) {
      els.qrStatus.textContent = `${title}. ${detail}`;
      els.qrStatus.classList.add('is-waiting');
    } else {
      els.qrTransferStatus.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }
  }
  function clearQrTransferProgress() {
    els.qrTransferStatus.hidden = true;
    els.qrTransferStatusTitle.textContent = '';
    els.qrTransferStatusDetail.textContent = '';
    els.qrStatus.classList.remove('is-waiting');
  }
  async function importQrPayload(text, confirmOverwrite = false) {
    const bagPart = BrickQRTransfer.bagPartFromText(text);
    let imported, completedBagStorageKey = '';
    if (bagPart) {
      const received = receiveQrBagPart(bagPart);
      if (!received.parts) {
        showQrTransferProgress(received, 'bag QR');
        return false;
      }
      try {
        imported = await BrickQRTransfer.decodeBagTransfers(received.parts);
      } catch (error) {
        localStorage.removeItem(received.storageKey);
        throw error;
      }
      completedBagStorageKey = received.storageKey;
    } else {
      const fragment = BrickQRTransfer.fragmentFromText(text);
      if (fragment) {
        const received = receiveQrFragment(fragment);
        if (!received.payload) {
          showQrTransferProgress(received);
          return false;
        }
        text = `BRICKQR7:${received.payload}`;
      }
      imported = await BrickQRTransfer.decode(text);
    }
    clearQrTransferProgress();
    if (confirmOverwrite && state.inventory.length) {
      const setLabel = imported.setId ? `Set ${imported.setId}` : 'This inventory';
      if (!confirm(`Import ${setLabel} and replace the current set, bags, and assignments?`)) {
        toast('QR import cancelled.');
        return;
      }
    }
    stopQrCamera();
    if (els.qrDialog.open) els.qrDialog.close();
    if (completedBagStorageKey) localStorage.removeItem(completedBagStorageKey);
    state = imported;
    state.manualInventoryEdits = {};
    state.activeBag = defaultBagForMode();
    selected.clear(); lastSelectedKey = null; resetFacets();
    els.setNumber.value = state.setId;
    persist(); render();
    if (state.setId && hasConfiguredInventorySource()) {
      try {
        const enriched = await enrichImportedParts(state.setId, state.inventory);
        toast(`Full set restored. Details loaded for ${enriched}/${state.inventory.length}; Export to save it as Markdown.`);
      } catch (error) {
        toast(`QR imported without API details: ${error.message || 'The API could not be reached.'}`);
      }
    } else {
      toast('Full set restored. Configure a Rebrickable API key for details, then Export to save it as Markdown.');
    }
    return true;
  }
  function stopQrCamera() {
    qrScanSession++;
    if (qrAnimationFrame !== null) cancelAnimationFrame(qrAnimationFrame);
    qrAnimationFrame = null;
    qrCameraStream?.getTracks().forEach((track) => track.stop());
    qrCameraStream = null;
    els.qrVideo.srcObject = null;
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
        const width = Math.round(els.qrVideo.videoWidth * scale);
        const height = Math.round(els.qrVideo.videoHeight * scale);
        if (qrScanCanvas.width !== width || qrScanCanvas.height !== height) {
          qrScanCanvas.width = width;
          qrScanCanvas.height = height;
        }
        const context = qrScanCanvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('Camera image processing is unavailable.');
        context.drawImage(els.qrVideo, 0, 0, width, height);
        const image = context.getImageData(0, 0, width, height);
        result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
      }
      if (result?.data && result.data !== lastScannedQr) {
        lastScannedQr = result.data;
        els.qrStatus.textContent = 'QR found. Importing…';
        try {
          if (await importQrPayload(result.data, true)) return;
        } catch (error) {
          els.qrStatus.textContent = error.message || 'This QR code could not be imported.';
        }
      }
    }
    if (!els.qrDialog.open) return;
    qrAnimationFrame = requestAnimationFrame(scanVideoFrame);
  }
  async function openQrScanner() {
    lastScannedQr = '';
    lastQrScanAt = 0;
    els.qrStatus.classList.remove('is-waiting');
    els.qrStatus.textContent = 'Starting camera…';
    const session = ++qrScanSession;
    els.qrDialog.showModal();
    nativeQrDetector = null;
    if (typeof BarcodeDetector === 'function') {
      try {
        const formats = await BarcodeDetector.getSupportedFormats();
        if (formats.includes('qr_code')) nativeQrDetector = new BarcodeDetector({ formats: ['qr_code'] });
      } catch { nativeQrDetector = null; }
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
      els.qrVideo.srcObject = stream;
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
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('QR image processing is unavailable.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
      if (!result) throw new Error('No QR code found in that image.');
      await importQrPayload(result.data, true);
    } catch (error) {
      els.qrStatus.textContent = error.message || 'The QR image could not be read.';
    } finally {
      bitmap?.close();
      els.qrImage.value = '';
    }
  }
  function importQrFromLocation() {
    const hash = location.hash;
    const incomingQrPayload = BrickQRTransfer.urlPayloadFromHash(hash);
    const incomingQrBagPart = BrickQRTransfer.bagPartFromHash(hash);
    const incomingQrFragment = BrickQRTransfer.fragmentFromHash(hash);
    if (!incomingQrPayload && !incomingQrBagPart && !incomingQrFragment) return;
    let payload, errorLabel;
    if (incomingQrPayload) {
      payload = `BRICKQR7:${incomingQrPayload}`;
      errorLabel = 'QR link';
    } else if (incomingQrBagPart) {
      payload = `#qrbag=${incomingQrBagPart.id}$${incomingQrBagPart.index}$${incomingQrBagPart.total}$${incomingQrBagPart.payload}`;
      errorLabel = 'Bag QR';
    } else {
      payload = `#qrpart=${incomingQrFragment.id}$${incomingQrFragment.index}$${incomingQrFragment.total}$${incomingQrFragment.payload}`;
      errorLabel = 'QR part';
    }
    history.replaceState(null, '', `${location.pathname}${location.search}`);
    importQrPayload(payload, true).catch((error) => {
      toast(`${errorLabel} could not be imported: ${error.message || 'invalid transfer.'}`);
    });
  }
  function syncSettingsForm() {
    els.provider.value = settings.provider; els.apiKey.value = settings.apiKey; els.apiUrl.value = settings.apiUrl; els.customToken.value = settings.customToken;
    const custom = settings.provider === 'custom'; els.customFields.hidden = !custom; els.rebrickableFields.hidden = custom;
  }

  els.loadSet.addEventListener('click', loadSet);
  $('close-set-celebration').addEventListener('click', () => els.setCelebrationDialog.close());
  $('share-set-celebration').addEventListener('click', () => {
    els.setCelebrationDialog.close();
    shareMissingParts();
  });
  els.setCelebrationDialog.addEventListener('close', () => $('set-celebration-confetti').replaceChildren());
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
  function openOcrDialog(startCamera) {
    latestOcrCameraResult = null;
    queuedOcrPhotos = [];
    ocrPhotoCandidates = new Map();
    ocrPhotoReferenceCount = 0;
    ocrPhotoNearbySuppressed = 0;
    ocrPhotoPhotoSuppressed = 0;
    ocrPhotoAnalyzedCount = 0;
    resetOcrPhotoPreview();
    els.ocrImage.value = '';
    els.ocrImage.disabled = false;
    $('analyze-ocr-photos').disabled = true;
    $('analyze-ocr-photos').textContent = 'Analyze photos';
    $('start-ocr-camera').disabled = false;
    els.ocrReviewList.replaceChildren();
    els.ocrStatus.textContent = 'No image selected.';
    els.addOcrParts.disabled = true;
    els.ocrDialog.showModal();
    if (startCamera) startOcrCamera();
  }
  function openManualPartDialog() {
    els.addPartId.value = '';
    els.addPartQuantity.value = '1';
    els.addPartError.hidden = true;
    els.addPartError.textContent = '';
    updateAddPartPreview();
    els.addPartDialog.showModal();
    els.addPartId.focus();
  }
  els.addPartButton.addEventListener('click', () => els.addChoiceDialog.showModal());
  $('close-add-choice').addEventListener('click', () => els.addChoiceDialog.close());
  $('cancel-add-choice').addEventListener('click', () => els.addChoiceDialog.close());
  $('add-scan-option').addEventListener('click', () => {
    els.addChoiceDialog.close();
    openOcrDialog(true);
  });
  $('add-manual-option').addEventListener('click', () => {
    els.addChoiceDialog.close();
    openManualPartDialog();
  });
  els.closeOcrDialog.addEventListener('click', () => els.ocrDialog.close());
  els.cancelOcr.addEventListener('click', () => els.ocrDialog.close());
  $('ocr-photo-zoom-out').addEventListener('click', () => setOcrPhotoZoom(ocrPhotoZoom - 0.25));
  $('ocr-photo-zoom-in').addEventListener('click', () => setOcrPhotoZoom(ocrPhotoZoom + 0.25));
  $('ocr-photo-zoom-fit').addEventListener('click', () => setOcrPhotoZoom(1));
  const ocrPhotoPreview = $('ocr-photo-preview');
  ocrPhotoPreview.addEventListener('wheel', (event) => {
    if (!event.ctrlKey || !ocrPhotoBaseSize) return;
    event.preventDefault();
    const bounds = ocrPhotoPreview.getBoundingClientRect();
    setOcrPhotoZoom(ocrPhotoZoom * Math.exp(-event.deltaY * 0.002), {
      x: event.clientX - bounds.left - ocrPhotoPreview.clientLeft,
      y: event.clientY - bounds.top - ocrPhotoPreview.clientTop,
    });
  }, { passive: false });
  ocrPhotoPreview.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 2 || !ocrPhotoBaseSize) {
      ocrPhotoPinchStart = null;
      return;
    }
    event.preventDefault();
    const bounds = ocrPhotoPreview.getBoundingClientRect();
    const first = event.touches[0];
    const second = event.touches[1];
    const x = (first.clientX + second.clientX) / 2 - bounds.left - ocrPhotoPreview.clientLeft;
    const y = (first.clientY + second.clientY) / 2 - bounds.top - ocrPhotoPreview.clientTop;
    ocrPhotoPinchStart = {
      distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
      zoom: ocrPhotoZoom,
      imageX: (ocrPhotoPreview.scrollLeft + x) / (ocrPhotoBaseSize.width * ocrPhotoZoom),
      imageY: (ocrPhotoPreview.scrollTop + y) / (ocrPhotoBaseSize.height * ocrPhotoZoom),
    };
  }, { passive: false });
  ocrPhotoPreview.addEventListener('touchmove', (event) => {
    if (!ocrPhotoPinchStart || event.touches.length !== 2) return;
    event.preventDefault();
    const bounds = ocrPhotoPreview.getBoundingClientRect();
    const first = event.touches[0];
    const second = event.touches[1];
    const x = (first.clientX + second.clientX) / 2 - bounds.left - ocrPhotoPreview.clientLeft;
    const y = (first.clientY + second.clientY) / 2 - bounds.top - ocrPhotoPreview.clientTop;
    const distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
    setOcrPhotoZoom(ocrPhotoPinchStart.zoom * distance / ocrPhotoPinchStart.distance, {
      imageX: ocrPhotoPinchStart.imageX,
      imageY: ocrPhotoPinchStart.imageY,
      targetX: x,
      targetY: y,
    });
  }, { passive: false });
  const resetOcrPhotoPinch = (event) => {
    if (event.touches.length < 2) ocrPhotoPinchStart = null;
  };
  $('ocr-pdf-pages-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('ocr-pdf-last-pages');
    const pageCount = Number(input.value);
    if (!input.reportValidity() || !Number.isSafeInteger(pageCount) || pageCount < 1 || pageCount > Number(input.max)) return;
    finishOcrPdfPageCount(pageCount);
  });
  $('cancel-ocr-pdf-pages').addEventListener('click', () => finishOcrPdfPageCount(null));
  $('ocr-pdf-pages-dialog').addEventListener('cancel', (event) => {
    event.preventDefault();
    finishOcrPdfPageCount(null);
  });
  ocrPhotoPreview.addEventListener('touchend', resetOcrPhotoPinch);
  ocrPhotoPreview.addEventListener('touchcancel', resetOcrPhotoPinch);
  $('start-ocr-camera').addEventListener('click', startOcrCamera);
  $('review-ocr-camera').addEventListener('click', async () => {
    els.ocrStatus.textContent = 'Finishing the current OCR read…';
    const pendingScan = ocrCameraScanPromise;
    stopOcrCamera({ preservePendingScan: true });
    if (pendingScan) await pendingScan;
    ocrCameraScanPromise = null;
    if (latestOcrCameraResult) {
      const edits = captureOcrCandidateEdits();
      renderOcrCandidates(
        latestOcrCameraResult.parts,
        latestOcrCameraResult.unrecognized,
        latestOcrCameraResult.parts.length,
        null,
        {
          manualQuantity: true,
          nearbySuppressed: liveOcrNearbySuppressed.size,
          photoSuppressed: liveOcrPhotoSuppressed.size,
        },
      );
      restoreOcrCandidateEdits(edits);
    } else {
      els.ocrStatus.textContent = 'No references have been read yet. Move closer and keep the page steady, then try again or choose a photo.';
    }
  });
  els.ocrDialog.addEventListener('close', () => {
    ocrImageSession += 1;
    stopOcrCamera();
    resetOcrPhotoPreview();
  });
  els.ocrImage.addEventListener('change', async () => {
    const files = [...(els.ocrImage.files || [])];
    if (!files.length) return;
    els.ocrImage.value = '';
    els.ocrImage.disabled = true;
    stopOcrCamera();
    latestOcrCameraResult = null;
    const errors = [];
    let cancelled = false;
    for (const file of files) {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        els.ocrStatus.textContent = `Preparing ${file.name}…`;
        try {
          const before = queuedOcrPhotos.length;
          await queueOcrPdfPages(file);
          if (queuedOcrPhotos.length === before) cancelled = true;
        } catch (error) {
          errors.push(`${file.name}: ${error.message || 'PDF could not be read.'}`);
        }
      } else {
        queuedOcrPhotos.push(file);
      }
    }
    els.ocrImage.disabled = false;
    if (queuedOcrPhotos.length) {
      showOcrPhotoPreview(queuedOcrPhotos[queuedOcrPhotos.length - 1], false);
      $('analyze-ocr-photos').disabled = false;
      $('analyze-ocr-photos').textContent = `Analyze ${queuedOcrPhotos.length} photo${queuedOcrPhotos.length === 1 ? '' : 's'}`;
      $('start-ocr-camera').disabled = true;
      els.ocrStatus.textContent = `${queuedOcrPhotos.length} page image${queuedOcrPhotos.length === 1 ? '' : 's'} queued for PaddleOCR.${errors.length ? ` ${errors.join(' ')}` : ''}`;
    } else {
      $('analyze-ocr-photos').disabled = true;
      els.ocrStatus.textContent = errors.length
        ? errors.join(' ')
        : cancelled ? 'PDF page selection cancelled.' : 'No photos or PDF pages were selected.';
    }
    els.addOcrParts.disabled = true;
  });
  $('analyze-ocr-photos').addEventListener('click', async () => {
    if (!queuedOcrPhotos.length) return;
    const pictures = queuedOcrPhotos;
    queuedOcrPhotos = [];
    const session = ++ocrImageSession;
    stopOcrCamera();
    latestOcrCameraResult = null;
    els.ocrImage.disabled = true;
    $('analyze-ocr-photos').disabled = true;
    $('start-ocr-camera').disabled = true;
    els.addOcrParts.disabled = true;
    const failedPictures = [];
    const previousEdits = captureOcrCandidateEdits();
    els.ocrReviewList.replaceChildren();
    for (const [index, picture] of pictures.entries()) {
      if (session !== ocrImageSession || !els.ocrDialog.open) return;
      showOcrPhotoPreview(picture);
      els.ocrStatus.textContent = `Reading photo ${index + 1} of ${pictures.length}…`;
      try {
        const analysis = await analyzePaddleOcrPhoto(picture, session);
        if (!analysis) return;
        ocrPhotoReferenceCount += analysis.referenceCount;
        ocrPhotoNearbySuppressed += analysis.nearbySuppressed;
        ocrPhotoPhotoSuppressed += analysis.photoSuppressed;
        ocrPhotoAnalyzedCount += 1;
        for (const candidate of analysis.candidates) {
          if (!ocrPhotoCandidates.has(candidate.id)) ocrPhotoCandidates.set(candidate.id, candidate);
        }
        finishOcrPhotoPreview();
      } catch (error) {
        failedPictures.push(picture);
        console.error(`Could not read OCR photo ${picture.name || index + 1}:`, error);
      }
    }
    if (session !== ocrImageSession || !els.ocrDialog.open) return;
    queuedOcrPhotos = failedPictures;
    els.ocrImage.disabled = false;
    $('start-ocr-camera').disabled = failedPictures.length > 0 || ocrPhotoAnalyzedCount > 0;
    $('analyze-ocr-photos').disabled = failedPictures.length === 0;
    $('analyze-ocr-photos').textContent = failedPictures.length
      ? `Retry ${failedPictures.length} failed photo${failedPictures.length === 1 ? '' : 's'}`
      : 'Analyze photos';
    renderOcrCandidates([...ocrPhotoCandidates.values()], 0, ocrPhotoReferenceCount, null, {
      manualQuantity: true,
      nearbySuppressed: ocrPhotoNearbySuppressed,
      photoSuppressed: ocrPhotoPhotoSuppressed,
      photoCount: ocrPhotoAnalyzedCount,
    });
    restoreOcrCandidateEdits(previousEdits);
    if (failedPictures.length) {
      els.ocrStatus.textContent += ` ${failedPictures.length} photo${failedPictures.length === 1 ? ' could' : 's could'} not be read; retry or add selected IDs.`;
    }
  });
  els.ocrReviewList.addEventListener('input', updateOcrAddButton);
  els.ocrReviewList.addEventListener('change', updateOcrAddButton);
  els.addOcrParts.addEventListener('click', async () => {
    const additions = [...els.ocrReviewList.querySelectorAll('.ocr-review-row')]
      .filter((row) => row.querySelector('[data-ocr-selected]').checked)
      .map((row) => ({ id: row.dataset.id, quantity: Number(row.querySelector('[data-ocr-quantity]').value) }));
    if (!additions.length) return;
    const session = ocrImageSession;
    const knownIds = knownInventoryElementIds();
    const newIds = [...new Set(additions.map((item) => item.id))].filter((id) => !knownIds.has(id));
    els.addOcrParts.disabled = true;
    try {
      for (const id of newIds) {
        els.ocrStatus.textContent = `Checking Element ID ${id}…`;
        await validateElementIdWithRebrickable(id);
      }
      if (session !== ocrImageSession || !els.ocrDialog.open) return;
      addPartsByElementId(additions);
      const pieces = additions.reduce((total, item) => total + item.quantity, 0);
      els.ocrDialog.close();
      toast(`Added ${additions.length} missing reference${additions.length === 1 ? '' : 's'} (${pieces} pieces).`);
    } catch (error) {
      if (session === ocrImageSession && els.ocrDialog.open) {
        els.ocrStatus.textContent = `Could not add the scanned references: ${error.message || 'invalid Element ID or quantity.'}`;
        updateOcrAddButton();
      }
    }
  });
  els.addPartId.addEventListener('input', () => {
    els.addPartError.hidden = true;
    updateAddPartPreview();
  });
  els.addPartQuantity.addEventListener('input', () => { els.addPartError.hidden = true; });
  els.cancelAddPart.addEventListener('click', () => els.addPartDialog.close());
  els.cancelAddPartAction.addEventListener('click', () => els.addPartDialog.close());
  els.addPartForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const elementId = els.addPartId.value.trim();
    const quantity = Number(els.addPartQuantity.value);
    const shouldCheckApi = settings.provider === 'rebrickable' && Boolean(settings.apiKey.trim());
    let focusElementId = false;
    if (shouldCheckApi) {
      addPartCheckInProgress = true;
      els.addPartSubmit.disabled = true;
      els.addPartSubmit.classList.add('is-loading');
      els.addPartSubmitLabel.textContent = 'Checking…';
      els.addPartId.disabled = true;
      els.addPartQuantity.disabled = true;
      els.cancelAddPart.disabled = true;
      els.cancelAddPartAction.disabled = true;
      els.addPartForm.setAttribute('aria-busy', 'true');
    }
    try {
      await validateElementIdWithRebrickable(elementId);
      if (!els.addPartDialog.open) return;
      addPartByElementId(elementId, quantity);
      els.addPartDialog.close();
    } catch (error) {
      els.addPartError.textContent = error.message || 'Could not add that Element ID.';
      els.addPartError.hidden = false;
      focusElementId = true;
    } finally {
      addPartCheckInProgress = false;
      els.addPartSubmit.disabled = false;
      els.addPartSubmit.classList.remove('is-loading');
      els.addPartSubmitLabel.textContent = 'Add part';
      els.addPartId.disabled = false;
      els.addPartQuantity.disabled = false;
      els.cancelAddPart.disabled = false;
      els.cancelAddPartAction.disabled = false;
      els.addPartForm.removeAttribute('aria-busy');
      if (focusElementId) els.addPartId.focus();
    }
  });
  els.addPartDialog.addEventListener('cancel', (event) => {
    if (addPartCheckInProgress) event.preventDefault();
  });
  els.updateSelected.addEventListener('click', openUpdateSelectedDialog);
  els.cancelUpdateSelected.addEventListener('click', () => els.updateSelectedDialog.close());
  els.cancelUpdateSelectedAction.addEventListener('click', () => els.updateSelectedDialog.close());
  els.updateSelectedForm.addEventListener('submit', saveUpdatedQuantities);
  els.removeSelected.addEventListener('click', removeSelectedParts);
  els.modeToggle.addEventListener('change', () => {
    mode = mode === 'read' ? 'edit' : 'read';
    selected.clear();
    lastSelectedKey = null;
    const url = new URL(window.location.href);
    if (mode === 'edit') url.searchParams.set('mode', 'edit');
    else url.searchParams.delete('mode');
    history.pushState({ mode }, '', url);
    render();
  });
  window.addEventListener('popstate', () => {
    const urlMode = new URLSearchParams(window.location.search).get('mode');
    const printPreview = urlMode === 'print';
    document.body.classList.toggle('print-preview', printPreview);
    if (printPreview) return;
    const nextMode = urlMode === 'edit' ? 'edit' : 'read';
    if (nextMode === mode) return;
    mode = nextMode;
    selected.clear();
    lastSelectedKey = null;
    render();
  });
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
    if (button) {
      const bagId = button.dataset.bag;
      const hasUnverifiedParts = mode === 'read'
        && Boolean(BrickReading.getNextUnverifiedPart(inventoryForBag(bagId)));
      if (hasUnverifiedParts) {
        els.filter.value = '';
        clearFinderCriteria();
      }
      state.activeBag = bagId;
      selected.clear();
      lastSelectedKey = null;
      resetFacets();
      render();
      if (hasUnverifiedParts) scrollToNextBagPart();
    }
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
    const type = chip.dataset.facetType;
    const values = selectedFacets[type];
    const value = chip.dataset.facetValue;
    if (value === '__other__') {
      const otherValues = facetOtherValues[type];
      const selectedOtherValues = selectedOtherFacets[type];
      if (!otherValues?.size) return;
      if (selectedOtherValues.size) {
        for (const otherValue of selectedOtherValues) values.delete(otherValue);
        selectedOtherValues.clear();
      } else {
        for (const otherValue of otherValues) {
          values.add(otherValue);
          selectedOtherValues.add(otherValue);
        }
      }
    } else if (values.has(value)) {
      values.delete(value);
    } else {
      values.add(value);
    }
    render();
    const inputs = [...els.grid.querySelectorAll('[data-select]')];
    inputs.forEach((input) => {
      selected.add(input.dataset.select);
      updateSelectedCard(input);
    });
    if (inputs.length) lastSelectedKey = inputs.at(-1).dataset.select;
    updateSelectionControls();
  });
  els.facetPanel.addEventListener('change', (event) => {
    const range = event.target.closest('[data-color-range]');
    if (!range) return;
    const controls = [...els.colorFacets.querySelectorAll('[data-color-range]')];
    const colors = [...els.colorFacets.querySelectorAll('.color-palette-item')];
    const start = Number(controls.find((control) => control.dataset.colorRange === 'start')?.value || 0);
    const end = Number(controls.find((control) => control.dataset.colorRange === 'end')?.value || 0);
    selectedFacets.color = new Set(BrickPartFinder.colorRange(
      colors.map((color) => color.dataset.facetValue),
      start,
      end,
    ));
    selectedOtherFacets.color.clear();
    render();
  });
  els.clearFacets.addEventListener('click', () => { resetFacets(); render(); });
  $('status-filter').addEventListener('click', (event) => {
    const button = event.target.closest('[data-status]');
    if (!button) return;
    statusFilter = button.dataset.status;
    render();
  });
  els.emptyClearFilters.addEventListener('click', () => {
    els.filter.value = '';
    statusFilter = 'all';
    resetFacets();
    clearFinderCriteria();
    render();
  });
  els.facetToggle.addEventListener('click', () => { facetsCollapsed = !facetsCollapsed; render(); });
  els.selectAll.addEventListener('click', () => {
    const inputs = [...els.grid.querySelectorAll('[data-select]')];
    const clear = inputs.length > 0 && inputs.every((input) => selected.has(input.dataset.select));
    for (const input of inputs) {
      if (clear) selected.delete(input.dataset.select);
      else selected.add(input.dataset.select);
      updateSelectedCard(input);
    }
    lastSelectedKey = clear ? null : (inputs.at(-1)?.dataset.select || null);
    updateSelectionControls();
  });
  document.addEventListener('error', (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.dataset.imageCandidates) return;
    let candidates;
    try { candidates = JSON.parse(image.dataset.imageCandidates); } catch { candidates = []; }
    const nextIndex = Number(image.dataset.imageCandidateIndex || 0) + 1;
    const next = Array.isArray(candidates) ? candidates[nextIndex] : '';
    if (typeof next === 'string' && next) {
      image.dataset.imageCandidateIndex = String(nextIndex);
      image.src = next;
      return;
    }
    image.hidden = true;
    const fallback = image.nextElementSibling;
    if (fallback?.classList.contains('image-fallback')) fallback.hidden = false;
  }, true);
  document.addEventListener('keydown', (event) => {
    if (mode !== 'edit' || event.target.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    if (event.key === 'Delete' && selected.size) {
      event.preventDefault();
      removeSelectedParts();
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'a') return;
    const inputs = [...els.grid.querySelectorAll('[data-select]')];
    if (!inputs.length) return;
    event.preventDefault();
    inputs.forEach((input) => {
      selected.add(input.dataset.select);
      updateSelectedCard(input);
    });
    lastSelectedKey = inputs.at(-1)?.dataset.select || null;
    updateSelectionControls();
  });
  els.grid.addEventListener('dragstart', (event) => {
    if (mode !== 'edit') return;
    const card = event.target.closest('.part-card'); if (!card || !event.dataTransfer) return;
    const key = card.querySelector('[data-select]')?.dataset.select || card.dataset.partKey;
    if (!key) return;
    const keys = selected.has(key) ? [...selected] : [key];
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', JSON.stringify(keys));
    card.classList.add('dragging');
  });
  els.grid.addEventListener('dragend', (event) => event.target.closest('.part-card')?.classList.remove('dragging'));
  els.bagList.addEventListener('dragover', (event) => {
    const target = event.target.closest('[data-bag]');
    if (!target || target.dataset.bag === 'all' || target.dataset.bag === SPARES_FILTER_ID) return;
    event.preventDefault(); event.dataTransfer.dropEffect = 'move'; target.classList.add('drag-over');
  });
  els.bagList.addEventListener('dragleave', (event) => event.target.closest('[data-bag]')?.classList.remove('drag-over'));
  els.bagList.addEventListener('drop', (event) => {
    const target = event.target.closest('[data-bag]');
    if (!target || target.dataset.bag === 'all' || target.dataset.bag === SPARES_FILTER_ID) return;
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
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const card = event.target.closest('.part-card'); if (!card) return;
    const wasReadMode = mode === 'read';
    if (wasReadMode && event.target.closest('[data-count-action], .part-link-details summary, .part-links a')) return;
    if (!wasReadMode && event.target.closest('[data-select]')) return;
    const key = card.querySelector('[data-select]')?.dataset.select || card.dataset.partKey;
    if (!key) return;
    touchRangePointerId = event.pointerId;
    touchRangeOrigin = { x: event.clientX, y: event.clientY };
    touchRangeTimer = setTimeout(() => {
      touchRangeTimer = null;
      suppressedTouchClickKey = key;
      clearTimeout(suppressedTouchClickTimer);
      suppressedTouchClickTimer = setTimeout(() => { suppressedTouchClickKey = null; }, 1200);
      if (wasReadMode) enterEditWithSelectedPart(key);
      else togglePartSelection(key, true);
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
    const card = event.target.closest('.part-card');
    const key = card?.querySelector('[data-select]')?.dataset.select || card?.dataset.partKey;
    if (key && key === suppressedTouchClickKey) event.preventDefault();
  });
  els.grid.addEventListener('click', (event) => {
    const card = event.target.closest('.part-card'); if (!card) return;
    if (mode === 'read') {
      const control = event.target.closest('[data-count-action]');
      if (!control) return;
      const item = state.inventory.find((part) => part.key === control.dataset.countKey);
      if (item) updateCount(item, control.dataset.countAction, control.closest('.reading-card'));
      return;
    }
    if (event.target.closest('.part-link-details summary, .part-links a')) return;
    if (event.target.closest('[data-select]')) return;
    const key = card.querySelector('[data-select]')?.dataset.select || card.dataset.partKey;
    if (!key) return;
    if (suppressedTouchClickKey) {
      const suppress = key === suppressedTouchClickKey;
      clearTimeout(suppressedTouchClickTimer);
      suppressedTouchClickKey = null;
      if (suppress) { event.preventDefault(); return; }
    }
    event.preventDefault();
    togglePartSelection(key, event.shiftKey);
  });
  els.grid.addEventListener('change', (event) => {
    if (mode !== 'edit') return;
    const input = event.target.closest('[data-select]');
    if (!input) return;
    if (input.checked) selected.add(input.dataset.select);
    else selected.delete(input.dataset.select);
    lastSelectedKey = input.dataset.select;
    updateSelectedCard(input);
    updateSelectionControls();
  });
  els.grid.addEventListener('dblclick', (event) => {
    if (event.target.closest('.part-link-details summary, .part-links a')) return;
    const card = event.target.closest('.part-card');
    if (!card) return;
    if (mode === 'read') {
      if (event.target.closest('[data-count-action]')) return;
      const key = card.dataset.partKey;
      if (!key) return;
      event.preventDefault();
      enterEditWithSelectedPart(key);
      return;
    }
    if (mode !== 'edit') return;
    const key = card.querySelector('[data-select]')?.dataset.select;
    if (!key) return;
    event.preventDefault();
    togglePartSelection(key, false);
  });
  els.filter.addEventListener('input', render);
  const updateSortPreferences = () => {
    render();
    persistSortPreferences();
  };
  els.sort.addEventListener('change', updateSortPreferences);
  els.sortSecondary.addEventListener('change', updateSortPreferences);
  els.sortTertiary.addEventListener('change', updateSortPreferences);
  const finderDimensions = [
    { key: 'width', input: els.finderWidth, slider: els.finderWidthSlider, units: 'studs', max: 99 },
    { key: 'length', input: els.finderLength, slider: els.finderLengthSlider, units: 'studs', max: 99 },
    { key: 'height', input: els.finderHeight, slider: els.finderHeightSlider, units: 'plates', max: 99, equivalent: els.finderHeightBrickEquivalent },
  ];
  const finderDimensionsByKey = new Map(finderDimensions.map((dimension) => [dimension.key, dimension]));
  const syncFinderDimension = ({ input, slider, units, equivalent, max }) => {
    if (input.value !== '' && Number.isFinite(Number(input.value))) {
      input.value = String(Math.max(0, Math.min(max, Math.round(Number(input.value)))));
    }
    const value = Number(input.value || 0);
    slider.value = String(BrickPartFinder.valueToSlider(value, max));
    const progress = (Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min));
    slider.style.setProperty('--finder-progress', `${progress * 100}%`);
    input.max = String(max);
    slider.setAttribute('aria-valuetext', `${value} ${units}`);
    if (equivalent) equivalent.textContent = brickHeightEquivalent(value);
    const limitLabel = slider.parentElement.querySelector('[data-finder-limit]');
    if (limitLabel) limitLabel.textContent = units === 'plates' ? `${max} plates` : String(max);
  };
  finderDimensions.forEach((dimension) => {
    const { input, slider } = dimension;
    const sync = () => syncFinderDimension(dimension);
    input.addEventListener('input', () => { sync(); render(); });
    slider.addEventListener('input', () => {
      input.value = String(BrickPartFinder.sliderToValue(slider.value, dimension.max));
      sync();
      render();
    });
    sync();
  });
  els.finderFilterControls.addEventListener('click', (event) => {
    const surface = event.target.closest('[data-finder-surface]');
    if (surface) {
      finderSurface = finderSurface === surface.dataset.finderSurface ? '' : surface.dataset.finderSurface;
      render();
      return;
    }
    const geometry = event.target.closest('[data-finder-geometry]');
    if (geometry) {
      finderGeometry = finderGeometry === geometry.dataset.finderGeometry ? '' : geometry.dataset.finderGeometry;
      render();
    }
  });
  els.finderFilterControls.addEventListener('change', (event) => {
    const feature = event.target.closest('[data-finder-feature]');
    if (feature) {
      if (feature.checked) finderFeatures.add(feature.dataset.finderFeature);
      else finderFeatures.delete(feature.dataset.finderFeature);
    }
    render();
  });
  els.finderControls.addEventListener('click', (event) => {
    const button = event.target.closest('[data-finder-step]');
    if (!button) return;
    const dimension = finderDimensionsByKey.get(button.dataset.finderStep);
    if (!dimension) return;
    const currentValue = Number(dimension.input.value || 0);
    const value = Math.max(0, Math.min(dimension.max, currentValue + Number(button.dataset.step)));
    if (value === currentValue && !dimension.input.value) return;
    dimension.input.value = String(value);
    syncFinderDimension(dimension);
    render();
  });
  els.finderColorPalette.addEventListener('click', (event) => {
    const option = event.target.closest('[data-finder-color]');
    if (!option) return;
    finderColorKey = option.dataset.finderColor || '';
    render();
  });
  els.finderPreview.addEventListener('click', (event) => {
    if (!event.target.closest('.finder-brick-drawing')) return;
    els.finderColorSection.hidden = !els.finderColorSection.hidden;
    event.target.closest('.finder-brick-drawing').setAttribute('aria-expanded', String(!els.finderColorSection.hidden));
  });
  els.finderPreview.addEventListener('keydown', (event) => {
    if (!event.target.closest('.finder-brick-drawing') || (event.key !== 'Enter' && event.key !== ' ')) {
      return;
    }
    event.preventDefault();
    els.finderColorSection.hidden = !els.finderColorSection.hidden;
    event.target.closest('.finder-brick-drawing').setAttribute('aria-expanded', String(!els.finderColorSection.hidden));
  });
  els.closeFinderColors.addEventListener('click', () => {
    els.finderColorSection.hidden = true;
    els.finderPreview.querySelector('.finder-brick-drawing')?.setAttribute('aria-expanded', 'false');
  });
  els.clearFinder.addEventListener('click', () => { clearFinderCriteria(); render(); });
  els.toggleFinder.addEventListener('click', () => {
    finderCollapsed = !finderCollapsed;
    els.finderContent.hidden = finderCollapsed;
    els.toggleFinder.setAttribute('aria-expanded', String(!finderCollapsed));
    els.toggleFinder.setAttribute('aria-label', finderCollapsed ? 'Expand part finder' : 'Collapse part finder');
  });
  els.sortDirection.addEventListener('click', () => {
    sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    render();
    persistSortPreferences();
  });
  els.partsZoom.addEventListener('input', () => setPartsZoom(els.partsZoom.value));
  els.partsZoom.addEventListener('change', () => setPartsZoom(els.partsZoom.value, true));
  els.zoomOut.addEventListener('click', () => setPartsZoom(partsZoom - PARTS_ZOOM_STEP, true));
  els.zoomIn.addEventListener('click', () => setPartsZoom(partsZoom + PARTS_ZOOM_STEP, true));
  const setZoomPickerOpen = (open) => {
    els.partsZoom.closest('.parts-zoom').classList.toggle('is-open', open);
    els.zoomToggle.setAttribute('aria-expanded', String(open));
  };
  els.zoomToggle.addEventListener('click', () => {
    setZoomPickerOpen(els.zoomToggle.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('click', (event) => {
    if (!els.partsZoom.closest('.parts-zoom').contains(event.target)) setZoomPickerOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (els.zoomToggle.getAttribute('aria-expanded') === 'true') {
      event.preventDefault();
      setZoomPickerOpen(false);
      els.zoomToggle.focus();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (document.body.classList.contains('print-preview')) {
      event.preventDefault();
      history.back();
      return;
    }
    if (mode === 'edit') {
      event.preventDefault();
      els.modeToggle.checked = false;
      els.modeToggle.dispatchEvent(new Event('change'));
    }
  });
  els.assignBag.addEventListener('change', () => {
    if (els.assignBag.value !== '__create_bag__') return;
    els.assignBag.value = '';
    addBag();
  });
  els.assign.addEventListener('click', assignSelected);
  els.clearSelection.addEventListener('click', () => {
    selected.clear();
    lastSelectedKey = null;
    for (const input of els.grid.querySelectorAll('[data-select]')) updateSelectedCard(input);
    updateSelectionControls();
  });
  function openSettings() {
    syncSettingsForm();
    els.settingsDialog.showModal();
  }
  els.settingsButton.addEventListener('click', openSettings);
  els.configureApiKey.addEventListener('click', openSettings);
  els.provider.addEventListener('change', () => { const custom = els.provider.value === 'custom'; els.customFields.hidden = !custom; els.rebrickableFields.hidden = custom; });
  els.settingsForm.addEventListener('submit', async (event) => {
    if (event.submitter?.value !== 'save') return;
    event.preventDefault();
    settings = { provider: els.provider.value, apiKey: els.apiKey.value.trim(), apiUrl: els.apiUrl.value.trim(), customToken: els.customToken.value.trim() };
    persist(); els.settingsDialog.close();
    scheduleSetSuggestions(els.setNumber.value);
    setConnectionHint(connectionHintText());
    render();
    if (state.setId && hasConfiguredInventorySource() && state.inventory.some(isFallbackPartName)) {
      try {
        const enriched = await enrichImportedParts(state.setId, state.inventory);
        toast(`Settings saved. Part details loaded for ${enriched} of ${state.inventory.length} entries.`);
      } catch (error) {
        toast(`Settings saved, but part details could not be loaded: ${error.message || 'Check the API connection.'}`);
      }
    } else {
      toast('Settings saved.');
    }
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
  setConnectionHint(connectionHintText());
  render();
  window.addEventListener('hashchange', importQrFromLocation);
  importQrFromLocation();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch(() => {});
  }
})();
