(() => {
  'use strict';

  const STORAGE_KEYS = {
    THEME: 'twlaw_theme_v1',
    FONT_SIZE: 'twlaw_font_size_v1',
    TABS: 'twlaw_workspace_tabs_v1',
    ACTIVE_TAB: 'twlaw_active_tab_v1',
    PINNED_PCODES: 'twlaw_pinned_pcodes_v1',
    LAW_COLORS: 'twlaw_law_colors_v1',
    LAST_BACKUP_AT: 'twlaw_last_backup_at_v1',
    BACKUP_DISMISS_UNTIL: 'twlaw_backup_dismiss_until_v1',
    DISMISS_DESKTOP_BANNER: 'twlaw_dismiss_desktop_banner_v1',
    HL_PALETTE: 'twlaw_hl_palette_v1'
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

  const LAW_COLOR_PRESETS = [
    { id: 'blue', label: '藍色', hex: '#0a66ff' },
    { id: 'red', label: '紅色', hex: '#dc2626' },
    { id: 'amber', label: '黃色', hex: '#d97706' },
    { id: 'emerald', label: '綠色', hex: '#059669' },
    { id: 'purple', label: '紫色', hex: '#7c3aed' },
    { id: 'teal', label: '青色', hex: '#0d9488' },
    { id: 'pink', label: '粉色', hex: '#db2777' }
  ];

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
    highlightsByTarget: new Map(), // targetKey -> array of highlight records
    highlightsById: new Map(),     // id -> highlight record
    pinnedPcodes: [],              // 使用者自訂置頂法典 pcode 順序
    lawColors: {},                 // { [pcode]: 'blue' | 'red' | ... }

    section: 'laws',
    tabs: [],
    activeTabId: null,
    lastTabByKind: { laws: null, interps: null },

    bookmarkFilter: 'all', // 'all' | 'law' | 'interp' | 'notes' | 'highlights'
    bookmarkHlColor: 'all', // 'all' | 'yellow' | 'red' | 'blue' | 'green'
    bookmarkSearch: '',
    extraFilter: 'all',
    extraCategoryFilter: 'all', // 'all' | 'statute' | 'detail' | 'order'
    extraHideAbandoned: true,
    extraSearch: '',
    extraLimit: 60,
    pinSearch: '',

    // 立法意旨（按需載入與快取）
    reasonsIndex: null,
    reasonsByPcode: new Map(),
    reasonsLoading: new Set(),
    expandedReasons: new Set(),

    // 閱讀器章節軌道與固定表頭狀態
    chapterAnchors: [],     // [{ domId, label, level, numLabel }]
    railMilestones: [],     // [{ label, num, articleNo, prio }]
    visibleRailMilestones: [],
    railBounds: { firstTop: 0, span: 1, maxScroll: 1 },
    railDragging: false,
    activeChapterText: '',

    // 捲動時收合頂底工具列狀態
    compactChrome: false,
    compactLockUntil: 0,
    lastScrollY: 0,
    scrollDirDelta: 0,

    // 劃重點暫存選取區段與重點直達
    pendingSelection: null, // { targetKey, start, end, text, label }
    pendingRemoveHlId: null,
    pendingFlashHlId: null,

    dataReady: false,
    searchHits: [],
    searchQuery: '',
    searchVisibleCount: 60,
    searchSummaryText: '',
    lastFocusedBeforeModal: null,

    sheetStack: [],
    editingBookmarkId: null,
    pendingNewNote: null
  };

  const dom = {
    appShell: document.querySelector('.app-shell'),
    desktopBanner: document.getElementById('desktop-banner'),
    btnDismissDesktopBanner: document.getElementById('btn-dismiss-desktop-banner'),
    chromeTop: document.getElementById('app-chrome-top'),
    bottomChrome: document.getElementById('bottom-chrome'),
    topHeader: document.getElementById('top-header'),
    mainViewport: document.getElementById('main-viewport'),
    versionBadge: document.getElementById('version-badge'),
    btnDisplaySettings: document.getElementById('btn-display-settings'),
    workspaceTabsBar: document.getElementById('workspace-tabs-bar'),
    workspaceTabsPinned: document.getElementById('workspace-tabs-pinned'),
    workspaceTabsScroll: document.getElementById('workspace-tabs-scroll'),
    stickyChapterBar: document.getElementById('sticky-chapter-bar'),
    viewWorkspace: document.getElementById('view-workspace'),
    viewBookmarks: document.getElementById('view-bookmarks'),
    viewExtra: document.getElementById('view-extra'),
    chapterRail: document.getElementById('chapter-rail'),
    chapterRailBubble: document.getElementById('chapter-rail-bubble'),
    highlightPopover: document.getElementById('highlight-popover'),
    hlAddGroup: document.getElementById('hl-add-group'),
    btnHlRemove: document.getElementById('btn-hl-remove'),

    thumbSearchDock: document.getElementById('thumb-search-dock'),
    btnMiniSearchFab: document.getElementById('btn-mini-search-fab'),
    btnSearchIconToggle: document.getElementById('btn-search-icon-toggle'),
    quickSearchForm: document.getElementById('quick-search-form'),
    quickSearchInput: document.getElementById('quick-search-input'),
    btnClearSearch: document.getElementById('btn-clear-search'),
    searchDrawer: document.getElementById('search-results-drawer'),
    searchSummary: document.getElementById('search-results-summary'),
    searchList: document.getElementById('search-results-list'),
    btnCloseDrawer: document.getElementById('btn-close-drawer'),
    tabItems: Array.from(document.querySelectorAll('.bottom-tab-bar .tab-item')),

    // Bottom Sheet
    sheetOverlay: document.getElementById('bottom-sheet-overlay'),
    bottomSheet: document.getElementById('bottom-sheet'),
    sheetDragZone: document.getElementById('sheet-drag-zone'),
    btnSheetBack: document.getElementById('btn-sheet-back'),
    sheetTitle: document.getElementById('sheet-title'),
    sheetBody: document.getElementById('sheet-body'),
    sheetFooter: document.getElementById('sheet-footer'),
    btnSheetClose: document.getElementById('btn-sheet-close'),
    btnSheetBookmark: document.getElementById('btn-sheet-bookmark'),
    btnSheetOpenTab: document.getElementById('btn-sheet-open-tab'),

    // Settings Modal
    settingsOverlay: document.getElementById('settings-overlay'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    themeButtons: Array.from(document.querySelectorAll('#theme-segmented button')),
    fontSizeRange: document.getElementById('font-size-range'),
    fontSizeValue: document.getElementById('font-size-value'),
    btnFontDec: document.getElementById('btn-font-dec'),
    btnFontInc: document.getElementById('btn-font-inc'),
    settingsLawColorGroup: document.getElementById('settings-law-color-group'),
    settingsLawColorLabel: document.getElementById('settings-law-color-label'),
    settingsLawColorSwatches: document.getElementById('settings-law-color-swatches'),
    settingsHlEditor: document.getElementById('settings-hl-editor'),
    btnResetHlColors: document.getElementById('btn-reset-hl-colors'),
    btnHlConfig: document.getElementById('btn-hl-config'),
    settingsDataInfo: document.getElementById('settings-data-info'),
    btnForceUpdate: document.getElementById('btn-force-update'),

    // Pin & Color Modal
    pinOverlay: document.getElementById('pin-overlay'),
    btnClosePin: document.getElementById('btn-close-pin'),
    pinSearchInput: document.getElementById('pin-search-input'),
    btnResetPins: document.getElementById('btn-reset-pins'),
    pinModalList: document.getElementById('pin-modal-list'),

    // Note Modal
    noteOverlay: document.getElementById('note-overlay'),
    btnCloseNote: document.getElementById('btn-close-note'),
    noteModalTitle: document.getElementById('note-modal-title'),
    notePreview: document.getElementById('note-target-preview'),
    noteTextarea: document.getElementById('note-textarea'),
    btnDeleteBookmark: document.getElementById('btn-delete-bookmark'),
    btnSaveNote: document.getElementById('btn-save-note'),

    toast: document.getElementById('toast'),
    metaThemeColor: document.getElementById('meta-theme-color')
  };

  let toastTimer = null;
  function showToast(msg, duration = 2600) {
    dom.toast.textContent = msg;
    dom.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), duration);
  }

  // =========================================================================
  // 外觀設定：深淺模式與字體大小
  // =========================================================================
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
    dom.themeButtons.forEach((b) => b.classList.toggle('active', b.dataset.themeVal === theme));

    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = theme === 'dark' || (theme === 'auto' && prefersDark);
    if (dom.metaThemeColor) {
      dom.metaThemeColor.setAttribute('content', isDark ? '#0b1120' : '#f2f4f8');
    }
  }

  function applyFontSize(px) {
    const clamped = Math.min(24, Math.max(14, Number(px) || 17));
    document.documentElement.style.setProperty('--article-font-size', `${clamped}px`);
    localStorage.setItem(STORAGE_KEYS.FONT_SIZE, String(clamped));
    dom.fontSizeRange.value = String(clamped);
    dom.fontSizeValue.textContent = `${clamped}px`;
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
      root.setProperty(`--hl-${slot}-bg-dark`, hexToRgba(cfg.color, 0.36));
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

  function renderHighlightColorEditor() {
    if (!dom.settingsHlEditor) return;
    dom.settingsHlEditor.innerHTML = HL_COLOR_ORDER.map((slot) => {
      const cfg = HL_COLORS[slot];
      return `
        <div class="hl-editor-row">
          <input class="hl-color-picker" type="color" value="${cfg.color}" data-hl-edit-color="${slot}" aria-label="${TwLawParser.escapeHtml(cfg.label)} 顏色" />
          <input class="hl-label-input" type="text" maxlength="6" value="${TwLawParser.escapeHtml(cfg.label)}" data-hl-edit-label="${slot}" aria-label="標籤名稱" />
        </div>
      `;
    }).join('');
  }

  function initPreferences() {
    applyTheme(localStorage.getItem(STORAGE_KEYS.THEME) || 'auto');
    applyFontSize(localStorage.getItem(STORAGE_KEYS.FONT_SIZE) || '17');
    loadHighlightPalette();
    try {
      const savedColors = JSON.parse(localStorage.getItem(STORAGE_KEYS.LAW_COLORS) || '{}');
      if (savedColors && typeof savedColors === 'object') state.lawColors = savedColors;
    } catch (_) {}
    try {
      const savedPins = JSON.parse(localStorage.getItem(STORAGE_KEYS.PINNED_PCODES) || 'null');
      if (Array.isArray(savedPins)) state.pinnedPcodes = savedPins;
    } catch (_) {}
  }

  function getLawColor(pcode) {
    return (pcode && state.lawColors[pcode]) || 'blue';
  }

  function setLawColor(pcode, colorId) {
    if (!pcode) return;
    if (colorId === 'blue') {
      delete state.lawColors[pcode];
    } else {
      state.lawColors[pcode] = colorId;
    }
    localStorage.setItem(STORAGE_KEYS.LAW_COLORS, JSON.stringify(state.lawColors));
    applyActiveLawColorToViewport();
    renderCurrentView();
  }

  function applyActiveLawColorToViewport() {
    const tab = getActiveTab();
    if ((state.section === 'laws' || state.section === 'interps') && tab && tab.kind === 'laws' && tab.mode === 'law' && tab.pcode) {
      dom.mainViewport.setAttribute('data-law-color', getLawColor(tab.pcode));
    } else {
      dom.mainViewport.removeAttribute('data-law-color');
    }
  }

  function getPinnedPcodes() {
    if (Array.isArray(state.pinnedPcodes) && state.pinnedPcodes.length > 0) {
      return state.pinnedPcodes.filter((p) => state.lawsByPcode.has(p) || state.lawIndexMap.has(p));
    }
    return state.coreLaws.map((l) => l.pcode);
  }

  function savePinnedPcodes(list) {
    state.pinnedPcodes = list;
    localStorage.setItem(STORAGE_KEYS.PINNED_PCODES, JSON.stringify(list));
  }

  // =========================================================================
  // 資料載入與手動同步
  // =========================================================================
  async function fetchJson(url, noStore = false) {
    const res = await fetch(
      url,
      noStore
        ? { cache: 'no-store', headers: { 'X-Sw-Bypass': '1' } }
        : {}
    );
    if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
    return res.json();
  }

  async function sha256Hex(arrayBuffer) {
    const hashBuf = await window.crypto.subtle.digest('SHA-256', arrayBuffer);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async function fetchVerifiedJson(url, expectedSha256 = null) {
    const res = await fetch(url, { cache: 'no-store', headers: { 'X-Sw-Bypass': '1' } });
    if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
    const buf = await res.arrayBuffer();
    if (expectedSha256 && window.crypto && window.crypto.subtle) {
      const actual = await sha256Hex(buf);
      if (actual.toLowerCase() !== String(expectedSha256).toLowerCase()) {
        throw new Error(`資料校驗失敗（${url} 雜湊與版本清單不符）`);
      }
    }
    const text = new TextDecoder('utf-8').decode(buf);
    return JSON.parse(text);
  }

  function rebuildIndexes() {
    state.lawsByPcode.clear();
    for (const law of state.coreLaws) {
      state.lawsByPcode.set(law.pcode, law);
    }
    for (const [pcode, law] of state.extraLawsMap.entries()) {
      state.lawsByPcode.set(pcode, law);
    }

    state.lawIndexMap.clear();
    for (const item of state.lawIndex) {
      state.lawIndexMap.set(item.pcode, item);
    }
    state.lawLookup = TwLawParser.buildLawLookup(state.lawIndex);

    state.interpsById.clear();
    for (const item of state.interps) {
      state.interpsById.set(item.id, item);
    }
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

  function formatVersionTime(ver) {
    const raw = ver?.updated_at_taipei || ver?.updated_at_utc || '';
    if (!raw) return ver?.law_dataset_update_date || '-';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function updateVersionUI() {
    if (!state.version) {
      dom.versionBadge.textContent = '離線未就緒';
      return;
    }
    const c = state.version.counts || {};
    const verTime = formatVersionTime(state.version);
    dom.versionBadge.textContent = `v${state.version.version} · ${c.total_laws || state.lawIndex.length} 法 / ${c.total_interpretations || state.interps.length} 釋`;
    dom.settingsDataInfo.textContent =
      `目前版本：v${state.version.version}\n` +
      `雲端更新時間：${verTime}\n` +
      `法規資料基準日：${state.version.law_dataset_update_date || '-'}\n` +
      `已快取核心法典 ${state.coreLaws.length} 部、擴充法規 ${state.extraLawsMap.size} 部、釋字/憲判 ${state.interps.length} 筆。`;
  }

  async function syncDownloadedExtraLaws(newIndexList) {
    const indexByPcode = new Map(newIndexList.map((x) => [x.pcode, x]));
    let updatedCount = 0;
    for (const [pcode, localLaw] of Array.from(state.extraLawsMap.entries())) {
      const remoteMeta = indexByPcode.get(pcode);
      if (remoteMeta && remoteMeta.modified_date !== localLaw.modified_date) {
        try {
          const fresh = await fetchJson(`./data/extra_laws/${pcode}.json`, true);
          await TwLawDB.putExtraLaw(fresh);
          state.extraLawsMap.set(pcode, fresh);
          updatedCount++;
        } catch (err) {
          console.warn('更新擴充法規失敗:', pcode, err);
        }
      }
    }
    return updatedCount;
  }

  async function downloadFullDataFromNetwork(remoteVersion) {
    const checksums = (remoteVersion && remoteVersion.checksums) || {};
    const [coreDoc, interpDoc, indexDoc] = await Promise.all([
      fetchVerifiedJson('./data/core_laws.json', checksums['core_laws.json']),
      fetchVerifiedJson('./data/interpretations.json', checksums['interpretations.json']),
      fetchVerifiedJson('./data/law_index.json', checksums['law_index.json'])
    ]);

    state.coreLaws = coreDoc.laws || [];
    state.interps = interpDoc.items || [];
    state.lawIndex = indexDoc.laws || [];
    state.version = remoteVersion;
    state.dataReady = true;

    const extraUpdated = await syncDownloadedExtraLaws(state.lawIndex);

    await Promise.all([
      TwLawDB.putDataset('core_laws', coreDoc),
      TwLawDB.putDataset('interpretations', interpDoc),
      TwLawDB.putDataset('law_index', indexDoc),
      TwLawDB.putDataset('version', remoteVersion)
    ]);

    try {
      const reasonsIdx = await fetchJson('./data/reasons/index.json', true);
      if (reasonsIdx && reasonsIdx.laws) {
        state.reasonsIndex = reasonsIdx;
        state.reasonsByPcode.clear();
        await TwLawDB.putDataset('reasons_index', reasonsIdx);
      }
    } catch (_) {}

    rebuildIndexes();
    updateVersionUI();
    return extraUpdated;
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
        if (hadOld) showToast(sameVersion ? '偵測到最新法條資料，正在同步...' : '偵測到新法規版本，正在更新...');
        const extraUpdated = await downloadFullDataFromNetwork(remoteVer);
        renderCurrentView();
        const extraMsg = extraUpdated > 0 ? `（含 ${extraUpdated} 部已下載擴充法規）` : '';
        if (!hadOld) {
          showToast('離線法規資料庫載入完成');
        } else if (sameVersion) {
          showToast(`已更新最新法條資料（更新時間：${formatVersionTime(remoteVer)}）${extraMsg}`, 3200);
        } else {
          showToast(`已更新至最新版本 v${remoteVer.version}${extraMsg}`);
        }
      } else if (manual) {
        showToast(`已是最新版本 v${remoteVer.version}（更新時間：${formatVersionTime(remoteVer)}）`, 3200);
      }
    } catch (err) {
      console.warn('檢查雲端更新失敗:', err);
      const isChecksumErr = err && typeof err.message === 'string' && err.message.includes('校驗失敗');
      if (isChecksumErr) {
        showToast('更新資料校驗失敗（偵測到過期快取），請稍後再試', 3600);
      } else if (manual) {
        showToast('目前無法連線至雲端，使用離線快取中');
      }
    }
  }

  async function loadReasonsIndexBestEffort() {
    try {
      const cached = await TwLawDB.getDataset('reasons_index');
      if (cached && cached.laws) {
        state.reasonsIndex = cached;
      }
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

    if (cachedReasonsIdx && cachedReasonsIdx.laws) {
      state.reasonsIndex = cachedReasonsIdx;
    }

    for (const law of cachedExtraList) {
      state.extraLawsMap.set(law.pcode, law);
    }
    for (const bm of bookmarks) {
      state.bookmarksMap.set(bm.id, bm);
    }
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
      loadReasonsIndexBestEffort().then(() => {
        const active = getActiveTab();
        if (state.section === 'laws' && active && active.mode === 'law' && active.pcode) {
          renderLawReader(active);
        }
      });
      checkCloudUpdates(false);
    } else {
      dom.viewWorkspace.innerHTML = '<div class="empty-state">首次啟動正在下載法規與釋字資料庫，請稍候...</div>';
      await checkCloudUpdates(false);
      await loadReasonsIndexBestEffort();
      state.dataReady = Boolean(state.coreLaws.length || state.interps.length);
      renderAll();
    }
  }

  // =========================================================================
  // 雙重分頁管理：Workspace Tabs（含最左「目錄」鈕 + 拖曳調序）
  // =========================================================================
  function createTabId() {
    return 'tab_' + Math.random().toString(36).slice(2, 9);
  }

  function makeHomeTab() {
    return {
      id: 'tab_home',
      kind: 'laws',
      mode: 'home',
      title: '首頁',
      isHomePinned: true,
      pcode: null,
      activeArticleNo: null,
      highlightQuery: '',
      scrollTop: 0
    };
  }

  function makeInterpHomeTab() {
    return {
      id: 'tab_interp_home',
      kind: 'interps',
      mode: 'list',
      title: '首頁',
      isHomePinned: true,
      interpId: null,
      interpTypeFilter: 'all',
      interpFilterText: '',
      interpLimit: 40,
      scrollTop: 0
    };
  }

  function makeDefaultTab(kind) {
    if (kind === 'interps') {
      return {
        id: createTabId(),
        kind: 'interps',
        mode: 'list',
        title: '釋字／憲判',
        interpId: null,
        interpTypeFilter: 'all',
        interpFilterText: '',
        interpLimit: 40,
        scrollTop: 0
      };
    }
    return {
      id: createTabId(),
      kind: 'laws',
      mode: 'home',
      title: '首頁',
      pcode: null,
      activeArticleNo: null,
      highlightQuery: '',
      scrollTop: 0
    };
  }

  function ensurePinnedHomes(activeId = null) {
    let resolvedActiveId = activeId;

    let lawHome = state.tabs.find((t) => t.id === 'tab_home' || (t.kind === 'laws' && (t.isHomePinned || t.mode === 'home')));
    if (lawHome) {
      if (resolvedActiveId === lawHome.id) resolvedActiveId = 'tab_home';
      lawHome.id = 'tab_home';
      lawHome.kind = 'laws';
      lawHome.isHomePinned = true;
      lawHome.title = '首頁';
      lawHome.mode = 'home';
      lawHome.pcode = null;
    } else {
      lawHome = makeHomeTab();
    }

    let interpHome = state.tabs.find(
      (t) => t.id === 'tab_interp_home' || (t.kind === 'interps' && (t.isHomePinned || t.mode === 'list'))
    );
    if (interpHome) {
      if (resolvedActiveId === interpHome.id) resolvedActiveId = 'tab_interp_home';
      interpHome.id = 'tab_interp_home';
      interpHome.kind = 'interps';
      interpHome.isHomePinned = true;
      interpHome.title = '首頁';
      interpHome.mode = 'list';
      interpHome.interpId = null;
    } else {
      interpHome = makeInterpHomeTab();
    }

    const otherLaws = state.tabs.filter((t) => t.kind === 'laws' && t !== lawHome && t.id !== 'tab_home');
    const otherInterps = state.tabs.filter((t) => t.kind === 'interps' && t !== interpHome && t.id !== 'tab_interp_home');
    state.tabs = [lawHome, ...otherLaws, interpHome, ...otherInterps];
    return resolvedActiveId;
  }

  function loadTabsFromStorage() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.TABS) || '[]');
      const savedActive = localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB);
      if (Array.isArray(saved) && saved.length > 0) {
        for (const t of saved) {
          if (t.title === '法典首頁') t.title = '首頁';
        }
        state.tabs = saved;
        const normalizedActive = ensurePinnedHomes(savedActive);
        state.activeTabId = state.tabs.some((t) => t.id === normalizedActive) ? normalizedActive : 'tab_home';
        state.lastTabByKind = { laws: 'tab_home', interps: 'tab_interp_home' };
        for (const t of state.tabs) {
          if (!state.lastTabByKind[t.kind] || t.id === state.activeTabId) {
            state.lastTabByKind[t.kind] = t.id;
          }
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

  function isWindowScrollMode() {
    return !document.documentElement.classList.contains('is-standalone');
  }

  function getActiveScrollElement() {
    if (state.section === 'bookmarks') return dom.viewBookmarks;
    if (state.section === 'extra') return dom.viewExtra;
    return dom.viewWorkspace;
  }

  function getMainScrollTop() {
    if (isWindowScrollMode()) {
      return window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    }
    return dom.viewWorkspace.scrollTop || 0;
  }

  function setMainScrollTop(top, smooth = false) {
    const y = Math.max(0, top || 0);
    if (isWindowScrollMode()) {
      window.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' });
    } else {
      const el = getActiveScrollElement();
      if (el && typeof el.scrollTo === 'function') {
        el.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' });
      } else if (el) {
        el.scrollTop = y;
      }
    }
  }

  function getMaxMainScrollTop() {
    if (isWindowScrollMode()) {
      return Math.max(0, (document.documentElement.scrollHeight || 0) - window.innerHeight);
    }
    return Math.max(0, (dom.viewWorkspace.scrollHeight || 0) - (dom.viewWorkspace.clientHeight || 0));
  }

  function getChromeTopHeight() {
    return dom.chromeTop ? dom.chromeTop.getBoundingClientRect().height : 0;
  }

  function getMainElementOffsetTop(el) {
    if (!el) return 0;
    if (isWindowScrollMode()) {
      return el.getBoundingClientRect().top + getMainScrollTop() - getChromeTopHeight();
    }
    return el.offsetTop;
  }

  function syncRailTopVar() {
    if (!dom.chapterRail) return;
    if (isWindowScrollMode()) {
      const topPx = Math.round(getChromeTopHeight() + 6);
      dom.chapterRail.style.setProperty('--rail-top', `${topPx}px`);
    } else {
      dom.chapterRail.style.removeProperty('--rail-top');
    }
  }

  function getActiveScrollTop() {
    if (isWindowScrollMode()) {
      return getMainScrollTop();
    }
    const el = getActiveScrollElement();
    return el ? el.scrollTop || 0 : 0;
  }

  function setCompactChrome(compact) {
    const next = Boolean(compact);
    if (state.compactChrome === next) return;
    state.compactChrome = next;
    state.compactLockUntil = Date.now() + 260;
    document.documentElement.classList.toggle('is-scrolled-compact', next);
    requestAnimationFrame(() => syncRailTopVar());
  }

  function updateScrollDirectionChrome() {
    if (state.railDragging) return;
    if (Date.now() < state.compactLockUntil) {
      state.lastScrollY = getActiveScrollTop();
      state.scrollDirDelta = 0;
      return;
    }
    const y = Math.max(0, getActiveScrollTop());
    const dy = y - state.lastScrollY;
    state.lastScrollY = y;

    if (y <= 18) {
      state.scrollDirDelta = 0;
      setCompactChrome(false);
      return;
    }
    if (Math.abs(dy) < 1) return;

    if ((dy > 0 && state.scrollDirDelta < 0) || (dy < 0 && state.scrollDirDelta > 0)) {
      state.scrollDirDelta = 0;
    }
    state.scrollDirDelta += dy;

    if (state.scrollDirDelta >= 28 && y > 64) {
      state.scrollDirDelta = 0;
      setCompactChrome(true);
    } else if (state.scrollDirDelta <= -18) {
      state.scrollDirDelta = 0;
      setCompactChrome(false);
    }
  }

  function saveActiveTabScroll() {
    const tab = getActiveTab();
    if (tab && (state.section === 'laws' || state.section === 'interps')) {
      tab.scrollTop = getMainScrollTop();
      persistTabs();
    }
  }

  function setMiniSearchExpanded(expanded) {
    state.miniSearchExpanded = expanded;
    updateSearchBarScope();
    if (expanded) {
      requestAnimationFrame(() => dom.quickSearchInput.focus());
    }
  }

  function renderWorkspaceTabsStrip() {
    const showWorkspace = state.section === 'laws' || state.section === 'interps';
    dom.workspaceTabsBar.classList.toggle('hidden', !showWorkspace);
    if (!showWorkspace) {
      dom.thumbSearchDock.classList.add('hidden');
      return;
    }

    const currentKind = state.section === 'interps' ? 'interps' : 'laws';
    const pinnedId = currentKind === 'interps' ? 'tab_interp_home' : 'tab_home';
    const pinnedTab = state.tabs.find((t) => t.id === pinnedId) || state.tabs.find((t) => t.kind === currentKind && t.isHomePinned);

    if (pinnedTab) {
      const homeActive = pinnedTab.id === state.activeTabId;
      dom.workspaceTabsPinned.innerHTML = `
        <div class="ws-tab ws-tab-home ${homeActive ? 'active' : ''}" role="tab" aria-selected="${homeActive}" data-tab-id="${pinnedTab.id}">
          <span class="ws-tab-label">首頁</span>
        </div>
      `;
    } else {
      dom.workspaceTabsPinned.innerHTML = '';
    }

    const scrollableTabs = state.tabs.filter((t) => t.kind === currentKind && t.id !== pinnedId);
    dom.workspaceTabsScroll.innerHTML = scrollableTabs
      .map((t) => {
        const isActive = t.id === state.activeTabId;
        const dotHtml =
          t.kind === 'laws'
            ? `<span class="ws-tab-dot" ${t.pcode ? `data-law-color="${getLawColor(t.pcode)}"` : ''}></span>`
            : '';
        return `
          <div class="ws-tab ${isActive ? 'active' : ''}" role="tab" aria-selected="${isActive}" data-tab-id="${t.id}">
            ${dotHtml}
            <span class="ws-tab-label">${TwLawParser.escapeHtml(t.title)}</span>
            <button class="ws-tab-close" type="button" data-close-tab="${t.id}" aria-label="關閉分頁">✕</button>
          </div>
        `;
      })
      .join('');
    updateSearchBarScope();
  }

  function updateSearchBarScope() {
    const tab = getActiveTab();
    const inWorkspace = state.section === 'laws' || state.section === 'interps';
    if (!inWorkspace || !tab) {
      dom.thumbSearchDock.classList.add('hidden');
      dom.viewWorkspace.classList.remove('has-mini-fab');
      return;
    }

    // 釋字/憲判總覽頁已有上方搜尋框：隱藏下方全局搜尋框（解決雙搜尋框問題）
    if (tab.kind === 'interps' && tab.mode === 'list') {
      dom.thumbSearchDock.classList.add('hidden');
      dom.searchDrawer.classList.add('hidden');
      dom.viewWorkspace.classList.remove('has-mini-fab');
      return;
    }

    dom.thumbSearchDock.classList.remove('hidden');

    // 瀏覽單部法條或單個釋字/憲判時：底部搜尋縮為左下圓形放大鏡按鈕
    const isReadingMode =
      (tab.kind === 'laws' && tab.mode === 'law' && tab.pcode) ||
      (tab.kind === 'interps' && tab.mode === 'detail' && tab.interpId);

    if (isReadingMode) {
      dom.thumbSearchDock.classList.add('is-mini');
      dom.viewWorkspace.classList.add('has-mini-fab');
      const expanded = Boolean(state.miniSearchExpanded);
      dom.btnMiniSearchFab.classList.toggle('hidden', expanded);
      dom.quickSearchForm.classList.toggle('hidden', !expanded);
      if (dom.btnSearchIconToggle) {
        dom.btnSearchIconToggle.classList.add('can-collapse');
        dom.btnSearchIconToggle.setAttribute('aria-label', '收合搜尋框');
        dom.btnSearchIconToggle.title = '再點一次放大鏡收合搜尋框';
      }

      if (tab.kind === 'laws') {
        const law = state.lawsByPcode.get(tab.pcode);
        dom.quickSearchInput.placeholder = law ? `在「${law.name}」中搜尋條號或關鍵字...` : '搜尋本法條文...';
      } else {
        const it = state.interpsById.get(tab.interpId);
        dom.quickSearchInput.placeholder = it ? `在「${it.case_no}」內搜尋關鍵字...` : '搜尋本則解釋內文...';
      }
    } else {
      // 首頁維持展開的全法條搜尋列
      state.miniSearchExpanded = false;
      dom.thumbSearchDock.classList.remove('is-mini');
      dom.viewWorkspace.classList.remove('has-mini-fab');
      dom.btnMiniSearchFab.classList.add('hidden');
      dom.quickSearchForm.classList.remove('hidden');
      if (dom.btnSearchIconToggle) {
        dom.btnSearchIconToggle.classList.remove('can-collapse');
        dom.btnSearchIconToggle.setAttribute('aria-label', '聚焦搜尋輸入框');
        dom.btnSearchIconToggle.title = '搜尋法條或釋字';
      }
      dom.quickSearchInput.placeholder = '速跳「民 184」「釋 748」或搜尋法條...';
    }
  }

  function moveTabOrder(fromId, toId) {
    if (!fromId || !toId || fromId === toId || fromId === 'tab_home' || toId === 'tab_home') return;
    const fromIdx = state.tabs.findIndex((t) => t.id === fromId);
    const toIdx = state.tabs.findIndex((t) => t.id === toId);
    if (fromIdx <= 0 || toIdx <= 0) return;
    const [moved] = state.tabs.splice(fromIdx, 1);
    state.tabs.splice(toIdx, 0, moved);
    persistTabs();
    renderWorkspaceTabsStrip();
  }

  function setupTabReordering() {
    let justDragged = false;
    let candidate = null;
    let holdTimer = null;

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
    };

    const activateDrag = (clientX) => {
      if (!candidate || candidate.active) return;
      candidate.active = true;
      justDragged = true;
      const { tabEl } = candidate;
      tabEl.style.transform = '';
      candidate.grabOffsetX = clientX - tabEl.getBoundingClientRect().left;
      tabEl.classList.add('dragging');
      dom.workspaceTabsScroll.classList.add('is-reordering');
      if (candidate.isTouch && navigator.vibrate) navigator.vibrate(12);
    };

    const commitDomTabOrder = () => {
      const currentKind = state.section === 'interps' ? 'interps' : 'laws';
      const pinnedId = currentKind === 'interps' ? 'tab_interp_home' : 'tab_home';
      const orderedIds = Array.from(dom.workspaceTabsScroll.querySelectorAll('.ws-tab'))
        .map((el) => el.dataset.tabId)
        .filter((id) => id && id !== 'tab_home' && id !== 'tab_interp_home');
      if (!orderedIds.length) return;
      const tabById = new Map(state.tabs.map((t) => [t.id, t]));
      const pinnedTab = tabById.get(pinnedId);
      const reordered = orderedIds.map((id) => tabById.get(id)).filter(Boolean);
      const remainingSameKind = state.tabs.filter(
        (t) => t.kind === currentKind && t.id !== pinnedId && !orderedIds.includes(t.id)
      );
      const otherKindTabs = state.tabs.filter((t) => t.kind !== currentKind);
      state.tabs = [...(pinnedTab ? [pinnedTab] : []), ...reordered, ...remainingSameKind, ...otherKindTabs];
      persistTabs();
    };

    const updateDragPosition = (clientX) => {
      if (!candidate || !candidate.active) return;
      const { tabEl, grabOffsetX } = candidate;
      const container = dom.workspaceTabsScroll;
      const cRect = container.getBoundingClientRect();

      if (clientX < cRect.left + 28 && container.scrollLeft > 0) {
        container.scrollLeft = Math.max(0, container.scrollLeft - 10);
      } else if (clientX > cRect.right - 28) {
        container.scrollLeft += 10;
      }

      tabEl.style.transform = '';
      const naturalLeft = tabEl.getBoundingClientRect().left;
      const desiredLeft = clientX - grabOffsetX;
      const dragCenterX = desiredLeft + tabEl.offsetWidth / 2;

      const prevEl = tabEl.previousElementSibling;
      const nextEl = tabEl.nextElementSibling;
      let swapTarget = null;
      let insertBeforeNode = null;

      if (prevEl && prevEl.classList.contains('ws-tab')) {
        const pRect = prevEl.getBoundingClientRect();
        if (dragCenterX < pRect.left + pRect.width / 2) {
          swapTarget = prevEl;
          insertBeforeNode = prevEl;
        }
      }
      if (!swapTarget && nextEl && nextEl.classList.contains('ws-tab')) {
        const nRect = nextEl.getBoundingClientRect();
        if (dragCenterX > nRect.left + nRect.width / 2) {
          swapTarget = nextEl;
          insertBeforeNode = nextEl.nextElementSibling;
        }
      }

      if (swapTarget) {
        const siblings = Array.from(container.children).filter((el) => el !== tabEl && el.classList.contains('ws-tab'));
        const oldLefts = new Map(siblings.map((el) => [el, el.getBoundingClientRect().left]));

        container.insertBefore(tabEl, insertBeforeNode);

        for (const sib of siblings) {
          const oldLeft = oldLefts.get(sib);
          const newLeft = sib.getBoundingClientRect().left;
          const dx = oldLeft - newLeft;
          if (Math.abs(dx) > 0.5) {
            sib.style.transition = 'none';
            sib.style.transform = `translateX(${dx}px)`;
            sib.getBoundingClientRect();
            sib.style.transition = '';
            sib.style.transform = '';
          }
        }
      }

      const afterLeft = tabEl.getBoundingClientRect().left;
      const translateX = desiredLeft - afterLeft;
      tabEl.style.transform = `translateX(${translateX}px) scale(1.03)`;
      void naturalLeft;
    };

    const onPointerMove = (e) => {
      if (!candidate || e.pointerId !== candidate.pointerId) return;
      if (!candidate.active) {
        const dx = e.clientX - candidate.startX;
        const dy = e.clientY - candidate.startY;
        if (candidate.isTouch) {
          if (Math.hypot(dx, dy) > 8) {
            clearTimeout(holdTimer);
            candidate = null;
            cleanupListeners();
          }
        } else if (Math.abs(dx) > 6 && Math.abs(dx) >= Math.abs(dy)) {
          activateDrag(e.clientX);
          updateDragPosition(e.clientX);
        }
        return;
      }
      updateDragPosition(e.clientX);
    };

    const onPointerEnd = (e) => {
      if (!candidate || e.pointerId !== candidate.pointerId) return;
      clearTimeout(holdTimer);
      cleanupListeners();
      const wasActive = candidate.active;
      const { tabEl } = candidate;
      candidate = null;

      if (wasActive) {
        tabEl.classList.remove('dragging');
        dom.workspaceTabsScroll.classList.remove('is-reordering');
        tabEl.style.transform = '';
        commitDomTabOrder();
        setTimeout(() => {
          justDragged = false;
        }, 120);
      }
    };

    dom.workspaceTabsScroll.addEventListener('dragstart', (e) => e.preventDefault());

    dom.workspaceTabsScroll.addEventListener(
      'click',
      (e) => {
        if (justDragged) {
          e.stopPropagation();
          e.preventDefault();
        }
      },
      true
    );

    dom.workspaceTabsScroll.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      const tabEl = e.target.closest('.ws-tab');
      if (!tabEl || e.target.closest('[data-close-tab]')) return;

      clearTimeout(holdTimer);
      cleanupListeners();
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      candidate = {
        pointerId: e.pointerId,
        tabEl,
        startX: e.clientX,
        startY: e.clientY,
        isTouch,
        active: false,
        grabOffsetX: 0
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);

      if (isTouch) {
        holdTimer = setTimeout(() => {
          activateDrag(e.clientX);
        }, 180);
      }
    });

    dom.workspaceTabsScroll.addEventListener(
      'touchmove',
      (e) => {
        if (candidate && candidate.active && e.cancelable) {
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }

  function switchToTab(tabId, targetArticleToFlash = null) {
    saveActiveTabScroll();
    hideHighlightPopover();
    setCompactChrome(false);
    state.miniSearchExpanded = false;
    dom.searchDrawer.classList.add('hidden');
    const tab = state.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    state.activeTabId = tab.id;
    state.lastTabByKind[tab.kind] = tab.id;
    state.section = tab.kind;
    updateBottomTabBarUI();
    persistTabs();
    renderWorkspaceTabsStrip();
    renderWorkspaceView(targetArticleToFlash);
  }

  function openNewTab(kind, opts = {}, replaceIfEmpty = false) {
    saveActiveTabScroll();
    hideHighlightPopover();
    const current = getActiveTab();
    if (
      replaceIfEmpty &&
      current &&
      current.id !== 'tab_home' &&
      current.id !== 'tab_interp_home' &&
      current.kind === kind &&
      ((kind === 'laws' && current.mode === 'home') || (kind === 'interps' && current.mode === 'list' && !current.interpFilterText))
    ) {
      Object.assign(current, opts, { scrollTop: 0 });
      state.section = kind;
      state.lastTabByKind[kind] = current.id;
      updateBottomTabBarUI();
      persistTabs();
      renderWorkspaceTabsStrip();
      renderWorkspaceView(opts.activeArticleNo || null);
      return current;
    }

    const tab = { ...makeDefaultTab(kind), ...opts, id: createTabId(), scrollTop: 0 };
    state.tabs.push(tab);
    state.activeTabId = tab.id;
    state.lastTabByKind[kind] = tab.id;
    state.section = kind;
    updateBottomTabBarUI();
    persistTabs();
    renderWorkspaceTabsStrip();
    renderWorkspaceView(opts.activeArticleNo || null);
    requestAnimationFrame(() => {
      const el = dom.workspaceTabsScroll.querySelector(`[data-tab-id="${tab.id}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
    return tab;
  }

  function closeTab(tabId) {
    if (tabId === 'tab_home' || tabId === 'tab_interp_home' || state.tabs.length <= 1) return;
    const idx = state.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const closedKind = state.tabs[idx].kind;
    const sameKindBefore = state.tabs.filter((t) => t.kind === closedKind);
    const kindIdx = sameKindBefore.findIndex((t) => t.id === tabId);
    const wasActive = state.activeTabId === tabId;
    state.tabs.splice(idx, 1);
    if (wasActive) {
      const remainingSameKind = state.tabs.filter((t) => t.kind === closedKind);
      const fallbackId = closedKind === 'interps' ? 'tab_interp_home' : 'tab_home';
      const next = remainingSameKind[Math.min(Math.max(0, kindIdx - 1), remainingSameKind.length - 1)] || state.tabs.find((t) => t.id === fallbackId) || state.tabs[0];
      state.activeTabId = next.id;
      state.section = next.kind;
      state.lastTabByKind[next.kind] = next.id;
      updateBottomTabBarUI();
    }
    persistTabs();
    renderWorkspaceTabsStrip();
    renderWorkspaceView();
  }

  function updateBottomTabBarUI() {
    dom.tabItems.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === state.section);
    });
    dom.viewWorkspace.classList.toggle('hidden', state.section !== 'laws' && state.section !== 'interps');
    dom.viewBookmarks.classList.toggle('hidden', state.section !== 'bookmarks');
    dom.viewExtra.classList.toggle('hidden', state.section !== 'extra');
    if (state.section !== 'laws' && state.section !== 'interps') {
      dom.stickyChapterBar.classList.add('hidden');
      dom.chapterRail.classList.add('hidden');
      dom.viewWorkspace.classList.remove('has-rail');
    }
  }

  function switchSection(section) {
    saveActiveTabScroll();
    hideHighlightPopover();
    setCompactChrome(false);

    // 再次點擊下方「法規查詢」或「釋字/憲判」即回到該區首頁（若已在首頁則捲動至頂端）
    if (section === state.section && (section === 'laws' || section === 'interps')) {
      const homeId = section === 'interps' ? 'tab_interp_home' : 'tab_home';
      const active = getActiveTab();
      if (!active || active.id !== homeId) {
        switchToTab(homeId);
      } else {
        setMainScrollTop(0, true);
      }
      return;
    }

    state.section = section;
    updateBottomTabBarUI();

    if (section === 'laws' || section === 'interps') {
      const active = getActiveTab();
      if (!active || active.kind !== section) {
        const candidateId = state.lastTabByKind[section];
        const fallbackId = section === 'interps' ? 'tab_interp_home' : 'tab_home';
        const candidate =
          state.tabs.find((t) => t.id === candidateId && t.kind === section) ||
          state.tabs.find((t) => t.id === fallbackId) ||
          state.tabs.find((t) => t.kind === section);
        if (candidate) {
          state.activeTabId = candidate.id;
        } else {
          const created = section === 'interps' ? makeInterpHomeTab() : makeHomeTab();
          state.tabs.push(created);
          state.activeTabId = created.id;
        }
      }
      state.lastTabByKind[section] = state.activeTabId;
      persistTabs();
      renderWorkspaceTabsStrip();
      renderWorkspaceView();
    } else {
      renderWorkspaceTabsStrip();
      if (section === 'bookmarks') renderBookmarksView();
      if (section === 'extra') renderExtraLawsView();
      setMainScrollTop(0, false);
    }
  }

  // =========================================================================
  // 動態按需載入擴充法規
  // =========================================================================
  async function ensureLawLoaded(pcode) {
    if (state.lawsByPcode.has(pcode)) return state.lawsByPcode.get(pcode);
    showToast('正在下載冷門法規以供離線使用...');
    const law = await fetchJson(`./data/extra_laws/${pcode}.json`, false);
    await TwLawDB.putExtraLaw(law);
    state.extraLawsMap.set(pcode, law);
    state.lawsByPcode.set(pcode, law);
    updateVersionUI();
    showToast(`已下載「${law.name}」並存入本機離線庫`);
    return law;
  }

  async function openLawInTab(pcode, articleNo = null, highlightQuery = '', newTab = false) {
    try {
      const law = await ensureLawLoaded(pcode);
      if (articleNo) {
        const hasArticle = (law.articles || []).some((a) => a.type === 'A' && a.no === articleNo);
        if (!hasArticle) {
          showToast(`「${law.name}」找不到 ${articleNo}`);
          return;
        }
      }
      const shortTitle = law.name.replace(/^中華民國/, '') + (articleNo ? ' ' + articleNo.replace(/^第\s*/, '§').replace(/\s*條$/, '') : '');
      if (newTab) {
        openNewTab('laws', {
          mode: 'law',
          pcode: law.pcode,
          title: shortTitle,
          activeArticleNo: articleNo,
          highlightQuery
        });
      } else {
        const tab = getActiveTab();
        if (!tab || tab.kind !== 'laws' || tab.id === 'tab_home') {
          // 若已有該法典分頁則直接切換過去，否則在右側開新分頁，確保「首頁」永久置左
          const existingTab = state.tabs.find((t) => t.kind === 'laws' && t.mode === 'law' && t.pcode === law.pcode);
          if (existingTab) {
            existingTab.title = shortTitle;
            existingTab.activeArticleNo = articleNo;
            existingTab.highlightQuery = highlightQuery;
            switchToTab(existingTab.id, articleNo);
          } else {
            openNewTab('laws', {
              mode: 'law',
              pcode: law.pcode,
              title: shortTitle,
              activeArticleNo: articleNo,
              highlightQuery
            }, false);
          }
        } else {
          tab.mode = 'law';
          tab.pcode = law.pcode;
          tab.title = shortTitle;
          tab.activeArticleNo = articleNo;
          tab.highlightQuery = highlightQuery;
          tab.scrollTop = 0;
          state.section = 'laws';
          state.lastTabByKind.laws = tab.id;
          updateBottomTabBarUI();
          persistTabs();
          renderWorkspaceTabsStrip();
          renderWorkspaceView(articleNo);
        }
      }
    } catch (err) {
      showToast('下載法規失敗，請檢查網路連線');
    }
  }

  function openInterpInTab(interpId, highlightQuery = '', newTab = false) {
    const item = state.interpsById.get(interpId);
    if (!item) {
      showToast(`找不到「${interpId}」`);
      return;
    }
    const shortTitle = item.case_no.replace('年憲判字第', '憲判').replace('號', '');
    if (newTab) {
      openNewTab('interps', {
        mode: 'detail',
        interpId: item.id,
        title: shortTitle,
        highlightQuery
      });
    } else {
      const tab = getActiveTab();
      if (!tab || tab.kind !== 'interps' || tab.id === 'tab_interp_home') {
        const existingTab = state.tabs.find(
          (t) => t.kind === 'interps' && t.id !== 'tab_interp_home' && t.mode === 'detail' && t.interpId === item.id
        );
        if (existingTab) {
          existingTab.title = shortTitle;
          existingTab.highlightQuery = highlightQuery;
          switchToTab(existingTab.id);
        } else {
          openNewTab('interps', {
            mode: 'detail',
            interpId: item.id,
            title: shortTitle,
            highlightQuery
          }, false);
        }
      } else {
        tab.mode = 'detail';
        tab.interpId = item.id;
        tab.title = shortTitle;
        tab.highlightQuery = highlightQuery;
        tab.scrollTop = 0;
        state.section = 'interps';
        state.lastTabByKind.interps = tab.id;
        updateBottomTabBarUI();
        persistTabs();
        renderWorkspaceTabsStrip();
        renderWorkspaceView();
      }
    }
  }

  // =========================================================================
  // 視圖渲染：法規首頁、閱讀器（固定章節表頭 + 右側數字編章節軌道）
  // =========================================================================
  function clearReaderChrome() {
    state.chapterAnchors = [];
    state.railMilestones = [];
    dom.stickyChapterBar.classList.add('hidden');
    dom.chapterRail.classList.add('hidden');
    dom.chapterRailBubble.classList.add('hidden');
    dom.viewWorkspace.classList.remove('has-rail');
  }

  function renderWorkspaceView(flashArticleNo = null) {
    const tab = getActiveTab();
    if (!tab) return;

    applyActiveLawColorToViewport();
    updateSearchBarScope();

    if (tab.kind === 'laws') {
      if (tab.mode === 'law' && tab.pcode) {
        renderLawReader(tab, flashArticleNo);
      } else {
        clearReaderChrome();
        renderLawHome(tab);
      }
    } else {
      clearReaderChrome();
      if (tab.mode === 'detail' && tab.interpId) {
        renderInterpDetail(tab);
      } else {
        renderInterpList(tab);
      }
    }
  }

  function renderLawHome(tab) {
    const pinnedPcodes = getPinnedPcodes();
    const pinnedSet = new Set(pinnedPcodes);
    const pinnedLaws = pinnedPcodes.map((p) => state.lawsByPcode.get(p)).filter(Boolean);
    const otherDownloaded = Array.from(state.extraLawsMap.values()).filter((l) => !pinnedSet.has(l.pcode));

    const renderCards = (list) =>
      list
        .map((l) => {
          const artCount = (l.articles || []).filter((a) => a.type === 'A').length;
          const colorId = getLawColor(l.pcode);
          return `
            <button class="law-card" data-law-color="${colorId}" type="button" data-open-pcode="${l.pcode}">
              <span class="law-card-title">${TwLawParser.escapeHtml(l.name)}</span>
              <span class="law-card-meta">${artCount} 條 · ${TwLawParser.escapeHtml(l.modified_date || '')}</span>
            </button>
          `;
        })
        .join('');

    dom.viewWorkspace.innerHTML = `
      <div class="section-heading-row">
        <span class="section-heading">置頂法典（已離線就緒 · ${pinnedLaws.length} 部）</span>
        <button id="btn-open-pin-modal" class="chip-btn" type="button">📌 自訂置頂 / 顏色</button>
      </div>
      <div class="law-grid">${renderCards(pinnedLaws)}</div>
      ${
        otherDownloaded.length
          ? `<div class="section-heading">其他已下載法規（${otherDownloaded.length} 部）</div>
             <div class="law-grid">${renderCards(otherDownloaded)}</div>`
          : `<div class="section-heading">提示</div>
             <div class="interp-block">
               <div class="article-body" style="font-size:14px;">需要冷門法規時，可於下方「擴充法規庫」按需下載；亦可在底部搜尋框直接輸入「民 184」、「刑訴 154」、「釋 748」、「憲判 111年8號」立即跳轉！</div>
             </div>`
      }
    `;
    requestAnimationFrame(() => {
      setMainScrollTop(tab.scrollTop || 0, false);
    });
  }

  function shortArtTag(articleNo) {
    const m = (articleNo || '').match(/(\d+(?:-\d+)?)/);
    return m ? `§${m[1]}` : '';
  }

  function mainArtNum(articleNo) {
    const m = (articleNo || '').match(/(\d+)/);
    return m ? m[1] : '';
  }

  function buildChapterHierarchyAndRail(law) {
    const articles = law.articles || [];
    const rawChapters = [];
    let currentBian = '';
    let currentZhang = '';
    let currentJie = '';

    // 先計算每個條文項目後接的第一條與下一章節前的最後一條，用來計算各章節的 §起始 - §結束
    articles.forEach((item, idx) => {
      if (item.type !== 'C') return;
      const text = (item.content || '').trim();
      let level = 'jie';
      if (/^第\s*[一二三四五六七八九十百0-9]+\s*編/.test(text)) {
        level = 'bian';
        currentBian = text;
        currentZhang = '';
        currentJie = '';
      } else if (/^第\s*[一二三四五六七八九十百0-9]+\s*章/.test(text)) {
        level = 'zhang';
        currentZhang = text;
        currentJie = '';
      } else {
        level = 'jie';
        currentJie = text;
      }

      // 往後找本層級結束前涵蓋的條號範圍
      let firstArt = null;
      let lastArt = null;
      for (let j = idx + 1; j < articles.length; j++) {
        const sub = articles[j];
        if (sub.type === 'C') {
          const subText = (sub.content || '').trim();
          const subIsBian = /^第\s*[一二三四五六七八九十百0-9]+\s*編/.test(subText);
          const subIsZhang = /^第\s*[一二三四五六七八九十百0-9]+\s*章/.test(subText);
          if (level === 'bian' && subIsBian) break;
          if (level === 'zhang' && (subIsBian || subIsZhang)) break;
          if (level === 'jie') break;
          continue;
        }
        if (sub.type === 'A') {
          if (!firstArt) firstArt = sub.no;
          lastArt = sub.no;
        }
      }

      const rangeText = firstArt
        ? firstArt === lastArt
          ? shortArtTag(firstArt)
          : `${shortArtTag(firstArt)} - ${shortArtTag(lastArt)}`
        : '';

      // 顯示精簡標題（如「第八章 典權」或「第一編 總則 › 第一章 法例」）
      const crumb = level === 'jie' && currentZhang ? `${currentZhang} · ${text}` : text;
      rawChapters.push({
        domId: `chap_${idx}`,
        text,
        crumb,
        rangeText,
        firstArt,
        level
      });
    });

    state.chapterAnchors = rawChapters;

    // 依照附圖右側樣式：以法條條號呈現，不顯示所有條號，優先依「編 / 章 / 節」起始條號分類
    const onlyArts = articles.filter((a) => a.type === 'A');
    if (onlyArts.length < 2) {
      dom.chapterRail.classList.add('hidden');
      dom.viewWorkspace.classList.remove('has-rail');
      state.railMilestones = [];
      return;
    }

    const artPosByNo = new Map();
    onlyArts.forEach((a, i) => artPosByNo.set(a.no, i));

    let milestones = [];

    if (rawChapters.length > 0) {
      // 蒐集各編章節的起始條號，依層級優先權（首尾99 > 編3 > 章2 > 節1）交由 layoutChapterRailMilestones 依實際排版高度配置
      const candidatesMap = new Map();
      const registerCandidate = (artNo, label, prio) => {
        if (!artNo || !artPosByNo.has(artNo)) return;
        const pos = artPosByNo.get(artNo);
        const prev = candidatesMap.get(pos);
        if (!prev || prio > prev.prio) {
          candidatesMap.set(pos, { pos, artNo, num: mainArtNum(artNo), label, prio });
        }
      };

      registerCandidate(onlyArts[0].no, rawChapters[0].text || onlyArts[0].no, 99);
      rawChapters.forEach((c) => {
        const prio = c.level === 'bian' ? 3 : c.level === 'zhang' ? 2 : 1;
        registerCandidate(c.firstArt, c.text, prio);
      });
      const lastArt = onlyArts[onlyArts.length - 1];
      registerCandidate(lastArt.no, lastArt.no, 99);

      const seenNums = new Set();
      milestones = Array.from(candidatesMap.values())
        .sort((a, b) => a.pos - b.pos)
        .filter((item) => {
          if (!item.num || seenNums.has(item.num)) return false;
          seenNums.add(item.num);
          return true;
        })
        .map((item) => ({
          num: item.num,
          prio: item.prio,
          label: `${shortArtTag(item.artNo)} · ${item.label}`,
          articleNo: item.artNo
        }));
    } else {
      // 無章節之短法規（如國家賠償法 17 條、憲法增修條文 12 條）
      const count = Math.min(6, Math.max(3, Math.ceil(onlyArts.length / 4)));
      const seenNums = new Set();
      for (let i = 0; i < count; i++) {
        const aIdx = Math.round((i * (onlyArts.length - 1)) / (count - 1));
        const art = onlyArts[aIdx];
        const num = mainArtNum(art.no);
        if (num && !seenNums.has(num)) {
          seenNums.add(num);
          milestones.push({
            num,
            prio: i === 0 || i === count - 1 ? 99 : 2,
            label: art.no,
            articleNo: art.no
          });
        }
      }
    }

    state.railMilestones = milestones;
    state.visibleRailMilestones = [];
    if (milestones.length >= 2) {
      dom.chapterRail.innerHTML = '<div class="rail-track"><div id="chapter-rail-thumb" class="rail-thumb"></div></div>';
      dom.chapterRail.classList.remove('hidden');
      dom.viewWorkspace.classList.add('has-rail');
      syncRailTopVar();
    } else {
      dom.chapterRail.classList.add('hidden');
      dom.viewWorkspace.classList.remove('has-rail');
    }
  }

  function layoutChapterRailMilestones() {
    if (!dom.chapterRail || dom.chapterRail.classList.contains('hidden') || state.railMilestones.length < 2) return;
    const cards = dom.viewWorkspace.querySelectorAll('article.article-card[data-article-no]');
    if (cards.length < 2) return;

    const firstTop = getMainElementOffsetTop(cards[0]);
    const lastTop = getMainElementOffsetTop(cards[cards.length - 1]);
    const span = Math.max(1, lastTop - firstTop);
    const maxScroll = Math.max(1, getMaxMainScrollTop());
    state.railBounds = { firstTop, span, maxScroll };

    const railRect = dom.chapterRail.getBoundingClientRect();
    const trackHeight = Math.max(120, (railRect.height || 500) - 20);
    const minGapPx = 22;

    const measured = [];
    for (const m of state.railMilestones) {
      const el = m.articleNo
        ? dom.viewWorkspace.querySelector(`article.article-card[data-article-no="${CSS.escape(m.articleNo)}"]`)
        : null;
      if (!el) continue;
      const elTop = getMainElementOffsetTop(el);
      const ratio = Math.min(1, Math.max(0, (elTop - firstTop) / span));
      measured.push({ ...m, ratio, yPx: ratio * trackHeight });
    }
    if (!measured.length) return;

    const prioritized = [...measured].sort((a, b) => (b.prio || 0) - (a.prio || 0) || a.ratio - b.ratio);
    const kept = [];
    for (const cand of prioritized) {
      if (kept.every((k) => Math.abs(k.yPx - cand.yPx) >= minGapPx)) {
        kept.push(cand);
      }
    }
    kept.sort((a, b) => a.ratio - b.ratio);
    state.visibleRailMilestones = kept;

    dom.chapterRail.innerHTML =
      '<div class="rail-track"><div id="chapter-rail-thumb" class="rail-thumb"></div></div>' +
      kept
        .map(
          (m, i) =>
            `<div class="rail-num" data-rail-idx="${i}" data-ratio="${m.ratio.toFixed(5)}" style="top:calc(10px + (100% - 20px) * ${m.ratio.toFixed(5)});">${TwLawParser.escapeHtml(m.num)}</div>`
        )
        .join('');
  }

  function updateStickyHeaderAndRailOnScroll() {
    const tab = getActiveTab();
    if (!tab || tab.kind !== 'laws' || tab.mode !== 'law' || (state.section !== 'laws' && state.section !== 'interps')) {
      return;
    }

    const scrollTop = getMainScrollTop();
    const chapEls = dom.viewWorkspace.querySelectorAll('.chapter-heading[data-crumb]');
    if (chapEls.length > 0) {
      let currentEl = chapEls[0];
      for (const el of chapEls) {
        if (getMainElementOffsetTop(el) - 16 <= scrollTop) {
          currentEl = el;
        } else {
          break;
        }
      }
      const range = currentEl.dataset.range || '';
      dom.stickyChapterBar.innerHTML =
        `<span class="sticky-chap-name">${TwLawParser.escapeHtml(currentEl.dataset.crumb || '')}</span>` +
        `<span class="sticky-chap-range">${TwLawParser.escapeHtml(range)}<span class="sticky-chap-caret">▾</span></span>`;
      dom.stickyChapterBar.classList.remove('hidden');
    } else {
      dom.stickyChapterBar.classList.add('hidden');
    }
    syncRailTopVar();

    // 同步右側條號進度條滑塊與依比例對齊之刻度高亮
    if (state.railMilestones.length >= 2) {
      const maxScroll = Math.max(1, getMaxMainScrollTop());
      const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
      const thumbEl = document.getElementById('chapter-rail-thumb');
      if (thumbEl) {
        thumbEl.style.top = `${progress * 100}%`;
      }

      const nodes = dom.chapterRail.querySelectorAll('.rail-num');
      if (nodes.length > 0) {
        let activeIdx = 0;
        let bestDist = Infinity;
        nodes.forEach((node, i) => {
          const r = parseFloat(node.dataset.ratio || '0');
          const dist = Math.abs(r - progress);
          if (dist < bestDist) {
            bestDist = dist;
            activeIdx = i;
          }
        });
        nodes.forEach((node, i) => {
          node.classList.toggle('active', i === activeIdx);
        });
      }
    }
  }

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
      if (found && found.pcode !== law.pcode) {
        return { role: '母法', law: found };
      }
    } else if (name.endsWith('施行法')) {
      const parentName = name.slice(0, -3);
      const found = activeMatch(parentName) || activeMatch('中華民國' + parentName);
      if (found && found.pcode !== law.pcode) {
        return { role: '母法', law: found };
      }
    } else {
      const bare = name.replace(/^中華民國/, '');
      const candidates = [
        `${name}施行細則`,
        `${bare}施行細則`,
        `${name}施行法`,
        `${bare}施行法`
      ];
      for (const cand of candidates) {
        const found = activeMatch(cand);
        if (found && found.pcode !== law.pcode) {
          return { role: found.name.endsWith('施行法') ? '施行法' : '施行細則', law: found };
        }
      }
    }
    return null;
  }

  function renderLawMetaCardHtml(law, reasonIndexEntry) {
    const related = findRelatedLawPair(law);
    const pills = [];
    if (law.modified_date) {
      pills.push(`<span class="law-meta-pill">修正：${TwLawParser.escapeHtml(law.modified_date)}</span>`);
    }
    if (law.effective_date) {
      pills.push(`<span class="law-meta-pill">施行：${TwLawParser.escapeHtml(law.effective_date)}</span>`);
    } else if (law.effective_note) {
      const shortNote = law.effective_note.length > 26 ? law.effective_note.slice(0, 26) + '…' : law.effective_note;
      pills.push(`<span class="law-meta-pill" title="${TwLawParser.escapeHtml(law.effective_note)}">${TwLawParser.escapeHtml(shortNote)}</span>`);
    }
    if (law.abandoned) {
      pills.push(`<span class="law-meta-pill danger">${TwLawParser.escapeHtml(law.abandon_note || '已廢止')}</span>`);
    }
    if (reasonIndexEntry && reasonIndexEntry.count) {
      pills.push(`<span class="law-meta-pill accent">含 ${reasonIndexEntry.count} 條立法理由</span>`);
    }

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

  function flashTargetHighlightIfPending() {
    const hlId = state.pendingFlashHlId;
    if (!hlId) return false;
    const markEl = dom.viewWorkspace.querySelector(`mark.user-hl[data-hl-id="${CSS.escape(hlId)}"]`);
    state.pendingFlashHlId = null;
    if (!markEl) return false;
    if (isWindowScrollMode()) {
      setMainScrollTop(Math.max(0, getMainElementOffsetTop(markEl) - 110), true);
    } else {
      markEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    markEl.classList.add('hl-flash');
    setTimeout(() => markEl.classList.remove('hl-flash'), 1700);
    return true;
  }

  function applyAllHighlightsInContainer(container) {
    container.querySelectorAll('.article-body[data-hl-key]').forEach((bodyEl) => {
      const key = bodyEl.dataset.hlKey;
      const list = state.highlightsByTarget.get(key);
      if (list && list.length) {
        TwLawParser.applyUserHighlightsToElement(bodyEl, list);
      }
    });
  }

  function renderLawReader(tab, flashArticleNo = null) {
    const law = state.lawsByPcode.get(tab.pcode);
    if (!law) {
      if (!state.dataReady) {
        clearReaderChrome();
        dom.viewWorkspace.innerHTML = '<div class="empty-state">載入法規資料中...</div>';
        return;
      }
      if (state.lawIndexMap.has(tab.pcode)) {
        clearReaderChrome();
        dom.viewWorkspace.innerHTML = `<div class="empty-state">正在載入「${TwLawParser.escapeHtml(tab.title || '法規')}」...</div>`;
        ensureLawLoaded(tab.pcode)
          .then(() => {
            if (getActiveTab()?.id === tab.id && tab.mode === 'law') {
              renderWorkspaceView(flashArticleNo);
            }
          })
          .catch(() => {
            tab.mode = 'home';
            tab.title = '首頁';
            persistTabs();
            renderWorkspaceTabsStrip();
            renderLawHome(tab);
          });
        return;
      }
      tab.mode = 'home';
      tab.title = '首頁';
      clearReaderChrome();
      renderLawHome(tab);
      return;
    }

    const reasonIndexEntry = state.reasonsIndex?.laws?.[law.pcode] || null;
    const reasonsDoc = state.reasonsByPcode.get(law.pcode) || null;
    if (reasonIndexEntry && !reasonsDoc && !state.reasonsLoading.has(law.pcode)) {
      state.reasonsLoading.add(law.pcode);
      ensureLawReasonsLoaded(law.pcode)
        .then((loaded) => {
          state.reasonsLoading.delete(law.pcode);
          const cur = getActiveTab();
          if (loaded && state.section === 'laws' && cur && cur.id === tab.id && cur.mode === 'law' && cur.pcode === law.pcode) {
            cur.scrollTop = getMainScrollTop();
            renderLawReader(cur, null);
          }
        })
        .catch(() => {
          state.reasonsLoading.delete(law.pcode);
        });
    }

    buildChapterHierarchyAndRail(law);
    const hlQ = tab.highlightQuery || '';
    const articles = law.articles || [];
    const onlyArts = articles.filter((a) => a.type === 'A');
    const artIndexByPos = new Map();
    let artCounter = 0;
    articles.forEach((item, idx) => {
      if (item.type === 'A') {
        artIndexByPos.set(idx, artCounter++);
      }
    });

    const anchorMap = new Map(state.chapterAnchors.map((c) => [c.domId, c]));
    const htmlParts = [];

    htmlParts.push(renderLawMetaCardHtml(law, reasonIndexEntry));

    if (law.foreword) {
      htmlParts.push(`
        <div class="interp-block">
          <div class="interp-block-label">前言</div>
          <div class="article-body">${TwLawParser.escapeHtml(law.foreword)}</div>
        </div>
      `);
    }

    articles.forEach((item, idx) => {
      if (item.type === 'C') {
        const anchor = anchorMap.get(`chap_${idx}`);
        const crumb = anchor ? anchor.crumb : item.content;
        const range = anchor ? anchor.rangeText : '';
        htmlParts.push(
          `<div id="chap_${idx}" class="chapter-heading" data-crumb="${TwLawParser.escapeHtml(crumb)}" data-range="${TwLawParser.escapeHtml(range)}">${TwLawParser.escapeHtml(item.content)}</div>`
        );
        return;
      }

      const no = item.no || '';
      const content = item.content || '';
      const aIdx = artIndexByPos.get(idx);
      const prevArtNo = aIdx > 0 ? onlyArts[aIdx - 1].no : null;
      const nextArtNo = aIdx < onlyArts.length - 1 ? onlyArts[aIdx + 1].no : null;
      const prevArticles = onlyArts.slice(Math.max(0, aIdx - 9), aIdx).map((a) => a.no);

      const bmId = `law:${law.pcode}:${no}`;
      const bm = state.bookmarksMap.get(bmId);
      const hasNote = Boolean(bm && bm.note);
      const reasonEntry = reasonsDoc?.articles?.[no] || null;
      const isReasonExpanded = Boolean(reasonEntry && state.expandedReasons.has(bmId));

      const linkedHtml = TwLawParser.formatArticleParagraphsHtml(
        content,
        {
          pcode: law.pcode,
          lawName: law.name,
          currentArticleNo: no,
          prevArticleNo: prevArtNo,
          nextArticleNo: nextArtNo,
          prevArticles
        },
        state.lawLookup,
        hlQ
      );

      const reasonBtnHtml = reasonEntry
        ? `<button class="reason-art-btn ${isReasonExpanded ? 'expanded' : ''}" type="button"
            data-toggle-reason="${TwLawParser.escapeHtml(bmId)}"
            data-label="${isReasonExpanded ? '收合理由' : '立法理由'}"
            aria-label="${isReasonExpanded ? '收合立法理由' : '展開立法理由'}"></button>`
        : '';

      const reasonBoxHtml = isReasonExpanded
        ? `
          <div class="article-reason-box">
            <div class="article-reason-head">
              <span class="article-reason-meta">📖 ${TwLawParser.escapeHtml([reasonEntry.date, reasonEntry.action].filter(Boolean).join(' · ') || '立法／修法理由')}</span>
              <button class="reason-cite-btn" type="button"
                data-cite-reason-pcode="${TwLawParser.escapeHtml(law.pcode)}"
                data-cite-reason-no="${TwLawParser.escapeHtml(no)}">＋ 引用至筆記</button>
            </div>
            <div class="article-reason-body">${TwLawParser.escapeHtml(reasonEntry.reason)}</div>
          </div>
        `
        : '';

      htmlParts.push(`
        <article class="article-card" data-article-no="${TwLawParser.escapeHtml(no)}">
          <div class="article-header">
            <span class="article-no">${TwLawParser.escapeHtml(no)}</span>
            <div class="article-header-actions">
              ${reasonBtnHtml}
              <button class="note-art-btn ${hasNote ? 'has-note' : ''}" type="button"
                data-note-action="law"
                data-pcode="${TwLawParser.escapeHtml(law.pcode)}"
                data-article-no="${TwLawParser.escapeHtml(no)}"
                data-label="${hasNote ? '✎ 筆記' : '筆記'}"
                aria-label="撰寫或編輯本條筆記"></button>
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
                aria-label="${bm ? '編輯書籤或筆記' : '加入書籤'}"></button>
            </div>
          </div>
          <div class="article-body" data-hl-key="${TwLawParser.escapeHtml(bmId)}" data-hl-label="${TwLawParser.escapeHtml(law.name + ' ' + no)}">${linkedHtml}</div>
          ${reasonBoxHtml}
          ${
            hasNote
              ? `<div class="article-note-chip" data-edit-bm="${TwLawParser.escapeHtml(bmId)}">📝 ${TwLawParser.escapeHtml(bm.note)}</div>`
              : ''
          }
        </article>
      `);
    });

    dom.viewWorkspace.innerHTML = htmlParts.length
      ? htmlParts.join('')
      : '<div class="empty-state">本法典尚無條文內容</div>';

    applyAllHighlightsInContainer(dom.viewWorkspace);

    requestAnimationFrame(() => {
      syncRailTopVar();
      layoutChapterRailMilestones();
      if (flashTargetHighlightIfPending()) {
        setTimeout(() => {
          updateStickyHeaderAndRailOnScroll();
          saveActiveTabScroll();
        }, 220);
        return;
      }
      if (flashArticleNo) {
        const targetEl = dom.viewWorkspace.querySelector(`article.article-card[data-article-no="${CSS.escape(flashArticleNo)}"]`);
        if (targetEl) {
          if (isWindowScrollMode()) {
            setMainScrollTop(Math.max(0, getMainElementOffsetTop(targetEl) - 18), true);
          } else {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          targetEl.classList.add('flash');
          setTimeout(() => targetEl.classList.remove('flash'), 1800);
          setTimeout(() => {
            updateStickyHeaderAndRailOnScroll();
            saveActiveTabScroll();
          }, 220);
          return;
        } else {
          showToast(`「${law.name}」找不到 ${flashArticleNo}`);
        }
      }
      if ((!tab.scrollTop || tab.scrollTop === 0) && tab.activeArticleNo) {
        const restoreEl = dom.viewWorkspace.querySelector(`article.article-card[data-article-no="${CSS.escape(tab.activeArticleNo)}"]`);
        if (restoreEl) {
          if (isWindowScrollMode()) {
            setMainScrollTop(Math.max(0, getMainElementOffsetTop(restoreEl) - 18), false);
          } else {
            restoreEl.scrollIntoView({ behavior: 'auto', block: 'center' });
          }
          updateStickyHeaderAndRailOnScroll();
          return;
        }
      }
      setMainScrollTop(tab.scrollTop || 0, false);
      updateStickyHeaderAndRailOnScroll();
    });
  }

  // =========================================================================
  // 右側連續滑動式法條進度條／編章節交互邏輯
  // =========================================================================
  function setupChapterRail() {
    let bubbleTimer = null;
    let dragging = false;

    const scrubToRailClientY = (clientY) => {
      const rect = dom.chapterRail.getBoundingClientRect();
      if (rect.height <= 0 || !state.railMilestones.length) return;
      const trackTop = rect.top + 10;
      const trackHeight = Math.max(1, rect.height - 20);
      const ratio = Math.min(1, Math.max(0, (clientY - trackTop) / trackHeight));
      const maxScroll = getMaxMainScrollTop();
      const targetScroll = ratio * maxScroll;

      setMainScrollTop(targetScroll, false);
      updateStickyHeaderAndRailOnScroll();

      // 依線性比例對應視圖條文位置，使氣泡提示與滑塊位置一致
      const bounds = state.railBounds || { firstTop: 0, span: maxScroll, maxScroll };
      const probeY = bounds.firstTop + ratio * bounds.span + 24;
      const cards = dom.viewWorkspace.querySelectorAll('article.article-card[data-article-no]');
      let currentArtNo = '';
      if (cards.length > 0) {
        let lo = 0;
        let hi = cards.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const cardTop = getMainElementOffsetTop(cards[mid]);
          if (cardTop <= probeY) {
            currentArtNo = cards[mid].dataset.articleNo || '';
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        if (!currentArtNo) currentArtNo = cards[0].dataset.articleNo || '';
      }

      const chapNameEl = dom.stickyChapterBar?.querySelector('.sticky-chap-name');
      const chapText = !dom.stickyChapterBar.classList.contains('hidden') && chapNameEl ? chapNameEl.textContent : '';
      dom.chapterRailBubble.textContent = chapText && currentArtNo ? `${currentArtNo} · ${chapText}` : currentArtNo || state.railMilestones[0].label;

      if (isWindowScrollMode()) {
        const clampedTop = Math.min(rect.bottom - 38, Math.max(rect.top, clientY - 18));
        dom.chapterRailBubble.style.top = `${clampedTop}px`;
      } else {
        const clampedTop = Math.min(rect.bottom - 38, Math.max(rect.top, clientY - 16)) - dom.mainViewport.getBoundingClientRect().top;
        dom.chapterRailBubble.style.top = `${Math.max(8, clampedTop)}px`;
      }
      dom.chapterRailBubble.classList.remove('hidden');
      clearTimeout(bubbleTimer);
    };

    const scheduleHideBubble = () => {
      clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => dom.chapterRailBubble.classList.add('hidden'), 650);
    };

    dom.chapterRail.addEventListener('pointerdown', (e) => {
      dragging = true;
      state.railDragging = true;
      dom.chapterRail.classList.add('is-dragging');
      dom.chapterRail.setPointerCapture?.(e.pointerId);
      scrubToRailClientY(e.clientY);
    });

    dom.chapterRail.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      scrubToRailClientY(e.clientY);
    });

    const endRailDrag = () => {
      if (!dragging) return;
      dragging = false;
      state.railDragging = false;
      dom.chapterRail.classList.remove('is-dragging');
      saveActiveTabScroll();
      scheduleHideBubble();
    };
    dom.chapterRail.addEventListener('pointerup', endRailDrag);
    dom.chapterRail.addEventListener('pointercancel', endRailDrag);

    // 點擊固定表頭開啟「編章節目錄」快速跳轉視窗（強制 compact menu-mode 去除 pre-wrap 空白）
    dom.stickyChapterBar.addEventListener('click', () => {
      if (!state.chapterAnchors.length) return;
      state.sheetStack = [];
      dom.btnSheetBack.classList.add('hidden');
      dom.sheetTitle.textContent = '編章節目錄';
      dom.sheetFooter.classList.add('hidden');
      dom.sheetBody.classList.add('menu-mode');
      dom.sheetBody.innerHTML = state.chapterAnchors
        .map(
          (c) =>
            `<div class="chapter-jump-item level-${c.level}" data-jump-chap-id="${TwLawParser.escapeHtml(c.domId)}">` +
            `<span>${TwLawParser.escapeHtml(c.text)}</span>` +
            (c.rangeText ? `<span class="chapter-jump-range">${TwLawParser.escapeHtml(c.rangeText)}</span>` : '') +
            `</div>`
        )
        .join('');
      showBottomSheet();
    });
  }

  // =========================================================================
  // 視圖渲染：釋字 / 憲判
  // =========================================================================
  function getFilteredInterps(tab) {
    const typeFilter = tab.interpTypeFilter || 'all';
    const q = (tab.interpFilterText || '').trim().toLowerCase();
    const ordered = [...state.interps].reverse();
    return ordered.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (!q) return true;
      const hay = `${item.case_no} ${item.title} ${item.issue} ${item.holding}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function updateInterpListBody(tab) {
    const bodyEl = document.getElementById('interp-list-body');
    const countEl = document.getElementById('interp-count-badge');
    if (!bodyEl) return;

    const q = (tab.interpFilterText || '').trim().toLowerCase();
    const limit = tab.interpLimit || 40;
    const filtered = getFilteredInterps(tab);
    if (countEl) countEl.textContent = `${filtered.length} 筆`;

    const visible = filtered.slice(0, limit);
    const cardsHtml = visible
      .map((item) => `
        <div class="interp-card" data-open-interp="${TwLawParser.escapeHtml(item.id)}">
          <div class="interp-card-top">
            <span class="interp-case-no">${TwLawParser.highlightText(TwLawParser.escapeHtml(item.case_no), q)}</span>
            <span class="interp-date">${TwLawParser.escapeHtml(item.date || '')}</span>
          </div>
          ${item.title ? `<div class="interp-title">${TwLawParser.highlightText(TwLawParser.escapeHtml(item.title), q)}</div>` : ''}
          <div class="interp-snippet">${TwLawParser.highlightText(TwLawParser.escapeHtml(item.issue || item.holding || ''), q)}</div>
        </div>
      `)
      .join('');

    bodyEl.innerHTML =
      (cardsHtml || '<div class="empty-state">查無符合條件的釋字或憲判字</div>') +
      (filtered.length > limit
        ? `<button id="btn-interp-more" class="load-more-btn" type="button">顯示更多（尚有 ${filtered.length - limit} 筆）</button>`
        : '');

    const moreBtn = document.getElementById('btn-interp-more');
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        const activeTab = getActiveTab();
        if (!activeTab || activeTab.kind !== 'interps') return;
        activeTab.interpLimit = (activeTab.interpLimit || 40) + 60;
        persistTabs();
        updateInterpListBody(activeTab);
      });
    }
  }

  function renderInterpList(tab) {
    const typeFilter = tab.interpTypeFilter || 'all';
    const existingInput = document.getElementById('interp-inline-filter');
    if (!existingInput) {
      dom.viewWorkspace.innerHTML = `
        <div class="reader-toolbar">
          <div class="reader-title-row">
            <h2 class="reader-title">大法官解釋與憲法法庭判決</h2>
            <span id="interp-count-badge" class="badge gold"></span>
          </div>
          <div class="filter-chips">
            <button class="chip-btn ${typeFilter === 'all' ? 'active' : ''}" data-interp-type="all" type="button">全部 (${state.interps.length})</button>
            <button class="chip-btn ${typeFilter === '憲判字' ? 'active' : ''}" data-interp-type="憲判字" type="button">憲判字</button>
            <button class="chip-btn ${typeFilter === '釋字' ? 'active' : ''}" data-interp-type="釋字" type="button">釋字</button>
          </div>
          <input id="interp-inline-filter" class="inline-filter-input" type="search"
            data-tab-id="${TwLawParser.escapeHtml(tab.id)}"
            value="${TwLawParser.escapeHtml(tab.interpFilterText || '')}"
            placeholder="篩選字號、案名、爭點或關鍵字..." />
        </div>
        <div id="interp-list-body"></div>
      `;
      document.getElementById('interp-inline-filter').addEventListener('input', (e) => {
        const activeTab = getActiveTab();
        if (!activeTab || activeTab.kind !== 'interps') return;
        activeTab.interpFilterText = e.target.value;
        activeTab.interpLimit = 40;
        activeTab.scrollTop = 0;
        persistTabs();
        updateInterpListBody(activeTab);
      });
    } else {
      dom.viewWorkspace.querySelectorAll('[data-interp-type]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.interpType === typeFilter);
      });
      const tabChanged = existingInput.dataset.tabId !== tab.id;
      existingInput.dataset.tabId = tab.id;
      if (tabChanged || document.activeElement !== existingInput) {
        existingInput.value = tab.interpFilterText || '';
      }
    }

    updateInterpListBody(tab);
    requestAnimationFrame(() => {
      setMainScrollTop(tab.scrollTop || 0, false);
    });
  }

  function renderInterpDetail(tab) {
    const item = state.interpsById.get(tab.interpId);
    if (!item) {
      if (!state.dataReady) {
        dom.viewWorkspace.innerHTML = '<div class="empty-state">載入釋字／憲判資料中...</div>';
        return;
      }
      tab.mode = 'list';
      renderInterpList(tab);
      return;
    }

    const bmId = `interp:${item.id}`;
    const bm = state.bookmarksMap.get(bmId);
    const hasNote = Boolean(bm && bm.note);
    const hlQ = tab.highlightQuery || '';
    const linkify = (txt) => TwLawParser.linkifyAndHighlight(txt, {}, state.lawLookup, hlQ);

    dom.viewWorkspace.innerHTML = `
      <div class="reader-toolbar">
        <div class="reader-title-row">
          <h2 class="reader-title">${TwLawParser.escapeHtml(item.case_no)}</h2>
          <div class="article-header-actions">
            <button class="note-art-btn ${hasNote ? 'has-note' : ''}" type="button"
              data-note-action="interp"
              data-interp-id="${TwLawParser.escapeHtml(item.id)}"
              data-label="${hasNote ? '✎ 筆記' : '筆記'}"
              aria-label="撰寫或編輯本號筆記"></button>
            <button class="bookmark-btn ${bm ? 'saved' : ''}" type="button"
              data-bm-action="interp"
              data-interp-id="${TwLawParser.escapeHtml(item.id)}"
              data-label="${bm ? '★ 已存' : '☆ 書籤'}"
              aria-label="${bm ? '編輯書籤或筆記' : '加入書籤'}"></button>
          </div>
        </div>
        <div class="reader-subcontrols" style="justify-content:space-between;">
          <span class="badge gold">${TwLawParser.escapeHtml(item.type)}</span>
          <span class="interp-date">公布/判決日期：${TwLawParser.escapeHtml(item.date || '-')}</span>
        </div>
      </div>

      ${
        item.title
          ? `<div class="interp-block" data-interp-sec="title"><div class="interp-block-label">案名</div><div class="article-body" style="font-weight:700;">${TwLawParser.highlightText(TwLawParser.escapeHtml(item.title), hlQ)}</div></div>`
          : ''
      }
      ${
        hasNote
          ? `<div class="article-note-chip" style="margin-bottom:12px;" data-edit-bm="${TwLawParser.escapeHtml(bmId)}">📝 ${TwLawParser.escapeHtml(bm.note)}</div>`
          : ''
      }
      <div class="interp-block" data-interp-sec="issue">
        <div class="interp-block-label">${item.type === '釋字' ? '解釋爭點' : '案由 / 爭點'}</div>
        <div class="article-body" data-hl-key="interp:${TwLawParser.escapeHtml(item.id)}:issue" data-hl-label="${TwLawParser.escapeHtml(item.case_no + ' 爭點')}">${linkify(item.issue || '（無紀錄）')}</div>
      </div>
      <div class="interp-block" data-interp-sec="holding">
        <div class="interp-block-label">${item.type === '釋字' ? '解釋文' : '主文'}</div>
        <div class="article-body" data-hl-key="interp:${TwLawParser.escapeHtml(item.id)}:holding" data-hl-label="${TwLawParser.escapeHtml(item.case_no + ' 主文')}">${linkify(item.holding || '（無紀錄）')}</div>
      </div>
      <div class="interp-block" data-interp-sec="reason">
        <div class="interp-block-label">理由書摘要</div>
        <div class="article-body" data-hl-key="interp:${TwLawParser.escapeHtml(item.id)}:reason" data-hl-label="${TwLawParser.escapeHtml(item.case_no + ' 理由')}">${linkify(item.reasoning_summary || '（本號早期解釋未附理由書）')}</div>
      </div>
    `;

    applyAllHighlightsInContainer(dom.viewWorkspace);

    requestAnimationFrame(() => {
      if (!flashTargetHighlightIfPending()) {
        setMainScrollTop(tab.scrollTop || 0, false);
      }
    });
  }

  // =========================================================================
  // 劃重點（文字選取高亮與點擊移除）
  // =========================================================================
  function hideHighlightPopover() {
    dom.highlightPopover.classList.add('hidden');
    state.pendingSelection = null;
    state.pendingRemoveHlId = null;
  }

  function positionPopoverAtRect(rect) {
    const bottomSafeLimit = Math.max(96, window.innerHeight - 136);
    const top = Math.min(bottomSafeLimit, Math.max(76, rect.bottom + 12));
    const left = Math.min(window.innerWidth - 70, Math.max(70, rect.left + rect.width / 2));
    dom.highlightPopover.style.top = `${top}px`;
    dom.highlightPopover.style.left = `${left}px`;
    dom.highlightPopover.classList.remove('hidden');
  }

  function checkTextSelectionForHighlight() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      if (!state.pendingRemoveHlId) {
        dom.highlightPopover.classList.add('hidden');
        state.pendingSelection = null;
      }
      return;
    }

    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
    const endEl = range.endContainer.nodeType === 3 ? range.endContainer.parentElement : range.endContainer;
    const bodyStart = startEl?.closest?.('.article-body[data-hl-key]');
    const bodyEnd = endEl?.closest?.('.article-body[data-hl-key]');
    if (!bodyStart || bodyStart !== bodyEnd) return;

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
    dom.btnHlRemove.classList.add('hidden');

    const rect = range.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      positionPopoverAtRect(rect);
    }
  }

  function setupHighlighter() {
    let selTimer = null;
    const scheduleCheck = () => {
      clearTimeout(selTimer);
      selTimer = setTimeout(checkTextSelectionForHighlight, 120);
    };

    document.addEventListener('selectionchange', scheduleCheck);
    dom.viewWorkspace.addEventListener('mouseup', scheduleCheck);
    dom.viewWorkspace.addEventListener('touchend', scheduleCheck);

    dom.hlAddGroup.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-hl-color]');
      if (!btn || !state.pendingSelection) return;
      const color = btn.dataset.hlColor || 'yellow';
      const hl = {
        id: 'hl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        ...state.pendingSelection,
        color,
        createdAt: Date.now()
      };
      await TwLawDB.putHighlight(hl);
      rebuildHighlightsIndex([...state.highlightsById.values(), hl]);
      window.getSelection()?.removeAllRanges();
      hideHighlightPopover();
      renderCurrentView();
      const meta = HL_COLORS[color] || HL_COLORS.yellow;
      showToast(`已劃上「${meta.full}」標記`);
    });

    dom.btnHlRemove.addEventListener('click', async () => {
      if (!state.pendingRemoveHlId) return;
      await TwLawDB.deleteHighlight(state.pendingRemoveHlId);
      state.highlightsById.delete(state.pendingRemoveHlId);
      rebuildHighlightsIndex([...state.highlightsById.values()]);
      hideHighlightPopover();
      renderCurrentView();
      showToast('已移除重點標記');
    });
  }

  // =========================================================================
  // 視圖渲染：我的書籤（含多色重點標記、重點直達與定期備份提醒） & 擴充法規庫
  // =========================================================================
  function shouldShowBackupReminder() {
    const total = state.bookmarksMap.size + state.highlightsById.size;
    if (total < 3) return false;
    const now = Date.now();
    const dismissUntil = Number(localStorage.getItem(STORAGE_KEYS.BACKUP_DISMISS_UNTIL) || '0');
    if (dismissUntil && now < dismissUntil) return false;
    const lastBackup = Number(localStorage.getItem(STORAGE_KEYS.LAST_BACKUP_AT) || '0');
    const fourteenDays = 14 * 24 * 60 * 60 * 1000;
    return !lastBackup || now - lastBackup >= fourteenDays;
  }

  function exportBookmarksAndHighlightsJson() {
    const allBookmarks = Array.from(state.bookmarksMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const allHighlights = Array.from(state.highlightsById.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const backup = { version: state.version?.version || '26.4.0', exportedAt: new Date().toISOString(), bookmarks: allBookmarks, highlights: allHighlights };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tw-law-notes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    localStorage.setItem(STORAGE_KEYS.LAST_BACKUP_AT, String(Date.now()));
    updateBookmarksListBody();
    showToast(`已匯出 ${allBookmarks.length} 筆書籤與 ${allHighlights.length} 筆重點`);
  }

  function updateBookmarksListBody() {
    const bodyEl = document.getElementById('bm-list-body');
    if (!bodyEl) return;

    const allBookmarks = Array.from(state.bookmarksMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const allHighlights = Array.from(state.highlightsById.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const q = state.bookmarkSearch.trim().toLowerCase();

    const bmChip = dom.viewBookmarks.querySelector('[data-bm-filter="all"]');
    const hlChip = dom.viewBookmarks.querySelector('[data-bm-filter="highlights"]');
    if (bmChip) bmChip.textContent = `書籤 (${allBookmarks.length})`;
    if (hlChip) hlChip.textContent = `劃重點 (${allHighlights.length})`;

    const reminderHtml = shouldShowBackupReminder()
      ? `
        <div class="backup-reminder-banner">
          <div>💾 您已累積 <strong>${allBookmarks.length}</strong> 筆書籤／筆記與 <strong>${allHighlights.length}</strong> 筆劃重點，建議定期匯出 JSON 備份，避免瀏覽器清除快取遺失資料。</div>
          <div class="backup-reminder-actions">
            <button id="btn-reminder-export" class="chip-btn active" type="button">立即備份 JSON</button>
            <button id="btn-reminder-snooze" class="chip-btn" type="button">7 天後再提醒</button>
          </div>
        </div>
      `
      : '';

    let rowsHtml = '';
    if (state.bookmarkFilter === 'highlights') {
      const colorCounts = { yellow: 0, red: 0, blue: 0, green: 0 };
      allHighlights.forEach((hl) => {
        const c = HL_COLORS[hl.color] ? hl.color : 'yellow';
        colorCounts[c]++;
      });
      const colorFilterHtml = `
        <div class="hl-filter-row">
          <button class="hl-color-chip ${state.bookmarkHlColor === 'all' ? 'active' : ''}" type="button" data-hl-filter="all">全部 (${allHighlights.length})</button>
          ${Object.entries(HL_COLORS)
            .map(
              ([cid, meta]) => `
            <button class="hl-color-chip ${state.bookmarkHlColor === cid ? 'active' : ''}" type="button" data-hl-filter="${cid}">
              <span class="hl-swatch ${cid}"></span>${TwLawParser.escapeHtml(meta.label)} (${colorCounts[cid]})
            </button>
          `
            )
            .join('')}
          <button class="hl-color-chip" type="button" id="btn-bm-edit-hl-colors">⚙ 編輯顏色</button>
        </div>
      `;

      const filteredHl = allHighlights.filter((hl) => {
        const c = HL_COLORS[hl.color] ? hl.color : 'yellow';
        if (state.bookmarkHlColor !== 'all' && c !== state.bookmarkHlColor) return false;
        if (!q) return true;
        return `${hl.label || ''} ${hl.text || ''}`.toLowerCase().includes(q);
      });

      const listHtml = filteredHl
        .map((hl) => {
          const c = HL_COLORS[hl.color] ? hl.color : 'yellow';
          const meta = HL_COLORS[c];
          return `
          <div class="article-card">
            <div class="article-header">
              <span class="article-no" style="cursor:pointer;" data-jump-hl="${TwLawParser.escapeHtml(hl.targetKey)}" data-jump-hl-id="${TwLawParser.escapeHtml(hl.id)}">${TwLawParser.escapeHtml(hl.label || hl.targetKey)}</span>
              <div class="article-header-actions">
                <span class="law-meta-pill"><span class="hl-swatch ${c}" style="vertical-align:middle; margin-right:4px;"></span>${meta.label}</span>
                <button class="bookmark-btn" type="button" data-del-hl="${TwLawParser.escapeHtml(hl.id)}" data-label="移除"></button>
              </div>
            </div>
            <div class="article-body" style="font-size:14px; cursor:pointer;" data-jump-hl="${TwLawParser.escapeHtml(hl.targetKey)}" data-jump-hl-id="${TwLawParser.escapeHtml(hl.id)}">
              <mark class="user-hl" data-hl-color="${c}">${TwLawParser.escapeHtml(hl.text)}</mark>
            </div>
          </div>
        `;
        })
        .join('');

      rowsHtml = colorFilterHtml + (listHtml || '<div class="empty-state">此分類尚無劃重點紀錄。</div>');
    } else {
      const filtered = allBookmarks.filter((bm) => {
        if (state.bookmarkFilter === 'law' && bm.kind !== 'law') return false;
        if (state.bookmarkFilter === 'interp' && bm.kind !== 'interp') return false;
        if (state.bookmarkFilter === 'notes' && !bm.note) return false;
        if (!q) return true;
        return `${bm.lawName || ''} ${bm.articleNo || ''} ${bm.caseNo || ''} ${bm.title || ''} ${bm.snippet || ''} ${bm.note || ''}`
          .toLowerCase()
          .includes(q);
      });

      rowsHtml = filtered
        .map((bm) => {
          const heading = bm.kind === 'law' ? `${bm.lawName} ${bm.articleNo}` : `${bm.caseNo}${bm.title ? '【' + bm.title + '】' : ''}`;
          return `
            <div class="article-card">
              <div class="article-header">
                <span class="article-no" style="cursor:pointer;" data-jump-bm="${TwLawParser.escapeHtml(bm.id)}">${TwLawParser.escapeHtml(heading)}</span>
                <button class="bookmark-btn saved" type="button" data-edit-bm="${TwLawParser.escapeHtml(bm.id)}" data-label="編輯筆記"></button>
              </div>
              <div class="article-body" style="font-size:14px; color:var(--text-secondary); cursor:pointer;" data-jump-bm="${TwLawParser.escapeHtml(bm.id)}">${TwLawParser.escapeHtml((bm.snippet || '').slice(0, 140))}${(bm.snippet || '').length > 140 ? '…' : ''}</div>
              ${bm.note ? `<div class="article-note-chip" data-edit-bm="${TwLawParser.escapeHtml(bm.id)}">📝 ${TwLawParser.escapeHtml(bm.note)}</div>` : ''}
            </div>
          `;
        })
        .join('');
    }

    bodyEl.innerHTML =
      reminderHtml +
      (rowsHtml || '<div class="empty-state">尚無資料。<br>閱讀條文時可點「筆記」或「☆ 書籤」，或選取文字以四色標籤劃重點。</div>');
  }

  function renderBookmarksView() {
    const existingInput = document.getElementById('bm-search-input');
    if (!existingInput) {
      dom.viewBookmarks.innerHTML = `
        <div class="reader-toolbar">
          <div class="reader-title-row">
            <h2 class="reader-title">我的書籤與重點</h2>
            <div style="display:flex; gap:6px;">
              <button id="btn-export-bm" class="chip-btn" type="button">匯出備份</button>
              <button id="btn-import-bm" class="chip-btn" type="button">匯入</button>
              <input id="input-import-bm" type="file" accept=".json,application/json" class="hidden" />
            </div>
          </div>
          <div class="filter-chips">
            <button class="chip-btn ${state.bookmarkFilter === 'all' ? 'active' : ''}" data-bm-filter="all" type="button">書籤</button>
            <button class="chip-btn ${state.bookmarkFilter === 'highlights' ? 'active' : ''}" data-bm-filter="highlights" type="button">劃重點</button>
            <button class="chip-btn ${state.bookmarkFilter === 'law' ? 'active' : ''}" data-bm-filter="law" type="button">法條</button>
            <button class="chip-btn ${state.bookmarkFilter === 'interp' ? 'active' : ''}" data-bm-filter="interp" type="button">釋字/憲判</button>
            <button class="chip-btn ${state.bookmarkFilter === 'notes' ? 'active' : ''}" data-bm-filter="notes" type="button">有筆記</button>
          </div>
          <input id="bm-search-input" class="inline-filter-input" type="search"
            value="${TwLawParser.escapeHtml(state.bookmarkSearch)}"
            placeholder="搜尋書籤、重點或筆記內容..." />
        </div>
        <div id="bm-list-body"></div>
      `;

      document.getElementById('bm-search-input').addEventListener('input', (e) => {
        state.bookmarkSearch = e.target.value;
        updateBookmarksListBody();
      });

      document.getElementById('btn-export-bm').addEventListener('click', exportBookmarksAndHighlightsJson);

      const importBtn = document.getElementById('btn-import-bm');
      const importInput = document.getElementById('input-import-bm');
      importBtn.addEventListener('click', () => importInput.click());
      importInput.addEventListener('change', async (e) => {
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
            if (hl && hl.id) {
              await TwLawDB.putHighlight(hl);
            }
          }
          rebuildHighlightsIndex(await TwLawDB.getAllHighlights());
          updateBookmarksListBody();
          showToast(`成功匯入 ${bms.length} 筆書籤、${hls.length} 筆重點`);
        } catch (err) {
          showToast('匯入失敗：請確認 JSON 格式正確');
        }
      });
    } else {
      dom.viewBookmarks.querySelectorAll('[data-bm-filter]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.bmFilter === state.bookmarkFilter);
      });
    }

    updateBookmarksListBody();
  }

  function updateExtraLawsListBody() {
    const bodyEl = document.getElementById('extra-list-body');
    if (!bodyEl) return;

    const q = state.extraSearch.trim().toLowerCase();
    const extraOnly = state.lawIndex.filter((item) => !item.is_core);
    const dlBadge = document.getElementById('extra-dl-badge');
    const dlChip = dom.viewExtra.querySelector('[data-extra-filter="downloaded"]');
    if (dlBadge) dlBadge.textContent = `已下載 ${state.extraLawsMap.size} 部`;
    if (dlChip) dlChip.textContent = `已下載 (${state.extraLawsMap.size})`;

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
    const rowsHtml = visible
      .map((item) => {
        const isDl = state.extraLawsMap.has(item.pcode);
        const ltype = classifyLawItem(item);
        return `
          <div class="list-row-card">
            <div class="list-row-info">
              <div class="list-row-title">
                ${TwLawParser.highlightText(TwLawParser.escapeHtml(item.name), q)}
                <span class="extra-type-badge ${ltype}">${lawTypeLabel(ltype)}</span>
                ${item.abandoned ? '<span class="badge muted">已廢止</span>' : ''}
              </div>
              <div class="list-row-sub">${TwLawParser.escapeHtml(item.category || '')} · ${item.article_count} 條 · ${TwLawParser.escapeHtml(item.modified_date || '')}</div>
            </div>
            ${
              isDl
                ? `<div style="display:flex; gap:6px; flex-shrink:0;">
                     <button class="action-pill-btn downloaded" type="button" data-extra-open="${item.pcode}">離線閱讀</button>
                     <button class="chip-btn" type="button" data-extra-remove="${item.pcode}" title="移除快取">✕</button>
                   </div>`
                : `<button class="action-pill-btn" type="button" data-extra-download="${item.pcode}">下載離線</button>`
            }
          </div>
        `;
      })
      .join('');

    bodyEl.innerHTML =
      (rowsHtml || '<div class="empty-state">查無符合條件的法規</div>') +
      (filtered.length > state.extraLimit
        ? `<button id="btn-extra-more" class="load-more-btn" type="button">顯示更多（尚有 ${filtered.length - state.extraLimit} 部）</button>`
        : '');

    const moreBtn = document.getElementById('btn-extra-more');
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        state.extraLimit += 60;
        updateExtraLawsListBody();
      });
    }
  }

  function renderExtraLawsView() {
    const extraOnly = state.lawIndex.filter((item) => !item.is_core);
    const existingInput = document.getElementById('extra-search-input');
    if (!existingInput) {
      dom.viewExtra.innerHTML = `
        <div class="reader-toolbar">
          <div class="reader-title-row">
            <h2 class="reader-title">擴充法規庫（${extraOnly.length} 部）</h2>
            <span id="extra-dl-badge" class="badge">已下載 ${state.extraLawsMap.size} 部</span>
          </div>
          <div class="filter-chips">
            <button class="chip-btn ${state.extraFilter === 'all' ? 'active' : ''}" data-extra-filter="all" type="button">全部</button>
            <button class="chip-btn ${state.extraFilter === 'downloaded' ? 'active' : ''}" data-extra-filter="downloaded" type="button">已下載 (${state.extraLawsMap.size})</button>
            <button class="chip-btn ${state.extraFilter === 'undownloaded' ? 'active' : ''}" data-extra-filter="undownloaded" type="button">未下載</button>
            <button class="chip-btn ${state.extraHideAbandoned ? 'active' : ''}" id="btn-toggle-abandoned" type="button">${state.extraHideAbandoned ? '已隱藏廢止法' : '含已廢止法'}</button>
          </div>
          <div class="filter-chips" style="margin-top:6px;">
            <button class="chip-btn ${state.extraCategoryFilter === 'all' ? 'active' : ''}" data-extra-cat="all" type="button">全部分類</button>
            <button class="chip-btn ${state.extraCategoryFilter === 'statute' ? 'active' : ''}" data-extra-cat="statute" type="button">法律</button>
            <button class="chip-btn ${state.extraCategoryFilter === 'detail' ? 'active' : ''}" data-extra-cat="detail" type="button">施行細則</button>
            <button class="chip-btn ${state.extraCategoryFilter === 'order' ? 'active' : ''}" data-extra-cat="order" type="button">辦法規則</button>
          </div>
          <input id="extra-search-input" class="inline-filter-input" type="search"
            value="${TwLawParser.escapeHtml(state.extraSearch)}"
            placeholder="搜尋冷門法規或施行細則名稱（如：勞動基準法施行細則、消費者保護）..." />
        </div>
        <div id="extra-list-body"></div>
      `;

      document.getElementById('extra-search-input').addEventListener('input', (e) => {
        state.extraSearch = e.target.value;
        state.extraLimit = 60;
        updateExtraLawsListBody();
      });
    } else {
      dom.viewExtra.querySelectorAll('[data-extra-filter]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.extraFilter === state.extraFilter);
      });
      dom.viewExtra.querySelectorAll('[data-extra-cat]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.extraCat === state.extraCategoryFilter);
      });
      const toggleAbandonedBtn = document.getElementById('btn-toggle-abandoned');
      if (toggleAbandonedBtn) {
        toggleAbandonedBtn.classList.toggle('active', state.extraHideAbandoned);
        toggleAbandonedBtn.textContent = state.extraHideAbandoned ? '已隱藏廢止法' : '含已廢止法';
      }
    }

    updateExtraLawsListBody();
  }

  function renderCurrentView() {
    renderWorkspaceTabsStrip();
    if (state.section === 'laws' || state.section === 'interps') {
      renderWorkspaceView();
    } else if (state.section === 'bookmarks') {
      renderBookmarksView();
    } else if (state.section === 'extra') {
      renderExtraLawsView();
    }
  }

  function renderAll() {
    updateBottomTabBarUI();
    renderCurrentView();
  }

  // =========================================================================
  // 極速檢索與精準跳轉（看特定法條或單個釋字時僅在該篇內檢索，首頁維持檢索全部）
  // =========================================================================
  function getScopedLawForSearch() {
    const tab = getActiveTab();
    if (state.section === 'laws' && tab && tab.kind === 'laws' && tab.mode === 'law' && tab.pcode) {
      return state.lawsByPcode.get(tab.pcode) || null;
    }
    return null;
  }

  function getScopedInterpForSearch() {
    const tab = getActiveTab();
    if (state.section === 'interps' && tab && tab.kind === 'interps' && tab.mode === 'detail' && tab.interpId) {
      return state.interpsById.get(tab.interpId) || null;
    }
    return null;
  }

  function clearActiveSearchHighlight() {
    const tab = getActiveTab();
    if (!tab || !tab.highlightQuery) return;
    tab.highlightQuery = '';
    persistTabs();
    if (tab.kind === 'interps' && tab.mode === 'detail') {
      renderInterpDetail(tab);
    } else if (tab.kind === 'laws' && tab.mode === 'law') {
      renderLawReader(tab);
    }
  }

  function renderSearchDrawerResults() {
    const hits = state.searchHits || [];
    const q = state.searchQuery || '';
    const limit = state.searchVisibleCount || 60;
    dom.searchSummary.textContent = state.searchSummaryText || '';

    if (!hits.length) {
      dom.searchList.innerHTML =
        state.searchEmptyHtml ||
        '<div class="empty-state" style="padding:20px;">找不到相關條文或釋字，可嘗試更換關鍵字。</div>';
      dom.searchDrawer.classList.remove('hidden');
      return;
    }

    const visible = hits.slice(0, limit);
    const itemsHtml = visible
      .map((h) => {
        if (h.kind === 'interp-sec') {
          return `
            <div class="search-hit-item" data-hit-kind="interp-sec" data-interp-sec="${TwLawParser.escapeHtml(h.sec || '')}">
              <div class="search-hit-title">${TwLawParser.escapeHtml(h.title)}</div>
              <div class="search-hit-snippet">${TwLawParser.highlightText(TwLawParser.escapeHtml(h.snippet), q)}</div>
            </div>
          `;
        }
        return `
          <div class="search-hit-item"
            data-hit-kind="${h.kind}"
            data-pcode="${TwLawParser.escapeHtml(h.pcode || '')}"
            data-article-no="${TwLawParser.escapeHtml(h.articleNo || '')}"
            data-interp-id="${TwLawParser.escapeHtml(h.interpId || '')}">
            <div class="search-hit-title">${TwLawParser.highlightText(TwLawParser.escapeHtml(h.title), q)}</div>
            <div class="search-hit-snippet">${TwLawParser.highlightText(TwLawParser.escapeHtml(h.snippet), q)}</div>
          </div>
        `;
      })
      .join('');

    const moreHtml =
      hits.length > limit
        ? `<button id="btn-search-more" class="load-more-btn" type="button">顯示更多結果（已顯示 ${visible.length} / 共 ${hits.length} 筆）</button>`
        : '';

    dom.searchList.innerHTML = itemsHtml + moreHtml;
    const moreBtn = document.getElementById('btn-search-more');
    if (moreBtn) {
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.searchVisibleCount += 60;
        renderSearchDrawerResults();
      });
    }
    dom.searchDrawer.classList.remove('hidden');
  }

  function runFullTextSearch(query) {
    const q = query.trim();
    if (!q) {
      dom.searchDrawer.classList.add('hidden');
      state.searchHits = [];
      clearActiveSearchHighlight();
      return;
    }

    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = [];
    const scopedInterp = getScopedInterpForSearch();
    if (scopedInterp) {
      const tab = getActiveTab();
      if (tab) {
        tab.highlightQuery = q;
        renderInterpDetail(tab);
      }
      const sections = [
        { sec: 'title', label: '案名', text: scopedInterp.title || '' },
        { sec: 'issue', label: scopedInterp.type === '釋字' ? '解釋爭點' : '案由 / 爭點', text: scopedInterp.issue || '' },
        { sec: 'holding', label: scopedInterp.type === '釋字' ? '解釋文' : '主文', text: scopedInterp.holding || '' },
        { sec: 'reason', label: '理由書摘要', text: scopedInterp.reasoning_summary || '' }
      ];
      for (const s of sections) {
        if (!s.text) continue;
        const lower = s.text.toLowerCase();
        if (terms.every((t) => lower.includes(t))) {
          const firstIdx = lower.indexOf(terms[0]);
          const start = Math.max(0, firstIdx - 25);
          const snippet = (start > 0 ? '…' : '') + s.text.slice(start, start + 120);
          hits.push({
            kind: 'interp-sec',
            sec: s.sec,
            title: `${scopedInterp.case_no} · ${s.label}`,
            snippet
          });
        }
      }
      state.searchHits = hits;
      state.searchQuery = q;
      state.searchVisibleCount = 60;
      state.searchSummaryText = `「${scopedInterp.case_no}」內找到 ${hits.length} 處段落`;
      state.searchEmptyHtml = `<div class="empty-state" style="padding:20px;">「${TwLawParser.escapeHtml(scopedInterp.case_no)}」內查無「${TwLawParser.escapeHtml(q)}」。</div>`;
      renderSearchDrawerResults();
      return;
    }

    const scopedLaw = getScopedLawForSearch();

    if (scopedLaw) {
      // 僅檢索目前正在閱讀的該部法典
      const seenArtNos = new Set();
      const directArtNo = TwLawParser.parseArticleNoInput(q);
      if (directArtNo) {
        const matchedArt = (scopedLaw.articles || []).find((a) => a.type === 'A' && a.no === directArtNo);
        if (matchedArt) {
          seenArtNos.add(matchedArt.no);
          hits.push({
            kind: 'jump-law-art',
            pcode: scopedLaw.pcode,
            articleNo: matchedArt.no,
            title: `⚡ 直達：${scopedLaw.name} ${matchedArt.no}`,
            snippet: matchedArt.content.slice(0, 110)
          });
        }
      }

      for (const art of scopedLaw.articles || []) {
        if (art.type !== 'A') continue;
        if (seenArtNos.has(art.no)) continue;
        const hay = `${art.no} ${art.content}`.toLowerCase();
        if (terms.every((t) => hay.includes(t))) {
          seenArtNos.add(art.no);
          hits.push({
            kind: 'law-art',
            pcode: scopedLaw.pcode,
            articleNo: art.no,
            title: `${scopedLaw.name} ${art.no}`,
            snippet: art.content.slice(0, 120)
          });
        }
      }

      state.searchHits = hits;
      state.searchQuery = q;
      state.searchVisibleCount = 60;
      state.searchSummaryText = `「${scopedLaw.name}」內找到 ${hits.length} 筆`;
      state.searchEmptyHtml = `<div class="empty-state" style="padding:20px;">「${TwLawParser.escapeHtml(scopedLaw.name)}」中查無「${TwLawParser.escapeHtml(q)}」相關條文。</div>`;
      renderSearchDrawerResults();
      return;
    }

    const parsed = TwLawParser.parseQuickQuery(q, state.lawIndex, state.lawLookup);

    if (parsed.type === 'law-article') {
      const loadedLaw = state.lawsByPcode.get(parsed.law.pcode);
      const missingArt = loadedLaw && !(loadedLaw.articles || []).some((a) => a.type === 'A' && a.no === parsed.articleNo);
      if (!missingArt) {
        hits.push({
          kind: 'jump-law-art',
          pcode: parsed.law.pcode,
          articleNo: parsed.articleNo,
          title: `⚡ 直達：${parsed.law.name} ${parsed.articleNo}`,
          snippet: parsed.law.is_core || state.extraLawsMap.has(parsed.law.pcode) ? '點擊立即跳轉至該條文' : '冷門法規：點擊將自動下載並跳轉'
        });
      }
    } else if (parsed.type === 'interp') {
      const target = state.interpsById.get(parsed.interpId);
      if (target) {
        hits.push({
          kind: 'jump-interp',
          interpId: target.id,
          title: `⚡ 直達：${target.case_no}${target.title ? '【' + target.title + '】' : ''}`,
          snippet: (target.issue || target.holding || '').slice(0, 90)
        });
      }
    }

    const qLower = q.toLowerCase();
    const matchedLawNames = state.lawIndex
      .filter((item) => item.name.toLowerCase().includes(qLower))
      .sort((a, b) => scoreLawMatch(b, qLower) - scoreLawMatch(a, qLower));

    for (const item of matchedLawNames) {
      const downloaded = item.is_core || state.extraLawsMap.has(item.pcode);
      const ltype = lawTypeLabel(classifyLawItem(item));
      hits.push({
        kind: 'law-name',
        pcode: item.pcode,
        title: `📘 ${item.name}${item.abandoned ? '（已廢止）' : ''}`,
        snippet: `[${ltype}] ${downloaded ? '已離線快取' : '按需下載'} · ${item.article_count} 條`
      });
    }

    const sortedLoadedLaws = Array.from(state.lawsByPcode.values()).sort((a, b) => {
      const ia = state.lawIndexMap.get(a.pcode) || a;
      const ib = state.lawIndexMap.get(b.pcode) || b;
      return scoreLawMatch(ib, '') - scoreLawMatch(ia, '');
    });

    for (const law of sortedLoadedLaws) {
      for (const art of law.articles || []) {
        if (art.type !== 'A') continue;
        const hay = `${law.name} ${art.no} ${art.content}`.toLowerCase();
        if (terms.every((t) => hay.includes(t))) {
          hits.push({
            kind: 'law-art',
            pcode: law.pcode,
            articleNo: art.no,
            title: `${law.name} ${art.no}`,
            snippet: art.content.slice(0, 120)
          });
        }
      }
    }

    for (let i = state.interps.length - 1; i >= 0; i--) {
      const it = state.interps[i];
      const hay = `${it.case_no} ${it.title} ${it.issue} ${it.holding} ${it.reasoning_summary}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        hits.push({
          kind: 'interp',
          interpId: it.id,
          title: `${it.case_no}${it.title ? '【' + it.title + '】' : ''}`,
          snippet: (it.issue || it.holding || '').slice(0, 120)
        });
      }
    }

    state.searchHits = hits;
    state.searchQuery = q;
    state.searchVisibleCount = 60;
    state.searchSummaryText = `「${q}」找到 ${hits.length} 筆結果`;
    state.searchEmptyHtml =
      '<div class="empty-state" style="padding:20px;">找不到相關條文或釋字，可嘗試更換關鍵字或至「擴充法規庫」下載相關法規。</div>';
    renderSearchDrawerResults();
  }

  async function executeQuickSubmit(rawQuery) {
    const q = (rawQuery || '').trim();
    if (!q) return;

    const scopedInterp = getScopedInterpForSearch();
    if (scopedInterp) {
      runFullTextSearch(q);
      return;
    }

    const scopedLaw = getScopedLawForSearch();
    if (scopedLaw) {
      const directArtNo = TwLawParser.parseArticleNoInput(q);
      if (directArtNo) {
        dom.searchDrawer.classList.add('hidden');
        await openLawInTab(scopedLaw.pcode, directArtNo, '', false);
        return;
      }
      runFullTextSearch(q);
      return;
    }

    const parsed = TwLawParser.parseQuickQuery(q, state.lawIndex, state.lawLookup);
    if (parsed.type === 'empty') return;

    if (parsed.type === 'interp') {
      dom.searchDrawer.classList.add('hidden');
      openInterpInTab(parsed.interpId, '', false);
      return;
    }
    if (parsed.type === 'law-article') {
      dom.searchDrawer.classList.add('hidden');
      await openLawInTab(parsed.law.pcode, parsed.articleNo, '', false);
      return;
    }
    if (parsed.type === 'law') {
      dom.searchDrawer.classList.add('hidden');
      await openLawInTab(parsed.law.pcode, null, '', false);
      return;
    }
    runFullTextSearch(q);
  }

  // =========================================================================
  // 閱讀輔助：Bottom Sheet（支援往下滑關閉 + 歷史返回 + 編章節快速跳轉）
  // =========================================================================
  function renderSheetEntry(entry) {
    dom.sheetBody.classList.remove('menu-mode');
    dom.btnSheetBack.classList.toggle('hidden', state.sheetStack.length <= 1);
    if (entry.kind === 'law-multi') {
      dom.sheetFooter.classList.add('hidden');
      dom.sheetTitle.textContent = `${entry.lawName}（${entry.label}）`;
      dom.sheetBody.innerHTML = entry.items
        .map(
          (art) => `
          <div style="margin-bottom:14px; padding-bottom:12px; border-bottom:1px solid var(--border);">
            <div class="article-no" style="margin-bottom:6px;">${TwLawParser.escapeHtml(art.no)}</div>
            ${TwLawParser.formatArticleParagraphsHtml(
              art.content,
              { pcode: entry.pcode, lawName: entry.lawName, currentArticleNo: art.no },
              state.lawLookup,
              ''
            )}
          </div>
        `
        )
        .join('');
    } else if (entry.kind === 'law') {
      dom.sheetFooter.classList.remove('hidden');
      dom.sheetTitle.textContent = `${entry.lawName} ${entry.articleNo}`;
      const bmId = `law:${entry.pcode}:${entry.articleNo}`;
      const isSaved = state.bookmarksMap.has(bmId);
      dom.btnSheetBookmark.textContent = isSaved ? '★ 已存書籤' : '☆ 加入書籤';
      dom.sheetBody.innerHTML = TwLawParser.formatArticleParagraphsHtml(
        entry.content,
        {
          pcode: entry.pcode,
          lawName: entry.lawName,
          currentArticleNo: entry.articleNo,
          prevArticleNo: entry.prevArticleNo,
          nextArticleNo: entry.nextArticleNo,
          prevArticles: entry.prevArticles || []
        },
        state.lawLookup,
        ''
      );
    } else {
      dom.sheetFooter.classList.remove('hidden');
      dom.sheetTitle.textContent = `${entry.item.case_no}${entry.item.title ? '【' + entry.item.title + '】' : ''}`;
      const bmId = `interp:${entry.item.id}`;
      const isSaved = state.bookmarksMap.has(bmId);
      dom.btnSheetBookmark.textContent = isSaved ? '★ 已存書籤' : '☆ 加入書籤';
      const bodyText =
        `【日期】${entry.item.date || '-'}\n\n` +
        `【${entry.item.type === '釋字' ? '爭點' : '案由'}】\n${entry.item.issue || '（無）'}\n\n` +
        `【${entry.item.type === '釋字' ? '解釋文' : '主文'}】\n${entry.item.holding || '（無）'}`;
      dom.sheetBody.innerHTML = TwLawParser.linkifyAndHighlight(bodyText, {}, state.lawLookup, '');
    }
    dom.sheetBody.scrollTop = 0;
  }

  function getActiveModalOverlay() {
    const candidates = [dom.noteOverlay, dom.pinOverlay, dom.settingsOverlay, dom.sheetOverlay];
    return candidates.find((el) => el && !el.classList.contains('hidden')) || null;
  }

  function getFocusableInModal(modalEl) {
    if (!modalEl) return [];
    const selector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(modalEl.querySelectorAll(selector)).filter((el) => {
      if (el.closest('.hidden')) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
  }

  function openModalAccessibility(overlayEl, preferredFocusEl = null) {
    if (!state.lastFocusedBeforeModal && document.activeElement && document.activeElement !== document.body) {
      state.lastFocusedBeforeModal = document.activeElement;
    }
    overlayEl.classList.remove('hidden');
    overlayEl.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      const target = preferredFocusEl && !preferredFocusEl.disabled ? preferredFocusEl : getFocusableInModal(overlayEl)[0];
      if (target && typeof target.focus === 'function') {
        target.focus();
      }
    });
  }

  function restoreModalReturnFocus() {
    const opener = state.lastFocusedBeforeModal;
    state.lastFocusedBeforeModal = null;
    if (opener && opener.isConnected && typeof opener.focus === 'function') {
      opener.focus();
    }
  }

  function showBottomSheet() {
    if (!state.lastFocusedBeforeModal && document.activeElement && document.activeElement !== document.body) {
      state.lastFocusedBeforeModal = document.activeElement;
    }
    dom.sheetOverlay.classList.remove('hidden');
    dom.sheetOverlay.setAttribute('aria-hidden', 'false');
    dom.bottomSheet.style.transform = '';
    requestAnimationFrame(() => {
      dom.sheetOverlay.classList.add('open');
      dom.btnSheetClose?.focus?.();
    });
  }

  function closeBottomSheet() {
    dom.sheetOverlay.classList.remove('open');
    dom.sheetOverlay.setAttribute('aria-hidden', 'true');
    restoreModalReturnFocus();
    setTimeout(() => {
      if (!dom.sheetOverlay.classList.contains('open')) {
        dom.sheetOverlay.classList.add('hidden');
        dom.sheetBody.classList.remove('menu-mode');
        dom.bottomSheet.style.transform = '';
        state.sheetStack = [];
      }
    }, 240);
  }

  // =========================================================================
  // 自訂置頂法典與法規色彩彈窗
  // =========================================================================
  function renderColorSwatchesHtml(pcode) {
    const current = getLawColor(pcode);
    return LAW_COLOR_PRESETS.map(
      (c) =>
        `<button class="color-dot ${current === c.id ? 'active' : ''}" type="button" style="background:${c.hex};" data-set-color="${c.id}" data-color-pcode="${TwLawParser.escapeHtml(pcode)}" title="${c.label}" aria-label="${c.label}"></button>`
    ).join('');
  }

  function renderPinModal() {
    const pinned = getPinnedPcodes();
    const pinnedSet = new Set(pinned);
    const q = state.pinSearch.trim().toLowerCase();

    let html = '';
    if (!q) {
      html += pinned
        .map((pcode, idx) => {
          const meta = state.lawIndexMap.get(pcode) || state.lawsByPcode.get(pcode);
          if (!meta) return '';
          return `
            <div class="pin-row">
              <div class="pin-row-top">
                <span class="pin-row-name">${idx + 1}. ${TwLawParser.escapeHtml(meta.name)}</span>
                <div class="pin-row-actions">
                  <button class="pin-mini-btn" type="button" data-pin-up="${pcode}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                  <button class="pin-mini-btn" type="button" data-pin-down="${pcode}" ${idx === pinned.length - 1 ? 'disabled' : ''}>↓</button>
                  <button class="pin-mini-btn" type="button" data-pin-remove="${pcode}">移除</button>
                </div>
              </div>
              <div class="color-swatches">${renderColorSwatchesHtml(pcode)}</div>
            </div>
          `;
        })
        .join('');
    } else {
      const matches = state.lawIndex
        .filter((item) => item.name.toLowerCase().includes(q) || item.pcode.toLowerCase().includes(q))
        .slice(0, 40);
      html += matches
        .map((item) => {
          const isPinned = pinnedSet.has(item.pcode);
          return `
            <div class="pin-row">
              <div class="pin-row-top">
                <span class="pin-row-name">${TwLawParser.escapeHtml(item.name)}${item.abandoned ? '（已廢止）' : ''}</span>
                <div class="pin-row-actions">
                  ${
                    isPinned
                      ? `<button class="pin-mini-btn" type="button" data-pin-remove="${item.pcode}">已置頂 ✕</button>`
                      : `<button class="action-pill-btn" style="padding:4px 10px; font-size:12px;" type="button" data-pin-add="${item.pcode}">+ 置頂</button>`
                  }
                </div>
              </div>
              <div class="color-swatches">${renderColorSwatchesHtml(item.pcode)}</div>
            </div>
          `;
        })
        .join('');
      if (!matches.length) {
        html = '<div class="empty-state" style="padding:20px;">查無符合的法規</div>';
      }
    }
    dom.pinModalList.innerHTML = html;
  }

  function openPinModal() {
    state.pinSearch = '';
    dom.pinSearchInput.value = '';
    renderPinModal();
    openModalAccessibility(dom.pinOverlay, dom.btnClosePin);
  }

  function closePinModal() {
    dom.pinOverlay.classList.add('hidden');
    dom.pinOverlay.setAttribute('aria-hidden', 'true');
    restoreModalReturnFocus();
  }

  async function openLawRefInSheet(pcode, lawName, articleNo) {
    try {
      const law = await ensureLawLoaded(pcode);
      const arts = (law.articles || []).filter((a) => a.type === 'A');
      const idx = arts.findIndex((a) => a.no === articleNo);
      if (idx === -1) {
        showToast(`「${law.name}」找不到 ${articleNo}`);
        return;
      }
      const art = arts[idx];
      const entry = {
        kind: 'law',
        pcode: law.pcode,
        lawName: law.name,
        articleNo: art.no,
        content: art.content,
        prevArticleNo: idx > 0 ? arts[idx - 1].no : null,
        nextArticleNo: idx < arts.length - 1 ? arts[idx + 1].no : null,
        prevArticles: arts.slice(Math.max(0, idx - 9), idx).map((a) => a.no)
      };
      state.sheetStack.push(entry);
      renderSheetEntry(entry);
      showBottomSheet();
    } catch (err) {
      showToast('無法載入引用條文（請確認網路連線）');
    }
  }

  async function openLawMultiRefInSheet(pcode, lawName, articleNosStr, label) {
    try {
      const law = await ensureLawLoaded(pcode);
      const arts = (law.articles || []).filter((a) => a.type === 'A');
      const targetSet = new Set((articleNosStr || '').split('|').filter(Boolean));
      const items = arts.filter((a) => targetSet.has(a.no));
      if (!items.length) {
        showToast(`找不到「${label}」對應條文`);
        return;
      }
      const entry = {
        kind: 'law-multi',
        pcode: law.pcode,
        lawName: law.name,
        label,
        items
      };
      state.sheetStack.push(entry);
      renderSheetEntry(entry);
      showBottomSheet();
    } catch (err) {
      showToast('無法載入引用條文（請確認網路連線）');
    }
  }

  function openInterpRefInSheet(interpId) {
    const item = state.interpsById.get(interpId);
    if (!item) {
      showToast(`找不到 ${interpId}`);
      return;
    }
    const entry = { kind: 'interp', item };
    state.sheetStack.push(entry);
    renderSheetEntry(entry);
    showBottomSheet();
  }

  function setupSheetSwipeDismiss() {
    let startY = 0;
    let currentDelta = 0;
    let dragging = false;

    const onStart = (y, fromHandle) => {
      if (!fromHandle && dom.sheetBody.scrollTop > 0) return;
      startY = y;
      currentDelta = 0;
      dragging = true;
      dom.bottomSheet.classList.add('dragging');
    };

    const onMove = (y, e) => {
      if (!dragging) return;
      const delta = y - startY;
      if (delta > 0) {
        currentDelta = delta;
        dom.bottomSheet.style.transform = `translateY(${delta}px)`;
        if (e && e.cancelable) e.preventDefault();
      }
    };

    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      dom.bottomSheet.classList.remove('dragging');
      if (currentDelta > 90) {
        closeBottomSheet();
      } else {
        dom.bottomSheet.style.transform = '';
      }
    };

    dom.sheetDragZone.addEventListener('touchstart', (e) => onStart(e.touches[0].clientY, true), { passive: true });
    dom.sheetDragZone.addEventListener('touchmove', (e) => onMove(e.touches[0].clientY, e), { passive: false });
    dom.sheetDragZone.addEventListener('touchend', onEnd);

    dom.sheetBody.addEventListener('touchstart', (e) => onStart(e.touches[0].clientY, false), { passive: true });
    dom.sheetBody.addEventListener('touchmove', (e) => onMove(e.touches[0].clientY, e), { passive: false });
    dom.sheetBody.addEventListener('touchend', onEnd);
  }

  // =========================================================================
  // 書籤與筆記操作
  // =========================================================================
  function buildBookmarkDraft(kind, payload) {
    const id = kind === 'law' ? `law:${payload.pcode}:${payload.articleNo}` : `interp:${payload.interpId}`;
    if (kind === 'law') {
      const law = state.lawsByPcode.get(payload.pcode);
      const art = (law?.articles || []).find((a) => a.type === 'A' && a.no === payload.articleNo);
      if (!law || !art) return null;
      return {
        id,
        kind: 'law',
        pcode: law.pcode,
        lawName: law.name,
        articleNo: art.no,
        snippet: art.content,
        note: ''
      };
    }
    const item = state.interpsById.get(payload.interpId);
    if (!item) return null;
    return {
      id,
      kind: 'interp',
      caseNo: item.case_no,
      title: item.title,
      snippet: item.holding || item.issue || '',
      note: ''
    };
  }

  async function toggleOrCreateBookmark(kind, payload) {
    const id = kind === 'law' ? `law:${payload.pcode}:${payload.articleNo}` : `interp:${payload.interpId}`;
    const existing = state.bookmarksMap.get(id);
    if (existing) {
      openNoteModal(id);
      return;
    }
    const bm = buildBookmarkDraft(kind, payload);
    if (!bm) return;

    await TwLawDB.putBookmark(bm);
    state.bookmarksMap.set(id, bm);
    showToast('已加入書籤（點「筆記」可直接撰寫筆記）');
    renderCurrentView();
    if (state.sheetStack.length > 0) {
      renderSheetEntry(state.sheetStack[state.sheetStack.length - 1]);
    }
  }

  function openNoteModalForTarget(kind, payload) {
    const id = kind === 'law' ? `law:${payload.pcode}:${payload.articleNo}` : `interp:${payload.interpId}`;
    if (state.bookmarksMap.has(id)) {
      openNoteModal(id);
      return;
    }
    const draft = buildBookmarkDraft(kind, payload);
    if (!draft) return;
    state.editingBookmarkId = null;
    state.pendingNewNote = draft;
    dom.noteModalTitle.textContent = draft.kind === 'law' ? `${draft.lawName} ${draft.articleNo}` : draft.caseNo;
    dom.notePreview.textContent = draft.snippet || '';
    dom.noteTextarea.value = '';
    dom.btnDeleteBookmark.classList.add('hidden');
    openModalAccessibility(dom.noteOverlay, dom.noteTextarea);
  }

  async function appendSnippetToLawNote(pcode, articleNo, snippetText) {
    const id = `law:${pcode}:${articleNo}`;
    let bm = state.bookmarksMap.get(id);
    if (!bm) {
      bm = buildBookmarkDraft('law', { pcode, articleNo });
      if (!bm) return;
    }
    const existing = (bm.note || '').trim();
    bm.note = existing ? `${existing}\n\n${snippetText}` : snippetText;
    await TwLawDB.putBookmark(bm);
    state.bookmarksMap.set(id, bm);
    renderCurrentView();
    showToast('已將立法理由引用至本條筆記');
  }

  function openNoteModal(bmId) {
    const bm = state.bookmarksMap.get(bmId);
    if (!bm) return;
    state.editingBookmarkId = bmId;
    state.pendingNewNote = null;
    dom.noteModalTitle.textContent = bm.kind === 'law' ? `${bm.lawName} ${bm.articleNo}` : bm.caseNo;
    dom.notePreview.textContent = bm.snippet || '';
    dom.noteTextarea.value = bm.note || '';
    dom.btnDeleteBookmark.classList.remove('hidden');
    openModalAccessibility(dom.noteOverlay, dom.noteTextarea);
  }

  function closeNoteModal() {
    dom.noteOverlay.classList.add('hidden');
    dom.noteOverlay.setAttribute('aria-hidden', 'true');
    state.editingBookmarkId = null;
    state.pendingNewNote = null;
    dom.btnDeleteBookmark.classList.remove('hidden');
    restoreModalReturnFocus();
  }

  // =========================================================================
  // 事件綁定
  // =========================================================================
  async function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {}
    ta.remove();
    return ok;
  }

  async function copyLawArticleToClipboard(pcode, articleNo) {
    const law = state.lawsByPcode.get(pcode);
    const art = (law?.articles || []).find((a) => a.type === 'A' && a.no === articleNo);
    if (!law || !art) return;
    const cleanBody = (art.content || '')
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n');
    const fullText = `${law.name} ${art.no}\n${cleanBody}`;
    const ok = await copyTextToClipboard(fullText);
    showToast(ok ? `已複製 ${law.name} ${art.no}` : '複製失敗，請手動選取複製');
  }

  function setupHorizontalTabSwipe() {
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lockedAxis = null;
    let swipeTabs = [];
    let currentIndex = -1;
    let animating = false;

    dom.viewWorkspace.addEventListener(
      'touchstart',
      (e) => {
        if (animating || e.touches.length !== 1) return;
        if (state.section !== 'laws' && state.section !== 'interps') return;
        if (getActiveModalOverlay() || !dom.searchDrawer.classList.contains('hidden')) return;
        if (e.target.closest('#chapter-rail, #workspace-tabs-bar, input, textarea, button, a')) return;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) return;

        const currentKind = state.section === 'interps' ? 'interps' : 'laws';
        const pinnedId = currentKind === 'interps' ? 'tab_interp_home' : 'tab_home';
        const pinnedTab = state.tabs.find((t) => t.id === pinnedId);
        const others = state.tabs.filter((t) => t.kind === currentKind && t.id !== pinnedId);
        swipeTabs = [...(pinnedTab ? [pinnedTab] : []), ...others];
        currentIndex = swipeTabs.findIndex((t) => t.id === state.activeTabId);
        if (swipeTabs.length <= 1 || currentIndex === -1) return;

        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        startTime = Date.now();
        lockedAxis = null;
      },
      { passive: true }
    );

    dom.viewWorkspace.addEventListener(
      'touchmove',
      (e) => {
        if (currentIndex === -1 || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;

        if (!lockedAxis) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
          const sel = window.getSelection();
          if ((sel && !sel.isCollapsed) || Math.abs(dy) >= Math.abs(dx) * 0.8) {
            lockedAxis = 'y';
            return;
          }
          if (Math.abs(dx) > Math.abs(dy) * 1.25) {
            lockedAxis = 'x';
            dom.viewWorkspace.style.transition = 'none';
            dom.viewWorkspace.style.willChange = 'transform, opacity';
          } else {
            lockedAxis = 'y';
            return;
          }
        }

        if (lockedAxis === 'x') {
          const canPrev = dx > 0 && currentIndex > 0;
          const canNext = dx < 0 && currentIndex < swipeTabs.length - 1;
          const offset = canPrev || canNext ? Math.max(-180, Math.min(180, dx * 0.62)) : Math.max(-28, Math.min(28, dx * 0.16));
          const fade = Math.max(0.55, 1 - Math.abs(offset) / 420);
          dom.viewWorkspace.style.transform = `translate3d(${offset}px, 0, 0)`;
          dom.viewWorkspace.style.opacity = String(fade);
        }
      },
      { passive: true }
    );

    const endSwipe = (e) => {
      if (currentIndex === -1) return;
      const wasHorizontal = lockedAxis === 'x';
      const touch = e.changedTouches && e.changedTouches[0];
      const dx = touch ? touch.clientX - startX : 0;
      const elapsed = Date.now() - startTime;
      const tabsSnapshot = swipeTabs;
      const idxSnapshot = currentIndex;

      lockedAxis = null;
      swipeTabs = [];
      currentIndex = -1;

      if (!wasHorizontal) {
        dom.viewWorkspace.style.transition = '';
        dom.viewWorkspace.style.transform = '';
        dom.viewWorkspace.style.opacity = '';
        dom.viewWorkspace.style.willChange = '';
        return;
      }

      const sel = window.getSelection();
      const canPrev = dx > 0 && idxSnapshot > 0;
      const canNext = dx < 0 && idxSnapshot < tabsSnapshot.length - 1;
      const triggered = (!sel || sel.isCollapsed) && (canPrev || canNext) && (Math.abs(dx) >= 54 || (Math.abs(dx) >= 32 && elapsed < 260));

      if (!triggered) {
        dom.viewWorkspace.style.transition = 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease';
        dom.viewWorkspace.style.transform = 'translate3d(0, 0, 0)';
        dom.viewWorkspace.style.opacity = '1';
        setTimeout(() => {
          dom.viewWorkspace.style.transition = '';
          dom.viewWorkspace.style.transform = '';
          dom.viewWorkspace.style.opacity = '';
          dom.viewWorkspace.style.willChange = '';
        }, 230);
        return;
      }

      animating = true;
      const targetTab = canPrev ? tabsSnapshot[idxSnapshot - 1] : tabsSnapshot[idxSnapshot + 1];
      const exitX = canPrev ? '38%' : '-38%';
      const enterX = canPrev ? '-28px' : '28px';

      dom.viewWorkspace.style.transition = 'transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease';
      dom.viewWorkspace.style.transform = `translate3d(${exitX}, 0, 0)`;
      dom.viewWorkspace.style.opacity = '0';

      setTimeout(() => {
        switchToTab(targetTab.id);
        dom.viewWorkspace.style.transition = 'none';
        dom.viewWorkspace.style.transform = `translate3d(${enterX}, 0, 0)`;
        dom.viewWorkspace.style.opacity = '0.35';
        void dom.viewWorkspace.offsetWidth;
        dom.viewWorkspace.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease';
        dom.viewWorkspace.style.transform = 'translate3d(0, 0, 0)';
        dom.viewWorkspace.style.opacity = '1';

        requestAnimationFrame(() => {
          const activeEl = dom.workspaceTabsScroll.querySelector(`[data-tab-id="${state.activeTabId}"]`);
          if (activeEl) activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        });

        setTimeout(() => {
          dom.viewWorkspace.style.transition = '';
          dom.viewWorkspace.style.transform = '';
          dom.viewWorkspace.style.opacity = '';
          dom.viewWorkspace.style.willChange = '';
          animating = false;
        }, 250);
      }, 135);
    };

    dom.viewWorkspace.addEventListener('touchend', endSwipe, { passive: true });
    dom.viewWorkspace.addEventListener('touchcancel', endSwipe, { passive: true });
  }

  function bindEvents() {
    // 輕觸頂端標題列滑動回到最上方
    if (dom.topHeader) {
      dom.topHeader.addEventListener('click', (e) => {
        if (e.target.closest('button, a')) return;
        setCompactChrome(false);
        setMainScrollTop(0, true);
      });
    }

    dom.tabItems.forEach((btn) => {
      btn.addEventListener('click', () => switchSection(btn.dataset.section));
    });

    dom.workspaceTabsPinned.addEventListener('click', (e) => {
      const tabEl = e.target.closest('[data-tab-id]');
      if (tabEl) {
        switchToTab(tabEl.dataset.tabId);
      }
    });

    dom.workspaceTabsScroll.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close-tab]');
      if (closeBtn) {
        e.stopPropagation();
        closeTab(closeBtn.dataset.closeTab);
        return;
      }
      const tabEl = e.target.closest('[data-tab-id]');
      if (tabEl) {
        switchToTab(tabEl.dataset.tabId);
      }
    });

    setupTabReordering();

    dom.viewWorkspace.addEventListener('click', async (e) => {
      // 點擊既有「劃重點」標記（若同時不是正在拖曳選取文字），跳出移除工具
      const userHl = e.target.closest('mark.user-hl');
      const sel = window.getSelection();
      if (userHl && (!sel || sel.isCollapsed)) {
        const refInside = e.target.closest('.law-ref-link');
        if (!refInside) {
          e.stopPropagation();
          state.pendingRemoveHlId = userHl.dataset.hlId;
          state.pendingSelection = null;
          dom.hlAddGroup.classList.add('hidden');
          dom.btnHlRemove.classList.remove('hidden');
          positionPopoverAtRect(userHl.getBoundingClientRect());
          return;
        }
      }

      const refLink = e.target.closest('.law-ref-link');
      if (refLink) {
        e.preventDefault();
        hideHighlightPopover();
        if (refLink.dataset.refType === 'interp') {
          openInterpRefInSheet(refLink.dataset.interpId);
        } else if (refLink.dataset.refType === 'law') {
          await openLawRefInSheet(refLink.dataset.pcode, refLink.dataset.lawName, refLink.dataset.articleNo);
        } else if (refLink.dataset.refType === 'law-multi') {
          await openLawMultiRefInSheet(refLink.dataset.pcode, refLink.dataset.lawName, refLink.dataset.articleNos, refLink.textContent);
        }
        return;
      }

      const reasonToggleBtn = e.target.closest('[data-toggle-reason]');
      if (reasonToggleBtn) {
        const key = reasonToggleBtn.dataset.toggleReason;
        if (state.expandedReasons.has(key)) {
          state.expandedReasons.delete(key);
        } else {
          state.expandedReasons.add(key);
        }
        const curTab = getActiveTab();
        if (curTab) curTab.scrollTop = getMainScrollTop();
        renderCurrentView();
        return;
      }

      const citeReasonBtn = e.target.closest('[data-cite-reason-pcode]');
      if (citeReasonBtn) {
        const pcode = citeReasonBtn.dataset.citeReasonPcode;
        const no = citeReasonBtn.dataset.citeReasonNo;
        const reasonsDoc = state.reasonsByPcode.get(pcode);
        const entry = reasonsDoc?.articles?.[no];
        if (entry && entry.reason) {
          const head = [entry.date, entry.action].filter(Boolean).join(' ');
          await appendSnippetToLawNote(pcode, no, `【立法理由${head ? ' ' + head : ''}】\n${entry.reason}`);
        }
        return;
      }

      const noteBtn = e.target.closest('[data-note-action]');
      if (noteBtn) {
        openNoteModalForTarget(noteBtn.dataset.noteAction, {
          pcode: noteBtn.dataset.pcode,
          articleNo: noteBtn.dataset.articleNo,
          interpId: noteBtn.dataset.interpId
        });
        return;
      }

      const copyBtn = e.target.closest('[data-copy-art]');
      if (copyBtn) {
        await copyLawArticleToClipboard(copyBtn.dataset.pcode, copyBtn.dataset.articleNo);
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

      const editNoteEl = e.target.closest('[data-edit-bm]');
      if (editNoteEl) {
        openNoteModal(editNoteEl.dataset.editBm);
        return;
      }

      const lawCard = e.target.closest('[data-open-pcode]');
      if (lawCard) {
        await openLawInTab(lawCard.dataset.openPcode, null, '', false);
        return;
      }

      if (e.target.closest('#btn-open-pin-modal')) {
        openPinModal();
        return;
      }

      const interpCard = e.target.closest('[data-open-interp]');
      if (interpCard) {
        openInterpInTab(interpCard.dataset.openInterp, '', false);
        return;
      }

      const typeChip = e.target.closest('[data-interp-type]');
      if (typeChip) {
        const tab = getActiveTab();
        if (tab && tab.kind === 'interps') {
          tab.interpTypeFilter = typeChip.dataset.interpType;
          tab.interpLimit = 40;
          tab.scrollTop = 0;
          persistTabs();
          renderInterpList(tab);
        }
      }
    });

    // 點擊其他空白處收起移除重點浮窗
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#highlight-popover') && !e.target.closest('mark.user-hl')) {
        if (state.pendingRemoveHlId) hideHighlightPopover();
      }
    });

    dom.viewBookmarks.addEventListener('click', async (e) => {
      if (e.target.closest('#btn-reminder-export')) {
        exportBookmarksAndHighlightsJson();
        return;
      }
      if (e.target.closest('#btn-reminder-snooze')) {
        localStorage.setItem(STORAGE_KEYS.BACKUP_DISMISS_UNTIL, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
        updateBookmarksListBody();
        showToast('已設為 7 天後再提醒備份');
        return;
      }
      if (e.target.closest('#btn-bm-edit-hl-colors')) {
        dom.btnDisplaySettings.click();
        return;
      }
      const hlFilterBtn = e.target.closest('[data-hl-filter]');
      if (hlFilterBtn) {
        state.bookmarkHlColor = hlFilterBtn.dataset.hlFilter || 'all';
        updateBookmarksListBody();
        return;
      }
      const filterBtn = e.target.closest('[data-bm-filter]');
      if (filterBtn) {
        state.bookmarkFilter = filterBtn.dataset.bmFilter;
        renderBookmarksView();
        return;
      }
      const delHlBtn = e.target.closest('[data-del-hl]');
      if (delHlBtn) {
        await TwLawDB.deleteHighlight(delHlBtn.dataset.delHl);
        state.highlightsById.delete(delHlBtn.dataset.delHl);
        rebuildHighlightsIndex([...state.highlightsById.values()]);
        renderBookmarksView();
        showToast('已移除重點標記');
        return;
      }
      const jumpHlEl = e.target.closest('[data-jump-hl]');
      if (jumpHlEl) {
        const key = jumpHlEl.dataset.jumpHl;
        state.pendingFlashHlId = jumpHlEl.dataset.jumpHlId || null;
        if (key.startsWith('law:')) {
          const [, pcode, ...artParts] = key.split(':');
          await openLawInTab(pcode, artParts.join(':'), '', true);
        } else if (key.startsWith('interp:')) {
          const [, interpId] = key.split(':');
          openInterpInTab(interpId, '', true);
        }
        return;
      }
      const editEl = e.target.closest('[data-edit-bm]');
      if (editEl) {
        openNoteModal(editEl.dataset.editBm);
        return;
      }
      const jumpEl = e.target.closest('[data-jump-bm]');
      if (jumpEl) {
        const bm = state.bookmarksMap.get(jumpEl.dataset.jumpBm);
        if (!bm) return;
        if (bm.kind === 'law') {
          await openLawInTab(bm.pcode, bm.articleNo, '', true);
        } else {
          openInterpInTab(bm.caseNo, '', true);
        }
      }
    });

    dom.viewExtra.addEventListener('click', async (e) => {
      const catBtn = e.target.closest('[data-extra-cat]');
      if (catBtn) {
        state.extraCategoryFilter = catBtn.dataset.extraCat || 'all';
        state.extraLimit = 60;
        renderExtraLawsView();
        return;
      }
      const filterBtn = e.target.closest('[data-extra-filter]');
      if (filterBtn) {
        state.extraFilter = filterBtn.dataset.extraFilter;
        state.extraLimit = 60;
        renderExtraLawsView();
        return;
      }
      if (e.target.closest('#btn-toggle-abandoned')) {
        state.extraHideAbandoned = !state.extraHideAbandoned;
        state.extraLimit = 60;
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
        } catch (err) {
          showToast('下載失敗，請確認網路連線');
          dlBtn.disabled = false;
          dlBtn.textContent = '下載離線';
        }
        return;
      }
      const openBtn = e.target.closest('[data-extra-open]');
      if (openBtn) {
        await openLawInTab(openBtn.dataset.extraOpen, null, '', true);
        return;
      }
      const rmBtn = e.target.closest('[data-extra-remove]');
      if (rmBtn) {
        const pcode = rmBtn.dataset.extraRemove;
        await TwLawDB.deleteExtraLaw(pcode);
        state.extraLawsMap.delete(pcode);
        state.lawsByPcode.delete(pcode);
        updateVersionUI();
        renderExtraLawsView();
        showToast('已從本機移除該擴充法規快取');
      }
    });

    let searchDebounce = null;
    dom.quickSearchInput.addEventListener('input', () => {
      const val = dom.quickSearchInput.value;
      dom.btnClearSearch.classList.toggle('hidden', !val);
      clearTimeout(searchDebounce);
      if (!val.trim()) {
        dom.searchDrawer.classList.add('hidden');
        state.searchHits = [];
        clearActiveSearchHighlight();
        return;
      }
      searchDebounce = setTimeout(() => runFullTextSearch(val), 180);
    });

    dom.btnMiniSearchFab.addEventListener('click', () => {
      setMiniSearchExpanded(true);
    });

    dom.btnSearchIconToggle?.addEventListener('click', () => {
      if (dom.thumbSearchDock.classList.contains('is-mini') && state.miniSearchExpanded) {
        dom.searchDrawer.classList.add('hidden');
        setMiniSearchExpanded(false);
      } else {
        dom.quickSearchInput.focus();
      }
    });

    dom.btnClearSearch.addEventListener('click', () => {
      dom.quickSearchInput.value = '';
      dom.btnClearSearch.classList.add('hidden');
      dom.searchDrawer.classList.add('hidden');
      state.searchHits = [];
      clearActiveSearchHighlight();
      dom.quickSearchInput.focus();
    });

    dom.btnCloseDrawer.addEventListener('click', () => {
      dom.searchDrawer.classList.add('hidden');
    });

    dom.quickSearchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await executeQuickSubmit(dom.quickSearchInput.value);
    });

    dom.searchList.addEventListener('click', async (e) => {
      const hit = e.target.closest('.search-hit-item');
      if (!hit) return;
      const q = dom.quickSearchInput.value.trim();
      const kind = hit.dataset.hitKind;
      dom.searchDrawer.classList.add('hidden');

      if (kind === 'interp-sec') {
        const targetSec = dom.viewWorkspace.querySelector(`.interp-block[data-interp-sec="${hit.dataset.interpSec}"]`);
        if (targetSec) {
          targetSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } else if (kind === 'jump-law-art' || kind === 'law-art') {
        await openLawInTab(hit.dataset.pcode, hit.dataset.articleNo, kind === 'law-art' ? q : '', false);
      } else if (kind === 'law-name') {
        await openLawInTab(hit.dataset.pcode, null, '', false);
      } else if (kind === 'jump-interp' || kind === 'interp') {
        openInterpInTab(hit.dataset.interpId, kind === 'interp' ? q : '', false);
      }
    });

    setupSheetSwipeDismiss();
    setupChapterRail();
    setupHighlighter();
    setupHorizontalTabSwipe();

    dom.viewWorkspace.addEventListener('copy', (e) => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      const raw = sel.toString();
      if (!raw) return;
      const cleaned = raw
        .replace(/\r\n/g, '\n')
        .replace(/\n{2,}/g, '\n')
        .replace(/^\s+|\s+$/g, '');
      if (e.clipboardData) {
        e.preventDefault();
        e.clipboardData.setData('text/plain', cleaned);
      }
    });

    dom.btnSheetClose.addEventListener('click', closeBottomSheet);
    dom.sheetOverlay.addEventListener('click', (e) => {
      if (e.target === dom.sheetOverlay) closeBottomSheet();
    });
    dom.btnSheetBack.addEventListener('click', () => {
      if (state.sheetStack.length > 1) {
        state.sheetStack.pop();
        renderSheetEntry(state.sheetStack[state.sheetStack.length - 1]);
      }
    });
    dom.sheetBody.addEventListener('click', async (e) => {
      const chapJump = e.target.closest('[data-jump-chap-id]');
      if (chapJump) {
        const el = document.getElementById(chapJump.dataset.jumpChapId);
        closeBottomSheet();
        if (el) {
          setMainScrollTop(Math.max(0, getMainElementOffsetTop(el) - 8), false);
          updateStickyHeaderAndRailOnScroll();
          saveActiveTabScroll();
        }
        return;
      }
      const refLink = e.target.closest('.law-ref-link');
      if (!refLink) return;
      e.preventDefault();
      if (refLink.dataset.refType === 'interp') {
        openInterpRefInSheet(refLink.dataset.interpId);
      } else if (refLink.dataset.refType === 'law') {
        await openLawRefInSheet(refLink.dataset.pcode, refLink.dataset.lawName, refLink.dataset.articleNo);
      } else if (refLink.dataset.refType === 'law-multi') {
        await openLawMultiRefInSheet(refLink.dataset.pcode, refLink.dataset.lawName, refLink.dataset.articleNos, refLink.textContent);
      }
    });
    dom.btnSheetBookmark.addEventListener('click', async () => {
      const entry = state.sheetStack[state.sheetStack.length - 1];
      if (!entry) return;
      if (entry.kind === 'law') {
        await toggleOrCreateBookmark('law', { pcode: entry.pcode, articleNo: entry.articleNo });
      } else {
        await toggleOrCreateBookmark('interp', { interpId: entry.item.id });
      }
    });
    dom.btnSheetOpenTab.addEventListener('click', async () => {
      const entry = state.sheetStack[state.sheetStack.length - 1];
      if (!entry) return;
      closeBottomSheet();
      if (entry.kind === 'law') {
        await openLawInTab(entry.pcode, entry.articleNo, '', true);
      } else {
        openInterpInTab(entry.item.id, '', true);
      }
    });

    // 顯示設定彈窗（含目前閱讀法條的色彩標籤選擇）
    const closeSettingsModal = () => {
      dom.settingsOverlay.classList.add('hidden');
      dom.settingsOverlay.setAttribute('aria-hidden', 'true');
      restoreModalReturnFocus();
    };

    dom.btnDisplaySettings.addEventListener('click', () => {
      updateVersionUI();
      renderHighlightColorEditor();
      const tab = getActiveTab();
      if ((state.section === 'laws' || state.section === 'interps') && tab && tab.kind === 'laws' && tab.mode === 'law' && tab.pcode) {
        const law = state.lawsByPcode.get(tab.pcode);
        dom.settingsLawColorLabel.textContent = `「${law ? law.name : '本法'}」色彩標籤`;
        dom.settingsLawColorSwatches.innerHTML = renderColorSwatchesHtml(tab.pcode);
        dom.settingsLawColorGroup.classList.remove('hidden');
      } else {
        dom.settingsLawColorGroup.classList.add('hidden');
      }
      openModalAccessibility(dom.settingsOverlay, dom.btnCloseSettings);
    });
    dom.btnHlConfig?.addEventListener('click', (e) => {
      e.stopPropagation();
      hideHighlightPopover();
      dom.btnDisplaySettings.click();
    });
    dom.settingsHlEditor?.addEventListener('input', (e) => {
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
    dom.btnResetHlColors?.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEYS.HL_PALETTE);
      loadHighlightPalette();
      renderHighlightColorEditor();
      if (state.section === 'bookmarks') updateBookmarksListBody();
      showToast('已重設為預設劃重點顏色');
    });
    dom.settingsLawColorSwatches.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-set-color]');
      if (!dot) return;
      setLawColor(dot.dataset.colorPcode, dot.dataset.setColor);
      dom.settingsLawColorSwatches.innerHTML = renderColorSwatchesHtml(dot.dataset.colorPcode);
    });

    // 自訂置頂與顏色彈窗事件
    dom.btnClosePin.addEventListener('click', closePinModal);
    dom.pinOverlay.addEventListener('click', (e) => {
      if (e.target === dom.pinOverlay) closePinModal();
    });
    dom.pinSearchInput.addEventListener('input', (e) => {
      state.pinSearch = e.target.value;
      renderPinModal();
    });
    dom.btnResetPins.addEventListener('click', () => {
      savePinnedPcodes([]);
      renderPinModal();
      renderCurrentView();
      showToast('已重設為預設 15 部核心法典');
    });
    dom.pinModalList.addEventListener('click', async (e) => {
      const colorDot = e.target.closest('[data-set-color]');
      if (colorDot) {
        setLawColor(colorDot.dataset.colorPcode, colorDot.dataset.setColor);
        renderPinModal();
        return;
      }
      const upBtn = e.target.closest('[data-pin-up]');
      if (upBtn) {
        const list = [...getPinnedPcodes()];
        const idx = list.indexOf(upBtn.dataset.pinUp);
        if (idx > 0) {
          [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
          savePinnedPcodes(list);
          renderPinModal();
          renderCurrentView();
        }
        return;
      }
      const downBtn = e.target.closest('[data-pin-down]');
      if (downBtn) {
        const list = [...getPinnedPcodes()];
        const idx = list.indexOf(downBtn.dataset.pinDown);
        if (idx !== -1 && idx < list.length - 1) {
          [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]];
          savePinnedPcodes(list);
          renderPinModal();
          renderCurrentView();
        }
        return;
      }
      const rmBtn = e.target.closest('[data-pin-remove]');
      if (rmBtn) {
        const list = getPinnedPcodes().filter((p) => p !== rmBtn.dataset.pinRemove);
        savePinnedPcodes(list);
        renderPinModal();
        renderCurrentView();
        return;
      }
      const addBtn = e.target.closest('[data-pin-add]');
      if (addBtn) {
        const pcode = addBtn.dataset.pinAdd;
        try {
          await ensureLawLoaded(pcode);
          const list = getPinnedPcodes();
          if (!list.includes(pcode)) {
            list.push(pcode);
            savePinnedPcodes(list);
          }
          renderPinModal();
          renderCurrentView();
        } catch (_) {
          showToast('下載法規失敗，無法置頂');
        }
      }
    });
    dom.btnCloseSettings.addEventListener('click', closeSettingsModal);
    dom.settingsOverlay.addEventListener('click', (e) => {
      if (e.target === dom.settingsOverlay) closeSettingsModal();
    });
    document.addEventListener('keydown', (e) => {
      const modal = getActiveModalOverlay();
      if (!modal) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (modal === dom.settingsOverlay) closeSettingsModal();
        else if (modal === dom.noteOverlay) closeNoteModal();
        else if (modal === dom.pinOverlay) closePinModal();
        else if (modal === dom.sheetOverlay) closeBottomSheet();
        return;
      }
      if (e.key === 'Tab') {
        const focusables = getFocusableInModal(modal);
        if (!focusables.length) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (!modal.contains(document.activeElement) || document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (!modal.contains(document.activeElement) || document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
    dom.themeButtons.forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeVal));
    });
    dom.fontSizeRange.addEventListener('input', (e) => applyFontSize(e.target.value));
    dom.btnFontDec.addEventListener('click', () => applyFontSize(Number(dom.fontSizeRange.value) - 1));
    dom.btnFontInc.addEventListener('click', () => applyFontSize(Number(dom.fontSizeRange.value) + 1));
    dom.btnForceUpdate.addEventListener('click', async () => {
      dom.btnCloseSettings.click();
      await checkCloudUpdates(true);
    });

    // 書籤筆記編輯彈窗
    dom.btnCloseNote.addEventListener('click', closeNoteModal);
    dom.noteOverlay.addEventListener('click', (e) => {
      if (e.target === dom.noteOverlay) closeNoteModal();
    });
    dom.btnSaveNote.addEventListener('click', async () => {
      const noteText = dom.noteTextarea.value.trim();
      if (state.editingBookmarkId) {
        const bm = state.bookmarksMap.get(state.editingBookmarkId);
        if (!bm) return;
        bm.note = noteText;
        await TwLawDB.putBookmark(bm);
        state.bookmarksMap.set(bm.id, bm);
        closeNoteModal();
        renderCurrentView();
        showToast('筆記已儲存');
      } else if (state.pendingNewNote) {
        const bm = { ...state.pendingNewNote, note: noteText };
        await TwLawDB.putBookmark(bm);
        state.bookmarksMap.set(bm.id, bm);
        closeNoteModal();
        renderCurrentView();
        showToast(noteText ? '已儲存筆記並加入書籤' : '已加入書籤');
      }
    });

    // 電腦寬螢幕切換橫幅（可關閉）
    if (dom.desktopBanner && localStorage.getItem(STORAGE_KEYS.DISMISS_DESKTOP_BANNER) !== '1') {
      dom.desktopBanner.classList.remove('hidden');
    }
    dom.btnDismissDesktopBanner?.addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEYS.DISMISS_DESKTOP_BANNER, '1');
      dom.desktopBanner?.classList.add('hidden');
    });
    dom.btnDeleteBookmark.addEventListener('click', async () => {
      if (!state.editingBookmarkId) return;
      await TwLawDB.deleteBookmark(state.editingBookmarkId);
      state.bookmarksMap.delete(state.editingBookmarkId);
      closeNoteModal();
      renderCurrentView();
      showToast('已移除書籤');
    });

    // 即時更新固定章節表頭、捲動方向收合頂底列、右側滑動進度軌道與記憶滾動位置
    let scrollSaveTimer = null;
    const handleWorkspaceScroll = () => {
      hideHighlightPopover();
      updateScrollDirectionChrome();
      updateStickyHeaderAndRailOnScroll();
      clearTimeout(scrollSaveTimer);
      scrollSaveTimer = setTimeout(saveActiveTabScroll, 120);
    };
    dom.viewWorkspace.addEventListener('scroll', handleWorkspaceScroll, { passive: true });
    dom.viewBookmarks.addEventListener('scroll', updateScrollDirectionChrome, { passive: true });
    dom.viewExtra.addEventListener('scroll', updateScrollDirectionChrome, { passive: true });
    window.addEventListener('scroll', handleWorkspaceScroll, { passive: true });
    window.addEventListener('resize', () => {
      syncRailTopVar();
      layoutChapterRailMilestones();
    });

    // 適配 iOS 主畫面獨立 App 高度（消除底部空白）與虛擬鍵盤開關時的可視高度
    if (dom.appShell) {
      const syncAppShellHeight = () => {
        const vv = window.visualViewport;
        if (vv && vv.height < window.innerHeight - 80) {
          dom.appShell.style.height = `${vv.height}px`;
          dom.appShell.style.bottom = 'auto';
          return;
        }
        dom.appShell.style.height = '';
        dom.appShell.style.bottom = '';

        const isStandalone = document.documentElement.classList.contains('is-standalone');
        if (isStandalone && window.screen && window.screen.height > window.screen.width) {
          const headerPadTop = dom.topHeader ? parseFloat(getComputedStyle(dom.topHeader).paddingTop) || 0 : 0;
          const rectHeight = dom.appShell.getBoundingClientRect().height;
          if (headerPadTop > 16 && rectHeight < window.screen.height - 2) {
            dom.appShell.style.height = `${window.screen.height}px`;
            dom.appShell.style.bottom = 'auto';
          }
        }
      };
      syncAppShellHeight();
      requestAnimationFrame(syncAppShellHeight);
      window.addEventListener('resize', syncAppShellHeight);
      window.addEventListener('orientationchange', () => setTimeout(syncAppShellHeight, 80));
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncAppShellHeight);
      }
    }
  }

  async function bootstrap() {
    if (window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches) {
      document.documentElement.classList.add('is-standalone');
    }
    initPreferences();
    loadTabsFromStorage();
    bindEvents();
    renderAll();
    await initData();

    if ('serviceWorker' in navigator) {
      try {
        await navigator.serviceWorker.register('./sw.js');
      } catch (err) {
        console.warn('Service Worker 註冊失敗:', err);
      }
    }
  }

  bootstrap();
})();
