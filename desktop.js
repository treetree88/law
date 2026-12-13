(() => {
  'use strict';

  const STORAGE_KEYS = {
    THEME: 'twlaw_theme_v1',
    FONT_SIZE: 'twlaw_desktop_font_size_v1',
    TABS: 'twlaw_desktop_tabs_v1',
    ACTIVE_TAB: 'twlaw_desktop_active_tab_v1',
    LEFT_OPEN: 'twlaw_desktop_left_open_v1',
    RIGHT_OPEN: 'twlaw_desktop_right_open_v1',
    LEFT_WIDTH: 'twlaw_desktop_left_w_v1',
    RIGHT_WIDTH: 'twlaw_desktop_right_w_v1',
    NAV_LAYOUT: 'twlaw_desktop_nav_layout_v1',
    PINNED_PCODES: 'twlaw_pinned_pcodes_v1',
    LAW_COLORS: 'twlaw_law_colors_v1',
    LAST_BACKUP_AT: 'twlaw_last_backup_at_v1',
    BACKUP_DISMISS_UNTIL: 'twlaw_backup_dismiss_until_v1',
    HL_PALETTE: 'twlaw_hl_palette_v1'
  };

  const LAW_COLOR_PRESETS = [
    { id: 'blue', label: '藍色', hex: '#0a66ff' },
    { id: 'red', label: '紅色', hex: '#dc2626' },
    { id: 'amber', label: '黃色', hex: '#d97706' },
    { id: 'emerald', label: '綠色', hex: '#059669' },
    { id: 'purple', label: '紫色', hex: '#7c3aed' },
    { id: 'teal', label: '青色', hex: '#0d9488' },
    { id: 'pink', label: '粉色', hex: '#db2777' }
  ];

  const LAW_COLOR_MAP = {
    blue: '#0a66ff',
    red: '#dc2626',
    amber: '#d97706',
    emerald: '#059669',
    purple: '#7c3aed',
    teal: '#0d9488',
    pink: '#db2777'
  };

  const DEFAULT_HL_PALETTE = {
    yellow: { label: '重點', color: '#facc15' },
    red: { label: '要件', color: '#f87171' },
    blue: { label: '爭點', color: '#60a5fa' },
    green: { label: '實務', color: '#4ade80' }
  };

  const HL_COLOR_ORDER = ['yellow', 'red', 'blue', 'green'];
  const HL_COLORS = {
    yellow: { label: '重點', full: '重點', color: '#facc15' },
    red: { label: '要件', full: '要件', color: '#f87171' },
    blue: { label: '爭點', full: '爭點', color: '#60a5fa' },
    green: { label: '實務', full: '實務', color: '#4ade80' }
  };

  const state = {
    version: null,
    coreLaws: [],
    extraLawsMap: new Map(),
    lawsByPcode: new Map(),
    lawIndex: [],
    lawIndexMap: new Map(),
    lawLookup: new Map(),
    interps: [],
    interpsById: new Map(),
    bookmarksMap: new Map(),
    highlightsByTarget: new Map(),
    highlightsById: new Map(),
    reasonsIndex: null,
    reasonsByPcode: new Map(),
    reasonsLoading: new Set(),
    expandedReasons: new Set(),
    pinnedPcodes: [],
    lawColors: {},

    section: 'laws',
    tabs: [],
    activeTabId: null,
    lastTabByKind: { laws: null, interps: null },

    theme: 'auto',
    fontSize: 16,
    leftOpen: true,
    rightOpen: true,
    navLayout: 'grid', // 'grid' (2x2) | 'list' (4x1)
    rightMode: 'ref', // 'ref' | 'note'
    refStack: [],
    activeNoteTarget: null, // { kind, id, pcode, lawName, articleNo, interpId, caseNo, title, snippet }

    chapterAnchors: [],
    railMilestones: [],
    railDragging: false,
    inLawFilter: '',

    bookmarkFilter: 'all',
    bookmarkHlColor: 'all',
    bookmarkSearch: '',
    extraFilter: 'all',
    extraCategoryFilter: 'all',
    extraHideAbandoned: true,
    extraSearch: '',
    extraLimit: 80,

    searchHits: [],
    searchSelectedIdx: -1,
    searchQuery: '',

    pendingSelection: null,
    pendingRemoveHlId: null,
    pendingFlashHlId: null,
    dataReady: false
  };

  const dom = {
    toggleLeft: document.getElementById('d-toggle-left'),
    sidebar: document.getElementById('d-sidebar'),
    resizerLeft: document.getElementById('d-resizer-left'),
    resizerRight: document.getElementById('d-resizer-right'),
    versionBadge: document.getElementById('d-version-badge'),
    searchForm: document.getElementById('d-global-search-form'),
    searchInput: document.getElementById('d-global-search-input'),
    searchClear: document.getElementById('d-search-clear'),
    searchPopover: document.getElementById('d-search-popover'),
    searchSummary: document.getElementById('d-search-summary'),
    searchResults: document.getElementById('d-search-results'),
    searchClose: document.getElementById('d-search-close'),
    settingsBtn: document.getElementById('d-settings-btn'),
    settingsOverlay: document.getElementById('d-settings-overlay'),
    settingsClose: document.getElementById('d-settings-close'),
    themeButtons: Array.from(document.querySelectorAll('#d-theme-segmented button')),
    fontDec: document.getElementById('d-font-dec'),
    fontInc: document.getElementById('d-font-inc'),
    fontRange: document.getElementById('d-font-range'),
    fontVal: document.getElementById('d-font-val'),
    settingsDataInfo: document.getElementById('d-settings-data-info'),
    forceUpdate: document.getElementById('d-force-update'),
    toggleRight: document.getElementById('d-toggle-right'),
    navList: document.getElementById('d-nav-list'),
    navLayoutToggle: document.getElementById('d-nav-layout-toggle'),
    navItems: Array.from(document.querySelectorAll('.d-nav-item')),
    navBmCount: document.getElementById('d-nav-bm-count'),
    sidebarDynamic: document.getElementById('d-sidebar-dynamic'),
    tabsBar: document.getElementById('d-tabs-bar'),
    tabsPinned: document.getElementById('d-tabs-pinned'),
    tabsScroll: document.getElementById('d-tabs-scroll'),
    centerPane: document.getElementById('d-center-pane'),
    readProgress: document.getElementById('d-read-progress'),
    readProgressFill: document.getElementById('d-read-progress-fill'),
    chapterRail: document.getElementById('d-chapter-rail'),
    chapterRailBubble: document.getElementById('d-chapter-rail-bubble'),
    centerScroll: document.getElementById('d-center-scroll'),
    mainContent: document.getElementById('d-main-content'),
    rightPanel: document.getElementById('d-right-panel'),
    rightTabs: Array.from(document.querySelectorAll('.d-right-tab')),
    rightClose: document.getElementById('d-right-close'),
    rightCollapseBtn: document.getElementById('d-right-collapse-btn'),
    rightBody: document.getElementById('d-right-body'),
    hlPopover: document.getElementById('d-highlight-popover'),
    hlAddGroup: document.getElementById('d-hl-add-group'),
    hlConfig: document.getElementById('d-hl-config'),
    hlRemove: document.getElementById('d-hl-remove'),
    hlSettingsSection: document.getElementById('d-hl-settings-section'),
    hlEditorList: document.getElementById('d-hl-editor-list'),
    hlResetColors: document.getElementById('d-hl-reset-colors'),
    settingsLawColorGroup: document.getElementById('d-settings-law-color-group'),
    settingsLawColorLabel: document.getElementById('d-settings-law-color-label'),
    settingsLawColorSwatches: document.getElementById('d-settings-law-color-swatches'),
    toast: document.getElementById('d-toast')
  };

  // =========================================================================
  // 基礎工具與外觀偏好
  // =========================================================================
  let toastTimer = null;
  function showToast(msg, ms = 2400) {
    dom.toast.textContent = msg;
    dom.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), ms);
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
    dom.themeButtons?.forEach((btn) => btn.classList.toggle('active', btn.dataset.themeVal === theme));
  }

  function applyFontSize(size) {
    const clamped = Math.min(24, Math.max(13, Number(size) || 16));
    state.fontSize = clamped;
    document.documentElement.style.setProperty('--article-font-size', `${clamped}px`);
    if (dom.fontVal) dom.fontVal.textContent = `${clamped}px`;
    if (dom.fontRange) dom.fontRange.value = String(clamped);
    localStorage.setItem(STORAGE_KEYS.FONT_SIZE, String(clamped));
    requestAnimationFrame(() => layoutDesktopRailMilestones());
  }

  function applySavedPanelWidths() {
    const lw = Number(localStorage.getItem(STORAGE_KEYS.LEFT_WIDTH) || '0');
    const rw = Number(localStorage.getItem(STORAGE_KEYS.RIGHT_WIDTH) || '0');
    if (lw >= 180 && lw <= 460) {
      document.documentElement.style.setProperty('--left-sidebar-w', `${lw}px`);
    }
    if (rw >= 240 && rw <= 640) {
      document.documentElement.style.setProperty('--right-panel-w', `${rw}px`);
    }
  }

  function setNavLayout(layout) {
    const mode = layout === 'list' ? 'list' : 'grid';
    state.navLayout = mode;
    dom.navList?.classList.toggle('is-grid', mode === 'grid');
    if (dom.navLayoutToggle) {
      dom.navLayoutToggle.textContent = mode === 'grid' ? '☰ 清單' : '⊞ 2×2';
      dom.navLayoutToggle.title = mode === 'grid' ? '切換為直向清單模式' : '切換為 2×2 精簡宮格模式';
    }
    localStorage.setItem(STORAGE_KEYS.NAV_LAYOUT, mode);
  }

  function setLeftSidebarOpen(open) {
    state.leftOpen = Boolean(open);
    dom.sidebar?.classList.toggle('hidden', !state.leftOpen);
    dom.toggleLeft?.classList.toggle('active', state.leftOpen);
    localStorage.setItem(STORAGE_KEYS.LEFT_OPEN, state.leftOpen ? '1' : '0');
    requestAnimationFrame(() => layoutDesktopRailMilestones());
  }

  function setRightPanelOpen(open) {
    state.rightOpen = Boolean(open);
    dom.rightPanel.classList.toggle('hidden', !state.rightOpen);
    dom.resizerRight?.classList.toggle('hidden', !state.rightOpen);
    dom.toggleRight.classList.toggle('active', state.rightOpen);
    localStorage.setItem(STORAGE_KEYS.RIGHT_OPEN, state.rightOpen ? '1' : '0');
    syncActiveReasonButtons();
    requestAnimationFrame(() => layoutDesktopRailMilestones());
  }

  function hexToRgba(hex, alpha) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec((hex || '').trim());
    if (!m) return `rgba(250, 204, 21, ${alpha})`;
    return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
  }

  function applyHighlightPaletteToUI() {
    const root = document.documentElement.style;
    for (const slot of HL_COLOR_ORDER) {
      const cfg = HL_COLORS[slot] || DEFAULT_HL_PALETTE[slot];
      root.setProperty(`--hl-${slot}-dot`, cfg.color);
      root.setProperty(`--hl-${slot}-bg`, hexToRgba(cfg.color, 0.28));
      root.setProperty(`--hl-${slot}-border`, hexToRgba(cfg.color, 0.72));
      const popBtn = dom.hlAddGroup?.querySelector(`[data-hl-color="${slot}"] .hl-btn-text`);
      if (popBtn) popBtn.textContent = cfg.label;
    }
  }

  function loadHighlightPalette() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.HL_PALETTE) || 'null');
    } catch (_) {}
    for (const slot of HL_COLOR_ORDER) {
      const def = DEFAULT_HL_PALETTE[slot];
      const item = saved && saved[slot] ? saved[slot] : def;
      const color = /^#[0-9a-fA-F]{6}$/.test(item.color || '') ? item.color : def.color;
      const label = (item.label || def.label).trim().slice(0, 6) || def.label;
      HL_COLORS[slot] = { label, full: label, color };
    }
    applyHighlightPaletteToUI();
  }

  function saveHighlightPalette() {
    const out = {};
    for (const slot of HL_COLOR_ORDER) {
      out[slot] = { label: HL_COLORS[slot].label, color: HL_COLORS[slot].color };
    }
    localStorage.setItem(STORAGE_KEYS.HL_PALETTE, JSON.stringify(out));
    applyHighlightPaletteToUI();
  }

  function renderHlColorModal() {
    if (!dom.hlEditorList) return;
    dom.hlEditorList.innerHTML = HL_COLOR_ORDER.map((slot) => {
      const cfg = HL_COLORS[slot];
      return `
        <div class="d-hl-editor-row">
          <input class="d-hl-color-picker" type="color" value="${cfg.color}" data-hl-edit-color="${slot}" aria-label="${TwLawParser.escapeHtml(cfg.label)} 顏色" />
          <input class="d-hl-label-input" type="text" maxlength="6" value="${TwLawParser.escapeHtml(cfg.label)}" data-hl-edit-label="${slot}" aria-label="標籤名稱" />
          <div class="d-hl-preview-sample"><mark class="user-hl" data-hl-color="${slot}">條文重點預覽</mark></div>
        </div>
      `;
    }).join('');
  }

  function renderLawColorSwatchesHtml(pcode) {
    const cur = getLawColor(pcode);
    return LAW_COLOR_PRESETS.map(
      (c) => `
      <button type="button" class="d-color-dot ${cur === c.id ? 'active' : ''}"
        style="background:${c.hex};"
        data-set-law-color="${c.id}"
        data-color-pcode="${TwLawParser.escapeHtml(pcode)}"
        title="${c.label}"
        aria-label="${c.label}"></button>
    `
    ).join('');
  }

  function setLawColor(pcode, colorId) {
    if (!pcode) return;
    if (colorId === 'blue') {
      delete state.lawColors[pcode];
    } else {
      state.lawColors[pcode] = colorId;
    }
    localStorage.setItem(STORAGE_KEYS.LAW_COLORS, JSON.stringify(state.lawColors));
    applyActiveLawColor();
    renderNavAndTabs();
    renderSidebarDynamic();
    if (state.section === 'laws' && getActiveTab()?.mode === 'home') {
      renderLawHome();
    }
  }

  function applyActiveLawColor() {
    const tab = getActiveTab();
    if (state.section === 'laws' && tab && tab.kind === 'laws' && tab.mode === 'law' && tab.pcode) {
      const color = getLawColor(tab.pcode);
      dom.centerPane?.setAttribute('data-law-color', color);
      dom.sidebar?.setAttribute('data-law-color', color);
    } else {
      dom.centerPane?.removeAttribute('data-law-color');
      dom.sidebar?.removeAttribute('data-law-color');
    }
  }

  function openSettingsModal(scrollToHighlights = false) {
    hideHighlightPopover();
    updateVersionUI();
    renderHlColorModal();
    const tab = getActiveTab();
    if (state.section === 'laws' && tab && tab.kind === 'laws' && tab.mode === 'law' && tab.pcode && dom.settingsLawColorGroup) {
      const law = state.lawsByPcode.get(tab.pcode);
      if (dom.settingsLawColorLabel) dom.settingsLawColorLabel.textContent = `「${law ? law.name : '本法'}」色彩標籤`;
      if (dom.settingsLawColorSwatches) dom.settingsLawColorSwatches.innerHTML = renderLawColorSwatchesHtml(tab.pcode);
      dom.settingsLawColorGroup.classList.remove('hidden');
    } else {
      dom.settingsLawColorGroup?.classList.add('hidden');
    }
    dom.settingsOverlay?.classList.remove('hidden');
    if (scrollToHighlights && dom.hlSettingsSection) {
      requestAnimationFrame(() => dom.hlSettingsSection.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }
  }

  function closeSettingsModal() {
    dom.settingsOverlay?.classList.add('hidden');
  }

  function initPreferences() {
    applyTheme(localStorage.getItem(STORAGE_KEYS.THEME) || 'auto');
    applyFontSize(localStorage.getItem(STORAGE_KEYS.FONT_SIZE) || 16);
    applySavedPanelWidths();
    loadHighlightPalette();
    setNavLayout(localStorage.getItem(STORAGE_KEYS.NAV_LAYOUT) || 'grid');
    const savedLeft = localStorage.getItem(STORAGE_KEYS.LEFT_OPEN);
    setLeftSidebarOpen(savedLeft === null ? window.innerWidth > 760 : savedLeft === '1');
    const savedRight = localStorage.getItem(STORAGE_KEYS.RIGHT_OPEN);
    setRightPanelOpen(savedRight === null ? window.innerWidth > 960 : savedRight === '1');
    try {
      const pins = JSON.parse(localStorage.getItem(STORAGE_KEYS.PINNED_PCODES) || '[]');
      if (Array.isArray(pins)) state.pinnedPcodes = pins;
    } catch (_) {}
    try {
      const colors = JSON.parse(localStorage.getItem(STORAGE_KEYS.LAW_COLORS) || '{}');
      if (colors && typeof colors === 'object') state.lawColors = colors;
    } catch (_) {}
  }

  function getLawColor(pcode) {
    return state.lawColors[pcode] || 'blue';
  }

  function getPinnedPcodes() {
    if (state.pinnedPcodes && state.pinnedPcodes.length > 0) {
      return state.pinnedPcodes.filter((p) => state.lawsByPcode.has(p) || state.lawIndexMap.has(p));
    }
    return state.coreLaws.map((l) => l.pcode);
  }

  function formatVersionTime(ver) {
    const raw = ver?.updated_at_taipei || ver?.updated_at_utc || ver?.updated_at || '';
    if (!raw) return '未知';
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return raw;
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}/${pad(dt.getMonth() + 1)}/${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  function updateVersionUI() {
    const ver = state.version;
    const lawCount = state.lawIndex.length || state.coreLaws.length;
    const interpCount = state.interps.length;
    const verTime = ver ? formatVersionTime(ver) : '';
    dom.versionBadge.textContent = ver
      ? `v${ver.version}（${verTime}）· ${lawCount} 法 / ${interpCount} 釋`
      : `${lawCount} 法 / ${interpCount} 釋`;
    if (dom.settingsDataInfo && ver) {
      dom.settingsDataInfo.textContent =
        `目前版本：v${ver.version}（${verTime}）\n` +
        `法規資料基準日：${ver.law_dataset_update_date || '-'}\n` +
        `已快取核心法典 ${state.coreLaws.length} 部、擴充法規 ${state.extraLawsMap.size} 部、釋字/憲判 ${interpCount} 筆。`;
    }
    dom.navBmCount.textContent = String(state.bookmarksMap.size + state.highlightsById.size);
  }

  // =========================================================================
  // 法規分類、搜尋權重與母法／細則配對
  // =========================================================================
  function classifyLawItem(item) {
    const name = (item?.name || '').trim();
    if (/施行細則$|細則$/.test(name)) return 'detail';
    if (/(?:辦法|規則|標準|準則|綱要|要點|作業程序|注意事項|收費標準)$/.test(name)) return 'order';
    if (/(?:法|律|條例|通則|憲法|增修條文)$/.test(name)) return 'statute';
    return 'order';
  }

  function lawTypeLabel(type) {
    if (type === 'statute') return '法律';
    if (type === 'detail') return '施行細則';
    return '辦法規則';
  }

  function scoreLawMatch(item, qLower) {
    const name = (item?.name || '').toLowerCase();
    const type = classifyLawItem(item);
    let score = 0;
    if (item.is_core) score += 450;
    if (!item.abandoned) score += 220;
    if (type === 'statute') score += 140;
    else if (type === 'detail') score += 100;
    else score += 25;
    if (qLower) {
      if (name === qLower) score += 350;
      else if (name.startsWith(qLower)) score += 200;
      else if (name.includes(qLower)) score += 80;
    }
    score -= Math.min(40, name.length * 0.6);
    return score;
  }

  function findRelatedLawPair(law) {
    if (!law || !law.name) return null;
    const name = law.name.trim();
    const activeMatch = (targetName) =>
      state.lawIndex.find((x) => x.name === targetName && !x.abandoned) ||
      state.lawIndex.find((x) => x.name === targetName);

    if (name.endsWith('施行細則')) {
      const parentName = name.slice(0, -4);
      const found = activeMatch(parentName) || activeMatch('中華民國' + parentName);
      if (found && found.pcode !== law.pcode) return { role: '母法', law: found };
    } else if (name.endsWith('施行法')) {
      const parentName = name.slice(0, -3);
      const found = activeMatch(parentName) || activeMatch('中華民國' + parentName);
      if (found && found.pcode !== law.pcode) return { role: '母法', law: found };
    } else {
      const bare = name.replace(/^中華民國/, '');
      for (const cand of [`${name}施行細則`, `${bare}施行細則`, `${name}施行法`, `${bare}施行法`]) {
        const found = activeMatch(cand);
        if (found && found.pcode !== law.pcode) {
          return { role: found.name.endsWith('施行法') ? '施行法' : '施行細則', law: found };
        }
      }
    }
    return null;
  }

  // =========================================================================
  // 資料載入與雲端更新（與手機版共用 IndexedDB twLawPWA）
  // =========================================================================
  async function fetchJson(url, bustCache = false) {
    const finalUrl = bustCache ? `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}` : url;
    const res = await fetch(finalUrl, { cache: bustCache ? 'no-store' : 'default' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function rebuildIndexes() {
    state.lawsByPcode.clear();
    state.lawIndexMap.clear();
    state.interpsById.clear();

    for (const item of state.lawIndex) state.lawIndexMap.set(item.pcode, item);
    for (const law of state.coreLaws) state.lawsByPcode.set(law.pcode, law);
    for (const [pcode, law] of state.extraLawsMap.entries()) {
      if (!state.lawsByPcode.has(pcode)) state.lawsByPcode.set(pcode, law);
    }
    for (const it of state.interps) state.interpsById.set(it.id, it);
    state.lawLookup = TwLawParser.buildLawLookup(state.lawIndex);
  }

  function rebuildHighlightsIndex(list) {
    state.highlightsByTarget.clear();
    state.highlightsById.clear();
    for (const hl of list) {
      state.highlightsById.set(hl.id, hl);
      if (!state.highlightsByTarget.has(hl.targetKey)) {
        state.highlightsByTarget.set(hl.targetKey, []);
      }
      state.highlightsByTarget.get(hl.targetKey).push(hl);
    }
  }

  async function loadReasonsIndexBestEffort() {
    try {
      const cached = await TwLawDB.getDataset('reasons_index');
      if (cached && cached.laws) state.reasonsIndex = cached;
    } catch (_) {}
    try {
      const remote = await fetchJson('./data/reasons/index.json', false);
      if (remote && remote.laws) {
        state.reasonsIndex = remote;
        await TwLawDB.putDataset('reasons_index', remote);
      }
    } catch (_) {}
  }

  async function ensureLawReasonsLoaded(pcode) {
    if (state.reasonsByPcode.has(pcode)) return state.reasonsByPcode.get(pcode);
    if (!state.reasonsIndex?.laws?.[pcode]) return null;
    try {
      const cached = await TwLawDB.getLawReasons(pcode);
      if (cached && cached.articles) {
        state.reasonsByPcode.set(pcode, cached);
        return cached;
      }
    } catch (_) {}
    try {
      const doc = await fetchJson(`./data/reasons/${pcode}.json`, false);
      if (doc && doc.articles) {
        state.reasonsByPcode.set(pcode, doc);
        await TwLawDB.putLawReasons(doc);
        return doc;
      }
    } catch (_) {}
    return null;
  }

  async function ensureLawLoaded(pcode) {
    if (state.lawsByPcode.has(pcode)) return state.lawsByPcode.get(pcode);
    showToast('正在下載法規以供離線閱讀...');
    const law = await fetchJson(`./data/extra_laws/${pcode}.json`, false);
    await TwLawDB.putExtraLaw(law);
    state.extraLawsMap.set(pcode, law);
    state.lawsByPcode.set(pcode, law);
    updateVersionUI();
    showToast(`已下載「${law.name}」並存入本機離線庫`);
    return law;
  }

  function isRemoteDataNewer(localVer, remoteVer) {
    if (!localVer) return true;
    if (remoteVer.version !== localVer.version) return true;
    if ((remoteVer.updated_at_utc || '') !== (localVer.updated_at_utc || '')) return true;
    if ((remoteVer.law_dataset_update_date || '') !== (localVer.law_dataset_update_date || '')) return true;
    const lc = localVer.checksums || {};
    const rc = remoteVer.checksums || {};
    return Object.keys(rc).some((k) => rc[k] !== lc[k]);
  }

  async function checkCloudUpdates(manual = false) {
    try {
      const remoteVer = await fetchJson('./data/version.json', true);
      if (isRemoteDataNewer(state.version, remoteVer)) {
        const hadOld = Boolean(state.version);
        const sameVersion = hadOld && remoteVer.version === state.version.version;
        if (hadOld) showToast(sameVersion ? '偵測到最新法條資料，正在同步...' : '偵測到新法規版本，正在同步...');
        const [coreDoc, interpDoc, indexDoc] = await Promise.all([
          fetchJson('./data/core_laws.json', true),
          fetchJson('./data/interpretations.json', true),
          fetchJson('./data/law_index.json', true)
        ]);
        state.coreLaws = coreDoc.laws || [];
        state.interps = interpDoc.items || [];
        state.lawIndex = indexDoc.laws || [];
        state.version = remoteVer;
        state.dataReady = true;
        await Promise.all([
          TwLawDB.putDataset('core_laws', coreDoc),
          TwLawDB.putDataset('interpretations', interpDoc),
          TwLawDB.putDataset('law_index', indexDoc),
          TwLawDB.putDataset('version', remoteVer)
        ]);
        await loadReasonsIndexBestEffort();
        rebuildIndexes();
        updateVersionUI();
        renderAll();
        if (!hadOld) showToast('離線法規資料庫載入完成');
        else if (sameVersion) showToast(`已同步最新法條資料（更新時間：${formatVersionTime(remoteVer)}）`, 3200);
        else showToast(`已更新至 v${remoteVer.version}`);
      } else if (manual) {
        showToast(`已是最新版本 v${remoteVer.version}（更新時間：${formatVersionTime(remoteVer)}）`, 3200);
      }
    } catch (err) {
      if (manual) showToast('目前無法連線至雲端，使用離線快取中');
    }
  }

  async function initData() {
    const [cachedVersion, cachedCore, cachedInterps, cachedIndex, cachedExtraList, bookmarks, highlights, cachedReasonsIdx] =
      await Promise.all([
        TwLawDB.getDataset('version'),
        TwLawDB.getDataset('core_laws'),
        TwLawDB.getDataset('interpretations'),
        TwLawDB.getDataset('law_index'),
        TwLawDB.getAllExtraLaws(),
        TwLawDB.getAllBookmarks(),
        TwLawDB.getAllHighlights(),
        TwLawDB.getDataset('reasons_index')
      ]);

    if (cachedReasonsIdx && cachedReasonsIdx.laws) state.reasonsIndex = cachedReasonsIdx;
    for (const law of cachedExtraList) state.extraLawsMap.set(law.pcode, law);
    for (const bm of bookmarks) state.bookmarksMap.set(bm.id, bm);
    rebuildHighlightsIndex(highlights);

    if (cachedCore && cachedInterps && cachedIndex && cachedVersion) {
      state.version = cachedVersion;
      state.coreLaws = cachedCore.laws || [];
      state.interps = cachedInterps.items || [];
      state.lawIndex = cachedIndex.laws || [];
      state.dataReady = true;
      rebuildIndexes();
      updateVersionUI();
      renderAll();
      loadReasonsIndexBestEffort().then(() => renderAll());
      checkCloudUpdates(false);
    } else {
      dom.mainContent.innerHTML = '<div class="d-empty">首次啟動正在下載法規與釋字資料庫，請稍候...</div>';
      await checkCloudUpdates(false);
      await loadReasonsIndexBestEffort();
      state.dataReady = Boolean(state.coreLaws.length || state.interps.length);
      renderAll();
    }
  }

  // =========================================================================
  // 獨立電腦版多分頁管理（與手機版分頁分開儲存）
  // =========================================================================
  function createTabId() {
    return 'dtab_' + Math.random().toString(36).slice(2, 9);
  }

  function makeHomeTab() {
    return { id: 'dtab_home', kind: 'laws', mode: 'home', title: '首頁', isHomePinned: true, pcode: null, activeArticleNo: null, highlightQuery: '', scrollTop: 0 };
  }

  function makeInterpHomeTab() {
    return { id: 'dtab_interp_home', kind: 'interps', mode: 'list', title: '首頁', isHomePinned: true, interpId: null, interpTypeFilter: 'all', interpFilterText: '', interpLimit: 50, scrollTop: 0 };
  }

  function loadTabs() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.TABS) || '[]');
      const savedActive = localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB);
      if (Array.isArray(saved) && saved.length > 0) {
        state.tabs = saved;
        if (!state.tabs.some((t) => t.id === 'dtab_home')) state.tabs.unshift(makeHomeTab());
        if (!state.tabs.some((t) => t.id === 'dtab_interp_home')) state.tabs.push(makeInterpHomeTab());
        state.activeTabId = state.tabs.some((t) => t.id === savedActive) ? savedActive : 'dtab_home';
        state.lastTabByKind = { laws: 'dtab_home', interps: 'dtab_interp_home' };
        for (const t of state.tabs) {
          if (t.id === state.activeTabId) state.lastTabByKind[t.kind] = t.id;
        }
        const active = getActiveTab();
        if (active) state.section = active.kind;
        return;
      }
    } catch (_) {}
    const t1 = makeHomeTab();
    const t2 = makeInterpHomeTab();
    state.tabs = [t1, t2];
    state.activeTabId = t1.id;
    state.lastTabByKind = { laws: t1.id, interps: t2.id };
  }

  function persistTabs() {
    try {
      localStorage.setItem(STORAGE_KEYS.TABS, JSON.stringify(state.tabs));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TAB, state.activeTabId || '');
    } catch (_) {}
  }

  function getActiveTab() {
    return state.tabs.find((t) => t.id === state.activeTabId) || state.tabs[0];
  }

  function saveActiveScroll() {
    const tab = getActiveTab();
    if (tab && (state.section === 'laws' || state.section === 'interps')) {
      tab.scrollTop = dom.centerScroll.scrollTop || 0;
      persistTabs();
    }
  }

  function switchToTab(tabId, flashArticleNo = null) {
    saveActiveScroll();
    hideHighlightPopover();
    const tab = state.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    state.activeTabId = tab.id;
    state.lastTabByKind[tab.kind] = tab.id;
    state.section = tab.kind;
    state.inLawFilter = '';
    persistTabs();
    renderAll(flashArticleNo);
  }

  function closeTab(tabId) {
    if (tabId === 'dtab_home' || tabId === 'dtab_interp_home') return;
    const idx = state.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const closedKind = state.tabs[idx].kind;
    const wasActive = state.activeTabId === tabId;
    state.tabs.splice(idx, 1);
    if (wasActive) {
      const sameKind = state.tabs.filter((t) => t.kind === closedKind);
      const fallback = sameKind[sameKind.length - 1] || state.tabs.find((t) => t.id === (closedKind === 'interps' ? 'dtab_interp_home' : 'dtab_home')) || state.tabs[0];
      state.activeTabId = fallback.id;
      state.section = fallback.kind;
      state.lastTabByKind[fallback.kind] = fallback.id;
    }
    persistTabs();
    renderAll();
  }

  async function openLawInTab(pcode, articleNo = null, highlightQuery = '', forceNewTab = false) {
    try {
      const law = await ensureLawLoaded(pcode);
      if (articleNo && !(law.articles || []).some((a) => a.type === 'A' && a.no === articleNo)) {
        showToast(`「${law.name}」找不到 ${articleNo}`);
        return;
      }
      const shortTitle = law.name.replace(/^中華民國/, '') + (articleNo ? ' ' + articleNo.replace(/^第\s*/, '§').replace(/\s*條$/, '') : '');
      const existing = !forceNewTab && state.tabs.find((t) => t.kind === 'laws' && t.mode === 'law' && t.pcode === law.pcode);
      if (existing) {
        existing.title = shortTitle;
        existing.activeArticleNo = articleNo;
        existing.highlightQuery = highlightQuery;
        switchToTab(existing.id, articleNo);
        return;
      }
      saveActiveScroll();
      const tab = {
        id: createTabId(),
        kind: 'laws',
        mode: 'law',
        pcode: law.pcode,
        title: shortTitle,
        activeArticleNo: articleNo,
        highlightQuery,
        scrollTop: 0
      };
      state.tabs.push(tab);
      state.activeTabId = tab.id;
      state.lastTabByKind.laws = tab.id;
      state.section = 'laws';
      state.inLawFilter = '';
      persistTabs();
      renderAll(articleNo);
    } catch (_) {
      showToast('無法載入該法規，請檢查網路連線');
    }
  }

  function openInterpInTab(interpId, highlightQuery = '', forceNewTab = false) {
    const item = state.interpsById.get(interpId);
    if (!item) {
      showToast(`找不到「${interpId}」`);
      return;
    }
    const shortTitle = item.case_no.replace('年憲判字第', '憲判').replace('號', '');
    const existing = !forceNewTab && state.tabs.find((t) => t.kind === 'interps' && t.mode === 'detail' && t.interpId === item.id);
    if (existing) {
      existing.title = shortTitle;
      existing.highlightQuery = highlightQuery;
      switchToTab(existing.id);
      return;
    }
    saveActiveScroll();
    const tab = {
      id: createTabId(),
      kind: 'interps',
      mode: 'detail',
      interpId: item.id,
      title: shortTitle,
      highlightQuery,
      scrollTop: 0
    };
    state.tabs.push(tab);
    state.activeTabId = tab.id;
    state.lastTabByKind.interps = tab.id;
    state.section = 'interps';
    persistTabs();
    renderAll();
  }

  function switchSection(section) {
    saveActiveScroll();
    hideHighlightPopover();
    if (section === state.section && (section === 'laws' || section === 'interps')) {
      const homeId = section === 'interps' ? 'dtab_interp_home' : 'dtab_home';
      if (state.activeTabId !== homeId) {
        switchToTab(homeId);
      } else {
        dom.centerScroll.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    state.section = section;
    if (section === 'laws' || section === 'interps') {
      const candId = state.lastTabByKind[section] || (section === 'interps' ? 'dtab_interp_home' : 'dtab_home');
      const cand = state.tabs.find((t) => t.id === candId && t.kind === section) || state.tabs.find((t) => t.kind === section);
      if (cand) state.activeTabId = cand.id;
      persistTabs();
    }
    renderAll();
  }

  // =========================================================================
  // 渲染：分頁列 & 左側動態區（編章節目錄樹 / 置頂法典快選）
  // =========================================================================
  function renderNavAndTabs() {
    dom.navItems.forEach((btn) => btn.classList.toggle('active', btn.dataset.section === state.section));
    updateVersionUI();

    const showTabs = state.section === 'laws' || state.section === 'interps';
    dom.tabsBar.classList.toggle('hidden', !showTabs);
    if (!showTabs) return;

    const currentKind = state.section === 'interps' ? 'interps' : 'laws';
    const pinnedId = currentKind === 'interps' ? 'dtab_interp_home' : 'dtab_home';
    const pinnedTab = state.tabs.find((t) => t.id === pinnedId);

    dom.tabsPinned.innerHTML = pinnedTab
      ? `<div class="d-tab d-tab-home ${pinnedTab.id === state.activeTabId ? 'active' : ''}" role="tab" data-tab-id="${pinnedTab.id}">首頁</div>`
      : '';

    const others = state.tabs.filter((t) => t.kind === currentKind && t.id !== pinnedId);
    dom.tabsScroll.innerHTML = others
      .map((t) => {
        const isActive = t.id === state.activeTabId;
        // 釋字/憲判分頁不顯示色點（v26.4.0 需求）
        const dotHtml =
          t.kind === 'laws'
            ? `<span class="d-tab-dot" ${t.pcode ? `data-law-color="${getLawColor(t.pcode)}"` : ''}></span>`
            : '';
        return `
          <div class="d-tab ${isActive ? 'active' : ''}" role="tab" data-tab-id="${t.id}" title="${TwLawParser.escapeHtml(t.title)}（可按住拖曳排序）">
            ${dotHtml}
            <span>${TwLawParser.escapeHtml(t.title)}</span>
            <button class="d-tab-close" type="button" data-close-tab="${t.id}" aria-label="關閉分頁">✕</button>
          </div>
        `;
      })
      .join('');
  }

  function buildChapterAnchors(law) {
    const articles = law.articles || [];
    const anchors = [];
    const stack = { bian: '', zhang: '', jie: '' };

    articles.forEach((item, idx) => {
      if (item.type !== 'C') return;
      const text = (item.content || '').trim();
      let level = 'zhang';
      if (/^第.+編/.test(text)) {
        level = 'bian';
        stack.bian = text;
        stack.zhang = '';
        stack.jie = '';
      } else if (/^第.+節/.test(text)) {
        level = 'jie';
        stack.jie = text;
      } else {
        level = 'zhang';
        stack.zhang = text;
        stack.jie = '';
      }

      let firstNo = '';
      let firstArt = '';
      let lastNo = '';
      for (let j = idx + 1; j < articles.length; j++) {
        if (articles[j].type === 'C') {
          const nextTxt = (articles[j].content || '').trim();
          if (level === 'bian' && /^第.+編/.test(nextTxt)) break;
          if (level === 'zhang' && (/^第.+編/.test(nextTxt) || /^第.+章/.test(nextTxt))) break;
          if (level === 'jie') break;
        }
        if (articles[j].type === 'A' && articles[j].no) {
          const shortNo = articles[j].no.replace(/^第\s*/, '§').replace(/\s*條$/, '');
          if (!firstNo) {
            firstNo = shortNo;
            firstArt = articles[j].no;
          }
          lastNo = shortNo;
        }
      }
      const rangeText = firstNo ? (firstNo === lastNo ? firstNo : `${firstNo}-${lastNo}`) : '';
      anchors.push({ domId: `dchap_${idx}`, text, level, rangeText, firstArt });
    });

    state.chapterAnchors = anchors;
  }

  function renderSidebarDynamic() {
    const tab = getActiveTab();
    if (state.section === 'laws' && tab && tab.kind === 'laws' && tab.mode === 'law' && tab.pcode) {
      const law = state.lawsByPcode.get(tab.pcode);
      if (law) {
        buildChapterAnchors(law);
        const treeHtml = state.chapterAnchors.length
          ? state.chapterAnchors
              .map(
                (c) => `
                <div class="d-tree-item level-${c.level}" data-jump-chap="${c.domId}">
                  <span>${TwLawParser.escapeHtml(c.text)}</span>
                  ${c.rangeText ? `<span class="d-tree-range">${TwLawParser.escapeHtml(c.rangeText)}</span>` : ''}
                </div>
              `
              )
              .join('')
          : '<div class="d-empty" style="padding:16px 8px;">本法未分編章節</div>';

        dom.sidebarDynamic.innerHTML = `
          <div class="d-side-sticky-head">
            <input id="d-inlaw-filter" class="d-inlaw-search" type="search"
              value="${TwLawParser.escapeHtml(state.inLawFilter)}"
              placeholder="本法內速跳條號或篩選關鍵字..." />
            <div class="d-side-section-title">
              <span>📑 ${TwLawParser.escapeHtml(law.name)}</span>
            </div>
          </div>
          <div class="d-side-tree-scroll">
            <div id="d-chapter-tree">${treeHtml}</div>
          </div>
        `;

        const inlawInput = document.getElementById('d-inlaw-filter');
        inlawInput?.addEventListener('input', (e) => {
          state.inLawFilter = e.target.value;
          applyInLawQuickFilter(law);
        });
        inlawInput?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const q = inlawInput.value.trim();
            const artNo = TwLawParser.parseArticleNoInput(q);
            if (artNo) {
              const target = dom.mainContent.querySelector(`article.article-card[data-article-no="${CSS.escape(artNo)}"]`);
              if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                target.classList.add('flash');
                setTimeout(() => target.classList.remove('flash'), 1600);
                return;
              }
            }
            const firstVisible = dom.mainContent.querySelector('article.article-card:not(.hidden)');
            if (firstVisible) firstVisible.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
        return;
      }
    }

    const pinned = getPinnedPcodes()
      .map((p) => state.lawsByPcode.get(p) || state.lawIndexMap.get(p))
      .filter(Boolean);

    dom.sidebarDynamic.innerHTML = `
      <div class="d-side-sticky-head">
        <div class="d-side-section-title">
          <span>📌 置頂法典快速開啟</span>
          <span style="color:var(--text-muted); font-weight:600;">${pinned.length} 部</span>
        </div>
      </div>
      <div class="d-side-tree-scroll">
        ${pinned
          .map(
            (law) => `
            <div class="d-quick-law-item" data-open-pcode="${TwLawParser.escapeHtml(law.pcode)}">
              <span class="d-tab-dot" data-law-color="${getLawColor(law.pcode)}"></span>
              <span>${TwLawParser.escapeHtml(law.name)}</span>
            </div>
          `
          )
          .join('')}
      </div>
    `;
  }

  function clearDesktopProgressChrome() {
    state.railMilestones = [];
    dom.readProgress?.classList.add('hidden');
    if (dom.readProgressFill) dom.readProgressFill.style.width = '0%';
    dom.chapterRail?.classList.add('hidden');
    dom.chapterRailBubble?.classList.add('hidden');
    dom.centerPane?.classList.remove('has-rail');
  }

  function layoutDesktopRailMilestones() {
    const tab = getActiveTab();
    if (state.section !== 'laws' || !tab || tab.kind !== 'laws' || tab.mode !== 'law' || !tab.pcode) {
      clearDesktopProgressChrome();
      return;
    }

    const cards = Array.from(dom.mainContent.querySelectorAll('article.article-card[data-article-no]:not(.hidden)'));
    if (cards.length < 2) {
      clearDesktopProgressChrome();
      return;
    }

    dom.readProgress?.classList.remove('hidden');
    dom.centerPane?.classList.add('has-rail');
    dom.chapterRail?.classList.remove('hidden');

    const maxScroll = Math.max(1, dom.centerScroll.scrollHeight - dom.centerScroll.clientHeight);
    const railRect = dom.chapterRail ? dom.chapterRail.getBoundingClientRect() : { height: 600 };
    const trackPx = Math.max(120, (railRect.height || 600) * 0.92);
    const minGapRatio = Math.max(0.036, 24 / trackPx);

    const shortArtLabel = (no) => (no || '').replace(/^第\s*/, '').replace(/\s*條$/, '');

    // 建立每條條文在 DOM 中的真實捲動位置索引（100% 真實像素對齊）
    const cardStopByNo = new Map();
    const allStops = cards.map((card, i) => {
      const no = card.dataset.articleNo || '';
      const targetScroll = i === 0 ? 0 : Math.min(maxScroll, Math.max(0, card.offsetTop - 16));
      const stop = {
        label: shortArtLabel(no),
        articleNo: no,
        chapterText: '',
        scrollTop: targetScroll,
        ratio: maxScroll > 1 ? Math.min(1, Math.max(0, targetScroll / maxScroll)) : 0,
        prio: i === 0 || i === cards.length - 1 ? 99 : 1
      };
      cardStopByNo.set(no, stop);
      return stop;
    });

    // 優先以「編 (3) > 章 (2) > 節 (1)」的起始條號分類，再依真實像素間距去重不重疊
    const candidates = [];
    if (state.chapterAnchors.length > 0 && !state.inLawFilter.trim()) {
      const byArtNo = new Map();
      const register = (artNo, prio, chapterText) => {
        const stop = cardStopByNo.get(artNo);
        if (!stop) return;
        const prev = byArtNo.get(artNo);
        if (!prev || prio > prev.prio) {
          byArtNo.set(artNo, { ...stop, prio, chapterText: chapterText || prev?.chapterText || '' });
        }
      };

      const firstStop = allStops[0];
      const lastStop = allStops[allStops.length - 1];
      register(firstStop.articleNo, 99, state.chapterAnchors[0]?.text || '');
      state.chapterAnchors.forEach((c) => {
        if (!c.firstArt) return;
        const prio = c.level === 'bian' ? 3 : c.level === 'zhang' ? 2 : 1;
        register(c.firstArt, prio, c.text);
      });
      register(lastStop.articleNo, 99, '');

      // 依優先權由高到低配置（首尾 > 編 > 章 > 節），確保不重疊且每個刻度皆為真實編章節起始條號
      const prioritized = Array.from(byArtNo.values()).sort((a, b) => b.prio - a.prio || a.ratio - b.ratio);
      for (const cand of prioritized) {
        const collides = candidates.some((kept) => Math.abs(kept.ratio - cand.ratio) < minGapRatio);
        if (!collides) {
          candidates.push(cand);
        }
      }
      candidates.sort((a, b) => a.ratio - b.ratio);
    } else {
      // 無編章節之短法典或篩選中：退回依真實像素位置均勻取點
      const maxLabels = Math.min(10, Math.max(3, Math.floor(trackPx / 52) + 1));
      candidates.push(allStops[0]);
      const lastStop = allStops[allStops.length - 1];
      for (let slot = 1; slot < maxLabels - 1; slot++) {
        const wanted = slot / (maxLabels - 1);
        let best = null;
        let bestDiff = Infinity;
        for (let j = 1; j < allStops.length - 1; j++) {
          const d = Math.abs(allStops[j].ratio - wanted);
          if (d < bestDiff) {
            bestDiff = d;
            best = allStops[j];
          }
        }
        const prev = candidates[candidates.length - 1];
        if (best && best.articleNo !== prev.articleNo && best.ratio - prev.ratio >= minGapRatio && lastStop.ratio - best.ratio >= minGapRatio) {
          candidates.push(best);
        }
      }
      if (lastStop.articleNo !== candidates[candidates.length - 1].articleNo) {
        candidates.push(lastStop);
      }
    }

    state.railMilestones = candidates;

    if (dom.chapterRail) {
      const numsHtml = candidates
        .map(
          (m, i) =>
            `<span class="d-rail-num ${i === 0 ? 'active' : ''}" data-ratio="${m.ratio.toFixed(5)}" data-article-no="${TwLawParser.escapeHtml(m.articleNo)}" style="top:${(m.ratio * 92 + 4).toFixed(2)}%">${TwLawParser.escapeHtml(m.label)}</span>`
        )
        .join('');
      dom.chapterRail.innerHTML = `
        <div class="d-rail-track">
          <div class="d-rail-line"></div>
          <div id="d-rail-thumb" class="d-rail-thumb" style="top:4%;"></div>
          ${numsHtml}
        </div>
      `;
    }
    updateDesktopProgressAndRail();
  }

  function updateDesktopProgressAndRail() {
    if (!state.railMilestones.length) return;
    const maxScroll = Math.max(1, dom.centerScroll.scrollHeight - dom.centerScroll.clientHeight);
    const ratio = Math.min(1, Math.max(0, (dom.centerScroll.scrollTop || 0) / maxScroll));
    if (dom.readProgressFill) {
      dom.readProgressFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    }
    const thumb = document.getElementById('d-rail-thumb');
    if (thumb) {
      thumb.style.top = `${(ratio * 92 + 4).toFixed(2)}%`;
    }
    const nodes = dom.chapterRail?.querySelectorAll('.d-rail-num');
    if (nodes && nodes.length) {
      let bestIdx = 0;
      let bestDist = Infinity;
      nodes.forEach((n, i) => {
        const d = Math.abs(parseFloat(n.dataset.ratio || '0') - ratio);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });
      nodes.forEach((n, i) => n.classList.toggle('active', i === bestIdx));
    }
  }

  function setupDesktopChapterRail() {
    if (!dom.chapterRail) return;
    let dragging = false;
    let bubbleTimer = null;

    const scrubToClientY = (clientY, allowMilestoneSnap = false) => {
      const rect = dom.chapterRail.getBoundingClientRect();
      if (rect.height <= 0 || !state.railMilestones.length) return;
      const trackTop = rect.top + rect.height * 0.04;
      const trackH = Math.max(1, rect.height * 0.92);
      const ratio = Math.min(1, Math.max(0, (clientY - trackTop) / trackH));
      const maxScroll = Math.max(0, dom.centerScroll.scrollHeight - dom.centerScroll.clientHeight);

      let targetScroll = ratio * maxScroll;
      let snappedArtNo = '';
      if (allowMilestoneSnap) {
        let nearest = null;
        let bestPx = Infinity;
        for (const m of state.railMilestones) {
          const mY = trackTop + m.ratio * trackH;
          const distPx = Math.abs(clientY - mY);
          if (distPx < bestPx) {
            bestPx = distPx;
            nearest = m;
          }
        }
        if (nearest && bestPx <= 9) {
          targetScroll = nearest.scrollTop;
          snappedArtNo = nearest.articleNo;
        }
      }

      dom.centerScroll.scrollTop = targetScroll;
      updateDesktopProgressAndRail();
      updateSidebarScrollSpy();

      const cards = dom.mainContent.querySelectorAll('article.article-card[data-article-no]:not(.hidden)');
      let curNo = snappedArtNo;
      if (!curNo && cards.length) {
        const probeY = dom.centerScroll.scrollTop + 20;
        let lo = 0;
        let hi = cards.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (cards[mid].offsetTop - 16 <= probeY) {
            curNo = cards[mid].dataset.articleNo || '';
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        if (!curNo) curNo = cards[0].dataset.articleNo || '';
      }
      if (dom.chapterRailBubble && curNo) {
        const activeChapItem = dom.sidebarDynamic?.querySelector('.d-tree-item.active span:first-child');
        const chapLabel = activeChapItem ? activeChapItem.textContent.trim() : '';
        const paneRect = dom.centerPane.getBoundingClientRect();
        const relTop = Math.min(paneRect.height - 40, Math.max(60, clientY - paneRect.top - 14));
        dom.chapterRailBubble.textContent = chapLabel ? `${curNo} · ${chapLabel}` : curNo;
        dom.chapterRailBubble.style.top = `${relTop}px`;
        dom.chapterRailBubble.classList.remove('hidden');
        clearTimeout(bubbleTimer);
      }
    };

    dom.chapterRail.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      state.railDragging = true;
      dom.chapterRail.classList.add('is-dragging');
      dom.chapterRail.setPointerCapture?.(e.pointerId);
      scrubToClientY(e.clientY, true);
    });
    dom.chapterRail.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      scrubToClientY(e.clientY, false);
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      state.railDragging = false;
      dom.chapterRail.classList.remove('is-dragging');
      saveActiveScroll();
      clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => dom.chapterRailBubble?.classList.add('hidden'), 650);
    };
    dom.chapterRail.addEventListener('pointerup', endDrag);
    dom.chapterRail.addEventListener('pointercancel', endDrag);
  }

  function setupPanelResizers() {
    const attach = (resizerEl, side) => {
      if (!resizerEl) return;
      let resizing = false;

      const onMove = (e) => {
        if (!resizing) return;
        const vw = window.innerWidth;
        const otherW =
          side === 'left'
            ? state.rightOpen && dom.rightPanel ? dom.rightPanel.getBoundingClientRect().width : 0
            : state.leftOpen && dom.sidebar ? dom.sidebar.getBoundingClientRect().width : 0;
        const maxAllowed = Math.max(200, vw - otherW - 320);

        if (side === 'left') {
          const nextW = Math.round(Math.min(Math.min(440, maxAllowed), Math.max(180, e.clientX)));
          document.documentElement.style.setProperty('--left-sidebar-w', `${nextW}px`);
          localStorage.setItem(STORAGE_KEYS.LEFT_WIDTH, String(nextW));
        } else {
          const nextW = Math.round(Math.min(Math.min(620, maxAllowed), Math.max(240, vw - e.clientX)));
          document.documentElement.style.setProperty('--right-panel-w', `${nextW}px`);
          localStorage.setItem(STORAGE_KEYS.RIGHT_WIDTH, String(nextW));
        }
      };

      const onUp = () => {
        if (!resizing) return;
        resizing = false;
        resizerEl.classList.remove('is-resizing');
        document.body.classList.remove('is-resizing-col');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        requestAnimationFrame(() => layoutDesktopRailMilestones());
      };

      resizerEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        resizing = true;
        resizerEl.classList.add('is-resizing');
        document.body.classList.add('is-resizing-col');
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      resizerEl.addEventListener('dblclick', () => {
        if (side === 'left') {
          document.documentElement.style.removeProperty('--left-sidebar-w');
          localStorage.removeItem(STORAGE_KEYS.LEFT_WIDTH);
          showToast('已重設左側欄寬度');
        } else {
          document.documentElement.style.removeProperty('--right-panel-w');
          localStorage.removeItem(STORAGE_KEYS.RIGHT_WIDTH);
          showToast('已重設對照欄寬度');
        }
        requestAnimationFrame(() => layoutDesktopRailMilestones());
      });
    };

    attach(dom.resizerLeft, 'left');
    attach(dom.resizerRight, 'right');
  }

  function applyInLawQuickFilter(law) {
    const qRaw = state.inLawFilter.trim();
    const q = qRaw.toLowerCase();
    const cards = dom.mainContent.querySelectorAll('article.article-card');
    const tab = getActiveTab();
    const effectiveHl = qRaw || tab?.highlightQuery || '';
    const onlyArts = (law.articles || []).filter((a) => a.type === 'A');
    const artMap = new Map(onlyArts.map((a, i) => [a.no, { art: a, idx: i }]));

    const artNo = q ? TwLawParser.parseArticleNoInput(q) : null;
    cards.forEach((c) => {
      const no = c.dataset.articleNo || '';
      const info = artMap.get(no);
      const plainText = info ? `${no} ${info.art.content || ''}`.toLowerCase() : c.textContent.toLowerCase();
      const match = !q || (artNo && no === artNo) || plainText.includes(q);
      c.classList.toggle('hidden', !match);

      if (match && info) {
        const bodyEl = c.querySelector('.article-body[data-hl-key]');
        if (bodyEl) {
          const prevArtNo = info.idx > 0 ? onlyArts[info.idx - 1].no : null;
          const nextArtNo = info.idx < onlyArts.length - 1 ? onlyArts[info.idx + 1].no : null;
          const prevArticles = onlyArts.slice(Math.max(0, info.idx - 9), info.idx).map((a) => a.no);
          bodyEl.innerHTML = TwLawParser.formatArticleParagraphsHtml(
            info.art.content || '',
            { pcode: law.pcode, lawName: law.name, currentArticleNo: no, prevArticleNo: prevArtNo, nextArticleNo: nextArtNo, prevArticles },
            state.lawLookup,
            effectiveHl
          );
          const list = state.highlightsByTarget.get(bodyEl.dataset.hlKey);
          if (list && list.length) TwLawParser.applyUserHighlightsToElement(bodyEl, list);
        }
      }
    });
    layoutDesktopRailMilestones();
  }

  function updateSidebarScrollSpy() {
    if (!state.chapterAnchors.length) return;
    const scrollTop = dom.centerScroll.scrollTop + 40;
    let activeId = state.chapterAnchors[0].domId;
    for (const c of state.chapterAnchors) {
      const el = document.getElementById(c.domId);
      if (el && el.offsetTop <= scrollTop) {
        activeId = c.domId;
      } else if (el && el.offsetTop > scrollTop) {
        break;
      }
    }
    dom.sidebarDynamic.querySelectorAll('.d-tree-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.jumpChap === activeId);
    });
  }

  // =========================================================================
  // 渲染：中央主視圖（首頁、法條閱讀器、釋字憲判、書籤、擴充庫）
  // =========================================================================
  function applyHighlightsIn(container) {
    container.querySelectorAll('.article-body[data-hl-key]').forEach((el) => {
      const list = state.highlightsByTarget.get(el.dataset.hlKey);
      if (list && list.length) TwLawParser.applyUserHighlightsToElement(el, list);
    });
  }

  function flashPendingHighlightIfAny() {
    const hlId = state.pendingFlashHlId;
    if (!hlId) return false;
    state.pendingFlashHlId = null;
    const el = dom.mainContent.querySelector(`mark.user-hl[data-hl-id="${CSS.escape(hlId)}"]`);
    if (!el) return false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('hl-flash');
    setTimeout(() => el.classList.remove('hl-flash'), 1700);
    return true;
  }

  function renderLawHome() {
    if (!state.dataReady) {
      dom.mainContent.innerHTML = '<div class="d-empty">載入離線核心法典中...</div>';
      return;
    }
    const pinned = getPinnedPcodes()
      .map((p) => state.lawsByPcode.get(p) || state.lawIndexMap.get(p))
      .filter(Boolean);

    dom.mainContent.innerHTML = `
      <div class="d-section-header">
        <h2>置頂常用法典（${pinned.length} 部離線就緒）</h2>
        <span style="font-size:12.5px; color:var(--text-muted);">按 Ctrl+F 快速跳轉任意法條或釋字</span>
      </div>
      <div class="d-law-grid">
        ${pinned
          .map((law) => {
            const count = law.articles ? law.articles.filter((a) => a.type === 'A').length : law.article_count || 0;
            const hex = LAW_COLOR_MAP[getLawColor(law.pcode)] || '#0a66ff';
            const reasonCount = state.reasonsIndex?.laws?.[law.pcode]?.count || 0;
            return `
              <div class="d-law-card" style="--card-accent:${hex}" data-open-pcode="${TwLawParser.escapeHtml(law.pcode)}">
                <div class="d-law-card-title">${TwLawParser.escapeHtml(law.name)}</div>
                <div class="d-law-card-meta">${count} 條 · ${TwLawParser.escapeHtml(law.modified_date || '')}${reasonCount ? ` · 含 ${reasonCount} 條立法理由` : ''}</div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderLawMetaCard(law, reasonEntryMeta) {
    const related = findRelatedLawPair(law);
    const pills = [];
    if (law.modified_date) pills.push(`<span class="law-meta-pill">修正：${TwLawParser.escapeHtml(law.modified_date)}</span>`);
    if (law.effective_date) pills.push(`<span class="law-meta-pill">施行：${TwLawParser.escapeHtml(law.effective_date)}</span>`);
    else if (law.effective_note) pills.push(`<span class="law-meta-pill">${TwLawParser.escapeHtml(law.effective_note.slice(0, 34))}</span>`);
    if (law.abandoned) pills.push(`<span class="law-meta-pill danger">${TwLawParser.escapeHtml(law.abandon_note || '已廢止')}</span>`);
    if (reasonEntryMeta?.count) pills.push(`<span class="law-meta-pill accent">📖 含 ${reasonEntryMeta.count} 條官方立法理由</span>`);

    const historyUrl = `https://law.moj.gov.tw/LawClass/LawHistory.aspx?pcode=${encodeURIComponent(law.pcode)}`;
    const mojUrl = law.url || `https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=${encodeURIComponent(law.pcode)}`;

    return `
      <div class="law-meta-card">
        <div class="law-meta-top">
          <h2 class="law-meta-title">${TwLawParser.escapeHtml(law.name)}</h2>
          <span class="law-meta-pill">${(law.articles || []).filter((a) => a.type === 'A').length} 條</span>
        </div>
        ${pills.length ? `<div class="law-meta-tags">${pills.join('')}</div>` : ''}
        <div class="law-meta-actions">
          ${
            related
              ? `<button class="meta-link-btn primary" type="button" data-open-pcode="${TwLawParser.escapeHtml(related.law.pcode)}">⇄ 切換${TwLawParser.escapeHtml(related.role)}：${TwLawParser.escapeHtml(related.law.name)}</button>`
              : ''
          }
          <a class="meta-link-btn" href="${TwLawParser.escapeHtml(historyUrl)}" target="_blank" rel="noopener noreferrer">📜 立法沿革 ↗</a>
          <a class="meta-link-btn" href="${TwLawParser.escapeHtml(mojUrl)}" target="_blank" rel="noopener noreferrer">🏛️ 全國法規官網 ↗</a>
        </div>
      </div>
    `;
  }

  function renderLawReader(tab, flashArticleNo = null) {
    const law = state.lawsByPcode.get(tab.pcode);
    if (!law) {
      if (!state.dataReady) {
        dom.mainContent.innerHTML = '<div class="d-empty">載入法規資料中...</div>';
        return;
      }
      if (state.lawIndexMap.has(tab.pcode)) {
        dom.mainContent.innerHTML = `<div class="d-empty">正在載入「${TwLawParser.escapeHtml(tab.title || '法規')}」...</div>`;
        ensureLawLoaded(tab.pcode).then(() => renderAll(flashArticleNo));
        return;
      }
      renderLawHome();
      return;
    }

    const reasonIndexMeta = state.reasonsIndex?.laws?.[law.pcode] || null;
    const reasonsDoc = state.reasonsByPcode.get(law.pcode) || null;
    if (reasonIndexMeta && !reasonsDoc && !state.reasonsLoading.has(law.pcode)) {
      state.reasonsLoading.add(law.pcode);
      ensureLawReasonsLoaded(law.pcode)
        .then((loaded) => {
          state.reasonsLoading.delete(law.pcode);
          const cur = getActiveTab();
          if (loaded && state.section === 'laws' && cur && cur.id === tab.id && cur.pcode === law.pcode) {
            cur.scrollTop = dom.centerScroll.scrollTop;
            renderLawReader(cur, null);
          }
        })
        .catch(() => state.reasonsLoading.delete(law.pcode));
    }

    const hlQ = tab.highlightQuery || '';
    const articles = law.articles || [];
    const onlyArts = articles.filter((a) => a.type === 'A');
    const artIndexByPos = new Map();
    let artCounter = 0;
    articles.forEach((it, idx) => {
      if (it.type === 'A') artIndexByPos.set(idx, artCounter++);
    });

    const parts = [renderLawMetaCard(law, reasonIndexMeta)];
    if (hlQ) {
      parts.push(`
        <div class="d-hl-query-bar">
          <span>🔍 已標色關鍵字：「<strong>${TwLawParser.escapeHtml(hlQ)}</strong>」</span>
          <button class="d-chip-btn" type="button" data-clear-hl-query="1">清除標色</button>
        </div>
      `);
    }
    if (law.foreword) {
      parts.push(`<div class="d-interp-block"><div class="d-interp-label">前言</div><div class="article-body">${TwLawParser.escapeHtml(law.foreword)}</div></div>`);
    }

    articles.forEach((item, idx) => {
      if (item.type === 'C') {
        parts.push(`<div id="dchap_${idx}" class="chapter-heading">${TwLawParser.escapeHtml(item.content)}</div>`);
        return;
      }
      const no = item.no || '';
      const aIdx = artIndexByPos.get(idx);
      const prevArtNo = aIdx > 0 ? onlyArts[aIdx - 1].no : null;
      const nextArtNo = aIdx < onlyArts.length - 1 ? onlyArts[aIdx + 1].no : null;
      const prevArticles = onlyArts.slice(Math.max(0, aIdx - 9), aIdx).map((a) => a.no);

      const bmId = `law:${law.pcode}:${no}`;
      const bm = state.bookmarksMap.get(bmId);
      const hasNote = Boolean(bm && bm.note);
      const reasonEntry = reasonsDoc?.articles?.[no] || null;
      const topRef = state.refStack[state.refStack.length - 1];
      const isReasonActive = Boolean(
        reasonEntry &&
          state.rightOpen &&
          state.rightMode === 'ref' &&
          topRef &&
          topRef.kind === 'reason' &&
          topRef.pcode === law.pcode &&
          topRef.articleNo === no
      );

      const linkedHtml = TwLawParser.formatArticleParagraphsHtml(
        item.content || '',
        { pcode: law.pcode, lawName: law.name, currentArticleNo: no, prevArticleNo: prevArtNo, nextArticleNo: nextArtNo, prevArticles },
        state.lawLookup,
        hlQ
      );

      parts.push(`
        <article class="article-card" data-article-no="${TwLawParser.escapeHtml(no)}">
          <div class="article-header">
            <span class="article-no">${TwLawParser.escapeHtml(no)}</span>
            <div class="article-header-actions">
              ${
                reasonEntry
                  ? `<button class="reason-art-btn ${isReasonActive ? 'expanded' : ''}" type="button"
                      data-open-reason-pcode="${TwLawParser.escapeHtml(law.pcode)}"
                      data-open-reason-no="${TwLawParser.escapeHtml(no)}"
                      data-label="立法理由"
                      aria-label="在右側對照欄檢視立法理由"></button>`
                  : ''
              }
              <button class="note-art-btn ${hasNote ? 'has-note' : ''}" type="button"
                data-note-action="law"
                data-pcode="${TwLawParser.escapeHtml(law.pcode)}"
                data-article-no="${TwLawParser.escapeHtml(no)}"
                data-label="${hasNote ? '✎ 筆記' : '筆記'}"
                aria-label="在右側開啟筆記"></button>
              <button class="copy-art-btn" type="button"
                data-copy-art="law"
                data-pcode="${TwLawParser.escapeHtml(law.pcode)}"
                data-article-no="${TwLawParser.escapeHtml(no)}"
                data-label="複製"
                aria-label="複製本條"></button>
              <button class="bookmark-btn ${bm ? 'saved' : ''}" type="button"
                data-bm-action="law"
                data-pcode="${TwLawParser.escapeHtml(law.pcode)}"
                data-article-no="${TwLawParser.escapeHtml(no)}"
                data-label="${bm ? '★ 已存' : '☆ 書籤'}"
                aria-label="加入或檢視書籤"></button>
            </div>
          </div>
          <div class="article-body" data-hl-key="${TwLawParser.escapeHtml(bmId)}" data-hl-label="${TwLawParser.escapeHtml(law.name + ' ' + no)}">${linkedHtml}</div>
          ${
            hasNote
              ? `<div class="article-note-chip" data-note-action="law" data-pcode="${TwLawParser.escapeHtml(law.pcode)}" data-article-no="${TwLawParser.escapeHtml(no)}">📝 ${TwLawParser.escapeHtml(bm.note)}</div>`
              : ''
          }
        </article>
      `);
    });

    dom.mainContent.innerHTML = parts.join('');
    applyHighlightsIn(dom.mainContent);

    requestAnimationFrame(() => {
      layoutDesktopRailMilestones();
      if (flashPendingHighlightIfAny()) {
        updateDesktopProgressAndRail();
        return;
      }
      if (flashArticleNo) {
        const el = dom.mainContent.querySelector(`article.article-card[data-article-no="${CSS.escape(flashArticleNo)}"]`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('flash');
          setTimeout(() => el.classList.remove('flash'), 1700);
          setTimeout(updateDesktopProgressAndRail, 220);
          return;
        }
      }
      dom.centerScroll.scrollTop = tab.scrollTop || 0;
      updateSidebarScrollSpy();
      updateDesktopProgressAndRail();
    });
  }

  function updateInterpListBody(tab) {
    const bodyEl = document.getElementById('d-interp-list-body');
    const countEl = document.getElementById('d-interp-count-pill');
    if (!bodyEl) return;

    const typeFilter = tab.interpTypeFilter || 'all';
    const q = (tab.interpFilterText || '').trim().toLowerCase();
    const filtered = [...state.interps].reverse().filter((it) => {
      if (typeFilter !== 'all' && it.type !== typeFilter) return false;
      if (!q) return true;
      return `${it.case_no} ${it.title} ${it.issue} ${it.holding}`.toLowerCase().includes(q);
    });
    const limit = tab.interpLimit || 50;
    const visible = filtered.slice(0, limit);
    if (countEl) countEl.textContent = `${filtered.length} 筆`;

    bodyEl.innerHTML =
      (visible
        .map(
          (it) => `
          <div class="d-list-card" data-open-interp="${TwLawParser.escapeHtml(it.id)}">
            <div class="d-list-card-row" style="margin-bottom:4px;">
              <strong style="color:var(--gold); font-size:15px;">${TwLawParser.highlightText(TwLawParser.escapeHtml(it.case_no), q)}</strong>
              <span style="font-size:12px; color:var(--text-muted);">${TwLawParser.escapeHtml(it.date || '')}</span>
            </div>
            ${it.title ? `<div style="font-weight:700; margin-bottom:4px;">${TwLawParser.highlightText(TwLawParser.escapeHtml(it.title), q)}</div>` : ''}
            <div style="font-size:13px; color:var(--text-secondary); line-height:1.55;">${TwLawParser.highlightText(TwLawParser.escapeHtml((it.issue || it.holding || '').slice(0, 180)), q)}</div>
          </div>
        `
        )
        .join('') || '<div class="d-empty">查無符合條件的釋字或憲判字</div>') +
      (filtered.length > limit ? `<button id="d-interp-more" class="d-load-more" type="button">顯示更多（尚有 ${filtered.length - limit} 筆）</button>` : '');

    document.getElementById('d-interp-more')?.addEventListener('click', () => {
      tab.interpLimit = (tab.interpLimit || 50) + 60;
      updateInterpListBody(tab);
    });
  }

  function renderInterpList(tab) {
    const typeFilter = tab.interpTypeFilter || 'all';
    const existingInput = document.getElementById('d-interp-search');
    if (!existingInput) {
      dom.mainContent.innerHTML = `
        <div class="d-toolbar-card">
          <div class="d-toolbar-row">
            <h2>大法官解釋與憲法法庭判決</h2>
            <span id="d-interp-count-pill" class="law-meta-pill accent"></span>
          </div>
          <div class="d-filter-chips">
            <button class="d-chip-btn ${typeFilter === 'all' ? 'active' : ''}" data-interp-type="all" type="button">全部 (${state.interps.length})</button>
            <button class="d-chip-btn ${typeFilter === '憲判字' ? 'active' : ''}" data-interp-type="憲判字" type="button">憲判字</button>
            <button class="d-chip-btn ${typeFilter === '釋字' ? 'active' : ''}" data-interp-type="釋字" type="button">釋字</button>
          </div>
          <input id="d-interp-search" class="d-inline-input" type="search"
            value="${TwLawParser.escapeHtml(tab.interpFilterText || '')}"
            placeholder="篩選字號、案名、爭點或關鍵字..." />
        </div>
        <div id="d-interp-list-body"></div>
      `;

      document.getElementById('d-interp-search')?.addEventListener('input', (e) => {
        const cur = getActiveTab();
        if (!cur || cur.kind !== 'interps') return;
        cur.interpFilterText = e.target.value;
        cur.interpLimit = 50;
        persistTabs();
        updateInterpListBody(cur);
      });
    } else {
      dom.mainContent.querySelectorAll('[data-interp-type]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.interpType === typeFilter);
      });
      if (document.activeElement !== existingInput) {
        existingInput.value = tab.interpFilterText || '';
      }
    }
    updateInterpListBody(tab);
  }

  function renderInterpDetail(tab) {
    const item = state.interpsById.get(tab.interpId);
    if (!item) {
      tab.mode = 'list';
      renderInterpList(tab);
      return;
    }
    const bmId = `interp:${item.id}`;
    const bm = state.bookmarksMap.get(bmId);
    const hasNote = Boolean(bm && bm.note);
    const hlQ = tab.highlightQuery || '';
    const linkify = (txt) => TwLawParser.linkifyAndHighlight(txt, {}, state.lawLookup, hlQ);

    dom.mainContent.innerHTML = `
      <div class="d-toolbar-card">
        <div class="d-toolbar-row" style="margin-bottom:6px;">
          <h2>${TwLawParser.escapeHtml(item.case_no)}</h2>
          <div class="article-header-actions">
            <button class="note-art-btn ${hasNote ? 'has-note' : ''}" type="button"
              data-note-action="interp" data-interp-id="${TwLawParser.escapeHtml(item.id)}"
              data-label="${hasNote ? '✎ 筆記' : '筆記'}"></button>
            <button class="bookmark-btn ${bm ? 'saved' : ''}" type="button"
              data-bm-action="interp" data-interp-id="${TwLawParser.escapeHtml(item.id)}"
              data-label="${bm ? '★ 已存' : '☆ 書籤'}"></button>
          </div>
        </div>
        <div style="display:flex; gap:10px; align-items:center; font-size:12.5px; color:var(--text-secondary);">
          <span class="law-meta-pill" style="background:var(--gold-soft); color:var(--gold);">${TwLawParser.escapeHtml(item.type)}</span>
          <span>公布／判決日期：${TwLawParser.escapeHtml(item.date || '-')}</span>
        </div>
      </div>
      ${
        hlQ
          ? `<div class="d-hl-query-bar">
               <span>🔍 已標色關鍵字：「<strong>${TwLawParser.escapeHtml(hlQ)}</strong>」</span>
               <button class="d-chip-btn" type="button" data-clear-hl-query="1">清除標色</button>
             </div>`
          : ''
      }
      ${item.title ? `<div class="d-interp-block"><div class="d-interp-label">案名</div><div class="article-body" style="font-weight:700;">${TwLawParser.highlightText(TwLawParser.escapeHtml(item.title), hlQ)}</div></div>` : ''}
      ${hasNote ? `<div class="article-note-chip" style="margin-bottom:12px;" data-note-action="interp" data-interp-id="${TwLawParser.escapeHtml(item.id)}">📝 ${TwLawParser.escapeHtml(bm.note)}</div>` : ''}
      <div class="d-interp-block">
        <div class="d-interp-label">${item.type === '釋字' ? '解釋爭點' : '案由 / 爭點'}</div>
        <div class="article-body" data-hl-key="interp:${TwLawParser.escapeHtml(item.id)}:issue" data-hl-label="${TwLawParser.escapeHtml(item.case_no + ' 爭點')}">${linkify(item.issue || '（無紀錄）')}</div>
      </div>
      <div class="d-interp-block">
        <div class="d-interp-label">${item.type === '釋字' ? '解釋文' : '主文'}</div>
        <div class="article-body" data-hl-key="interp:${TwLawParser.escapeHtml(item.id)}:holding" data-hl-label="${TwLawParser.escapeHtml(item.case_no + ' 主文')}">${linkify(item.holding || '（無紀錄）')}</div>
      </div>
      <div class="d-interp-block">
        <div class="d-interp-label">理由書摘要</div>
        <div class="article-body" data-hl-key="interp:${TwLawParser.escapeHtml(item.id)}:reason" data-hl-label="${TwLawParser.escapeHtml(item.case_no + ' 理由')}">${linkify(item.reasoning_summary || '（本號早期解釋未附理由書）')}</div>
      </div>
    `;
    applyHighlightsIn(dom.mainContent);
    requestAnimationFrame(() => {
      if (!flashPendingHighlightIfAny()) dom.centerScroll.scrollTop = tab.scrollTop || 0;
    });
  }

  function shouldShowBackupReminder() {
    const total = state.bookmarksMap.size + state.highlightsById.size;
    if (total < 3) return false;
    const now = Date.now();
    const snoozeUntil = Number(localStorage.getItem(STORAGE_KEYS.BACKUP_DISMISS_UNTIL) || '0');
    if (snoozeUntil && now < snoozeUntil) return false;
    const lastBackup = Number(localStorage.getItem(STORAGE_KEYS.LAST_BACKUP_AT) || '0');
    return !lastBackup || now - lastBackup >= 14 * 24 * 60 * 60 * 1000;
  }

  function exportBackupJson() {
    const bms = Array.from(state.bookmarksMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const hls = Array.from(state.highlightsById.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const blob = new Blob([JSON.stringify({ version: state.version?.version || '26.4.0', exportedAt: new Date().toISOString(), bookmarks: bms, highlights: hls }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tw-law-notes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    localStorage.setItem(STORAGE_KEYS.LAST_BACKUP_AT, String(Date.now()));
    renderBookmarksView();
    showToast(`已匯出 ${bms.length} 筆書籤與 ${hls.length} 筆重點`);
  }

  function updateBookmarksListBody() {
    const bodyEl = document.getElementById('d-bm-list-body');
    if (!bodyEl) return;

    const allBms = Array.from(state.bookmarksMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const allHls = Array.from(state.highlightsById.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const q = state.bookmarkSearch.trim().toLowerCase();

    const bmChip = dom.mainContent.querySelector('[data-bm-filter="all"]');
    const hlChip = dom.mainContent.querySelector('[data-bm-filter="highlights"]');
    if (bmChip) bmChip.textContent = `書籤 (${allBms.length})`;
    if (hlChip) hlChip.textContent = `劃重點 (${allHls.length})`;

    const reminderHtml = shouldShowBackupReminder()
      ? `<div class="backup-reminder-banner">
           <span>💾 您已累積 <strong>${allBms.length}</strong> 筆書籤筆記與 <strong>${allHls.length}</strong> 筆劃重點，建議定期匯出 JSON 備份。</span>
           <div style="display:flex; gap:6px;">
             <button id="d-rem-export" class="d-btn-primary" type="button">立即備份 JSON</button>
             <button id="d-rem-snooze" class="d-btn-secondary" type="button">7 天後再提醒</button>
           </div>
         </div>`
      : '';

    let bodyHtml = '';
    if (state.bookmarkFilter === 'highlights') {
      const counts = { yellow: 0, red: 0, blue: 0, green: 0 };
      allHls.forEach((h) => counts[HL_COLORS[h.color] ? h.color : 'yellow']++);
      const colorChips = `
        <div class="d-filter-chips" style="margin-bottom:12px;">
          <button class="d-chip-btn ${state.bookmarkHlColor === 'all' ? 'active' : ''}" data-hl-filter="all" type="button">全部色標 (${allHls.length})</button>
          ${Object.entries(HL_COLORS)
            .map(
              ([cid, meta]) => `
            <button class="d-chip-btn ${state.bookmarkHlColor === cid ? 'active' : ''}" data-hl-filter="${cid}" type="button">
              <span class="hl-swatch ${cid}"></span>${TwLawParser.escapeHtml(meta.label)} (${counts[cid]})
            </button>
          `
            )
            .join('')}
          <button class="d-chip-btn" id="d-bm-edit-hl-colors" type="button">⚙ 編輯顏色</button>
        </div>
      `;
      const filteredHls = allHls.filter((h) => {
        const c = HL_COLORS[h.color] ? h.color : 'yellow';
        if (state.bookmarkHlColor !== 'all' && c !== state.bookmarkHlColor) return false;
        if (!q) return true;
        return `${h.label || ''} ${h.text || ''}`.toLowerCase().includes(q);
      });
      bodyHtml =
        colorChips +
        (filteredHls
          .map((h) => {
            const c = HL_COLORS[h.color] ? h.color : 'yellow';
            return `
              <div class="d-list-card" data-jump-hl="${TwLawParser.escapeHtml(h.targetKey)}" data-jump-hl-id="${TwLawParser.escapeHtml(h.id)}">
                <div class="d-list-card-row" style="margin-bottom:6px;">
                  <strong style="color:var(--accent-text);">${TwLawParser.escapeHtml(h.label || h.targetKey)}</strong>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span class="law-meta-pill"><span class="hl-swatch ${c}" style="vertical-align:middle; margin-right:4px;"></span>${TwLawParser.escapeHtml(HL_COLORS[c].label)}</span>
                    <button class="d-chip-btn" type="button" data-del-hl="${TwLawParser.escapeHtml(h.id)}">移除</button>
                  </div>
                </div>
                <div style="font-size:14px; line-height:1.6;"><mark class="user-hl" data-hl-color="${c}">${TwLawParser.escapeHtml(h.text)}</mark></div>
              </div>
            `;
          })
          .join('') || '<div class="d-empty">此分類尚無劃重點紀錄</div>');
    } else {
      const filteredBms = allBms.filter((bm) => {
        if (state.bookmarkFilter === 'law' && bm.kind !== 'law') return false;
        if (state.bookmarkFilter === 'interp' && bm.kind !== 'interp') return false;
        if (state.bookmarkFilter === 'notes' && !bm.note) return false;
        if (!q) return true;
        return `${bm.lawName || ''} ${bm.articleNo || ''} ${bm.caseNo || ''} ${bm.title || ''} ${bm.snippet || ''} ${bm.note || ''}`.toLowerCase().includes(q);
      });
      bodyHtml =
        filteredBms
          .map((bm) => {
            const heading = bm.kind === 'law' ? `${bm.lawName} ${bm.articleNo}` : `${bm.caseNo}${bm.title ? '【' + bm.title + '】' : ''}`;
            return `
              <div class="d-list-card" data-jump-bm="${TwLawParser.escapeHtml(bm.id)}">
                <div class="d-list-card-row" style="margin-bottom:6px;">
                  <strong style="color:var(--accent-text);">${TwLawParser.escapeHtml(heading)}</strong>
                  <button class="d-chip-btn" type="button" data-edit-bm="${TwLawParser.escapeHtml(bm.id)}">在右側編輯筆記</button>
                </div>
                <div style="font-size:13.5px; color:var(--text-secondary); line-height:1.55;">${TwLawParser.escapeHtml((bm.snippet || '').slice(0, 160))}${(bm.snippet || '').length > 160 ? '…' : ''}</div>
                ${bm.note ? `<div class="article-note-chip">📝 ${TwLawParser.escapeHtml(bm.note)}</div>` : ''}
              </div>
            `;
          })
          .join('') || '<div class="d-empty">尚無書籤或筆記。<br>閱讀條文時可點擊「筆記」於右側欄撰寫，或選取文字以四色劃重點。</div>';
    }

    bodyEl.innerHTML = reminderHtml + bodyHtml;
    document.getElementById('d-rem-export')?.addEventListener('click', exportBackupJson);
    document.getElementById('d-rem-snooze')?.addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEYS.BACKUP_DISMISS_UNTIL, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
      updateBookmarksListBody();
      showToast('已設為 7 天後再提醒');
    });
  }

  function renderBookmarksView() {
    const existingInput = document.getElementById('d-bm-search');
    if (!existingInput) {
      dom.mainContent.innerHTML = `
        <div class="d-toolbar-card">
          <div class="d-toolbar-row">
            <h2>我的書籤與重點（與手機版同步）</h2>
            <div style="display:flex; gap:6px;">
              <button id="d-export-bm" class="d-chip-btn" type="button">匯出備份 JSON</button>
              <button id="d-import-bm" class="d-chip-btn" type="button">匯入</button>
              <input id="d-import-file" type="file" accept=".json,application/json" class="hidden" />
            </div>
          </div>
          <div class="d-filter-chips">
            <button class="d-chip-btn ${state.bookmarkFilter === 'all' ? 'active' : ''}" data-bm-filter="all" type="button">書籤</button>
            <button class="d-chip-btn ${state.bookmarkFilter === 'highlights' ? 'active' : ''}" data-bm-filter="highlights" type="button">劃重點</button>
            <button class="d-chip-btn ${state.bookmarkFilter === 'law' ? 'active' : ''}" data-bm-filter="law" type="button">法條</button>
            <button class="d-chip-btn ${state.bookmarkFilter === 'interp' ? 'active' : ''}" data-bm-filter="interp" type="button">釋字/憲判</button>
            <button class="d-chip-btn ${state.bookmarkFilter === 'notes' ? 'active' : ''}" data-bm-filter="notes" type="button">有筆記</button>
          </div>
          <input id="d-bm-search" class="d-inline-input" type="search"
            value="${TwLawParser.escapeHtml(state.bookmarkSearch)}"
            placeholder="搜尋書籤、重點或筆記內容..." />
        </div>
        <div id="d-bm-list-body"></div>
      `;

      document.getElementById('d-export-bm')?.addEventListener('click', exportBackupJson);
      const importFile = document.getElementById('d-import-file');
      document.getElementById('d-import-bm')?.addEventListener('click', () => importFile?.click());
      importFile?.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const bms = Array.isArray(parsed) ? parsed : parsed.bookmarks || [];
          const hls = Array.isArray(parsed) ? [] : parsed.highlights || [];
          for (const item of bms) {
            if (item && item.id) {
              await TwLawDB.putBookmark(item);
              state.bookmarksMap.set(item.id, item);
            }
          }
          for (const hl of hls) {
            if (hl && hl.id) await TwLawDB.putHighlight(hl);
          }
          rebuildHighlightsIndex(await TwLawDB.getAllHighlights());
          updateVersionUI();
          updateBookmarksListBody();
          showToast(`成功匯入 ${bms.length} 筆書籤、${hls.length} 筆重點`);
        } catch (_) {
          showToast('匯入失敗：請確認 JSON 格式正確');
        }
      });

      document.getElementById('d-bm-search')?.addEventListener('input', (e) => {
        state.bookmarkSearch = e.target.value;
        updateBookmarksListBody();
      });
    } else {
      dom.mainContent.querySelectorAll('[data-bm-filter]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.bmFilter === state.bookmarkFilter);
      });
      if (document.activeElement !== existingInput) {
        existingInput.value = state.bookmarkSearch;
      }
    }
    updateBookmarksListBody();
  }

  function updateExtraLawsListBody() {
    const bodyEl = document.getElementById('d-extra-list-body');
    if (!bodyEl) return;

    const extraOnly = state.lawIndex.filter((item) => !item.is_core);
    const dlPill = document.getElementById('d-extra-dl-pill');
    const dlChip = dom.mainContent.querySelector('[data-extra-filter="downloaded"]');
    if (dlPill) dlPill.textContent = `已下載 ${state.extraLawsMap.size} 部`;
    if (dlChip) dlChip.textContent = `已下載 (${state.extraLawsMap.size})`;

    const q = state.extraSearch.trim().toLowerCase();
    const filtered = extraOnly
      .filter((item) => {
        if (state.extraHideAbandoned && item.abandoned) return false;
        const isDl = state.extraLawsMap.has(item.pcode);
        if (state.extraFilter === 'downloaded' && !isDl) return false;
        if (state.extraFilter === 'undownloaded' && isDl) return false;
        if (state.extraCategoryFilter !== 'all' && classifyLawItem(item) !== state.extraCategoryFilter) return false;
        if (!q) return true;
        return `${item.name} ${item.category} ${item.pcode}`.toLowerCase().includes(q);
      })
      .sort((a, b) => scoreLawMatch(b, q) - scoreLawMatch(a, q));

    const visible = filtered.slice(0, state.extraLimit);
    bodyEl.innerHTML =
      (visible
        .map((item) => {
          const isDl = state.extraLawsMap.has(item.pcode);
          const ltype = classifyLawItem(item);
          return `
            <div class="d-list-card" style="cursor:default;">
              <div class="d-list-card-row">
                <div>
                  <div style="font-weight:700; font-size:14.5px; margin-bottom:3px;">
                    ${TwLawParser.highlightText(TwLawParser.escapeHtml(item.name), q)}
                    <span class="extra-type-badge ${ltype}">${lawTypeLabel(ltype)}</span>
                    ${item.abandoned ? '<span class="law-meta-pill danger" style="margin-left:4px;">已廢止</span>' : ''}
                  </div>
                  <div style="font-size:12px; color:var(--text-muted);">${TwLawParser.escapeHtml(item.category || '')} · ${item.article_count} 條 · ${TwLawParser.escapeHtml(item.modified_date || '')}</div>
                </div>
                <div style="display:flex; gap:6px; flex-shrink:0;">
                  ${
                    isDl
                      ? `<button class="d-btn-primary" type="button" data-extra-open="${item.pcode}">開啟閱讀</button>
                         <button class="d-btn-secondary" type="button" data-extra-remove="${item.pcode}" title="移除快取">✕</button>`
                      : `<button class="d-btn-secondary" type="button" data-extra-download="${item.pcode}">下載離線</button>`
                  }
                </div>
              </div>
            </div>
          `;
        })
        .join('') || '<div class="d-empty">查無符合條件的法規</div>') +
      (filtered.length > state.extraLimit ? `<button id="d-extra-more" class="d-load-more" type="button">顯示更多（尚有 ${filtered.length - state.extraLimit} 部）</button>` : '');

    document.getElementById('d-extra-more')?.addEventListener('click', () => {
      state.extraLimit += 80;
      updateExtraLawsListBody();
    });
  }

  function renderExtraLawsView() {
    const extraOnly = state.lawIndex.filter((item) => !item.is_core);
    const existingInput = document.getElementById('d-extra-search');
    if (!existingInput) {
      dom.mainContent.innerHTML = `
        <div class="d-toolbar-card">
          <div class="d-toolbar-row">
            <h2>擴充法規庫（${extraOnly.length} 部）</h2>
            <span id="d-extra-dl-pill" class="law-meta-pill accent">已下載 ${state.extraLawsMap.size} 部</span>
          </div>
          <div class="d-filter-chips">
            <button class="d-chip-btn ${state.extraFilter === 'all' ? 'active' : ''}" data-extra-filter="all" type="button">全部</button>
            <button class="d-chip-btn ${state.extraFilter === 'downloaded' ? 'active' : ''}" data-extra-filter="downloaded" type="button">已下載 (${state.extraLawsMap.size})</button>
            <button class="d-chip-btn ${state.extraFilter === 'undownloaded' ? 'active' : ''}" data-extra-filter="undownloaded" type="button">未下載</button>
            <button class="d-chip-btn ${state.extraHideAbandoned ? 'active' : ''}" id="d-toggle-abandoned" type="button">${state.extraHideAbandoned ? '已隱藏廢止法' : '含已廢止法'}</button>
          </div>
          <div class="d-filter-chips">
            <button class="d-chip-btn ${state.extraCategoryFilter === 'all' ? 'active' : ''}" data-extra-cat="all" type="button">全部分類</button>
            <button class="d-chip-btn ${state.extraCategoryFilter === 'statute' ? 'active' : ''}" data-extra-cat="statute" type="button">法律</button>
            <button class="d-chip-btn ${state.extraCategoryFilter === 'detail' ? 'active' : ''}" data-extra-cat="detail" type="button">施行細則</button>
            <button class="d-chip-btn ${state.extraCategoryFilter === 'order' ? 'active' : ''}" data-extra-cat="order" type="button">辦法規則</button>
          </div>
          <input id="d-extra-search" class="d-inline-input" type="search"
            value="${TwLawParser.escapeHtml(state.extraSearch)}"
            placeholder="搜尋冷門法規或施行細則名稱（如：勞動基準法施行細則、消費者保護）..." />
        </div>
        <div id="d-extra-list-body"></div>
      `;

      document.getElementById('d-extra-search')?.addEventListener('input', (e) => {
        state.extraSearch = e.target.value;
        state.extraLimit = 80;
        updateExtraLawsListBody();
      });
    } else {
      dom.mainContent.querySelectorAll('[data-extra-filter]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.extraFilter === state.extraFilter);
      });
      dom.mainContent.querySelectorAll('[data-extra-cat]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.extraCat === state.extraCategoryFilter);
      });
      const toggleAbandoned = document.getElementById('d-toggle-abandoned');
      if (toggleAbandoned) {
        toggleAbandoned.classList.toggle('active', state.extraHideAbandoned);
        toggleAbandoned.textContent = state.extraHideAbandoned ? '已隱藏廢止法' : '含已廢止法';
      }
      if (document.activeElement !== existingInput) {
        existingInput.value = state.extraSearch;
      }
    }
    updateExtraLawsListBody();
  }

  function renderMainPane(flashArticleNo = null) {
    if (state.section === 'bookmarks') {
      clearDesktopProgressChrome();
      renderBookmarksView();
      return;
    }
    if (state.section === 'extra') {
      clearDesktopProgressChrome();
      renderExtraLawsView();
      return;
    }
    const tab = getActiveTab();
    if (!tab) return;
    if (tab.kind === 'interps') {
      clearDesktopProgressChrome();
      if (tab.mode === 'detail' && tab.interpId) renderInterpDetail(tab);
      else renderInterpList(tab);
    } else {
      if (tab.mode === 'law' && tab.pcode) {
        renderLawReader(tab, flashArticleNo);
      } else {
        clearDesktopProgressChrome();
        renderLawHome();
      }
    }
  }

  function syncActiveReasonButtons() {
    const topRef = state.refStack[state.refStack.length - 1];
    const activeKey =
      state.rightOpen && state.rightMode === 'ref' && topRef && topRef.kind === 'reason'
        ? `${topRef.pcode}::${topRef.articleNo}`
        : '';
    dom.mainContent?.querySelectorAll('.reason-art-btn[data-open-reason-pcode]').forEach((btn) => {
      const k = `${btn.dataset.openReasonPcode}::${btn.dataset.openReasonNo}`;
      btn.classList.toggle('expanded', k === activeKey);
    });
  }

  async function openReasonInRightPanel(pcode, articleNo) {
    const law = await ensureLawLoaded(pcode);
    const reasonsDoc = await ensureLawReasonsLoaded(pcode);
    const reasonEntry = reasonsDoc?.articles?.[articleNo];
    if (!law || !reasonEntry) {
      showToast('本條暫無數位化立法理由');
      return;
    }
    const top = state.refStack[state.refStack.length - 1];
    if (!top || top.kind !== 'reason' || top.pcode !== pcode || top.articleNo !== articleNo) {
      state.refStack.push({
        kind: 'reason',
        pcode: law.pcode,
        lawName: law.name,
        articleNo,
        reasonEntry
      });
    }
    state.rightMode = 'ref';
    setRightPanelOpen(true);
    renderRightPanel();
    syncActiveReasonButtons();
  }

  // =========================================================================
  // 右側非遮擋側欄：條文／釋字對照與立法理由 & 本條筆記
  // =========================================================================
  function renderRightPanel() {
    dom.rightTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.rightMode === state.rightMode));
    syncActiveReasonButtons();

    if (state.rightMode === 'ref') {
      const entry = state.refStack[state.refStack.length - 1];
      if (!entry) {
        dom.rightBody.innerHTML = `
          <div class="d-empty">
            <strong>🔗 對照與立法理由側欄</strong><br><br>
            在中央閱讀區點擊「立法理由」按鈕，<br>
            或點擊帶底線的「引用條文／釋字」超連結，<br>
            即可在此並排檢視，不會遮住或撐開主文。
          </div>
        `;
        return;
      }

      const backBtn = state.refStack.length > 1
        ? `<button id="d-ref-back" class="d-chip-btn" type="button">‹ 返回上一筆 (${state.refStack.length - 1})</button>`
        : '';

      if (entry.kind === 'reason') {
        const bmId = `law:${entry.pcode}:${entry.articleNo}`;
        const isSaved = state.bookmarksMap.has(bmId);
        const re = entry.reasonEntry || {};
        dom.rightBody.innerHTML = `
          <div class="d-ref-header">
            <h3 class="d-ref-title">📖 ${TwLawParser.escapeHtml(entry.lawName)} ${TwLawParser.escapeHtml(entry.articleNo)}</h3>
            ${backBtn}
          </div>
          <div class="article-reason-box" style="margin-top:0;">
            <div class="article-reason-head">
              <span class="article-reason-meta">${TwLawParser.escapeHtml([re.date, re.action].filter(Boolean).join(' · ') || '立法／修法理由')}</span>
            </div>
            <div class="article-reason-body">${TwLawParser.escapeHtml(re.reason || '')}</div>
          </div>
          <div class="d-ref-actions">
            <button id="d-ref-cite-reason" class="d-btn-primary" type="button">＋ 引用至本條筆記</button>
            <button id="d-ref-note" class="d-btn-secondary" type="button">📝 撰寫筆記</button>
            <button id="d-ref-bm" class="d-btn-secondary" type="button">${isSaved ? '★ 已存書籤' : '☆ 加入書籤'}</button>
          </div>
        `;
      } else if (entry.kind === 'law-multi') {
        dom.rightBody.innerHTML = `
          <div class="d-ref-header">
            <h3 class="d-ref-title">${TwLawParser.escapeHtml(entry.lawName)}（${TwLawParser.escapeHtml(entry.label)}）</h3>
            ${backBtn}
          </div>
          ${entry.items
            .map(
              (art) => `
              <div style="margin-bottom:14px; padding-bottom:12px; border-bottom:1px solid var(--border);">
                <div class="article-no" style="margin-bottom:6px;">${TwLawParser.escapeHtml(art.no)}</div>
                <div class="article-body">${TwLawParser.formatArticleParagraphsHtml(art.content, { pcode: entry.pcode, lawName: entry.lawName, currentArticleNo: art.no }, state.lawLookup, '')}</div>
              </div>
            `
            )
            .join('')}
        `;
      } else if (entry.kind === 'law') {
        const bmId = `law:${entry.pcode}:${entry.articleNo}`;
        const isSaved = state.bookmarksMap.has(bmId);
        const reasonsDoc = state.reasonsByPcode.get(entry.pcode);
        const reasonEntry = reasonsDoc?.articles?.[entry.articleNo];

        dom.rightBody.innerHTML = `
          <div class="d-ref-header">
            <h3 class="d-ref-title">${TwLawParser.escapeHtml(entry.lawName)} ${TwLawParser.escapeHtml(entry.articleNo)}</h3>
            ${backBtn}
          </div>
          <div class="article-body">${TwLawParser.formatArticleParagraphsHtml(entry.content, { pcode: entry.pcode, lawName: entry.lawName, currentArticleNo: entry.articleNo }, state.lawLookup, '')}</div>
          ${
            reasonEntry
              ? `<div class="article-reason-box">
                   <div class="article-reason-head">
                     <span class="article-reason-meta">📖 ${TwLawParser.escapeHtml([reasonEntry.date, reasonEntry.action].filter(Boolean).join(' · ') || '立法理由')}</span>
                   </div>
                   <div class="article-reason-body">${TwLawParser.escapeHtml(reasonEntry.reason)}</div>
                 </div>`
              : ''
          }
          <div class="d-ref-actions">
            <button id="d-ref-open-tab" class="d-btn-primary" type="button">在中央分頁開啟</button>
            <button id="d-ref-bm" class="d-btn-secondary" type="button">${isSaved ? '★ 已存書籤' : '☆ 加入書籤'}</button>
            <button id="d-ref-note" class="d-btn-secondary" type="button">📝 撰寫筆記</button>
          </div>
        `;
      } else if (entry.kind === 'interp') {
        const it = entry.item;
        const isSaved = state.bookmarksMap.has(`interp:${it.id}`);
        dom.rightBody.innerHTML = `
          <div class="d-ref-header">
            <h3 class="d-ref-title">${TwLawParser.escapeHtml(it.case_no)}</h3>
            ${backBtn}
          </div>
          ${it.title ? `<div style="font-weight:700; margin-bottom:10px;">${TwLawParser.escapeHtml(it.title)}</div>` : ''}
          ${it.issue ? `<div class="d-interp-label">爭點</div><div class="article-body" style="margin-bottom:12px;">${TwLawParser.linkifyAndHighlight(it.issue, {}, state.lawLookup, '')}</div>` : ''}
          <div class="d-interp-label">${it.type === '釋字' ? '解釋文' : '主文'}</div>
          <div class="article-body">${TwLawParser.linkifyAndHighlight(it.holding || '', {}, state.lawLookup, '')}</div>
          <div class="d-ref-actions">
            <button id="d-ref-open-tab" class="d-btn-primary" type="button">在中央分頁開啟</button>
            <button id="d-ref-bm" class="d-btn-secondary" type="button">${isSaved ? '★ 已存書籤' : '☆ 加入書籤'}</button>
            <button id="d-ref-note" class="d-btn-secondary" type="button">📝 撰寫筆記</button>
          </div>
        `;
      }
      return;
    }

    // Mode: 'note'
    const target = state.activeNoteTarget;
    if (!target) {
      dom.rightBody.innerHTML = `
        <div class="d-empty">
          <strong>📝 筆記與立法理由側欄</strong><br><br>
          點擊任意條文或釋字上的「筆記」按鈕，<br>
          即可在此邊看法條邊撰寫爭點與實務筆記，<br>
          並可一鍵引用官方立法理由。
        </div>
      `;
      return;
    }

    const existingBm = state.bookmarksMap.get(target.id);
    const titleText = target.kind === 'law' ? `${target.lawName} ${target.articleNo}` : target.caseNo;
    const reasonsDoc = target.kind === 'law' ? state.reasonsByPcode.get(target.pcode) : null;
    const reasonEntry = target.kind === 'law' ? reasonsDoc?.articles?.[target.articleNo] : null;

    dom.rightBody.innerHTML = `
      <div class="d-ref-header">
        <h3 class="d-ref-title">📝 ${TwLawParser.escapeHtml(titleText)}</h3>
      </div>
      <div class="d-note-preview">${TwLawParser.escapeHtml((target.snippet || '').slice(0, 260))}${(target.snippet || '').length > 260 ? '…' : ''}</div>
      <textarea id="d-side-note-textarea" class="d-note-textarea" placeholder="輸入爭點重點、實務見解、學說整理或考試口訣...">${TwLawParser.escapeHtml(existingBm?.note || '')}</textarea>
      <div style="display:flex; gap:8px; justify-content:flex-end; margin-bottom:14px;">
        ${existingBm ? '<button id="d-side-note-delete" class="d-btn-danger" type="button">移除書籤</button>' : ''}
        <button id="d-side-note-save" class="d-btn-primary" type="button">儲存筆記</button>
      </div>
      ${
        reasonEntry
          ? `<div class="article-reason-box">
               <div class="article-reason-head">
                 <span class="article-reason-meta">📖 官方立法理由（${TwLawParser.escapeHtml([reasonEntry.date, reasonEntry.action].filter(Boolean).join(' · ') || '理由')}）</span>
                 <button id="d-side-cite-reason" class="reason-cite-btn" type="button">＋ 插入筆記框</button>
               </div>
               <div class="article-reason-body">${TwLawParser.escapeHtml(reasonEntry.reason)}</div>
             </div>`
          : ''
      }
    `;

    document.getElementById('d-side-note-save')?.addEventListener('click', async () => {
      const noteText = (document.getElementById('d-side-note-textarea')?.value || '').trim();
      const bm = existingBm ? { ...existingBm, note: noteText } : { ...target, note: noteText };
      await TwLawDB.putBookmark(bm);
      state.bookmarksMap.set(bm.id, bm);
      renderAll();
      showToast('筆記已儲存');
    });

    document.getElementById('d-side-note-delete')?.addEventListener('click', async () => {
      await TwLawDB.deleteBookmark(target.id);
      state.bookmarksMap.delete(target.id);
      renderAll();
      showToast('已移除書籤');
    });

    document.getElementById('d-side-cite-reason')?.addEventListener('click', () => {
      const ta = document.getElementById('d-side-note-textarea');
      if (!ta || !reasonEntry) return;
      const head = [reasonEntry.date, reasonEntry.action].filter(Boolean).join(' ');
      const block = `【立法理由${head ? ' ' + head : ''}】\n${reasonEntry.reason}`;
      ta.value = ta.value.trim() ? `${ta.value.trim()}\n\n${block}` : block;
      ta.focus();
    });
  }

  async function openRefInRightPanel(refLink) {
    const type = refLink.dataset.refType;
    setRightPanelOpen(true);
    state.rightMode = 'ref';
    try {
      if (type === 'interp') {
        const item = state.interpsById.get(refLink.dataset.interpId);
        if (!item) return showToast(`找不到 ${refLink.dataset.interpId}`);
        state.refStack.push({ kind: 'interp', item });
        renderRightPanel();
      } else if (type === 'law') {
        const law = await ensureLawLoaded(refLink.dataset.pcode);
        await ensureLawReasonsLoaded(law.pcode);
        const art = (law.articles || []).find((a) => a.type === 'A' && a.no === refLink.dataset.articleNo);
        if (!art) return showToast(`找不到 ${law.name} ${refLink.dataset.articleNo}`);
        state.refStack.push({ kind: 'law', pcode: law.pcode, lawName: law.name, articleNo: art.no, content: art.content });
        renderRightPanel();
      } else if (type === 'law-multi') {
        const law = await ensureLawLoaded(refLink.dataset.pcode);
        const nos = (refLink.dataset.articleNos || '').split('|').filter(Boolean);
        const items = nos.map((no) => (law.articles || []).find((a) => a.type === 'A' && a.no === no)).filter(Boolean);
        if (!items.length) return showToast(`找不到引用條文`);
        state.refStack.push({ kind: 'law-multi', pcode: law.pcode, lawName: law.name, label: refLink.textContent, items });
        renderRightPanel();
      }
    } catch (_) {
      showToast('無法載入引用條文');
    }
  }

  function buildBookmarkDraft(kind, payload) {
    const id = kind === 'law' ? `law:${payload.pcode}:${payload.articleNo}` : `interp:${payload.interpId}`;
    if (kind === 'law') {
      const law = state.lawsByPcode.get(payload.pcode);
      const art = (law?.articles || []).find((a) => a.type === 'A' && a.no === payload.articleNo);
      if (!law || !art) return null;
      return { id, kind: 'law', pcode: law.pcode, lawName: law.name, articleNo: art.no, snippet: art.content, note: '' };
    }
    const item = state.interpsById.get(payload.interpId);
    if (!item) return null;
    return { id, kind: 'interp', interpId: item.id, caseNo: item.case_no, title: item.title, snippet: item.holding || item.issue || '', note: '' };
  }

  function openNoteInRightPanel(kind, payload) {
    const draft = buildBookmarkDraft(kind, payload);
    if (!draft) return;
    state.activeNoteTarget = draft;
    state.rightMode = 'note';
    setRightPanelOpen(true);
    renderRightPanel();
    requestAnimationFrame(() => document.getElementById('d-side-note-textarea')?.focus());
  }

  async function toggleOrCreateBookmark(kind, payload) {
    const id = kind === 'law' ? `law:${payload.pcode}:${payload.articleNo}` : `interp:${payload.interpId}`;
    if (state.bookmarksMap.has(id)) {
      openNoteInRightPanel(kind, payload);
      return;
    }
    const draft = buildBookmarkDraft(kind, payload);
    if (!draft) return;
    await TwLawDB.putBookmark(draft);
    state.bookmarksMap.set(id, draft);
    renderAll();
    showToast('已加入書籤');
  }

  async function appendReasonToNote(pcode, articleNo) {
    const reasonsDoc = state.reasonsByPcode.get(pcode);
    const entry = reasonsDoc?.articles?.[articleNo];
    if (!entry || !entry.reason) return;
    const id = `law:${pcode}:${articleNo}`;
    let bm = state.bookmarksMap.get(id);
    if (!bm) {
      bm = buildBookmarkDraft('law', { pcode, articleNo });
      if (!bm) return;
    }
    const head = [entry.date, entry.action].filter(Boolean).join(' ');
    const snippet = `【立法理由${head ? ' ' + head : ''}】\n${entry.reason}`;
    bm.note = (bm.note || '').trim() ? `${bm.note.trim()}\n\n${snippet}` : snippet;
    await TwLawDB.putBookmark(bm);
    state.bookmarksMap.set(id, bm);
    state.activeNoteTarget = bm;
    state.rightMode = 'note';
    setRightPanelOpen(true);
    renderAll();
    showToast('已將立法理由引用至本條筆記');
  }

  // =========================================================================
  // 全局快速檢索（Ctrl+F + 鍵盤 ↑/↓/Enter + 本法置頂 + 權重排序）
  // =========================================================================
  function getActiveReadingLaw() {
    const tab = getActiveTab();
    if (state.section === 'laws' && tab && tab.kind === 'laws' && tab.mode === 'law' && tab.pcode) {
      return state.lawsByPcode.get(tab.pcode) || null;
    }
    return null;
  }

  function runGlobalSearch(rawQuery) {
    const q = (rawQuery || '').trim();
    state.searchQuery = q;
    state.searchSelectedIdx = -1;
    dom.searchClear.classList.toggle('hidden', !q);
    if (!q) {
      dom.searchPopover.classList.add('hidden');
      state.searchHits = [];
      return;
    }

    const qLower = q.toLowerCase();
    const terms = qLower.split(/\s+/).filter(Boolean);
    const hits = [];
    const activeLaw = getActiveReadingLaw();

    const parsed = TwLawParser.parseQuickQuery(q, state.lawIndex, state.lawLookup);
    if (parsed.type === 'law-article') {
      hits.push({
        kind: 'jump-law-art',
        pcode: parsed.law.pcode,
        articleNo: parsed.articleNo,
        isCurrentLaw: Boolean(activeLaw && parsed.law.pcode === activeLaw.pcode),
        title: `⚡ 直達：${parsed.law.name} ${parsed.articleNo}`,
        snippet: '按下 Enter 立即開啟並定位至該條文'
      });
    } else if (parsed.type === 'interp') {
      const target = state.interpsById.get(parsed.interpId);
      if (target) {
        hits.push({
          kind: 'jump-interp',
          interpId: target.id,
          title: `⚡ 直達：${target.case_no}${target.title ? '【' + target.title + '】' : ''}`,
          snippet: (target.issue || target.holding || '').slice(0, 100)
        });
      }
    }

    // 本法內容置頂（當正在閱讀某部法條時，優先呈現該法條號直達與關鍵字命中）
    const activeSeenArtNos = new Set();
    if (activeLaw) {
      const directArtNo = TwLawParser.parseArticleNoInput(q);
      if (directArtNo) {
        const matchedArt = (activeLaw.articles || []).find((a) => a.type === 'A' && a.no === directArtNo);
        if (matchedArt) {
          activeSeenArtNos.add(matchedArt.no);
          hits.push({
            kind: 'scoped-jump-art',
            isCurrentLaw: true,
            pcode: activeLaw.pcode,
            articleNo: matchedArt.no,
            title: `⚡ 本法直達：${activeLaw.name} ${matchedArt.no}`,
            snippet: matchedArt.content.slice(0, 130)
          });
        }
      }

      let activeHitCount = 0;
      for (const art of activeLaw.articles || []) {
        if (art.type !== 'A' || activeSeenArtNos.has(art.no)) continue;
        const hay = `${art.no} ${art.content}`.toLowerCase();
        if (terms.every((t) => hay.includes(t))) {
          activeSeenArtNos.add(art.no);
          hits.push({
            kind: 'scoped-law-art',
            isCurrentLaw: true,
            pcode: activeLaw.pcode,
            articleNo: art.no,
            title: `${activeLaw.name} ${art.no}`,
            snippet: art.content.slice(0, 130)
          });
          if (++activeHitCount >= 30) break;
        }
      }
    }

    const matchedLaws = state.lawIndex
      .filter((item) => item.name.toLowerCase().includes(qLower))
      .sort((a, b) => scoreLawMatch(b, qLower) - scoreLawMatch(a, qLower))
      .slice(0, 25);

    for (const item of matchedLaws) {
      const ltype = lawTypeLabel(classifyLawItem(item));
      const dl = item.is_core || state.extraLawsMap.has(item.pcode);
      hits.push({
        kind: 'law-name',
        pcode: item.pcode,
        title: `📘 ${item.name}${item.abandoned ? '（已廢止）' : ''}`,
        snippet: `[${ltype}] ${dl ? '已離線快取' : '按需下載'} · ${item.article_count} 條`
      });
    }

    const sortedLaws = Array.from(state.lawsByPcode.values()).sort((a, b) => {
      const ia = state.lawIndexMap.get(a.pcode) || a;
      const ib = state.lawIndexMap.get(b.pcode) || b;
      return scoreLawMatch(ib, '') - scoreLawMatch(ia, '');
    });

    let artHitCount = 0;
    for (const law of sortedLaws) {
      if (activeLaw && law.pcode === activeLaw.pcode) continue;
      for (const art of law.articles || []) {
        if (art.type !== 'A') continue;
        const hay = `${law.name} ${art.no} ${art.content}`.toLowerCase();
        if (terms.every((t) => hay.includes(t))) {
          hits.push({
            kind: 'law-art',
            pcode: law.pcode,
            articleNo: art.no,
            title: `${law.name} ${art.no}`,
            snippet: art.content.slice(0, 130)
          });
          if (++artHitCount >= 40) break;
        }
      }
      if (artHitCount >= 40) break;
    }

    let interpHitCount = 0;
    for (let i = state.interps.length - 1; i >= 0; i--) {
      const it = state.interps[i];
      const hay = `${it.case_no} ${it.title} ${it.issue} ${it.holding}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        hits.push({
          kind: 'interp',
          interpId: it.id,
          title: `${it.case_no}${it.title ? '【' + it.title + '】' : ''}`,
          snippet: (it.issue || it.holding || '').slice(0, 130)
        });
        if (++interpHitCount >= 25) break;
      }
    }

    state.searchHits = hits;
    state.searchSelectedIdx = hits.length ? 0 : -1;
    renderSearchPopover();
  }

  function renderSearchPopover() {
    const hits = state.searchHits;
    const q = state.searchQuery;
    const activeLaw = getActiveReadingLaw();
    const scopedCount = hits.filter((h) => h.isCurrentLaw).length;
    dom.searchSummary.textContent =
      activeLaw && scopedCount > 0
        ? `「${q}」本法置頂 ${scopedCount} 筆 · 共 ${hits.length} 筆`
        : `「${q}」找到 ${hits.length} 筆結果`;
    dom.searchResults.innerHTML = hits.length
      ? hits
          .map(
            (h, i) => `
            <div class="d-search-hit ${h.isCurrentLaw ? 'is-current-law' : ''} ${i === state.searchSelectedIdx ? 'selected' : ''}" data-hit-idx="${i}">
              <div class="d-search-hit-title">
                ${h.isCurrentLaw ? '<span class="d-search-scope-badge">本法</span>' : ''}
                ${TwLawParser.highlightText(TwLawParser.escapeHtml(h.title), q)}
              </div>
              <div class="d-search-hit-sub">${TwLawParser.highlightText(TwLawParser.escapeHtml(h.snippet), q)}</div>
            </div>
          `
          )
          .join('')
      : '<div class="d-empty" style="padding:20px;">找不到相關條文或釋字</div>';
    dom.searchPopover.classList.remove('hidden');
  }

  async function activateSearchHit(hit) {
    if (!hit) return;
    dom.searchPopover.classList.add('hidden');
    if (hit.kind === 'jump-law-art' || hit.kind === 'scoped-jump-art') {
      await openLawInTab(hit.pcode, hit.articleNo, '', false);
    } else if (hit.kind === 'scoped-law-art' || hit.kind === 'law-art') {
      await openLawInTab(hit.pcode, hit.articleNo, state.searchQuery, false);
    } else if (hit.kind === 'law-name') {
      await openLawInTab(hit.pcode, null, '', false);
    } else if (hit.kind === 'jump-interp' || hit.kind === 'interp') {
      openInterpInTab(hit.interpId, hit.kind === 'interp' ? state.searchQuery : '', false);
    }
  }

  // =========================================================================
  // 四色劃重點浮窗
  // =========================================================================
  function hideHighlightPopover() {
    dom.hlPopover.classList.add('hidden');
    state.pendingSelection = null;
    state.pendingRemoveHlId = null;
  }

  function positionHighlightPopover(rect) {
    const top = Math.min(window.innerHeight - 60, Math.max(62, rect.bottom + 10));
    const left = Math.min(window.innerWidth - 130, Math.max(130, rect.left + rect.width / 2));
    dom.hlPopover.style.top = `${top}px`;
    dom.hlPopover.style.left = `${left}px`;
    dom.hlPopover.classList.remove('hidden');
  }

  function checkSelectionForHighlight() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      if (!state.pendingRemoveHlId) hideHighlightPopover();
      return;
    }
    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
    const endEl = range.endContainer.nodeType === 3 ? range.endContainer.parentElement : range.endContainer;
    const bodyStart = startEl?.closest?.('.article-body[data-hl-key]');
    const bodyEnd = endEl?.closest?.('.article-body[data-hl-key]');
    if (!bodyStart || bodyStart !== bodyEnd || !dom.mainContent.contains(bodyStart)) return;

    const offsets = TwLawParser.getSelectionOffsetsInElement(bodyStart, range);
    if (!offsets.text.trim() || offsets.end <= offsets.start) return;

    state.pendingSelection = {
      targetKey: bodyStart.dataset.hlKey,
      label: bodyStart.dataset.hlLabel || bodyStart.dataset.hlKey,
      start: offsets.start,
      end: offsets.end,
      text: offsets.text
    };
    state.pendingRemoveHlId = null;
    dom.hlAddGroup.classList.remove('hidden');
    dom.hlRemove.classList.add('hidden');
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) positionHighlightPopover(rect);
  }

  // =========================================================================
  // 統一渲染 & 事件綁定
  // =========================================================================
  function renderAll(flashArticleNo = null) {
    applyActiveLawColor();
    renderNavAndTabs();
    renderSidebarDynamic();
    renderMainPane(flashArticleNo);
    renderRightPanel();
  }

  async function copyLawArticle(pcode, articleNo) {
    const law = state.lawsByPcode.get(pcode);
    const art = (law?.articles || []).find((a) => a.type === 'A' && a.no === articleNo);
    if (!law || !art) return;
    const cleanBody = (art.content || '').split(/\n+/).map((l) => l.trim()).filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(`${law.name} ${art.no}\n${cleanBody}`);
      showToast(`已複製 ${law.name} ${art.no}`);
    } catch (_) {
      showToast('複製失敗');
    }
  }

  function setupDesktopTabReordering() {
    let justDragged = false;
    let drag = null;

    const commitDomTabOrder = () => {
      const currentKind = state.section === 'interps' ? 'interps' : 'laws';
      const pinnedId = currentKind === 'interps' ? 'dtab_interp_home' : 'dtab_home';
      const orderedIds = Array.from(dom.tabsScroll.querySelectorAll('.d-tab[data-tab-id]'))
        .map((el) => el.dataset.tabId)
        .filter((id) => id && id !== 'dtab_home' && id !== 'dtab_interp_home');
      if (!orderedIds.length) return;
      const byId = new Map(state.tabs.map((t) => [t.id, t]));
      const pinnedTab = byId.get(pinnedId);
      const reordered = orderedIds.map((id) => byId.get(id)).filter(Boolean);
      const remainingSame = state.tabs.filter((t) => t.kind === currentKind && t.id !== pinnedId && !orderedIds.includes(t.id));
      const otherKind = state.tabs.filter((t) => t.kind !== currentKind);
      state.tabs = [...(pinnedTab ? [pinnedTab] : []), ...reordered, ...remainingSame, ...otherKind];
      persistTabs();
    };

    const animateFlipSiblings = (draggedEl, mutateDom) => {
      const siblings = Array.from(dom.tabsScroll.querySelectorAll('.d-tab')).filter((el) => el !== draggedEl);
      const beforeLeft = new Map(siblings.map((el) => [el, el.getBoundingClientRect().left]));
      mutateDom();
      siblings.forEach((el) => {
        const prev = beforeLeft.get(el);
        const next = el.getBoundingClientRect().left;
        const delta = prev - next;
        if (Math.abs(delta) > 0.5) {
          el.style.transition = 'none';
          el.style.transform = `translate3d(${delta}px, 0, 0)`;
          void el.offsetWidth;
          el.style.transition = 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)';
          el.style.transform = 'translate3d(0, 0, 0)';
          setTimeout(() => {
            el.style.transition = '';
            el.style.transform = '';
          }, 190);
        }
      });
    };

    const onPointerMove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      if (!drag.active) {
        if (Math.abs(dx) < 5) return;
        drag.active = true;
        justDragged = true;
        window.getSelection()?.removeAllRanges();
        document.body.classList.add('is-dragging-tab');
        drag.tabEl.classList.add('dragging');
        dom.tabsScroll.classList.add('is-reordering');
      }

      const { tabEl, grabOffsetX } = drag;
      const desiredLeft = e.clientX - grabOffsetX;
      const curRect = tabEl.getBoundingClientRect();
      const baseLeft = curRect.left - drag.currentOffsetX;
      let offsetX = desiredLeft - baseLeft;
      tabEl.style.transition = 'none';
      tabEl.style.transform = `translate3d(${offsetX}px, 0, 0)`;
      drag.currentOffsetX = offsetX;

      // 依拖曳中心點與鄰居分頁中點即時換位（FLIP 平滑動畫）
      const draggedCenter = curRect.left - drag.currentOffsetX + offsetX + curRect.width / 2;
      const siblings = Array.from(dom.tabsScroll.querySelectorAll('.d-tab')).filter((el) => el !== tabEl);
      for (const sib of siblings) {
        const sRect = sib.getBoundingClientRect();
        const sMid = sRect.left + sRect.width / 2;
        const tabIdx = Array.from(dom.tabsScroll.children).indexOf(tabEl);
        const sibIdx = Array.from(dom.tabsScroll.children).indexOf(sib);
        if (sibIdx > tabIdx && draggedCenter > sMid) {
          const prevRectLeft = tabEl.getBoundingClientRect().left;
          animateFlipSiblings(tabEl, () => dom.tabsScroll.insertBefore(tabEl, sib.nextSibling));
          const newBaseLeft = tabEl.getBoundingClientRect().left - drag.currentOffsetX;
          drag.currentOffsetX = prevRectLeft - newBaseLeft;
          tabEl.style.transform = `translate3d(${drag.currentOffsetX}px, 0, 0)`;
          break;
        } else if (sibIdx < tabIdx && draggedCenter < sMid) {
          const prevRectLeft = tabEl.getBoundingClientRect().left;
          animateFlipSiblings(tabEl, () => dom.tabsScroll.insertBefore(tabEl, sib));
          const newBaseLeft = tabEl.getBoundingClientRect().left - drag.currentOffsetX;
          drag.currentOffsetX = prevRectLeft - newBaseLeft;
          tabEl.style.transform = `translate3d(${drag.currentOffsetX}px, 0, 0)`;
          break;
        }
      }
    };

    const onPointerEnd = () => {
      if (!drag) return;
      const { tabEl, active } = drag;
      drag = null;
      document.body.classList.remove('is-dragging-tab');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);

      if (active) {
        tabEl.style.transition = 'transform 0.16s cubic-bezier(0.22, 1, 0.36, 1)';
        tabEl.style.transform = 'translate3d(0, 0, 0)';
        setTimeout(() => {
          tabEl.classList.remove('dragging');
          tabEl.style.transition = '';
          tabEl.style.transform = '';
          dom.tabsScroll.classList.remove('is-reordering');
          commitDomTabOrder();
        }, 165);
        setTimeout(() => {
          justDragged = false;
        }, 220);
      }
    };

    dom.tabsScroll.addEventListener(
      'click',
      (e) => {
        if (justDragged) {
          e.stopPropagation();
          e.preventDefault();
        }
      },
      true
    );

    dom.tabsScroll.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const tabEl = e.target.closest('.d-tab[data-tab-id]');
      if (!tabEl || e.target.closest('[data-close-tab]')) return;
      e.preventDefault();
      const rect = tabEl.getBoundingClientRect();
      drag = {
        tabEl,
        startX: e.clientX,
        grabOffsetX: e.clientX - rect.left,
        currentOffsetX: 0,
        active: false
      };
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
    });
  }

  function bindEvents() {
    dom.navItems.forEach((btn) => btn.addEventListener('click', () => switchSection(btn.dataset.section)));
    dom.navLayoutToggle?.addEventListener('click', () => {
      setNavLayout(state.navLayout === 'grid' ? 'list' : 'grid');
    });

    dom.toggleLeft?.addEventListener('click', () => setLeftSidebarOpen(!state.leftOpen));
    dom.settingsBtn?.addEventListener('click', () => openSettingsModal(false));
    dom.settingsClose?.addEventListener('click', closeSettingsModal);
    dom.settingsOverlay?.addEventListener('click', (e) => {
      if (e.target === dom.settingsOverlay) closeSettingsModal();
    });
    dom.themeButtons?.forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeVal));
    });
    dom.fontRange?.addEventListener('input', (e) => applyFontSize(e.target.value));
    dom.fontDec?.addEventListener('click', () => applyFontSize(state.fontSize - 1));
    dom.fontInc?.addEventListener('click', () => applyFontSize(state.fontSize + 1));
    dom.hlConfig?.addEventListener('click', (e) => {
      e.stopPropagation();
      openSettingsModal(true);
    });
    dom.hlEditorList?.addEventListener('input', (e) => {
      const colorSlot = e.target.dataset.hlEditColor;
      if (colorSlot && HL_COLORS[colorSlot]) {
        HL_COLORS[colorSlot].color = e.target.value;
        saveHighlightPalette();
        if (state.section === 'bookmarks') updateBookmarksListBody();
        return;
      }
      const labelSlot = e.target.dataset.hlEditLabel;
      if (labelSlot && HL_COLORS[labelSlot]) {
        const val = e.target.value.trim().slice(0, 6) || DEFAULT_HL_PALETTE[labelSlot].label;
        HL_COLORS[labelSlot].label = val;
        HL_COLORS[labelSlot].full = val;
        saveHighlightPalette();
        if (state.section === 'bookmarks') updateBookmarksListBody();
      }
    });
    dom.hlResetColors?.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEYS.HL_PALETTE);
      loadHighlightPalette();
      renderHlColorModal();
      if (state.section === 'bookmarks') updateBookmarksListBody();
      showToast('已重設為預設劃重點顏色');
    });

    dom.settingsLawColorSwatches?.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-set-law-color]');
      if (!dot) return;
      setLawColor(dot.dataset.colorPcode, dot.dataset.setLawColor);
      dom.settingsLawColorSwatches.innerHTML = renderLawColorSwatchesHtml(dot.dataset.colorPcode);
    });

    dom.forceUpdate?.addEventListener('click', async () => {
      closeSettingsModal();
      await checkCloudUpdates(true);
    });
    dom.toggleRight.addEventListener('click', () => setRightPanelOpen(!state.rightOpen));
    dom.rightClose?.addEventListener('click', () => setRightPanelOpen(false));
    dom.rightCollapseBtn?.addEventListener('click', () => setRightPanelOpen(false));

    // 分頁列事件與絲滑拖曳排序、右側條號進度滑軌、左右欄寬度拖動
    setupDesktopTabReordering();
    setupDesktopChapterRail();
    setupPanelResizers();
    window.addEventListener('resize', () => layoutDesktopRailMilestones());
    dom.tabsPinned.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab-id]');
      if (tab) switchToTab(tab.dataset.tabId);
    });
    dom.tabsScroll.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close-tab]');
      if (closeBtn) {
        e.stopPropagation();
        closeTab(closeBtn.dataset.closeTab);
        return;
      }
      const tab = e.target.closest('[data-tab-id]');
      if (tab) switchToTab(tab.dataset.tabId);
    });
    dom.tabsScroll.addEventListener('auxclick', (e) => {
      if (e.button === 1) {
        const tab = e.target.closest('[data-tab-id]');
        if (tab) closeTab(tab.dataset.tabId);
      }
    });

    // 左側欄動態區點擊
    dom.sidebarDynamic.addEventListener('click', async (e) => {
      const chapEl = e.target.closest('[data-jump-chap]');
      if (chapEl) {
        const target = document.getElementById(chapEl.dataset.jumpChap);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const openLawEl = e.target.closest('[data-open-pcode]');
      if (openLawEl) {
        await openLawInTab(openLawEl.dataset.openPcode, null, '', false);
      }
    });

    // 右側欄 Tab 與動作
    dom.rightTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.rightMode = btn.dataset.rightMode;
        renderRightPanel();
      });
    });

    dom.rightBody.addEventListener('click', async (e) => {
      if (e.target.closest('#d-ref-back')) {
        state.refStack.pop();
        renderRightPanel();
        return;
      }
      const refLink = e.target.closest('.law-ref-link');
      if (refLink) {
        e.preventDefault();
        await openRefInRightPanel(refLink);
        return;
      }
      const entry = state.refStack[state.refStack.length - 1];
      if (!entry) return;
      if (e.target.closest('#d-ref-cite-reason')) {
        if (entry.kind === 'reason' || entry.kind === 'law') {
          await appendReasonToNote(entry.pcode, entry.articleNo);
        }
      } else if (e.target.closest('#d-ref-open-tab')) {
        if (entry.kind === 'law' || entry.kind === 'reason') await openLawInTab(entry.pcode, entry.articleNo, '', true);
        else if (entry.kind === 'interp') openInterpInTab(entry.item.id, '', true);
      } else if (e.target.closest('#d-ref-bm')) {
        if (entry.kind === 'law' || entry.kind === 'reason') await toggleOrCreateBookmark('law', { pcode: entry.pcode, articleNo: entry.articleNo });
        else if (entry.kind === 'interp') await toggleOrCreateBookmark('interp', { interpId: entry.item.id });
      } else if (e.target.closest('#d-ref-note')) {
        if (entry.kind === 'law' || entry.kind === 'reason') openNoteInRightPanel('law', { pcode: entry.pcode, articleNo: entry.articleNo });
        else if (entry.kind === 'interp') openNoteInRightPanel('interp', { interpId: entry.item.id });
      }
    });

    // 中央主區點擊事件委派
    dom.mainContent.addEventListener('click', async (e) => {
      const userHl = e.target.closest('mark.user-hl');
      const sel = window.getSelection();
      if (userHl && (!sel || sel.isCollapsed) && !e.target.closest('.law-ref-link') && state.section !== 'bookmarks') {
        e.stopPropagation();
        state.pendingRemoveHlId = userHl.dataset.hlId;
        state.pendingSelection = null;
        dom.hlAddGroup.classList.add('hidden');
        dom.hlRemove.classList.remove('hidden');
        positionHighlightPopover(userHl.getBoundingClientRect());
        return;
      }

      const refLink = e.target.closest('.law-ref-link');
      if (refLink) {
        e.preventDefault();
        hideHighlightPopover();
        await openRefInRightPanel(refLink);
        return;
      }

      if (e.target.closest('[data-clear-hl-query]')) {
        const cur = getActiveTab();
        if (cur && cur.highlightQuery) {
          cur.highlightQuery = '';
          persistTabs();
          renderMainPane();
        }
        return;
      }

      const openReasonBtn = e.target.closest('[data-open-reason-pcode]');
      if (openReasonBtn) {
        await openReasonInRightPanel(openReasonBtn.dataset.openReasonPcode, openReasonBtn.dataset.openReasonNo);
        return;
      }

      const noteBtn = e.target.closest('[data-note-action]');
      if (noteBtn) {
        openNoteInRightPanel(noteBtn.dataset.noteAction, {
          pcode: noteBtn.dataset.pcode,
          articleNo: noteBtn.dataset.articleNo,
          interpId: noteBtn.dataset.interpId
        });
        return;
      }

      const copyBtn = e.target.closest('[data-copy-art]');
      if (copyBtn) {
        await copyLawArticle(copyBtn.dataset.pcode, copyBtn.dataset.articleNo);
        return;
      }

      const bmBtn = e.target.closest('[data-bm-action]');
      if (bmBtn) {
        await toggleOrCreateBookmark(bmBtn.dataset.bmAction, {
          pcode: bmBtn.dataset.pcode,
          articleNo: bmBtn.dataset.articleNo,
          interpId: bmBtn.dataset.interpId
        });
        return;
      }

      const openPcode = e.target.closest('[data-open-pcode]');
      if (openPcode) {
        await openLawInTab(openPcode.dataset.openPcode, null, '', false);
        return;
      }

      const openInterp = e.target.closest('[data-open-interp]');
      if (openInterp) {
        openInterpInTab(openInterp.dataset.openInterp, '', false);
        return;
      }

      const interpType = e.target.closest('[data-interp-type]');
      if (interpType) {
        const tab = getActiveTab();
        if (tab && tab.kind === 'interps') {
          tab.interpTypeFilter = interpType.dataset.interpType;
          tab.interpLimit = 50;
          persistTabs();
          renderInterpList(tab);
        }
        return;
      }

      // 書籤頁操作
      if (e.target.closest('#d-bm-edit-hl-colors')) {
        openSettingsModal(true);
        return;
      }
      const bmFilter = e.target.closest('[data-bm-filter]');
      if (bmFilter) {
        state.bookmarkFilter = bmFilter.dataset.bmFilter;
        renderBookmarksView();
        return;
      }
      const hlFilter = e.target.closest('[data-hl-filter]');
      if (hlFilter) {
        state.bookmarkHlColor = hlFilter.dataset.hlFilter;
        renderBookmarksView();
        return;
      }
      const delHl = e.target.closest('[data-del-hl]');
      if (delHl) {
        e.stopPropagation();
        await TwLawDB.deleteHighlight(delHl.dataset.delHl);
        state.highlightsById.delete(delHl.dataset.delHl);
        rebuildHighlightsIndex([...state.highlightsById.values()]);
        renderAll();
        showToast('已移除重點標記');
        return;
      }
      const editBm = e.target.closest('[data-edit-bm]');
      if (editBm) {
        e.stopPropagation();
        const bm = state.bookmarksMap.get(editBm.dataset.editBm);
        if (bm) {
          state.activeNoteTarget = bm;
          state.rightMode = 'note';
          setRightPanelOpen(true);
          renderRightPanel();
        }
        return;
      }
      const jumpHl = e.target.closest('[data-jump-hl]');
      if (jumpHl) {
        const key = jumpHl.dataset.jumpHl;
        state.pendingFlashHlId = jumpHl.dataset.jumpHlId || null;
        if (key.startsWith('law:')) {
          const [, pcode, ...artParts] = key.split(':');
          await openLawInTab(pcode, artParts.join(':'), '', false);
        } else if (key.startsWith('interp:')) {
          const [, interpId] = key.split(':');
          openInterpInTab(interpId, '', false);
        }
        return;
      }
      const jumpBm = e.target.closest('[data-jump-bm]');
      if (jumpBm) {
        const bm = state.bookmarksMap.get(jumpBm.dataset.jumpBm);
        if (!bm) return;
        if (bm.kind === 'law') await openLawInTab(bm.pcode, bm.articleNo, '', false);
        else openInterpInTab(bm.caseNo, '', false);
        return;
      }

      // 擴充庫操作
      const extraFilter = e.target.closest('[data-extra-filter]');
      if (extraFilter) {
        state.extraFilter = extraFilter.dataset.extraFilter;
        state.extraLimit = 80;
        renderExtraLawsView();
        return;
      }
      const extraCat = e.target.closest('[data-extra-cat]');
      if (extraCat) {
        state.extraCategoryFilter = extraCat.dataset.extraCat;
        state.extraLimit = 80;
        renderExtraLawsView();
        return;
      }
      if (e.target.closest('#d-toggle-abandoned')) {
        state.extraHideAbandoned = !state.extraHideAbandoned;
        state.extraLimit = 80;
        renderExtraLawsView();
        return;
      }
      const dlBtn = e.target.closest('[data-extra-download]');
      if (dlBtn) {
        dlBtn.disabled = true;
        dlBtn.textContent = '下載中...';
        try {
          await ensureLawLoaded(dlBtn.dataset.extraDownload);
          renderExtraLawsView();
        } catch (_) {
          showToast('下載失敗');
          dlBtn.disabled = false;
          dlBtn.textContent = '下載離線';
        }
        return;
      }
      const openExtra = e.target.closest('[data-extra-open]');
      if (openExtra) {
        await openLawInTab(openExtra.dataset.extraOpen, null, '', false);
        return;
      }
      const rmExtra = e.target.closest('[data-extra-remove]');
      if (rmExtra) {
        const pcode = rmExtra.dataset.extraRemove;
        await TwLawDB.deleteExtraLaw(pcode);
        state.extraLawsMap.delete(pcode);
        state.lawsByPcode.delete(pcode);
        renderAll();
        showToast('已移除快取');
      }
    });

    // 乾淨複製（去除多餘空行）
    dom.mainContent.addEventListener('copy', (e) => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      const cleaned = sel.toString().replace(/\r\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
      if (cleaned && e.clipboardData) {
        e.preventDefault();
        e.clipboardData.setData('text/plain', cleaned);
      }
    });

    // 四色劃重點選取與移除
    dom.mainContent.addEventListener('mouseup', () => setTimeout(checkSelectionForHighlight, 60));
    dom.hlAddGroup.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-hl-color]');
      if (!btn || !state.pendingSelection) return;
      const color = btn.dataset.hlColor || 'yellow';
      const hl = { id: 'hl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), ...state.pendingSelection, color, createdAt: Date.now() };
      await TwLawDB.putHighlight(hl);
      rebuildHighlightsIndex([...state.highlightsById.values(), hl]);
      window.getSelection()?.removeAllRanges();
      hideHighlightPopover();
      renderAll();
      showToast(`已劃上「${(HL_COLORS[color] || HL_COLORS.yellow).full}」`);
    });
    dom.hlRemove.addEventListener('click', async () => {
      if (!state.pendingRemoveHlId) return;
      await TwLawDB.deleteHighlight(state.pendingRemoveHlId);
      state.highlightsById.delete(state.pendingRemoveHlId);
      rebuildHighlightsIndex([...state.highlightsById.values()]);
      hideHighlightPopover();
      renderAll();
      showToast('已移除重點標記');
    });

    // 全局搜尋框與鍵盤快捷鍵
    let searchTimer = null;
    dom.searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => runGlobalSearch(dom.searchInput.value), 120);
    });
    dom.searchInput.addEventListener('focus', () => {
      if (dom.searchInput.value.trim()) runGlobalSearch(dom.searchInput.value);
    });
    dom.searchClear.addEventListener('click', () => {
      dom.searchInput.value = '';
      runGlobalSearch('');
      dom.searchInput.focus();
    });
    dom.searchClose.addEventListener('click', () => dom.searchPopover.classList.add('hidden'));
    dom.searchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearTimeout(searchTimer);
      const q = dom.searchInput.value.trim();
      if (!q) return;
      if (state.searchQuery !== q || !state.searchHits.length) {
        runGlobalSearch(q);
      }
      if (state.searchHits.length) {
        const idx = state.searchSelectedIdx >= 0 ? state.searchSelectedIdx : 0;
        await activateSearchHit(state.searchHits[idx]);
      }
    });
    dom.searchResults.addEventListener('click', async (e) => {
      const hitEl = e.target.closest('[data-hit-idx]');
      if (hitEl) await activateSearchHit(state.searchHits[Number(hitEl.dataset.hitIdx)]);
    });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        dom.searchInput.focus();
        dom.searchInput.select();
        if (dom.searchInput.value.trim()) {
          runGlobalSearch(dom.searchInput.value);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (dom.settingsOverlay && !dom.settingsOverlay.classList.contains('hidden')) {
          e.preventDefault();
          closeSettingsModal();
          return;
        }
        if (!dom.searchPopover.classList.contains('hidden')) {
          e.preventDefault();
          dom.searchPopover.classList.add('hidden');
          dom.searchInput.blur();
          return;
        }
        if (!dom.hlPopover.classList.contains('hidden')) {
          e.preventDefault();
          hideHighlightPopover();
          window.getSelection()?.removeAllRanges();
          return;
        }
        if (document.activeElement === dom.searchInput) {
          e.preventDefault();
          if (dom.searchInput.value) {
            dom.searchInput.value = '';
            runGlobalSearch('');
          }
          dom.searchInput.blur();
          return;
        }
        if (state.inLawFilter) {
          e.preventDefault();
          state.inLawFilter = '';
          const inlawInput = document.getElementById('d-inlaw-filter');
          if (inlawInput) {
            inlawInput.value = '';
            inlawInput.blur();
          }
          dom.mainContent.querySelectorAll('article.article-card.hidden').forEach((c) => c.classList.remove('hidden'));
          return;
        }
        if (state.rightOpen) {
          e.preventDefault();
          setRightPanelOpen(false);
          return;
        }
        return;
      }
      if (!dom.searchPopover.classList.contains('hidden') && state.searchHits.length) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          state.searchSelectedIdx = (state.searchSelectedIdx + 1) % state.searchHits.length;
          renderSearchPopover();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          state.searchSelectedIdx = (state.searchSelectedIdx - 1 + state.searchHits.length) % state.searchHits.length;
          renderSearchPopover();
        }
        return;
      }

      // 鍵盤左右鍵切換分頁（僅在未輸入文字且無彈窗開啟時生效）
      if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        (state.section === 'laws' || state.section === 'interps') &&
        dom.settingsOverlay?.classList.contains('hidden') &&
        dom.searchPopover.classList.contains('hidden')
      ) {
        const activeEl = document.activeElement;
        const tag = activeEl?.tagName || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable) return;

        const currentKind = state.section === 'interps' ? 'interps' : 'laws';
        const pinnedId = currentKind === 'interps' ? 'dtab_interp_home' : 'dtab_home';
        const pinnedTab = state.tabs.find((t) => t.id === pinnedId);
        const others = state.tabs.filter((t) => t.kind === currentKind && t.id !== pinnedId);
        const ordered = [...(pinnedTab ? [pinnedTab] : []), ...others];
        const curIdx = ordered.findIndex((t) => t.id === state.activeTabId);
        if (curIdx === -1 || ordered.length <= 1) return;

        const nextIdx = e.key === 'ArrowLeft' ? curIdx - 1 : curIdx + 1;
        if (nextIdx >= 0 && nextIdx < ordered.length) {
          e.preventDefault();
          switchToTab(ordered[nextIdx].id);
          requestAnimationFrame(() => {
            const tabEl = dom.tabsScroll.querySelector(`[data-tab-id="${state.activeTabId}"]`);
            tabEl?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          });
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.d-search-wrap')) dom.searchPopover.classList.add('hidden');
      if (!e.target.closest('#d-highlight-popover') && !e.target.closest('mark.user-hl')) {
        if (state.pendingRemoveHlId) hideHighlightPopover();
      }
    });

    let scrollTimer = null;
    dom.centerScroll.addEventListener(
      'scroll',
      () => {
        hideHighlightPopover();
        updateSidebarScrollSpy();
        updateDesktopProgressAndRail();
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(saveActiveScroll, 150);
      },
      { passive: true }
    );
  }

  async function bootstrap() {
    initPreferences();
    loadTabs();
    bindEvents();
    renderAll();
    await initData();
    if ('serviceWorker' in navigator) {
      try {
        await navigator.serviceWorker.register('./sw.js');
      } catch (_) {}
    }
  }

  bootstrap();
})();
