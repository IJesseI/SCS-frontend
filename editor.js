const API_URL = (window.SCS_CONFIG && window.SCS_CONFIG.API_URL) || "/api";
const STORAGE_DOC_KEY = "scs-editor-doc-v2";
const STORAGE_PRESETS_KEY = "scs-editor-presets-v1";
const STORAGE_PRESET_FOLDERS_KEY = "scs-preset-folders-v1";
const STORAGE_TAB_FOLDERS_KEY = "scs-tab-folders-v1";
const STORAGE_PROFILE_WORK_KEY = "scs-profile-saved-work-v1";
const STORAGE_PROFILE_WORKS_KEY = "scs-profile-works-v1";
const STORAGE_USER_PROFILE_KEY = "scs-user-profile-v1";
const STORAGE_FONT_KEY = "scs-editor-font-v1";
const STORAGE_LAYOUT_KEY = "scs-editor-layout-v3";

const DEFAULT_LAYOUT = {
  pdfWidth: 280,
  aiWidth: 380,
  presetsWidth: 360
};

const RIBBON_ORDER = ["text", "styles", "tables", "insert", "calc", "dev"];

const GREEK_VARS = new Set([
  "\\alpha", "\\beta", "\\gamma", "\\delta", "\\epsilon", "\\varepsilon",
  "\\zeta", "\\eta", "\\theta", "\\vartheta", "\\iota", "\\kappa",
  "\\lambda", "\\mu", "\\nu", "\\xi", "\\pi", "\\varpi", "\\rho",
  "\\varrho", "\\sigma", "\\varsigma", "\\tau", "\\upsilon", "\\phi",
  "\\varphi", "\\chi", "\\psi", "\\omega",
  "\\Gamma", "\\Delta", "\\Theta", "\\Lambda", "\\Xi", "\\Pi",
  "\\Sigma", "\\Upsilon", "\\Phi", "\\Psi", "\\Omega"
]);

const SYMBOL_CATEGORIES = (window.SCSSymbols && window.SCSSymbols.categories) || [];

let presets = [];
let presetFolders = [];
let tabFolders = [];
let openTabIds = [];
let activeTabId = "document";
let activeRibbonId = "text";
let activeFormulaId = null;
let activeSymbolCat = 0;
let activeModalSymbolCat = 0;
let scriptMode = null;

let savedRange = null;
let selectedFormulaForModal = null;
let currentVarSubstitutions = {};
let activeInlineBlock = null;
let activeCaseRow = null;
let presetActiveCaseRow = null;
let aiHistory = [];
let formulaModeActive = false;
let layoutEditMode = false;
let currentLayout = { ...DEFAULT_LAYOUT };
let currentDocFont = 'system-ui, -apple-system, "Segoe UI", sans-serif';
window.currentDocFontSize = Number(localStorage.getItem("scs-editor-font-size-v1")) || 16;
window.currentLineHeight = localStorage.getItem("scs-editor-line-height-v1") || "1.7";
window.currentFirstLineIndent = false;
let activePageEl = null;
let autoPageTimer = null;

window.activeTableWrap = null;
let tableResizeState = null;

const docTitleEl = document.getElementById("doc-title");
const docTagEl = document.getElementById("doc-tag");
const pagesViewportEl = document.getElementById("pages-viewport");
const pagesStackEl = document.getElementById("pages-stack");
const tabsBarEl = document.getElementById("tabs-bar");
const documentViewEl = document.getElementById("document-view");
const presetViewEl = document.getElementById("preset-view");
const presetNameInputEl = document.getElementById("preset-name-input");
const presetFolderSelectEl = document.getElementById("preset-folder-select");
const formulaLatexInputEl = document.getElementById("formula-latex-input");
const formulaLivePreviewEl = document.getElementById("formula-live-preview");
const activeFormulaLabelEl = document.getElementById("active-formula-label");
const presetFormulasListEl = document.getElementById("preset-formulas-list");
const presetsFeedEl = document.getElementById("presets-feed");
const presetsChipsEl = document.getElementById("presets-chips");
const presetsFoldersEl = document.getElementById("presets-folders");

function applyTheme() {
  document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light");
}

/* === Выпадающее меню кнопки «Сохранить» === */
function toggleSaveMenu(e) {
  e.stopPropagation();
  document.getElementById("save-dropdown")?.classList.toggle("hidden");
}

function closeSaveMenu() {
  document.getElementById("save-dropdown")?.classList.add("hidden");
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".save-split-wrap")) closeSaveMenu();
});

/* === Глазик: скрытие/показ панели AI и панели пресетов === */
let hiddenPanels = { ai: false, presets: false };

function togglePanelVisibility(panel) {
  hiddenPanels[panel] = !hiddenPanels[panel];
  const layout = document.getElementById("editor-layout");
  const aiEl = document.getElementById("ai-sidebar");
  const prEl = document.getElementById("presets-sidebar");
  const aiBtn = document.getElementById("toggle-ai-eye-btn");
  const prBtn = document.getElementById("toggle-presets-eye-btn");

  if (aiEl) aiEl.classList.toggle("hidden", hiddenPanels.ai);
  if (prEl) prEl.classList.toggle("hidden", hiddenPanels.presets);
  if (layout) {
    layout.classList.toggle("hide-ai", hiddenPanels.ai);
    layout.classList.toggle("hide-presets", hiddenPanels.presets);
  }
  if (aiBtn) aiBtn.classList.toggle("is-active", !hiddenPanels.ai);
  if (prBtn) prBtn.classList.toggle("is-active", !hiddenPanels.presets);
}

let activeWorkId = null;
let activeWorkPrivate = false;
let activeWorkAccessRole = "owner"; // "owner" | "editor"

/* === Совместная работа в реальном времени === */
function buildEditorCollabSnapshot() {
  const pagesEls = getPages();
  const { headersFooters, bibliography, bibStyle, comments } = collectPerDocMeta();
  return {
    title: (docTitleEl.value || "").trim() || "Без названия",
    tag: (docTagEl.value || "").trim(),
    payload: {
      pages: pagesEls.map(p => p.innerHTML),
      landscapeFlags: pagesEls.map(p => Boolean(p.closest(".page-frame")?.classList.contains("page-landscape"))),
      footnotes: pagesEls.map(p => p.closest(".page-paper")?.querySelector(".page-footnotes")?.innerHTML || ""),
      headersFooters,
      bibliography,
      bibStyle,
      comments
    }
  };
}

function applyEditorCollabSnapshot(snap) {
  if (!snap || typeof snap !== "object") return;
  const payload = snap.payload && typeof snap.payload === "object" ? snap.payload : {};
  docTitleEl.value = typeof snap.title === "string" ? snap.title : (docTitleEl.value || "");
  docTagEl.value = typeof snap.tag === "string" ? snap.tag : (docTagEl.value || "");

  pagesStackEl.innerHTML = "";
  const pages = Array.isArray(payload.pages) && payload.pages.length ? payload.pages : [""];
  const flags = Array.isArray(payload.landscapeFlags) ? payload.landscapeFlags : [];
  const notes = Array.isArray(payload.footnotes) ? payload.footnotes : [];
  pages.forEach((html, i) => {
    activePageEl = createPageElement(html);
    if (flags[i]) activePageEl.closest(".page-frame")?.classList.add("page-landscape");
    if (notes[i]) restorePageFootnotes(activePageEl, notes[i]);
  });
  activePageEl = getPages()[0] || null;
  applyPerDocMeta(payload, true);
  if (typeof window.syncHeadersFooters === "function") window.syncHeadersFooters();
  updateStats();
  updateWorkPrivacyButton();
  saveDocumentDraft(true);
  const saveStateEl = document.getElementById("save-state");
  if (saveStateEl) saveStateEl.textContent = "Синхронизировано с соавторами";
}

function bindEditorShareButton() {
  const btn = document.getElementById("collab-share-btn");
  if (btn) btn.onclick = openEditorShareFlow;
}

async function openEditorShareFlow() {
  if (activeWorkId && window.SCSCollab && window.SCSCollab.isConnected() && window.SCSCollab.getWorkId() === activeWorkId) {
    window.SCSCollab.openShareModal(activeWorkId);
    return;
  }
  const wasUnsaved = !activeWorkId;
  const res = await saveToLocalProfile(wasUnsaved ? true : null, false, true, true);
  const record = res && res.record;
  if (!record || !window.SCSCollab) return;
  if (res.cloudOk === false) {
    showToast("Не удалось сохранить черновик в облаке — проверьте соединение и попробуйте ещё раз");
    return;
  }
  if (wasUnsaved) {
    showToast("Работа сохранена как черновик в облаке — теперь пригласите соавтора по email");
  } else if (window.SCSCollab.isConnected() && window.SCSCollab.getWorkId() === record.id) {
    window.SCSCollab.notifyLocalChange(true);
  }
  window.SCSCollab.openShareModal(record.id);
}

function startEditorCollab(workId) {
  if (!workId || !window.SCSCollab || !window.SCSApi || !window.SCSApi.isLoggedIn()) return;
  if (window.SCSCollab.isActive() && window.SCSCollab.getWorkId() === workId) return;
  window.SCSCollab.setupShareButton(workId, "collab-share-btn", "collab-online");
  window.SCSCollab.connect({
    workId,
    getSnapshot: buildEditorCollabSnapshot,
    applySnapshot: applyEditorCollabSnapshot,
    onForbidden: () => {
      activeWorkAccessRole = "editor";
      updateWorkPrivacyButton();
    },
    onDeleted: () => {
      activeWorkId = null;
      bindEditorShareButton();
    },
    onRevoked: () => {
      activeWorkId = null;
      bindEditorShareButton();
    },
    onError: (msg) => {
      if (msg && msg.message) showToast(msg.message);
    }
  });
}

function stopEditorCollab() {
  if (window.SCSCollab) {
    window.SCSCollab.disconnect();
    bindEditorShareButton();
  }
}

/* === Авторизация === */
function ensureAuthenticated() {
  if (window.SCSApi && window.SCSApi.isLoggedIn()) return true;
  const next = encodeURIComponent("editor.html" + (window.location.search || ""));
  window.location.replace("index.html?next=" + next);
  return false;
}

function handleEditorAuthError(err, fallback) {
  if (err && err.status === 401) {
    try { window.SCSApi && window.SCSApi.logout(); } catch {}
    showToast("Сессия истекла — войдите снова");
    setTimeout(() => {
      const next = encodeURIComponent("editor.html" + (window.location.search || ""));
      window.location.href = "index.html?next=" + next;
    }, 900);
    return true;
  }
  showToast((err && err.message) || fallback || "Ошибка запроса к серверу");
  return false;
}

function cacheWorkInLocalList(record) {
  if (!record || !record.id) return;
  try {
    const works = loadProfileWorksList();
    const idx = works.findIndex(w => w.id === record.id);
    if (idx >= 0) works[idx] = record;
    else works.unshift(record);
    saveProfileWorksList(works);
  } catch {}
}

/* === Работа с профилем и списком работ (общая база с index.html) === */
function loadUserProfileName() {
  try {
    const apiUser = window.SCSApi && window.SCSApi.getCachedUser && window.SCSApi.getCachedUser();
    if (apiUser && apiUser.name) return String(apiUser.name).trim();
  } catch {}
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_USER_PROFILE_KEY) || "null");
    if (p && p.name) return String(p.name).trim();
  } catch {}
  return "Исследователь";
}

function loadProfileWorksList() {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILE_WORKS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
    const legacyRaw = localStorage.getItem(STORAGE_PROFILE_WORK_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy && typeof legacy === "object") {
        const now = Date.now();
        const pages = Array.isArray(legacy.pages) && legacy.pages.length ? legacy.pages : [""];
        const tmp = document.createElement("div");
        tmp.innerHTML = pages[0] || "";
        const migrated = [{
          id: "work_" + now.toString(36),
          title: (legacy.title || "").trim() || "Без названия",
          tag: (legacy.tag || "").trim(),
          author: loadUserProfileName(),
          excerpt: (tmp.textContent || "").replace(/\s+/g, " ").trim().slice(0, 220),
          pages,
          isPrivate: false,
          createdAt: now,
          updatedAt: now
        }];
        localStorage.setItem(STORAGE_PROFILE_WORKS_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {}
  return [];
}

function saveProfileWorksList(list) {
  localStorage.setItem(STORAGE_PROFILE_WORKS_KEY, JSON.stringify(list));
}

function updateWorkPrivacyButton() {
  const btn = document.getElementById("doc-privacy-btn");
  if (!btn) return;
  if (activeWorkAccessRole !== "owner") {
    btn.textContent = "Общая";
    btn.classList.remove("is-active");
    btn.title = "Вы соавтор этой работы: менять приватность и удалять её может только владелец";
    return;
  }
  btn.textContent = activeWorkPrivate ? "Приватная" : "Публичная";
  btn.classList.toggle("is-active", activeWorkPrivate);
  btn.title = activeWorkPrivate
    ? "Приватная работа (видна только в профиле) — нажмите, чтобы сделать публичной"
    : "Публичная работа (видна в недавних и в архиве) — нажмите, чтобы сделать приватной";
}

async function toggleCurrentWorkPrivacy() {
  if (activeWorkAccessRole !== "owner") {
    showToast("Менять приватность работы может только её владелец");
    return;
  }
  const nextPrivate = !activeWorkPrivate;
  if (activeWorkId && window.SCSApi && window.SCSApi.isLoggedIn()) {
    try {
      await window.SCSApi.setWorkPrivacy(activeWorkId, nextPrivate);
    } catch (err) {
      handleEditorAuthError(err, "Не удалось изменить видимость работы");
      return;
    }
  }
  activeWorkPrivate = nextPrivate;
  updateWorkPrivacyButton();
  if (activeWorkId) {
    await saveToLocalProfile(activeWorkPrivate, false, true);
    showToast(
      activeWorkPrivate
        ? "Работа сделана приватной (скрыта из недавних и архива)"
        : "Работа сделана публичной (отображается в недавних и архиве)"
    );
  } else {
    saveDocumentDraft(true);
    showToast(
      activeWorkPrivate
        ? "Режим сохранения: приватная (нажмите «Сохранить в профиль»)"
        : "Режим сохранения: публичная (будет видна в недавних и архиве)"
    );
  }
}

function collectPerDocMeta() {
  let headersFooters = null;
  let bibliography = [];
  let bibStyle = "gost";
  let comments = [];
  try { headersFooters = JSON.parse(localStorage.getItem("scs-headers-footers-v1") || "null"); } catch {}
  try { bibliography = JSON.parse(localStorage.getItem("scs-bibliography-v1") || "[]") || []; } catch {}
  try { bibStyle = localStorage.getItem("scs-bib-style-v1") || "gost"; } catch {}
  try { comments = JSON.parse(localStorage.getItem("scs-comments-v1") || "[]") || []; } catch {}
  return { headersFooters, bibliography, bibStyle, comments };
}

function applyPerDocMeta(meta, resetMissing = false) {
  const m = meta && typeof meta === "object" ? meta : {};
  try {
    if (m.headersFooters && typeof m.headersFooters === "object") {
      localStorage.setItem("scs-headers-footers-v1", JSON.stringify(m.headersFooters));
    } else if (resetMissing) {
      localStorage.removeItem("scs-headers-footers-v1");
    }
  } catch {}
  try {
    if (Array.isArray(m.bibliography)) {
      localStorage.setItem("scs-bibliography-v1", JSON.stringify(m.bibliography));
    } else if (resetMissing) {
      localStorage.setItem("scs-bibliography-v1", "[]");
    }
  } catch {}
  try {
    if (typeof m.bibStyle === "string" && m.bibStyle) {
      localStorage.setItem("scs-bib-style-v1", m.bibStyle);
    } else if (resetMissing) {
      localStorage.setItem("scs-bib-style-v1", "gost");
    }
  } catch {}
  try {
    if (Array.isArray(m.comments)) {
      localStorage.setItem("scs-comments-v1", JSON.stringify(m.comments));
    } else if (resetMissing) {
      localStorage.setItem("scs-comments-v1", "[]");
    }
  } catch {}
}

function buildCurrentWorkRecord(existingWork = null, forcePrivate = null) {
  const pagesEls = getPages();
  const pagesHtml = pagesEls.map(p => p.innerHTML);
  const landscapeFlags = pagesEls.map(p => Boolean(p.closest(".page-frame")?.classList.contains("page-landscape")));
  const footnotes = pagesEls.map(p => p.closest(".page-paper")?.querySelector(".page-footnotes")?.innerHTML || "");
  const { headersFooters, bibliography, bibStyle, comments } = collectPerDocMeta();

  const plainText = getAllPagesText().replace(/\s+/g, " ").trim();
  const excerpt = plainText.slice(0, 220);
  const now = Date.now();
  const isPrivate = typeof forcePrivate === "boolean"
    ? forcePrivate
    : (existingWork ? Boolean(existingWork.isPrivate) : Boolean(activeWorkPrivate));

  return {
    id: existingWork ? existingWork.id : ("work_" + now.toString(36) + Math.random().toString(36).slice(2, 5)),
    title: (docTitleEl.value || "").trim() || "Без названия",
    tag: (docTagEl.value || "").trim(),
    author: loadUserProfileName(),
    excerpt,
    pages: pagesHtml,
    landscapeFlags,
    footnotes,
    headersFooters,
    bibliography,
    bibStyle,
    comments,
    isPrivate,
    createdAt: existingWork ? (existingWork.createdAt || now) : now,
    updatedAt: now
  };
}

async function saveToLocalProfile(forcePrivate = null, createNew = false, silent = false, awaitCloud = false) {
  if (activeInlineBlock && !silent) closeInlineEditor(activeInlineBlock);
  let record = null;
  let cloudOk = true;
  try {
    const works = loadProfileWorksList();
    let idx = !createNew && activeWorkId ? works.findIndex(w => w.id === activeWorkId) : -1;
    const existing = idx >= 0
      ? works[idx]
      : (!createNew && activeWorkId ? { id: activeWorkId, isPrivate: activeWorkPrivate } : null);
    const nextPrivate = typeof forcePrivate === "boolean" ? forcePrivate : activeWorkPrivate;
    record = buildCurrentWorkRecord(existing, nextPrivate);

    if (idx >= 0) works[idx] = record;
    else works.unshift(record);

    saveProfileWorksList(works);
    activeWorkId = record.id;
    activeWorkPrivate = Boolean(record.isPrivate);
    updateWorkPrivacyButton();
    saveDocumentDraft(true);

    if (!silent) {
      showToast(
        record.isPrivate
          ? `Сохранено в профиль как приватная работа («${record.title}»)`
          : `Опубликовано в профиле, недавних и архиве («${record.title}»)`
      );
    }
  } catch (err) {
    const isQuota = err && (err.name === "QuotaExceededError" || err.code === 22 || err.code === 1014);
    showToast(isQuota ? "Память localStorage переполнена — удалите старые работы или скачайте бэкап .json" : "Не удалось сохранить работу в профиль");
    return awaitCloud ? { record: null, cloudOk: false } : null;
  }

  if (record && window.SCSApi && window.SCSApi.isLoggedIn()) {
    const collabLive = window.SCSCollab && window.SCSCollab.isConnected() && window.SCSCollab.getWorkId() === record.id;
    if (collabLive) {
      window.SCSCollab.notifyLocalChange(true);
    } else {
      try {
        await window.SCSApi.saveWork(window.SCSApi.toApiWork(record));
        if (activeWorkId === record.id) startEditorCollab(record.id);
      } catch (err) {
        cloudOk = false;
        if (err && err.status === 401) {
          handleEditorAuthError(err);
        } else if (!silent) {
          showToast("Не удалось сохранить работу в облако: " + ((err && err.message) || "ошибка сети") + ". Работа сохранена локально.");
        }
      }
    }
  }
  if (awaitCloud) return { record, cloudOk };
  return record;
}

/* === Управление модульной лентой подблоков (Ribbon) === */
function renderRibbonTabs() {
  const tabsEl = document.getElementById("ribbon-tabs");
  if (!tabsEl || !window.SCSModules) return;
  tabsEl.innerHTML = RIBBON_ORDER
    .filter(id => window.SCSModules[id])
    .map(id => {
      const mod = window.SCSModules[id];
      const activeClass = id === activeRibbonId ? "active" : "";
      return `<button type="button" class="ribbon-tab ${activeClass}" onclick="switchRibbonTab('${id}')">${mod.title}</button>`;
    })
    .join("");
}

function switchRibbonTab(id) {
  if (!window.SCSModules || !window.SCSModules[id]) return;
  activeRibbonId = id;
  renderRibbonTabs();
  const contentEl = document.getElementById("ribbon-content");
  if (!contentEl) return;
  const mod = window.SCSModules[id];
  contentEl.innerHTML = mod.render();
  if (typeof mod.onMount === "function") mod.onMount();
}

/* === Инженерный калькулятор === */
function toggleCalc(force) {
  const win = document.getElementById("calc-window");
  if (!win) return showToast("Не удалось открыть калькулятор");
  const nextHidden = typeof force === "boolean" ? !force : !win.classList.contains("hidden");
  win.classList.toggle("hidden", nextHidden);
  if (!nextHidden) document.getElementById("calc-input")?.focus();
}

function normalizeCalcPowersForLatex(expr) {
  let s = String(expr || "");
  s = s.replace(/\^\s*\(\s*\)/g, "");
  s = s.replace(/\^\s*\(([^()]+)\)/g, "^{$1}");
  return s;
}

function normalizeCalcPowersForEval(expr) {
  let s = String(expr || "");
  s = s.replace(/\^\s*\(\s*\)/g, "");
  s = s.replace(/\^\s*\(([^()]+)\)/g, "**($1)");
  s = s.replace(/\^/g, "**");
  return s;
}

function exprToLatexPreview(expr) {
  let s = normalizeCalcPowersForLatex(expr);
  return s
    .replace(/\bpi\b/gi, "\\pi ")
    .replace(/\bsqrt\s*\(([^()]*)\)/gi, "\\sqrt{$1}")
    .replace(/\bcbrt\s*\(([^()]*)\)/gi, "\\sqrt[3]{$1}")
    .replace(/\babs\s*\(([^()]*)\)/gi, "\\left|$1\\right|")
    .replace(/\b(sin|cos|tan|asin|acos|atan|ln|log10|exp)\s*\(/gi, "\\$1(")
    .replace(/\*/g, "\\cdot ");
}

function updateCalcPreview() {
  const inp = document.getElementById("calc-input");
  const prev = document.getElementById("calc-preview");
  if (!inp || !prev) return;
  const val = inp.value.trim();
  if (!val) {
    prev.textContent = "0";
    return;
  }
  prev.innerHTML = renderLatexToHtml(exprToLatexPreview(val), false);
}

function calcAppend(val) {
  const inp = document.getElementById("calc-input");
  if (!inp) return;
  const start = inp.selectionStart ?? inp.value.length;
  const end = inp.selectionEnd ?? inp.value.length;
  inp.setRangeText(val, start, end, "end");
  updateCalcPreview();
  inp.focus();
}

function calcClear() {
  const inp = document.getElementById("calc-input");
  if (inp) {
    inp.value = "";
    updateCalcPreview();
    inp.focus();
  }
}

document.addEventListener("input", (e) => {
  if (e.target && e.target.id === "calc-input") updateCalcPreview();
});

let calcLastAns = 0;

function calcBackspace() {
  const inp = document.getElementById("calc-input");
  if (!inp) return;
  const start = inp.selectionStart ?? inp.value.length;
  const end = inp.selectionEnd ?? inp.value.length;
  if (start !== end) inp.setRangeText("", start, end, "end");
  else if (start > 0) inp.setRangeText("", start - 1, start, "end");
  updateCalcPreview();
  inp.focus();
}

function calcFactorial(n) {
  const k = Math.floor(Number(n));
  if (!Number.isFinite(k) || k < 0 || k > 170) return NaN;
  let res = 1;
  for (let i = 2; i <= k; i++) res *= i;
  return res;
}

function calcEval() {
  const inp = document.getElementById("calc-input");
  if (!inp) return;
  try {
    const expr = normalizeCalcPowersForEval(inp.value);
    const res = window.safeEvalMath(expr, { ans: calcLastAns });
    if (!Number.isFinite(res)) throw new Error("Некорректный результат");
    calcLastAns = res;
    inp.value = String(res);
    updateCalcPreview();
  } catch {
    showToast("Ошибка в выражении калькулятора");
  }
}

let calcDragState = null;

document.addEventListener("pointerdown", (e) => {
  const handle = e.target.closest("#calc-drag-handle");
  if (!handle || e.target.closest("button")) return;
  const win = document.getElementById("calc-window");
  if (!win) return;
  const rect = win.getBoundingClientRect();
  calcDragState = { win, offsetX: e.clientX - rect.left, offsetY: e.clientY - rect.top };
  win.style.bottom = "auto";
  win.style.right = "auto";
  win.style.left = `${rect.left}px`;
  win.style.top = `${rect.top}px`;
  e.preventDefault();
});

document.addEventListener("pointermove", (e) => {
  if (!calcDragState) return;
  const { win, offsetX, offsetY } = calcDragState;
  const x = Math.max(0, Math.min(window.innerWidth - win.offsetWidth, e.clientX - offsetX));
  const y = Math.max(0, Math.min(window.innerHeight - win.offsetHeight, e.clientY - offsetY));
  win.style.left = `${x}px`;
  win.style.top = `${y}px`;
});

document.addEventListener("pointerup", () => { calcDragState = null; });

function getCalcSelection() {
  const inp = document.getElementById("calc-input");
  if (!inp) return "";
  const start = inp.selectionStart;
  const end = inp.selectionEnd;
  return (start !== end ? inp.value.slice(start, end) : inp.value).trim();
}

function calcInsertToDoc() {
  const expr = getCalcSelection();
  if (!expr) return showToast("Введите или выделите выражение в калькуляторе");
  insertMathIntoDocument(expr);
  showToast("Выражение из калькулятора вставлено на лист");
}

function calcAddToPreset() {
  const expr = getCalcSelection();
  if (!expr) return showToast("Введите или выделите выражение в калькуляторе");
  addFormulaToPreset(expr);
}

/* === Страницы === */
function getPages() { return Array.from(pagesStackEl.querySelectorAll(".word-sheet")); }
function getActivePage() {
  if (activePageEl && pagesStackEl.contains(activePageEl)) return activePageEl;
  return getPages()[0] || createPageElement("");
}
function getAllPagesText() { return getPages().map(p => p.innerText || "").join("\n\n"); }

let isPaginatingSheet = false;

function isKeepWithNextNode(node) {
  if (!node || node.nodeType !== 1) return false;
  if (/^H[1-6]$/.test(node.tagName)) return true;
  if (node.hasAttribute && node.hasAttribute("data-toc-level")) return true;
  if (node.classList && node.classList.contains("doc-table-title")) return true;
  if (node.tagName === "P" || node.tagName === "DIV") {
    const txt = (node.textContent || "").trim();
    if (txt.length > 0 && txt.length <= 180 && /^Таблица\s+\d+/i.test(txt)) return true;
  }
  return false;
}

function countVisualLines(el) {
  if (!el || el.nodeType !== 1) return 0;
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = Array.from(range.getClientRects()).filter(r => r.width > 0.5 && r.height > 0.5);
    if (rects.length) {
      const tops = [];
      rects.forEach(r => {
        if (!tops.some(t => Math.abs(t - r.top) < 3)) tops.push(r.top);
      });
      if (tops.length) return tops.length;
    }
  } catch {}
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.4) || 22;
  return Math.max(1, Math.round(el.getBoundingClientRect().height / lh));
}

function getTablePartsForSplit(wrap) {
  const table = wrap?.querySelector?.("table.doc-table");
  if (!table) return null;
  const tbody = table.tBodies[0] || table;
  let headerRows = [];
  let dataRows = [];
  if (table.tHead && table.tHead.rows.length) {
    headerRows = Array.from(table.tHead.rows);
    dataRows = Array.from(tbody.rows);
  } else {
    const all = Array.from(tbody.rows);
    if (all.length > 1 && Array.from(all[0].cells).every(c => c.tagName === "TH")) {
      headerRows = [all[0]];
      dataRows = all.slice(1);
    } else {
      dataRows = all;
    }
  }
  return { table, tbody, headerRows, dataRows };
}

function getSheetContentBottomLimit(sheet) {
  const cs = getComputedStyle(sheet);
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  const rect = sheet.getBoundingClientRect();
  const scaleY = sheet.clientHeight > 0 ? (rect.height / sheet.clientHeight) : 1;
  return rect.bottom - (padBottom * scaleY) - 1;
}

function getSheetContentBottom(sheet) {
  const sheetRect = sheet.getBoundingClientRect();
  let maxBottom = sheetRect.top;
  let node = sheet.lastChild;
  let checked = 0;
  while (node && checked < 8) {
    if (node.nodeType === 1) {
      const r = node.getBoundingClientRect();
      if (r.height > 0.5 || r.width > 0.5) {
        if (r.bottom > maxBottom) maxBottom = r.bottom;
        checked++;
      }
    } else if (node.nodeType === 3 && (node.nodeValue || "").trim()) {
      try {
        const rng = document.createRange();
        rng.selectNodeContents(node);
        const r = rng.getBoundingClientRect();
        if (r.height > 0.5 || r.width > 0.5) {
          if (r.bottom > maxBottom) maxBottom = r.bottom;
          checked++;
        }
      } catch {}
    }
    node = node.previousSibling;
  }
  return maxBottom;
}

function isSheetOverflowing(sheet) {
  if (!sheet) return false;
  sheet.scrollTop = 0;
  if (sheet.scrollHeight > sheet.clientHeight + 1) return true;
  if (!sheet.lastChild) return false;
  return getSheetContentBottom(sheet) > getSheetContentBottomLimit(sheet);
}

function splitCellChildNodesIntoLines(td) {
  const lines = [];
  let cur = [];

  const pushWrapped = (leaf, wrappers) => {
    let node = leaf;
    for (let i = wrappers.length - 1; i >= 0; i--) {
      const clone = wrappers[i].cloneNode(false);
      clone.removeAttribute("id");
      clone.appendChild(node);
      node = clone;
    }
    cur.push(node);
  };

  const flushLine = (brNode = null) => {
    if (brNode) cur.push(brNode);
    if (cur.length) {
      lines.push(cur);
      cur = [];
    } else if (brNode) {
      lines.push([brNode]);
    }
  };

  const walk = (parent, wrappers) => {
    const children = Array.from(parent.childNodes);
    for (const ch of children) {
      if (ch.nodeType === 1 && ch.tagName === "BR") {
        flushLine(ch.cloneNode(false));
      } else if (ch.nodeType === 1 && /^(P|DIV|LI|PRE|BLOCKQUOTE|H[1-6])$/.test(ch.tagName)) {
        if (cur.length) flushLine();
        if (ch.querySelector && ch.querySelector("br")) {
          walk(ch, wrappers);
          if (cur.length) flushLine(document.createElement("br"));
        } else {
          lines.push([ch.cloneNode(true)]);
        }
      } else if (ch.nodeType === 1 && !isAtomicBlockNode(ch) && ch.childNodes.length > 0) {
        walk(ch, [...wrappers, ch]);
      } else if (ch.nodeType === 3) {
        const val = ch.nodeValue || "";
        if (!val) continue;
        if (val.includes("\n")) {
          const parts = val.split("\n");
          parts.forEach((part, idx) => {
            if (part) pushWrapped(document.createTextNode(part), wrappers);
            if (idx < parts.length - 1) flushLine(document.createElement("br"));
          });
        } else {
          pushWrapped(ch.cloneNode(false), wrappers);
        }
      } else if (ch.nodeType === 1) {
        pushWrapped(ch.cloneNode(true), wrappers);
      }
    }
  };

  walk(td, []);
  if (cur.length) lines.push(cur);
  return lines;
}

function splitSingleCellTableWrap(sheet, wrap, parts) {
  if (!parts || parts.dataRows.length !== 1) return null;
  const row = parts.dataRows[0];
  if (!row || row.cells.length !== 1) return null;
  const td = row.cells[0];
  const origHtml = td.innerHTML;
  const lines = splitCellChildNodesIntoLines(td);
  if (lines.length < 2) return null;

  const setLinesInTd = (count) => {
    td.textContent = "";
    for (let i = 0; i < count; i++) {
      const grp = lines[i];
      for (let j = 0; j < grp.length; j++) {
        if (i === count - 1 && j === grp.length - 1 && grp[j].nodeType === 1 && grp[j].tagName === "BR") {
          continue;
        }
        td.appendChild(grp[j]);
      }
    }
  };

  let lo = 0;
  let hi = lines.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    setLinesInTd(mid);
    if (!isSheetOverflowing(sheet)) lo = mid;
    else hi = mid - 1;
  }

  // Если перед таблицей на листе есть ещё содержимое, а самой таблицы влезает меньше 3 строк — переносим таблицу целиком (вместе с подписью)
  const minKeep = sheet.childNodes.length > 1 ? Math.min(3, lines.length - 1) : 1;
  if (lo < minKeep) {
    td.innerHTML = origHtml;
    if (sheet.childNodes.length > 1) return null;
    lo = 1;
  }

  setLinesInTd(lo);

  const contWrap = wrap.cloneNode(false);
  contWrap.removeAttribute("id");
  contWrap.dataset.scsTblCont = "1";
  contWrap.dataset.scsCellCont = "1";
  contWrap.classList.remove("is-active");

  const tools = wrap.querySelector(":scope > .doc-table-tools");
  if (tools) contWrap.appendChild(tools.cloneNode(true));

  const contTable = document.createElement("table");
  contTable.className = parts.table.className || "doc-table";
  const colgroup = parts.table.querySelector("colgroup");
  if (colgroup) contTable.appendChild(colgroup.cloneNode(true));

  if (parts.headerRows.length) {
    const contThead = document.createElement("thead");
    parts.headerRows.forEach(hr => {
      const hrClone = hr.cloneNode(true);
      hrClone.dataset.scsTblRepHdr = "1";
      contThead.appendChild(hrClone);
    });
    contTable.appendChild(contThead);
  }

  const contTbody = document.createElement("tbody");
  const contTr = row.cloneNode(false);
  const contTd = td.cloneNode(false);
  contTd.removeAttribute("id");
  for (let i = lo; i < lines.length; i++) {
    lines[i].forEach(n => contTd.appendChild(n));
  }
  while (contTd.firstChild && contTd.firstChild.nodeType === 1 && contTd.firstChild.tagName === "BR") {
    contTd.firstChild.remove();
  }
  contTr.appendChild(contTd);
  contTbody.appendChild(contTr);
  contTable.appendChild(contTbody);
  contWrap.appendChild(contTable);

  if (typeof attachTableResizers === "function") attachTableResizers(contWrap);
  return contWrap;
}

function splitOverflowTableWrap(sheet, wrap) {
  const parts = getTablePartsForSplit(wrap);
  if (!parts || parts.dataRows.length < 1) return null;
  // Не разрываем таблицы с объединёнными вертикально ячейками (rowspan)
  if (parts.table.querySelector("td[rowspan], th[rowspan]")) return null;

  // Однострочная таблица с одной ячейкой (например, длинный листинг кода в рамке) — делим по строкам внутри ячейки
  if (parts.dataRows.length === 1) {
    return splitSingleCellTableWrap(sheet, wrap, parts);
  }

  const popped = [];
  while (isSheetOverflowing(sheet) && parts.dataRows.length - popped.length > 1) {
    const row = parts.dataRows[parts.dataRows.length - 1 - popped.length];
    row.remove();
    popped.unshift(row);
  }

  // Если на текущем листе не поместились даже шапка + 1 строка — откатываем и перенесём всю таблицу целиком
  if (isSheetOverflowing(sheet) || popped.length === 0) {
    popped.forEach(r => parts.tbody.appendChild(r));
    return null;
  }

  const contWrap = wrap.cloneNode(false);
  contWrap.removeAttribute("id");
  contWrap.dataset.scsTblCont = "1";
  contWrap.classList.remove("is-active");

  const tools = wrap.querySelector(":scope > .doc-table-tools");
  if (tools) contWrap.appendChild(tools.cloneNode(true));

  const contTable = document.createElement("table");
  contTable.className = parts.table.className || "doc-table";
  const colgroup = parts.table.querySelector("colgroup");
  if (colgroup) contTable.appendChild(colgroup.cloneNode(true));

  const contTbody = document.createElement("tbody");
  if (parts.headerRows.length) {
    const contThead = document.createElement("thead");
    parts.headerRows.forEach(hr => {
      const hrClone = hr.cloneNode(true);
      hrClone.dataset.scsTblRepHdr = "1";
      contThead.appendChild(hrClone);
    });
    contTable.appendChild(contThead);
  }
  popped.forEach(r => contTbody.appendChild(r));
  contTable.appendChild(contTbody);
  contWrap.appendChild(contTable);

  if (typeof attachTableResizers === "function") attachTableResizers(contWrap);
  return contWrap;
}

function mergeContinuationTableRows(prevWrap, contWrap, sheetForFit = null) {
  const prevParts = getTablePartsForSplit(prevWrap);
  const contParts = getTablePartsForSplit(contWrap);
  if (!prevParts || !contParts) return false;

  // Склейка разорванной одноячеечной таблицы (листинг кода)
  if (contWrap.dataset?.scsCellCont === "1") {
    if (sheetForFit) return false;
    const prevRow = prevParts.dataRows[prevParts.dataRows.length - 1];
    const contRow = contParts.dataRows[0];
    if (prevRow && contRow && prevRow.cells.length === 1 && contRow.cells.length === 1) {
      const prevTd = prevRow.cells[0];
      const contTd = contRow.cells[0];
      if (prevTd.lastChild && !(prevTd.lastChild.nodeType === 1 && prevTd.lastChild.tagName === "BR")) {
        prevTd.appendChild(document.createElement("br"));
      }
      while (contTd.firstChild) prevTd.appendChild(contTd.firstChild);
      contWrap.remove();
      return true;
    }
    return false;
  }

  const srcRows = contParts.dataRows.filter(r => r.dataset.scsTblRepHdr !== "1");
  if (!srcRows.length) {
    contWrap.remove();
    return true;
  }
  let moved = false;
  for (const row of srcRows) {
    prevParts.tbody.appendChild(row);
    if (sheetForFit) {
      if (isSheetOverflowing(sheetForFit)) {
        contParts.tbody.insertBefore(row, contParts.tbody.firstChild);
        break;
      }
    }
    moved = true;
  }
  const remaining = Array.from(contParts.tbody.rows).filter(r => r.dataset.scsTblRepHdr !== "1");
  if (!remaining.length) contWrap.remove();
  return moved;
}

function isAtomicBlockNode(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node.getAttribute && node.getAttribute("contenteditable") === "false") return true;
  if (node.classList && (
    node.classList.contains("scs-table-wrap") ||
    node.classList.contains("doc-table-wrap") ||
    node.classList.contains("resizable-media") ||
    node.classList.contains("scs-toc-block") ||
    node.classList.contains("math-inline")
  )) return true;
  const tag = node.tagName;
  return tag === "IMG" || tag === "TABLE" || tag === "HR" || tag === "SVG" || tag === "CANVAS";
}

function getLastSplittableTextNode(root) {
  if (!root) return null;
  for (let i = root.childNodes.length - 1; i >= 0; i--) {
    const ch = root.childNodes[i];
    if (ch.nodeType === 3) {
      if (ch.nodeValue && ch.nodeValue.length > 0) return ch;
    } else if (ch.nodeType === 1 && !isAtomicBlockNode(ch)) {
      const found = getLastSplittableTextNode(ch);
      if (found) return found;
    }
  }
  return null;
}

function findTextSplitIndex(sheet, textNode) {
  const full = textNode.nodeValue || "";
  if (!full.length) return 0;

  let lo = 0;
  let hi = full.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    textNode.nodeValue = full.slice(0, mid);
    if (!isSheetOverflowing(sheet)) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  let splitAt = lo;
  if (splitAt > 0 && splitAt < full.length) {
    const lookbackStart = Math.max(1, splitAt - 30);
    for (let j = splitAt - 1; j >= lookbackStart; j--) {
      if (/\s/.test(full[j])) {
        splitAt = j + 1;
        break;
      }
    }
  }
  return splitAt;
}

function isEmptyPlaceholderBlock(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node.tagName !== "P" && node.tagName !== "DIV") return false;
  if (node.querySelector("img, table, svg, canvas, .math-inline, .resizable-media, .scs-table-wrap, .scs-toc-block")) return false;
  return (node.textContent || "").replace(/\u200B/g, "").trim() === "";
}

function checkPageOverflowAndCreateNext(sheet, depth = 0, opts = {}) {
  const cascade = opts.cascade !== false;
  if (!sheet || depth > 200) return;
  if (depth === 0 && isPaginatingSheet) return;
  const stack = document.getElementById("pages-stack");
  if (!stack || !stack.classList.contains("fixed-page-mode")) return;

  if (!isSheetOverflowing(sheet)) return;

  if (depth === 0) isPaginatingSheet = true;
  try {
    const pages = getPages();
    const idx = pages.indexOf(sheet);
    if (idx === -1) return;

    let nextSheet = pages[idx + 1];
    // Если следующий лист отсутствует или начинается с жёсткого разрыва страницы (импорт Word), вставляем автолист ПЕРЕД ним
    if (!nextSheet || nextSheet.dataset.scsHardBreak === "1") {
      const refFrame = nextSheet ? nextSheet.closest(".page-frame") : null;
      nextSheet = createPageElement("");
      nextSheet.dataset.scsAutoPage = "1";
      const newFrame = nextSheet.closest(".page-frame");
      if (refFrame && newFrame && refFrame.parentNode) {
        refFrame.parentNode.insertBefore(newFrame, refFrame);
      }
      if (!opts.silent) showToast(`Лист ${idx + 1} заполнен — создан лист ${idx + 2}`);
    }

    const sel = window.getSelection();
    let wasCaretInSheet = false;
    let caretNode = null;
    let caretOffset = 0;
    if (sel && sel.rangeCount > 0) {
      const r = sel.getRangeAt(0);
      if (sheet.contains(r.endContainer)) {
        wasCaretInSheet = true;
        caretNode = r.endContainer;
        caretOffset = r.endOffset;
      }
    }

    const movedNodes = [];
    let caretMove = null; // { node, offset }

    // Быстрый проход: за один layout-замер снимаем все хвостовые блоки, чей верх уже строго ниже границы контента листа
    if (sheet.childNodes.length > 4) {
      const limit = getSheetContentBottomLimit(sheet);
      const bulk = [];
      let cur = sheet.lastChild;
      while (cur && sheet.childNodes.length - bulk.length > 1) {
        let top = -Infinity;
        if (cur.nodeType === 1) {
          top = cur.getBoundingClientRect().top;
        } else if (cur.nodeType === 3) {
          try {
            const rng = document.createRange();
            rng.selectNodeContents(cur);
            top = rng.getBoundingClientRect().top;
          } catch {}
        }
        if (top > limit + 2) {
          bulk.push(cur);
          cur = cur.previousSibling;
        } else {
          break;
        }
      }
      for (const n of bulk) {
        if (wasCaretInSheet && caretNode && (n === caretNode || (n.contains && n.contains(caretNode)))) {
          caretMove = { node: caretNode, offset: caretOffset };
        }
        movedNodes.unshift(n);
        n.remove();
      }
    }

    let guard = 0;

    while (isSheetOverflowing(sheet) && sheet.lastChild && guard < 2000) {
      guard++;
      const last = sheet.lastChild;

      // 1. Текстовый узел прямо внутри листа
      if (last.nodeType === 3) {
        const orig = last.nodeValue || "";
        const splitAt = findTextSplitIndex(sheet, last);
        if (splitAt <= 0) {
          last.nodeValue = orig;
          if (sheet.childNodes.length > 1) {
            if (wasCaretInSheet && caretNode === last) caretMove = { node: last, offset: caretOffset };
            movedNodes.unshift(last);
            last.remove();
          } else {
            break;
          }
        } else if (splitAt < orig.length) {
          last.nodeValue = orig.slice(0, splitAt);
          const tail = document.createTextNode(orig.slice(splitAt));
          if (wasCaretInSheet && caretNode === last && caretOffset >= splitAt) {
            caretMove = { node: tail, offset: caretOffset - splitAt };
          } else if (wasCaretInSheet && caretNode === sheet && caretOffset >= sheet.childNodes.length) {
            caretMove = { node: tail, offset: tail.nodeValue.length };
          }
          movedNodes.unshift(tail);
          break;
        } else {
          last.nodeValue = orig;
          break;
        }
        continue;
      }

      // 1.5. Длинная таблица (.doc-table-wrap) — переносим лишние строки (или строки внутри 1×1 листинга) на следующий лист
      if (last.nodeType === 1 && last.classList.contains("doc-table-wrap")) {
        const contTableWrap = splitOverflowTableWrap(sheet, last);
        if (contTableWrap) {
          if (wasCaretInSheet && caretNode && contTableWrap.contains(caretNode)) {
            caretMove = { node: caretNode, offset: caretOffset };
          }
          movedNodes.unshift(contTableWrap);
          break;
        }
      }

      // 1.7. Длинный список (<ul>/<ol>) — переносим лишние <li> на следующий лист с сохранением нумерации
      if (last.nodeType === 1 && (last.tagName === "UL" || last.tagName === "OL") && last.children.length > 1) {
        const poppedLis = [];
        while (isSheetOverflowing(sheet) && last.children.length > 1) {
          const li = last.lastElementChild;
          li.remove();
          poppedLis.unshift(li);
        }
        if (!isSheetOverflowing(sheet) && poppedLis.length > 0) {
          const contList = last.cloneNode(false);
          contList.removeAttribute("id");
          contList.dataset.scsListCont = "1";
          if (last.tagName === "OL") {
            const baseStart = parseInt(last.getAttribute("start") || "1", 10) || 1;
            contList.setAttribute("start", String(baseStart + last.children.length));
          }
          poppedLis.forEach(li => {
            if (wasCaretInSheet && caretNode && (li === caretNode || li.contains(caretNode))) {
              caretMove = { node: caretNode, offset: caretOffset };
            }
            contList.appendChild(li);
          });
          movedNodes.unshift(contList);
          break;
        } else {
          poppedLis.forEach(li => last.appendChild(li));
        }
      }

      // 2. Атомарный элемент (картинка, таблица целиком, формула, <br>, <hr> и т.д.)
      if (last.nodeType !== 1 || isAtomicBlockNode(last) || last.tagName === "BR") {
        if (sheet.childNodes.length > 1) {
          if (wasCaretInSheet && caretNode && (last === caretNode || last.contains(caretNode))) {
            caretMove = { node: caretNode, offset: caretOffset };
          }
          movedNodes.unshift(last);
          last.remove();
        } else {
          break;
        }
        continue;
      }

      // 3. Обычный текстовый блок (<p>, <div>, <blockquote>, <h1>..<h6>, <span>)
      // Заголовок (keep-with-next) не дробим посередине — переносим целиком вместе со следующим содержимым
      const lastText = !isKeepWithNextNode(last) ? getLastSplittableTextNode(last) : null;
      if (lastText) {
        const orig = lastText.nodeValue || "";
        const totalLinesBefore = countVisualLines(last);
        let splitAt = findTextSplitIndex(sheet, lastText);

        if (splitAt > 0 && splitAt < orig.length) {
          lastText.nodeValue = orig.slice(0, splitAt);
          const headLines = countVisualLines(last);

          // Контроль сирот (orphan): не оставляем одинокую 1-ю строку многострочного абзаца внизу листа
          if (headLines <= 1 && totalLinesBefore >= 2 && sheet.childNodes.length > 1) {
            lastText.nodeValue = orig;
            splitAt = 0;
          } else if (headLines >= 3 && totalLinesBefore - headLines <= 1) {
            // Контроль вдов (widow): если на следующий лист улетает всего 1 строка, сдвигаем разрыв на 1 строку вверх
            let wLo = 1;
            let wHi = splitAt - 1;
            const targetHeadLines = headLines - 1;
            while (wLo < wHi) {
              const mid = (wLo + wHi + 1) >> 1;
              lastText.nodeValue = orig.slice(0, mid);
              if (countVisualLines(last) <= targetHeadLines) wLo = mid;
              else wHi = mid - 1;
            }
            let adjusted = wLo;
            const lb = Math.max(1, adjusted - 30);
            for (let j = adjusted - 1; j >= lb; j--) {
              if (/\s/.test(orig[j])) { adjusted = j + 1; break; }
            }
            if (adjusted > 0 && adjusted < splitAt) {
              lastText.nodeValue = orig.slice(0, adjusted);
              if (countVisualLines(last) >= 2) splitAt = adjusted;
            }
          }
        }

        if (splitAt > 0 && splitAt < orig.length) {
          lastText.nodeValue = orig.slice(0, splitAt);
          const tailText = document.createTextNode(orig.slice(splitAt));

          const clone = last.cloneNode(false);
          clone.removeAttribute("id");
          clone.dataset.scsSplitCont = "1";
          clone.style.textIndent = "0";

          if (lastText.parentNode === last) {
            clone.appendChild(tailText);
            while (lastText.nextSibling) {
              clone.appendChild(lastText.nextSibling);
            }
          } else {
            // Сохраняем вложенный inline-тег (span/b/i и т.д.) И все последующие соседние узлы на каждом уровне
            let curNode = lastText;
            let innerNodes = [tailText];
            while (curNode.nextSibling) innerNodes.push(curNode.nextSibling);
            let p = lastText.parentNode;
            while (p && p !== last) {
              const wrap = p.cloneNode(false);
              wrap.removeAttribute("id");
              innerNodes.forEach(n => wrap.appendChild(n));
              innerNodes = [wrap];
              while (p.nextSibling) innerNodes.push(p.nextSibling);
              p = p.parentNode;
            }
            innerNodes.forEach(n => clone.appendChild(n));
          }

          if (wasCaretInSheet && caretNode === lastText && caretOffset >= splitAt) {
            caretMove = { node: tailText, offset: caretOffset - splitAt };
          } else if (
            wasCaretInSheet &&
            ((caretNode === last && caretOffset >= last.childNodes.length) ||
              (caretNode === sheet && caretOffset >= sheet.childNodes.length))
          ) {
            caretMove = { node: tailText, offset: tailText.nodeValue.length };
          }
          movedNodes.unshift(clone);
          break;
        }

        // Не поместился даже первый символ lastText (или сработало правило сирот) — восстанавливаем
        lastText.nodeValue = orig;
      }

      // Переносим блок целиком, если перед ним есть ещё содержимое на листе
      if (sheet.childNodes.length > 1) {
        if (wasCaretInSheet && caretNode && (last === caretNode || last.contains(caretNode))) {
          caretMove = { node: caretNode, offset: caretOffset };
        }
        movedNodes.unshift(last);
        last.remove();
      } else if (last.childNodes.length > 1) {
        // Единственный блок на листе с несколькими дочерними узлами — выносим его последний узел
        const sub = last.lastChild;
        const clone = last.cloneNode(false);
        clone.removeAttribute("id");
        clone.dataset.scsSplitCont = "1";
        clone.style.textIndent = "0";
        if (wasCaretInSheet && caretNode && (sub === caretNode || sub.contains(caretNode))) {
          caretMove = { node: caretNode, offset: caretOffset };
        }
        clone.appendChild(sub);
        movedNodes.unshift(clone);
      } else {
        break;
      }
    }

    // Правило keep-with-next: не оставляем заголовок (H1–H6 / data-toc-level) одиноким в самом низу листа
    while (movedNodes.length > 0 && sheet.lastChild && sheet.childNodes.length > 1 && isKeepWithNextNode(sheet.lastChild)) {
      const heading = sheet.lastChild;
      if (wasCaretInSheet && caretNode && (heading === caretNode || heading.contains(caretNode))) {
        caretMove = { node: caretNode, offset: caretOffset };
      }
      movedNodes.unshift(heading);
      heading.remove();
    }

    // Вставляем перенесённые узлы в начало следующего листа
    if (movedNodes.length > 0) {
      if (nextSheet.childNodes.length === 1 && isEmptyPlaceholderBlock(nextSheet.firstChild)) {
        nextSheet.firstChild.remove();
      }

      // Если перенесли продолжение таблицы, а на следующем листе уже есть продолжение той же таблицы — объединяем их строки
      const firstMoved = movedNodes[0];
      const nextFirst = nextSheet.firstChild;
      if (
        movedNodes.length === 1 &&
        firstMoved.nodeType === 1 &&
        firstMoved.classList?.contains("doc-table-wrap") &&
        firstMoved.dataset?.scsTblCont === "1" &&
        nextFirst &&
        nextFirst.nodeType === 1 &&
        nextFirst.classList?.contains("doc-table-wrap") &&
        nextFirst.dataset?.scsTblCont === "1"
      ) {
        mergeContinuationTableRows(firstMoved, nextFirst, null);
        nextSheet.insertBefore(firstMoved, nextSheet.firstChild);
      } else if (
        movedNodes.length === 1 &&
        firstMoved.nodeType === 3 &&
        nextFirst &&
        nextFirst.nodeType === 3
      ) {
        const addedLen = firstMoved.nodeValue.length;
        nextFirst.nodeValue = firstMoved.nodeValue + nextFirst.nodeValue;
        if (caretMove && caretMove.node === firstMoved) {
          caretMove = { node: nextFirst, offset: Math.min(caretMove.offset, addedLen) };
        }
      } else if (
        movedNodes.length === 1 &&
        firstMoved.nodeType === 1 &&
        firstMoved.dataset?.scsSplitCont === "1" &&
        firstMoved.childNodes.length === 1 &&
        firstMoved.firstChild.nodeType === 3 &&
        nextFirst &&
        nextFirst.nodeType === 1 &&
        nextFirst.tagName === firstMoved.tagName &&
        nextFirst.dataset?.scsSplitCont === "1"
      ) {
        const movedText = firstMoved.firstChild;
        if (nextFirst.firstChild && nextFirst.firstChild.nodeType === 3) {
          const addedLen = movedText.nodeValue.length;
          nextFirst.firstChild.nodeValue = movedText.nodeValue + nextFirst.firstChild.nodeValue;
          if (caretMove && caretMove.node === movedText) {
            caretMove = { node: nextFirst.firstChild, offset: Math.min(caretMove.offset, addedLen) };
          }
        } else {
          nextFirst.insertBefore(movedText, nextFirst.firstChild);
        }
      } else {
        const anchor = nextSheet.firstChild;
        movedNodes.forEach(node => nextSheet.insertBefore(node, anchor));
      }
    }

    // Если курсор был в перенесённой части — переводим фокус и курсор в точную позицию на следующем листе
    if (caretMove && nextSheet.contains(caretMove.node)) {
      activePageEl = nextSheet;
      nextSheet.focus({ preventScroll: true });
      if (sel) {
        const range = document.createRange();
        if (caretMove.node.nodeType === 3) {
          const maxOff = caretMove.node.nodeValue.length;
          range.setStart(caretMove.node, Math.max(0, Math.min(caretMove.offset, maxOff)));
        } else {
          range.selectNodeContents(caretMove.node);
          range.collapse(false);
        }
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      nextSheet.closest(".page-frame")?.scrollIntoView({ block: "nearest" });
    } else if (wasCaretInSheet && !sheet.contains(caretNode)) {
      activePageEl = nextSheet;
      nextSheet.focus({ preventScroll: true });
      if (sel) {
        const range = document.createRange();
        const target = nextSheet.firstChild || nextSheet;
        range.selectNodeContents(target);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      nextSheet.closest(".page-frame")?.scrollIntoView({ block: "nearest" });
    }

    sheet.scrollTop = 0;
    nextSheet.scrollTop = 0;

    // Каскадно переносим, если переполнился и следующий лист (например, после вставки большого текста)
    if (cascade && isSheetOverflowing(nextSheet)) {
      checkPageOverflowAndCreateNext(nextSheet, depth + 1, opts);
    }

    if (depth === 0) {
      updateStats();
    }
  } finally {
    if (depth === 0) isPaginatingSheet = false;
  }
}

function isCaretAtStartOfSheet(sheet) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  const r = sel.getRangeAt(0);
  if (!sheet.contains(r.startContainer)) return false;
  try {
    const pre = document.createRange();
    pre.selectNodeContents(sheet);
    pre.setEnd(r.startContainer, r.startOffset);
    if (pre.toString().replace(/\u200B/g, "").length > 0) return false;
    const frag = pre.cloneContents();
    if (frag.querySelector("img, table, svg, canvas, .math-inline, .resizable-media, .doc-table-wrap, .scs-toc-block")) return false;
    return true;
  } catch {
    return false;
  }
}

function isCaretAtEndOfSheet(sheet) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  const r = sel.getRangeAt(0);
  if (!sheet.contains(r.endContainer)) return false;
  try {
    const post = document.createRange();
    post.selectNodeContents(sheet);
    post.setStart(r.endContainer, r.endOffset);
    if (post.toString().replace(/\u200B/g, "").length > 0) return false;
    const frag = post.cloneContents();
    if (frag.querySelector("img, table, svg, canvas, .math-inline, .resizable-media, .doc-table-wrap, .scs-toc-block")) return false;
    return true;
  } catch {
    return false;
  }
}

function focusSheetBoundary(sheet, toEnd) {
  if (!sheet) return;
  activePageEl = sheet;
  sheet.focus({ preventScroll: true });
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  if (toEnd) {
    const lastText = getLastSplittableTextNode(sheet);
    if (lastText) {
      range.setStart(lastText, lastText.nodeValue.length);
    } else {
      range.selectNodeContents(sheet);
      range.collapse(false);
    }
  } else {
    range.selectNodeContents(sheet);
    range.collapse(true);
  }
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
  sheet.closest(".page-frame")?.scrollIntoView({ block: "nearest" });
  saveSelection();
}

function getFirstSplittableTextNode(root) {
  if (!root) return null;
  for (let i = 0; i < root.childNodes.length; i++) {
    const ch = root.childNodes[i];
    if (ch.nodeType === 3) {
      if (ch.nodeValue && ch.nodeValue.length > 0) return ch;
    } else if (ch.nodeType === 1 && !isAtomicBlockNode(ch)) {
      const found = getFirstSplittableTextNode(ch);
      if (found) return found;
    }
  }
  return null;
}

function isSheetCompletelyEmpty(sheet) {
  if (!sheet) return true;
  if ((sheet.textContent || "").replace(/\u200B/g, "").trim().length > 0) return false;
  if (sheet.querySelector("img, table, svg, canvas, .math-inline, .resizable-media, .doc-table-wrap, .scs-toc-block")) return false;
  return true;
}

function pullContentUpFromNextSheet(sheet, depth = 0) {
  if (!sheet || depth > 20) return;
  if (depth === 0 && isPaginatingSheet) return;
  const stack = document.getElementById("pages-stack");
  if (!stack || !stack.classList.contains("fixed-page-mode")) return;

  const pages = getPages();
  const idx = pages.indexOf(sheet);
  if (idx === -1 || idx >= pages.length - 1) return;

  const nextSheet = pages[idx + 1];
  if (!nextSheet || nextSheet.dataset.scsHardBreak === "1") return;

  if (depth === 0) isPaginatingSheet = true;
  try {
    // Сохраняем позицию курсора в текущем листе
    const sel = window.getSelection();
    let savedNode = null;
    let savedOffset = 0;
    if (sel && sel.rangeCount > 0 && sheet.contains(sel.anchorNode)) {
      savedNode = sel.anchorNode;
      savedOffset = sel.anchorOffset;
    }

    let movedAny = false;
    let guard = 0;

    while (nextSheet.firstChild && !isSheetOverflowing(sheet) && guard < 80) {
      guard++;
      const first = nextSheet.firstChild;

      // Пустой текстовый узел в начале следующего листа
      if (first.nodeType === 3 && (!first.nodeValue || first.nodeValue.length === 0)) {
        first.remove();
        continue;
      }

      // 1. Оба — текстовые узлы прямо в листе
      if (first.nodeType === 3 && sheet.lastChild && sheet.lastChild.nodeType === 3) {
        const targetText = sheet.lastChild;
        const origTarget = targetText.nodeValue || "";
        const origFirst = first.nodeValue || "";
        targetText.nodeValue = origTarget + origFirst;
        if (!isSheetOverflowing(sheet)) {
          first.remove();
          movedAny = true;
          continue;
        }
        // Бинарный поиск: сколько символов из origFirst поместится на sheet
        let lo = 0;
        let hi = origFirst.length;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          targetText.nodeValue = origTarget + origFirst.slice(0, mid);
          if (!isSheetOverflowing(sheet)) lo = mid;
          else hi = mid - 1;
        }
        let take = lo;
        if (take > 0 && take < origFirst.length) {
          const lb = Math.max(1, take - 30);
          for (let j = take - 1; j >= lb; j--) {
            if (/\s/.test(origFirst[j])) { take = j + 1; break; }
          }
        }
        if (take > 0) {
          targetText.nodeValue = origTarget + origFirst.slice(0, take);
          first.nodeValue = origFirst.slice(take);
          movedAny = true;
        } else {
          targetText.nodeValue = origTarget;
        }
        break;
      }

      // 2. Продолжение разорванного абзаца (data-scs-split-cont="1")
      if (
        first.nodeType === 1 &&
        first.dataset?.scsSplitCont === "1" &&
        sheet.lastChild &&
        sheet.lastChild.nodeType === 1 &&
        sheet.lastChild.tagName === first.tagName &&
        first.childNodes.length === 1 &&
        first.firstChild.nodeType === 3
      ) {
        const dstLastText = getLastSplittableTextNode(sheet.lastChild);
        const srcText = first.firstChild.nodeValue || "";
        if (dstLastText) {
          const origDst = dstLastText.nodeValue || "";
          dstLastText.nodeValue = origDst + srcText;
          if (!isSheetOverflowing(sheet)) {
            first.remove();
            movedAny = true;
            continue;
          }
          let lo = 0;
          let hi = srcText.length;
          while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            dstLastText.nodeValue = origDst + srcText.slice(0, mid);
            if (!isSheetOverflowing(sheet)) lo = mid;
            else hi = mid - 1;
          }
          let take = lo;
          if (take > 0 && take < srcText.length) {
            const lb = Math.max(1, take - 30);
            for (let j = take - 1; j >= lb; j--) {
              if (/\s/.test(srcText[j])) { take = j + 1; break; }
            }
          }
          if (take > 0) {
            dstLastText.nodeValue = origDst + srcText.slice(0, take);
            first.firstChild.nodeValue = srcText.slice(take);
            movedAny = true;
          } else {
            dstLastText.nodeValue = origDst;
          }
          break;
        }
      }

      // 2.5. Продолжение разорванной таблицы (data-scs-tbl-cont="1") -> подтягиваем строки обратно вверх
      if (
        first.nodeType === 1 &&
        first.classList?.contains("doc-table-wrap") &&
        first.dataset?.scsTblCont === "1" &&
        sheet.lastElementChild &&
        sheet.lastElementChild.classList?.contains("doc-table-wrap")
      ) {
        const mergedSome = mergeContinuationTableRows(sheet.lastElementChild, first, sheet);
        if (mergedSome) {
          movedAny = true;
          if (!document.body.contains(first)) continue;
        }
        break;
      }

      // 3. Обычный узел/блок — пробуем перенести целиком
      sheet.appendChild(first);
      if (!isSheetOverflowing(sheet)) {
        if (first.nodeType === 1 && first.dataset?.scsSplitCont) delete first.dataset.scsSplitCont;
        movedAny = true;
        continue;
      }

      // Не поместился целиком — пробуем взять начало его текста
      const textNode = first.nodeType === 3 ? first : (!isAtomicBlockNode(first) ? getFirstSplittableTextNode(first) : null);
      if (textNode && textNode.nodeValue && textNode.nodeValue.length > 1) {
        const orig = textNode.nodeValue;
        const splitAt = findTextSplitIndex(sheet, textNode);
        if (splitAt > 0 && splitAt < orig.length) {
          textNode.nodeValue = orig.slice(0, splitAt);
          const rest = orig.slice(splitAt);
          if (first.nodeType === 3) {
            nextSheet.insertBefore(document.createTextNode(rest), nextSheet.firstChild);
          } else {
            const restClone = first.cloneNode(false);
            restClone.removeAttribute("id");
            restClone.dataset.scsSplitCont = "1";
            restClone.appendChild(document.createTextNode(rest));
            while (textNode.nextSibling) restClone.appendChild(textNode.nextSibling);
            nextSheet.insertBefore(restClone, nextSheet.firstChild);
          }
          movedAny = true;
          break;
        }
        textNode.nodeValue = orig;
      }

      // Возвращаем узел обратно в начало nextSheet
      nextSheet.insertBefore(first, nextSheet.firstChild);
      break;
    }

    // Правило keep-with-next при подтягивании: не оставляем заголовок одиноким внизу sheet
    while (sheet.lastChild && sheet.childNodes.length > 1 && nextSheet.firstChild && isKeepWithNextNode(sheet.lastChild)) {
      nextSheet.insertBefore(sheet.lastChild, nextSheet.firstChild);
    }

    // Если следующий лист полностью опустел и курсор не в нём — удаляем пустой лист
    if (isSheetCompletelyEmpty(nextSheet) && getPages().length > 1 && activePageEl !== nextSheet) {
      nextSheet.closest(".page-frame")?.remove();
      refreshPageNumbers();
      movedAny = true;
    }

    // Восстанавливаем курсор в текущем листе
    if (savedNode && sheet.contains(savedNode) && sel) {
      try {
        const r = document.createRange();
        const maxOff = savedNode.nodeType === 3 ? savedNode.nodeValue.length : savedNode.childNodes.length;
        r.setStart(savedNode, Math.max(0, Math.min(savedOffset, maxOff)));
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      } catch {}
    }

    sheet.scrollTop = 0;

    // Каскадно подтягиваем и с последующих листов
    if (movedAny && document.body.contains(nextSheet)) {
      pullContentUpFromNextSheet(nextSheet, depth + 1);
    }

    if (depth === 0 && movedAny) {
      updateStats();
    }
  } finally {
    if (depth === 0) isPaginatingSheet = false;
  }
}

window.reflowAllPagesForCurrentSize = function () {
  if (isPaginatingSheet) return;
  const initialPages = getPages();
  if (!initialPages.length) return;

  isPaginatingSheet = true;
  try {
    // 1. Склеиваем обратно разорванные при автопереносе фрагменты, чтобы при смене формата (например A5 -> A4) не оставалось пустых хвостов
    let pages = getPages();
    for (let i = pages.length - 1; i >= 1; i--) {
      const cur = pages[i];
      const prev = pages[i - 1];
      if (!cur || !prev) continue;

      const isAuto = cur.dataset.scsAutoPage === "1";
      const first = cur.firstChild;
      const isSplitStart = Boolean(first && first.nodeType === 1 && first.dataset?.scsSplitCont === "1");
      const isTblContStart = Boolean(first && first.nodeType === 1 && first.dataset?.scsTblCont === "1");
      const isListContStart = Boolean(first && first.nodeType === 1 && first.dataset?.scsListCont === "1");

      if (cur.dataset.scsHardBreak !== "1" && (isAuto || isSplitStart || isTblContStart || isListContStart)) {
        if (
          isTblContStart &&
          prev.lastElementChild &&
          prev.lastElementChild.classList?.contains("doc-table-wrap")
        ) {
          mergeContinuationTableRows(prev.lastElementChild, first, null);
        } else if (
          isListContStart &&
          prev.lastElementChild &&
          prev.lastElementChild.tagName === first.tagName
        ) {
          while (first.firstElementChild) prev.lastElementChild.appendChild(first.firstElementChild);
          first.remove();
        } else if (first && first.nodeType === 3 && prev.lastChild && prev.lastChild.nodeType === 3) {
          prev.lastChild.nodeValue += first.nodeValue;
          first.remove();
        } else if (
          isSplitStart &&
          prev.lastChild &&
          prev.lastChild.nodeType === 1 &&
          prev.lastChild.tagName === first.tagName
        ) {
          while (first.firstChild) {
            const ch = first.firstChild;
            if (ch.nodeType === 3 && prev.lastChild.lastChild && prev.lastChild.lastChild.nodeType === 3) {
              prev.lastChild.lastChild.nodeValue += ch.nodeValue;
              ch.remove();
            } else {
              prev.lastChild.appendChild(ch);
            }
          }
          first.remove();
        }

        if (isAuto) {
          while (cur.firstChild) {
            const ch = cur.firstChild;
            if (ch.nodeType === 3 && prev.lastChild && prev.lastChild.nodeType === 3) {
              prev.lastChild.nodeValue += ch.nodeValue;
              ch.remove();
            } else {
              prev.appendChild(ch);
            }
          }
        }

        const hasRemaining =
          (cur.textContent || "").replace(/\u200B/g, "").trim().length > 0 ||
          Boolean(cur.querySelector("img, table, svg, canvas, .math-inline, .resizable-media, .scs-table-wrap, .doc-table-wrap, .scs-toc-block"));

        if (!hasRemaining) {
          cur.closest(".page-frame")?.remove();
        }
      }
    }

    refreshPageNumbers();
  } finally {
    isPaginatingSheet = false;
  }

  // 2. Переразбиваем все переполненные листы под текущий размер (итеративно, без лимита 60/25)
  const stack = document.getElementById("pages-stack");
  if (stack && stack.classList.contains("fixed-page-mode")) {
    let i = 0;
    while (i < getPages().length && i < 400) {
      const sh = getPages()[i];
      if (sh) {
        sh.scrollTop = 0;
        if (isSheetOverflowing(sh)) {
          checkPageOverflowAndCreateNext(sh, 0, { cascade: false, silent: true });
        }
      }
      i++;
    }
  }

  getPages().forEach(sh => { sh.scrollTop = 0; });
  if (!activePageEl || !document.body.contains(activePageEl)) {
    activePageEl = getPages()[0] || null;
  }
  refreshPageNumbers();
  updateStats();
  saveDocumentDraft(true);
  if (typeof window.refreshRulers === "function") window.refreshRulers();
};

function createPageElement(initialHtml = "") {
  const frame = document.createElement("div");
  frame.className = "page-frame";

  const caption = document.createElement("div");
  caption.className = "page-caption";
  caption.innerHTML = `<span class="page-num-label">Лист 1</span><button type="button" class="page-del-btn" title="Удалить этот лист">Удалить лист</button>`;

  const paper = document.createElement("div");
  paper.className = "page-paper";

  const sheet = document.createElement("div");
  sheet.className = "word-sheet";
  sheet.contentEditable = "true";
  sheet.setAttribute("spellcheck", "true");
  sheet.setAttribute("lang", "ru");
  sheet.dataset.placeholder = "Начни писать научный текст здесь... Нажми на любую формулу, чтобы редактировать её вживую.";
  sheet.innerHTML = initialHtml;
  // Очищаем возможные старые .scs-hf, сохранившиеся внутри листа от предыдущих версий
  sheet.querySelectorAll(".scs-hf").forEach(el => el.remove());

  caption.querySelector(".page-del-btn").addEventListener("click", () => {
    if (getPages().length <= 1) return showToast("Нельзя удалить последний лист");
    if (activeInlineBlock && sheet.contains(activeInlineBlock)) {
      activeInlineBlock = null;
      formulaModeActive = false;
      updateFormulaModeBtn();
    }
    frame.remove();
    refreshPageNumbers();
    activePageEl = getPages()[0] || null;
    updateStats();
    saveDocumentDraft(true);
    showToast("Лист удалён");
  });

  sheet.addEventListener("focus", () => { activePageEl = sheet; updateFormatToolbarState(); });
  sheet.addEventListener("keyup", () => { activePageEl = sheet; saveSelection(); updateFormatToolbarState(); });
  sheet.addEventListener("mouseup", () => { activePageEl = sheet; saveSelection(); updateFormatToolbarState(); });
  sheet.addEventListener("keydown", (e) => {
    // Плавный переход между страницами при Backspace / Delete / стрелках (только вне таблиц и формул)
    if (e.target && e.target.closest && (e.target.closest(".doc-table-wrap") || e.target.closest(".doc-math"))) return;
    const pages = getPages();
    const idx = pages.indexOf(sheet);
    if (idx === -1) return;

    if (e.key === "Backspace" && idx > 0 && isCaretAtStartOfSheet(sheet)) {
      e.preventDefault();
      const prevSheet = pages[idx - 1];
      if (isSheetCompletelyEmpty(sheet)) {
        frame.remove();
        refreshPageNumbers();
        focusSheetBoundary(prevSheet, true);
        updateStats();
        saveDocumentDraft(true);
        return;
      }
      // Переходим в конец предыдущей страницы и подтягиваем текст на свободное место
      focusSheetBoundary(prevSheet, true);
      // Если на предыдущей странице в конце пустой абзац (<p><br></p>) — удаляем его, как при Backspace
      if (prevSheet.lastChild && isEmptyPlaceholderBlock(prevSheet.lastChild) && prevSheet.childNodes.length > 1) {
        prevSheet.lastChild.remove();
        focusSheetBoundary(prevSheet, true);
      }
      pullContentUpFromNextSheet(prevSheet);
      saveDocumentDraft(true);
      return;
    }

    if (e.key === "Delete" && idx < pages.length - 1 && isCaretAtEndOfSheet(sheet)) {
      e.preventDefault();
      const nextSheet = pages[idx + 1];
      if (isSheetCompletelyEmpty(nextSheet)) {
        nextSheet.closest(".page-frame")?.remove();
        refreshPageNumbers();
        updateStats();
        saveDocumentDraft(true);
        return;
      }
      // Удаляем первый символ следующего листа и подтягиваем его содержимое
      const firstText = getFirstSplittableTextNode(nextSheet);
      if (firstText && firstText.nodeValue.length > 0) {
        firstText.nodeValue = firstText.nodeValue.slice(1);
      } else if (nextSheet.firstChild && isEmptyPlaceholderBlock(nextSheet.firstChild)) {
        nextSheet.firstChild.remove();
      }
      pullContentUpFromNextSheet(sheet);
      saveDocumentDraft(true);
      return;
    }

    if ((e.key === "ArrowLeft" || e.key === "ArrowUp") && !e.shiftKey && idx > 0 && isCaretAtStartOfSheet(sheet)) {
      e.preventDefault();
      focusSheetBoundary(pages[idx - 1], true);
      return;
    }

    if ((e.key === "ArrowRight" || e.key === "ArrowDown") && !e.shiftKey && idx < pages.length - 1 && isCaretAtEndOfSheet(sheet)) {
      e.preventDefault();
      focusSheetBoundary(pages[idx + 1], false);
    }
  });
  sheet.addEventListener("scroll", () => {
    const stack = document.getElementById("pages-stack");
    if (stack && stack.classList.contains("fixed-page-mode") && sheet.scrollTop !== 0) {
      sheet.scrollTop = 0;
    }
  });
  sheet.addEventListener("input", () => {
    activePageEl = sheet;
    const stack = document.getElementById("pages-stack");
    if (stack && stack.classList.contains("fixed-page-mode")) {
      if (sheet.scrollTop) sheet.scrollTop = 0;
      if (isSheetOverflowing(sheet)) {
        checkPageOverflowAndCreateNext(sheet);
      } else {
        pullContentUpFromNextSheet(sheet);
      }
    }
    clearTimeout(autoPageTimer);
    autoPageTimer = setTimeout(() => {
      normalizePageMedia(sheet);
      updateStats();
      saveDocumentDraft(true);
    }, 180);
  });

  sheet.addEventListener("paste", (event) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type && item.type.startsWith("image/")) {
        event.preventDefault();
        if (!["image/jpeg", "image/png", "image/webp"].includes(item.type)) {
          showToast("Поддерживаются изображения JPEG, PNG и WebP");
          return;
        }
        const file = item.getAsFile();
        if (!file) return;
        convertImageFileToJpegDataUrl(file)
          .then((dataUrl) => {
            activePageEl = sheet;
            saveSelection();
            const wrap = buildResizableImage(dataUrl, "Вставленное изображение");
            insertNodeAtCursor(wrap);
            ensureCursorAfterMedia(wrap);
            updateStats();
            saveDocumentDraft(true);
            showToast("Картинка вставлена (конвертирована в JPEG при необходимости)");
          })
          .catch((err) => showToast(err.message || "Ошибка вставки изображения"));
        return;
      }
    }
    setTimeout(() => {
      normalizePageMedia(sheet);
      checkPageOverflowAndCreateNext(sheet);
      updateStats();
      saveDocumentDraft(true);
    }, 30);
  });

  paper.appendChild(sheet);
  frame.appendChild(caption);
  frame.appendChild(paper);
  pagesStackEl.appendChild(frame);
  normalizePageMedia(sheet);
  refreshPageNumbers();
  return sheet;
}

function refreshPageNumbers() {
  const frames = Array.from(pagesStackEl.querySelectorAll(".page-frame"));
  frames.forEach((frame, idx) => {
    const label = frame.querySelector(".page-num-label");
    const delBtn = frame.querySelector(".page-del-btn");
    if (label) label.textContent = `Лист ${idx + 1}`;
    if (delBtn) delBtn.classList.toggle("hidden", frames.length <= 1);
  });
  if (typeof window.syncHeadersFooters === "function") window.syncHeadersFooters();
}

function insertNewSheet() {
  if (activeTabId !== "document") switchTab("document");
  const newSheet = createPageElement("");
  activePageEl = newSheet;
  newSheet.focus();
  pagesViewportEl.scrollTo({ top: pagesViewportEl.scrollHeight, behavior: "smooth" });
  updateStats();
  saveDocumentDraft(true);
  showToast(`Добавлен лист ${getPages().length}`);
}

/* === Помощник: определяет, куда применять настройки (ячейка таблицы, заголовок таблицы или лист) === */
function getActiveEditableTarget() {
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    let node = sel.anchorNode;
    if (node && node.nodeType === 3) node = node.parentElement;
    const tableTarget = node?.closest?.(".doc-table td, .doc-table th, .doc-table-title");
    if (tableTarget) return tableTarget;
  }
  const activeEl = document.activeElement;
  if (activeEl && activeEl.matches?.(".doc-table td, .doc-table th, .doc-table-title")) {
    return activeEl;
  }
  return getActivePage();
}

function focusEditableWithoutLosingTableSelection() {
  const target = getActiveEditableTarget();
  if (document.activeElement !== target) {
    target.focus();
  }
  return target;
}

/* === Шрифты и расширенный текстовый блок (работает и в таблицах) === */
function changeDocFont(fontValue) {
  currentDocFont = fontValue;
  const target = focusEditableWithoutLosingTableSelection();
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
    document.execCommand("fontName", false, fontValue);
  } else {
    target.style.fontFamily = fontValue;
  }
  localStorage.setItem(STORAGE_FONT_KEY, fontValue);
  saveDocumentDraft(true);
}

function loadDocFont() {
  const saved = localStorage.getItem(STORAGE_FONT_KEY);
  const select = document.getElementById("font-select");
  if (saved) {
    currentDocFont = saved;
    if (select) select.value = saved;
  }
}

function changeDocFontSize(pxVal) {
  const size = Math.max(8, Math.min(72, Number(pxVal) || 16));
  window.currentDocFontSize = size;
  localStorage.setItem("scs-editor-font-size-v1", String(size));

  const target = focusEditableWithoutLosingTableSelection();
  const sel = window.getSelection();

  if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
    const range = sel.getRangeAt(0);
    const span = document.createElement("span");
    span.style.fontSize = `${size}px`;
    try {
      range.surroundContents(span);
    } catch {
      const frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);
    }
    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(span);
    sel.addRange(newRange);
  } else {
    target.style.fontSize = `${size}px`;
  }
  saveDocumentDraft(true);
}

function applyTextColor(color) {
  focusEditableWithoutLosingTableSelection();
  document.execCommand("foreColor", false, color);
  saveDocumentDraft(true);
}

function applyTextHighlight(color) {
  focusEditableWithoutLosingTableSelection();
  document.execCommand("hiliteColor", false, color);
  saveDocumentDraft(true);
}

function clearTextHighlight() {
  focusEditableWithoutLosingTableSelection();
  document.execCommand("hiliteColor", false, "transparent");
  saveDocumentDraft(true);
}

function applyLineHeight(val) {
  const num = parseFloat(String(val).replace(",", "."));
  if (!Number.isFinite(num) || num < 0.7 || num > 5) return;
  const lh = String(Math.round(num * 100) / 100);
  window.currentLineHeight = lh;
  localStorage.setItem("scs-editor-line-height-v1", lh);

  const page = getActivePage();
  const sel = window.getSelection();
  let range = null;

  if (sel && sel.rangeCount > 0 && page && page.contains(sel.getRangeAt(0).commonAncestorContainer)) {
    range = sel.getRangeAt(0);
  } else if (savedRange && page && page.contains(savedRange.commonAncestorContainer)) {
    range = savedRange;
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }
  if (!range || !page) return;

  const BLOCK_SEL = "p, div, h1, h2, h3, h4, h5, h6, blockquote, li, td, th, .doc-table-title";

  // 1. Если есть выделенный фрагмент — применяем межстрочный интервал ТОЛЬКО к нему (не меняя весь лист!)
  if (!range.isCollapsed) {
    const intersectedBlocks = Array.from(page.querySelectorAll(BLOCK_SEL)).filter((el) => {
      if (el.classList.contains("doc-table-wrap") || el.classList.contains("doc-table-tools") || el.classList.contains("resizable-media")) return false;
      try { return range.intersectsNode(el); } catch { return false; }
    });
    // Берём только листовые блоки (не контейнеры, содержащие другие пересечённые блоки)
    const leafBlocks = intersectedBlocks.filter(
      el => !intersectedBlocks.some(other => other !== el && el.contains(other))
    );

    // Проверяем, выделен ли ровно фрагмент ВНУТРИ одного блока (или голый текст прямо в листе)
    if (leafBlocks.length === 0) {
      // Выделен сырой текст прямо внутри .word-sheet — оборачиваем ТОЛЬКО выделенное в отдельный блок
      const wrapper = document.createElement("div");
      wrapper.className = "scs-lh-block";
      wrapper.style.lineHeight = lh;
      const frag = range.extractContents();
      wrapper.appendChild(frag);
      range.insertNode(wrapper);
      const newRange = document.createRange();
      newRange.selectNodeContents(wrapper);
      if (sel) { sel.removeAllRanges(); sel.addRange(newRange); }
      savedRange = newRange.cloneRange();
    } else if (leafBlocks.length === 1) {
      const blk = leafBlocks[0];
      const blkText = (blk.textContent || "").trim();
      const selText = range.toString().trim();
      if (selText.length > 0 && selText.length < blkText.length && !blk.matches("td, th, li")) {
        // Выделена часть одного абзаца — оборачиваем выделенный кусок в собственный блок с тонким интервалом
        const wrapper = document.createElement("div");
        wrapper.className = "scs-lh-block";
        wrapper.style.lineHeight = lh;
        const frag = range.extractContents();
        wrapper.appendChild(frag);
        range.insertNode(wrapper);
        const newRange = document.createRange();
        newRange.selectNodeContents(wrapper);
        if (sel) { sel.removeAllRanges(); sel.addRange(newRange); }
        savedRange = newRange.cloneRange();
      } else {
        blk.style.lineHeight = lh;
        savedRange = range.cloneRange();
      }
    } else {
      leafBlocks.forEach(blk => { blk.style.lineHeight = lh; });
      savedRange = range.cloneRange();
    }
  } else {
    // 2. Курсор без выделения — применяем только к текущему абзацу (никогда не ко всему .word-sheet!)
    let node = range.startContainer;
    let el = node.nodeType === 3 ? node.parentElement : node;
    const block = el?.closest?.(BLOCK_SEL);
    if (block && block !== page && page.contains(block)) {
      block.style.lineHeight = lh;
    } else if (node.nodeType === 3 && node.parentNode === page) {
      // Курсор стоит в сыром тексте прямо в .word-sheet — оборачиваем только этот текстовый узел
      const off = range.startOffset;
      const wrapper = document.createElement("div");
      wrapper.className = "scs-lh-block";
      wrapper.style.lineHeight = lh;
      page.insertBefore(wrapper, node);
      wrapper.appendChild(node);
      const newRange = document.createRange();
      newRange.setStart(node, Math.min(off, node.nodeValue.length));
      newRange.collapse(true);
      if (sel) { sel.removeAllRanges(); sel.addRange(newRange); }
      savedRange = newRange.cloneRange();
    } else {
      const wrapper = document.createElement("div");
      wrapper.className = "scs-lh-block";
      wrapper.style.lineHeight = lh;
      const zwsp = document.createTextNode("\u200B");
      wrapper.appendChild(zwsp);
      range.insertNode(wrapper);
      const newRange = document.createRange();
      newRange.setStart(zwsp, 1);
      newRange.collapse(true);
      if (sel) { sel.removeAllRanges(); sel.addRange(newRange); }
      savedRange = newRange.cloneRange();
    }
  }

  // Пересчитываем пагинацию, если изменение интервала вызвало переполнение или освободило место
  if (isSheetOverflowing(page)) checkPageOverflowAndCreateNext(page);
  else pullContentUpFromNextSheet(page);
  saveDocumentDraft(true);
}

/* === Табуляция и обратный таб (с учётом настройки из «Режима разработчика») === */
function getTabSpacesCount() {
  if (typeof window.currentTabSpaces === "number") return window.currentTabSpaces;
  if (typeof window.loadTabSizeSetting === "function") {
    window.currentTabSpaces = window.loadTabSizeSetting();
    return window.currentTabSpaces;
  }
  return 4;
}

function insertTabIndent() {
  focusEditableWithoutLosingTableSelection();
  const count = getTabSpacesCount();
  document.execCommand("insertText", false, "\u00A0".repeat(count));
  saveDocumentDraft(true);
}

function removeTabIndent() {
  focusEditableWithoutLosingTableSelection();
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;

  const range = sel.getRangeAt(0);
  let node = range.startContainer;
  let offset = range.startOffset;
  const maxRemove = getTabSpacesCount();

  if (node.nodeType === 3 && offset > 0) {
    const textBefore = node.nodeValue.slice(0, offset);
    const match = textBefore.match(/[\u00A0 ]+$/);
    if (match) {
      const removeLen = Math.min(maxRemove, match[0].length);
      const delRange = document.createRange();
      delRange.setStart(node, offset - removeLen);
      delRange.setEnd(node, offset);
      delRange.deleteContents();
      saveDocumentDraft(true);
      return;
    }
  }

  const block = (node.nodeType === 1 ? node : node.parentElement)?.closest?.("p, div, h1, h2, h3, blockquote, td, th, .doc-table-title");
  if (block && block.firstChild && block.firstChild.nodeType === 3) {
    const firstText = block.firstChild.nodeValue;
    const match = firstText.match(/^[\u00A0 ]+/);
    if (match) {
      const removeLen = Math.min(maxRemove, match[0].length);
      block.firstChild.nodeValue = firstText.slice(removeLen);
      saveDocumentDraft(true);
    }
  }
}

document.addEventListener("keydown", (e) => {
  if (e.key !== "Tab") return;
  const target = e.target;
  if (!target || !target.closest || !target.closest(".word-sheet")) return;
  if (target.closest(".doc-table") || target.closest("li")) return;

  e.preventDefault();
  if (e.shiftKey) removeTabIndent();
  else insertTabIndent();
});

function toggleFirstLineIndent() {
  const target = getActiveEditableTarget();
  const sel = window.getSelection();
  let block = null;
  if (sel && sel.rangeCount > 0) {
    let n = sel.anchorNode;
    if (n && n.nodeType === 3) n = n.parentElement;
    block = n?.closest?.("p, h1, h2, h3, blockquote, td, th, .doc-table-title, div");
  }
  const el = block && target.contains(block) ? block : target;
  const isIndented = el.style.textIndent && el.style.textIndent !== "0px";
  el.style.textIndent = isIndented ? "" : "1.25cm";
  window.currentFirstLineIndent = !isIndented;

  const btn = document.getElementById("first-line-indent-btn");
  if (btn) btn.classList.toggle("active", window.currentFirstLineIndent);
  saveDocumentDraft(true);
}

function execFormat(command, value = null) {
  const target = focusEditableWithoutLosingTableSelection();

  if (command === "formatBlock" && value) {
    const t = value.toLowerCase();
    const sel = window.getSelection();
    const node = sel && sel.rangeCount > 0 ? sel.anchorNode : null;
    const el = node ? (node.nodeType === 1 ? node : node.parentElement) : null;

    if (t === "blockquote") {
      const bq = el?.closest?.("blockquote");
      if (bq && target.contains(bq)) {
        document.execCommand("outdent", false, null);
        if (el.closest("blockquote") && target.contains(el.closest("blockquote"))) {
          const p = document.createElement("p");
          p.innerHTML = bq.innerHTML || "<br>";
          bq.replaceWith(p);
        }
        updateFormatToolbarState(); updateStats(); return;
      }
    }
    if (t === "h2") {
      const h2 = el?.closest?.("h2");
      if (h2 && target.contains(h2)) {
        document.execCommand("formatBlock", false, "P");
        updateFormatToolbarState(); updateStats(); return;
      }
    }
    document.execCommand("formatBlock", false, value);
  } else {
    document.execCommand(command, false, value);
  }
  updateFormatToolbarState(); updateStats();
  saveDocumentDraft(true);
}

function updateFormatToolbarState() {
  const setActive = (fmt, isActive) => {
    const btn = document.querySelector(`.toolbar .tool-btn[data-fmt="${fmt}"]`);
    if (btn) btn.classList.toggle("active", Boolean(isActive));
  };
  try {
    setActive("bold", document.queryCommandState("bold"));
    setActive("italic", document.queryCommandState("italic"));
    setActive("underline", document.queryCommandState("underline"));
    setActive("ul", document.queryCommandState("insertUnorderedList"));
    setActive("ol", document.queryCommandState("insertOrderedList"));
    setActive("align-left", document.queryCommandState("justifyLeft"));
    setActive("align-center", document.queryCommandState("justifyCenter"));
    setActive("align-right", document.queryCommandState("justifyRight"));
    setActive("align-justify", document.queryCommandState("justifyFull"));
    const block = (document.queryCommandValue("formatBlock") || "").toLowerCase();
    setActive("h2", block === "h2");
    setActive("blockquote", block === "blockquote");

    // Синхронизируем отображение межстрочного интервала с текущим абзацем под курсором
    const lhInp = document.getElementById("line-height-input");
    if (lhInp && document.activeElement !== lhInp) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        let n = sel.anchorNode;
        if (n && n.nodeType === 3) n = n.parentElement;
        const blk = n?.closest?.("p, div, h1, h2, h3, h4, h5, h6, blockquote, li, td, th");
        if (blk && blk.style && blk.style.lineHeight) {
          const parsed = parseFloat(blk.style.lineHeight);
          if (Number.isFinite(parsed)) lhInp.value = String(parsed);
        } else if (blk) {
          const cs = getComputedStyle(blk);
          const fs = parseFloat(cs.fontSize) || 16;
          const lhPx = parseFloat(cs.lineHeight);
          if (Number.isFinite(lhPx) && fs > 0) {
            lhInp.value = String(Math.round((lhPx / fs) * 100) / 100);
          }
        }
      }
    }
  } catch {}
}

document.addEventListener("selectionchange", updateFormatToolbarState);

/* === Режим макета === */
function applyWorkspaceLayout(cfg) {
  currentLayout = {
    pdfWidth: Math.max(180, Math.min(600, Number(cfg.pdfWidth) || DEFAULT_LAYOUT.pdfWidth)),
    aiWidth: Math.max(180, Math.min(680, Number(cfg.aiWidth) || DEFAULT_LAYOUT.aiWidth)),
    presetsWidth: Math.max(180, Math.min(680, Number(cfg.presetsWidth) || DEFAULT_LAYOUT.presetsWidth))
  };
  const root = document.documentElement;
  root.style.setProperty("--pdf-width", `${currentLayout.pdfWidth}px`);
  root.style.setProperty("--ai-width", `${currentLayout.aiWidth}px`);
  root.style.setProperty("--presets-width", `${currentLayout.presetsWidth}px`);

  const aiBadge = document.getElementById("badge-ai-width");
  const prBadge = document.getElementById("badge-presets-width");
  if (aiBadge) aiBadge.textContent = `${Math.round(currentLayout.aiWidth)}px`;
  if (prBadge) prBadge.textContent = `${Math.round(currentLayout.presetsWidth)}px`;
  if (typeof window.refreshRulers === "function") window.refreshRulers();
}

function loadWorkspaceLayout() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_LAYOUT_KEY) || "null");
    applyWorkspaceLayout({ ...DEFAULT_LAYOUT, ...(saved || {}) });
  } catch {
    applyWorkspaceLayout(DEFAULT_LAYOUT);
  }
}

function toggleLayoutEditMode(forceState) {
  layoutEditMode = typeof forceState === "boolean" ? forceState : !layoutEditMode;
  document.body.classList.toggle("layout-edit-mode", layoutEditMode);
  document.getElementById("layout-mode-banner")?.classList.toggle("hidden", !layoutEditMode);
  document.getElementById("btn-layout-mode")?.classList.toggle("active", layoutEditMode);
  if (layoutEditMode) showToast("Режим макета: тяните левый или правый край панелей");
}

function resetWorkspaceLayout() {
  localStorage.removeItem(STORAGE_LAYOUT_KEY);
  applyWorkspaceLayout(DEFAULT_LAYOUT);
  showToast("Рабочее место сброшено по умолчанию");
}

let activePanelDrag = null;
let activeMediaDrag = null;

document.querySelectorAll(".panel-resize-handle").forEach(handle => {
  handle.addEventListener("mousedown", (e) => {
    if (!layoutEditMode) return;
    e.preventDefault();
    const panel = handle.dataset.panel;
    let startWidth = currentLayout.aiWidth;
    if (panel === "pdf-right") startWidth = currentLayout.pdfWidth;
    else if (panel.startsWith("presets")) startWidth = currentLayout.presetsWidth;

    activePanelDrag = { panel, handle, startX: e.clientX, startWidth };
    handle.classList.add("dragging");
    document.body.classList.add("is-resizing-panel");
  });
});

document.addEventListener("mousemove", (e) => {
  if (activePanelDrag) {
    const dx = e.clientX - activePanelDrag.startX;
    if (activePanelDrag.panel === "ai-right") applyWorkspaceLayout({ ...currentLayout, aiWidth: activePanelDrag.startWidth + dx });
    else if (activePanelDrag.panel === "ai-left") applyWorkspaceLayout({ ...currentLayout, aiWidth: activePanelDrag.startWidth - dx });
    else if (activePanelDrag.panel === "presets-left") applyWorkspaceLayout({ ...currentLayout, presetsWidth: activePanelDrag.startWidth - dx });
    else if (activePanelDrag.panel === "presets-right") applyWorkspaceLayout({ ...currentLayout, presetsWidth: activePanelDrag.startWidth + dx });
    return;
  }

  if (activeMediaDrag) {
    const dx = e.clientX - activeMediaDrag.startX;
    const dy = e.clientY - activeMediaDrag.startY;
    const dir = activeMediaDrag.dir || "se";
    let newW = activeMediaDrag.startWidth;
    let newH = activeMediaDrag.startHeight;

    if (dir.includes("e")) newW = activeMediaDrag.startWidth + dx;
    if (dir.includes("w")) newW = activeMediaDrag.startWidth - dx;
    if (dir.includes("s")) newH = activeMediaDrag.startHeight + dy;
    if (dir.includes("n")) newH = activeMediaDrag.startHeight - dy;

    // При зажатом Shift на углах сохраняем пропорции; иначе — полностью свободное растягивание в любые стороны
    if (e.shiftKey && dir.length === 2 && activeMediaDrag.aspect > 0) {
      if (Math.abs(dx) >= Math.abs(dy)) {
        newH = newW / activeMediaDrag.aspect;
      } else {
        newW = newH * activeMediaDrag.aspect;
      }
    }

    newW = Math.max(40, Math.min(activeMediaDrag.maxWidth, newW));
    newH = Math.max(30, Math.min(1200, newH));

    activeMediaDrag.wrap.style.width = `${Math.round(newW)}px`;
    activeMediaDrag.wrap.style.height = `${Math.round(newH)}px`;
    return;
  }

  if (tableResizeState) {
    if (tableResizeState.type === "col") {
      const newW = Math.max(50, Math.round(tableResizeState.startWidth + (e.clientX - tableResizeState.startX)));
      Array.from(tableResizeState.table.rows).forEach(r => {
        const targetCell = r.cells[tableResizeState.colIndex];
        if (targetCell) targetCell.style.width = `${newW}px`;
      });
    } else if (tableResizeState.type === "row") {
      const newH = Math.max(26, Math.round(tableResizeState.startHeight + (e.clientY - tableResizeState.startY)));
      tableResizeState.row.style.height = `${newH}px`;
      Array.from(tableResizeState.row.cells).forEach(c => {
        c.style.height = `${newH}px`;
      });
    }
  }
});

document.addEventListener("mouseup", () => {
  if (activePanelDrag) {
    activePanelDrag.handle.classList.remove("dragging");
    document.body.classList.remove("is-resizing-panel");
    localStorage.setItem(STORAGE_LAYOUT_KEY, JSON.stringify(currentLayout));
    activePanelDrag = null;
  }
  if (activeMediaDrag) {
    activeMediaDrag.wrap.classList.remove("resizing");
    activeMediaDrag = null;
    saveDocumentDraft(true);
  }
  if (tableResizeState) {
    tableResizeState.handle.classList.remove("dragging");
    document.body.classList.remove("is-resizing-table-col", "is-resizing-table-row");
    tableResizeState = null;
    saveDocumentDraft(true);
  }
});

/* === Картинки (свободное растягивание за все 8 сторон и углов) === */
const MEDIA_RESIZE_DIRS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

function attachMediaHandles(wrap) {
  if (!wrap) return;
  wrap.querySelectorAll(".media-resize-handle").forEach(el => el.remove());
  MEDIA_RESIZE_DIRS.forEach((dir) => {
    const handle = document.createElement("div");
    handle.className = `media-resize-handle dir-${dir}`;
    handle.dataset.resizeDir = dir;
    handle.title = "Тяните в любую сторону (Shift — пропорционально)";
    wrap.appendChild(handle);
  });
}

function buildResizableImage(src, alt = "Изображение", initialWidth = 460) {
  const wrap = document.createElement("div");
  wrap.className = "resizable-media";
  wrap.contentEditable = "false";
  wrap.style.width = `${initialWidth}px`;

  const img = document.createElement("img");
  img.src = src;
  img.alt = alt;

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "media-delete-btn";
  delBtn.title = "Удалить";
  delBtn.innerHTML = "&times;";

  wrap.appendChild(img);
  wrap.appendChild(delBtn);
  attachMediaHandles(wrap);
  return wrap;
}

function normalizePageMedia(sheet) {
  const looseImgs = Array.from(sheet.querySelectorAll("img")).filter(img => !img.closest(".resizable-media"));
  for (const img of looseImgs) {
    img.replaceWith(buildResizableImage(img.src, img.alt || "Изображение", 460));
  }
  sheet.querySelectorAll(".resizable-media").forEach(wrap => {
    wrap.contentEditable = "false";
    if (!wrap.querySelector(".media-delete-btn")) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "media-delete-btn";
      delBtn.title = "Удалить";
      delBtn.innerHTML = "&times;";
      wrap.appendChild(delBtn);
    }
    if (wrap.querySelectorAll(".media-resize-handle").length !== MEDIA_RESIZE_DIRS.length) {
      attachMediaHandles(wrap);
    }
  });
}

pagesStackEl.addEventListener("mousedown", (e) => {
  const colResizer = e.target.closest(".tbl-col-resizer");
  const rowResizer = e.target.closest(".tbl-row-resizer");
  if (colResizer || rowResizer) {
    e.preventDefault();
    e.stopPropagation();
    const cell = (colResizer || rowResizer).parentElement;
    const row = cell.parentElement;
    const table = cell.closest(".doc-table");
    const wrap = cell.closest(".doc-table-wrap");
    if (!cell || !row || !table || !wrap) return;
    setActiveTable(wrap);

    if (colResizer) {
      colResizer.classList.add("dragging");
      document.body.classList.add("is-resizing-table-col");
      tableResizeState = {
        type: "col",
        handle: colResizer,
        table,
        colIndex: cell.cellIndex,
        startX: e.clientX,
        startWidth: cell.getBoundingClientRect().width
      };
    } else {
      rowResizer.classList.add("dragging");
      document.body.classList.add("is-resizing-table-row");
      tableResizeState = {
        type: "row",
        handle: rowResizer,
        row,
        startY: e.clientY,
        startHeight: row.getBoundingClientRect().height
      };
    }
    return;
  }

  const tblWrap = e.target.closest(".doc-table-wrap");
  if (tblWrap) {
    ensureTableStructure(tblWrap);
    setActiveTable(tblWrap);
  }

  const handle = e.target.closest(".media-resize-handle");
  if (handle) {
    e.preventDefault();
    e.stopPropagation();
    const wrap = handle.closest(".resizable-media");
    const sheet = wrap?.closest(".word-sheet");
    if (!wrap || !sheet) return;
    const cs = window.getComputedStyle(sheet);
    const maxWidth = sheet.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const rect = wrap.getBoundingClientRect();
    wrap.classList.add("resizing");
    activeMediaDrag = {
      wrap,
      dir: handle.dataset.resizeDir || "se",
      startX: e.clientX,
      startY: e.clientY,
      startWidth: rect.width,
      startHeight: rect.height,
      aspect: rect.height > 0 ? rect.width / rect.height : 1,
      maxWidth: Math.max(160, maxWidth),
      isEmbed: wrap.classList.contains("embed-media")
    };
    return;
  }

  const mathEl = e.target.closest(".doc-math");
  if (mathEl && !mathEl.classList.contains("editing") && !mathEl.classList.contains("latex-mode")) {
    e.preventDefault();
    e.stopPropagation();
    activePageEl = mathEl.closest(".word-sheet") || activePageEl;
    openInlineEditor(mathEl);
  }
}, true);

pagesStackEl.addEventListener("click", (e) => {
  const delMedia = e.target.closest(".media-delete-btn");
  if (delMedia) {
    e.preventDefault();
    e.stopPropagation();
    delMedia.closest(".resizable-media")?.remove();
    updateStats();
    saveDocumentDraft(true);
    return;
  }
  const tblBtn = e.target.closest("[data-tbl-act]");
  if (tblBtn) {
    e.preventDefault();
    e.stopPropagation();
    handleTableAction(tblBtn.closest(".doc-table-wrap"), tblBtn.dataset.tblAct);
  }
});

/* === Таблицы (конструктор с заполнением, импортом Excel, границами и скрытием панели вне фокуса) === */
let tableModalData = { headers: [], rows: [] };

function readTableModalGridIntoState() {
  const wrap = document.getElementById("table-modal-grid-wrap");
  if (!wrap) return;
  const ths = Array.from(wrap.querySelectorAll("thead th"));
  if (ths.length) {
    tableModalData.headers = ths.map(th => th.textContent || "");
  }
  const trs = Array.from(wrap.querySelectorAll("tbody tr"));
  if (trs.length) {
    tableModalData.rows = trs.map(tr => Array.from(tr.cells).map(td => td.textContent || ""));
  }
}

function renderTableModalGrid() {
  const wrap = document.getElementById("table-modal-grid-wrap");
  if (!wrap) return;
  const rows = Math.max(1, Math.min(50, parseInt(document.getElementById("table-rows-input")?.value, 10) || 3));
  const cols = Math.max(1, Math.min(20, parseInt(document.getElementById("table-cols-input")?.value, 10) || 3));
  const withHeader = document.getElementById("table-header-check")?.checked ?? true;

  let theadHtml = "";
  if (withHeader) {
    const ths = Array.from({ length: cols }, (_, c) => {
      const val = tableModalData.headers[c] !== undefined ? tableModalData.headers[c] : `Колонка ${c + 1}`;
      return `<th contenteditable="true" data-r="-1" data-c="${c}">${escapeHtml(val)}</th>`;
    }).join("");
    theadHtml = `<thead><tr>${ths}</tr></thead>`;
  }

  const bodyHtml = Array.from({ length: rows }, (_, r) => {
    const tds = Array.from({ length: cols }, (_, c) => {
      const val = (tableModalData.rows[r] && tableModalData.rows[r][c] !== undefined) ? tableModalData.rows[r][c] : "";
      return `<td contenteditable="true" data-r="${r}" data-c="${c}">${escapeHtml(val)}</td>`;
    }).join("");
    return `<tr>${tds}</tr>`;
  }).join("");

  wrap.innerHTML = `<table class="table-modal-grid">${theadHtml}<tbody>${bodyHtml}</tbody></table>`;

  // Поддержка прямой вставки из Excel (Ctrl+V с табуляцией) в любую ячейку сетки
  const tbl = wrap.querySelector("table");
  if (tbl) {
    tbl.addEventListener("paste", (e) => {
      const text = e.clipboardData?.getData("text/plain") || "";
      if (!text.includes("\t") && !text.includes("\n")) return;
      if (typeof window.parseTabularText !== "function") return;
      const matrix = window.parseTabularText(text);
      if (!matrix.length) return;
      e.preventDefault();
      loadMatrixIntoTableModal(matrix, false);
      showToast(`Импортировано из буфера: ${matrix.length} × ${matrix[0].length}`);
    });
  }
}

function loadMatrixIntoTableModal(matrix, treatFirstRowAsHeader = true) {
  if (!Array.isArray(matrix) || !matrix.length) return;
  const maxCols = Math.min(20, Math.max(1, matrix.reduce((m, r) => Math.max(m, r.length), 1)));
  const withHeader = treatFirstRowAsHeader && matrix.length > 1;
  const headerChk = document.getElementById("table-header-check");
  if (headerChk) headerChk.checked = withHeader;

  if (withHeader) {
    tableModalData.headers = matrix[0].slice(0, maxCols);
    tableModalData.rows = matrix.slice(1, 51).map(r => r.slice(0, maxCols));
  } else {
    tableModalData.headers = Array.from({ length: maxCols }, (_, c) => `Колонка ${c + 1}`);
    tableModalData.rows = matrix.slice(0, 50).map(r => r.slice(0, maxCols));
  }

  document.getElementById("table-rows-input").value = Math.max(1, tableModalData.rows.length);
  document.getElementById("table-cols-input").value = maxCols;
  renderTableModalGrid();
}

window.toggleTableModalTitleField = function () {
  const show = document.getElementById("table-show-title-check")?.checked ?? true;
  const pane = document.getElementById("table-title-pane");
  if (pane) pane.classList.toggle("hidden", !show);
};

window.onTableModalParamsChange = function () {
  readTableModalGridIntoState();
  renderTableModalGrid();
};

window.clearTableModalGrid = function () {
  tableModalData = { headers: [], rows: [] };
  renderTableModalGrid();
};

window.handleTableExcelFileInput = async function (e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    if (typeof window.parseExcelOrCsvFile !== "function") throw new Error("Парсер Excel не загружен");
    const matrix = await window.parseExcelOrCsvFile(file);
    if (!matrix.length) throw new Error("Файл не содержит данных таблицы");
    loadMatrixIntoTableModal(matrix, true);
    showToast(`Загружено из ${file.name}: ${matrix.length} строк × ${matrix[0].length} столбцов`);
  } catch (err) {
    showToast(err.message || "Не удалось импортировать файл Excel");
  } finally {
    e.target.value = "";
  }
};

function openTableModal(presetRows, presetCols) {
  saveSelection();
  const titleEl = document.getElementById("table-title-input");
  if (titleEl) titleEl.value = "";
  const showTitleEl = document.getElementById("table-show-title-check");
  if (showTitleEl) showTitleEl.checked = true;
  window.toggleTableModalTitleField();

  if (presetRows) document.getElementById("table-rows-input").value = presetRows;
  if (presetCols) document.getElementById("table-cols-input").value = presetCols;
  tableModalData = { headers: [], rows: [] };
  renderTableModalGrid();

  document.getElementById("table-modal").classList.remove("hidden");
  setTimeout(() => titleEl?.focus(), 40);
}

function quickInsertTable(rows, cols) {
  // При создании таблицы всегда открываем окно конструктора с предзаполненным размером
  openTableModal(rows, cols);
}

function setActiveTable(wrap) {
  if (window.activeTableWrap && window.activeTableWrap !== wrap) {
    window.activeTableWrap.classList.remove("is-active");
  }
  window.activeTableWrap = wrap || null;
  if (wrap) wrap.classList.add("is-active");
  if (activeRibbonId === "tables") switchRibbonTab("tables");
}

function clearActiveTable() {
  if (window.activeTableWrap) {
    window.activeTableWrap.classList.remove("is-active");
    window.activeTableWrap = null;
    if (activeRibbonId === "tables") switchRibbonTab("tables");
  }
}

function attachTableResizers(wrap) {
  if (!wrap) return;
  const table = wrap.querySelector(".doc-table");
  if (!table) return;
  table.querySelectorAll(".tbl-col-resizer, .tbl-row-resizer").forEach(el => el.remove());

  Array.from(table.rows).forEach((row) => {
    Array.from(row.cells).forEach((cell) => {
      const colHandle = document.createElement("div");
      colHandle.className = "tbl-col-resizer";
      colHandle.contentEditable = "false";
      colHandle.title = "Потяните, чтобы изменить ширину столбца";
      cell.appendChild(colHandle);

      const rowHandle = document.createElement("div");
      rowHandle.className = "tbl-row-resizer";
      rowHandle.contentEditable = "false";
      rowHandle.title = "Потяните, чтобы изменить высоту строки";
      cell.appendChild(rowHandle);
    });
  });
}

function ensureTableStructure(wrap) {
  if (!wrap) return;
  if (wrap.dataset.noTitle !== "1" && !wrap.querySelector(".doc-table-title")) {
    const titleDiv = document.createElement("div");
    titleDiv.className = "doc-table-title";
    titleDiv.contentEditable = "true";
    titleDiv.dataset.placeholder = "Название таблицы…";
    const tools = wrap.querySelector(".doc-table-tools");
    if (tools) tools.after(titleDiv);
    else wrap.prepend(titleDiv);
  }
  attachTableResizers(wrap);
}

function confirmInsertTable() {
  readTableModalGridIntoState();
  const rows = Math.max(1, Math.min(50, parseInt(document.getElementById("table-rows-input").value, 10) || 3));
  const cols = Math.max(1, Math.min(20, parseInt(document.getElementById("table-cols-input").value, 10) || 3));
  const withHeader = document.getElementById("table-header-check")?.checked ?? true;
  const isStriped = document.getElementById("table-striped-check")?.checked ?? false;
  const showTitle = document.getElementById("table-show-title-check")?.checked ?? true;
  const titleText = showTitle ? (document.getElementById("table-title-input")?.value || "").trim() : "";

  const borderScope = document.getElementById("table-border-scope")?.value || "all";
  const borderStyle = document.getElementById("table-border-style")?.value || "solid";
  const borderWidth = parseInt(document.getElementById("table-border-width")?.value, 10) || 1;
  const borderColor = document.getElementById("table-border-color")?.value || "#475569";

  closeModal("table-modal");
  if (activeTabId !== "document") switchTab("document");

  const wrap = document.createElement("div");
  wrap.className = "doc-table-wrap" + (isStriped ? " is-striped" : "");
  wrap.contentEditable = "false";
  if (!showTitle) wrap.dataset.noTitle = "1";
  wrap.dataset.borderScope = borderScope;
  wrap.style.setProperty("--tbl-border-style", borderStyle);
  wrap.style.setProperty("--tbl-border-width", `${borderWidth}px`);
  wrap.style.setProperty("--tbl-border-color", borderColor);

  let theadHtml = "";
  if (withHeader) {
    const ths = Array.from({ length: cols }, (_, c) => {
      const val = tableModalData.headers[c] !== undefined ? tableModalData.headers[c] : `Колонка ${c + 1}`;
      return `<th contenteditable="true">${escapeHtml(val)}</th>`;
    }).join("");
    theadHtml = `<thead><tr>${ths}</tr></thead>`;
  }
  const bodyRows = Array.from({ length: rows }, (_, r) => {
    const tds = Array.from({ length: cols }, (_, c) => {
      const val = (tableModalData.rows[r] && tableModalData.rows[r][c] !== undefined) ? tableModalData.rows[r][c] : "";
      return `<td contenteditable="true">${escapeHtml(val)}</td>`;
    }).join("");
    return `<tr>${tds}</tr>`;
  }).join("");

  const titleHtml = showTitle
    ? `<div class="doc-table-title" contenteditable="true" data-placeholder="Название таблицы…">${escapeHtml(titleText)}</div>`
    : "";

  wrap.innerHTML = `
    <div class="doc-table-tools">
      <button type="button" data-tbl-act="add-row">+ Строка</button>
      <button type="button" data-tbl-act="del-row">− Строка</button>
      <button type="button" data-tbl-act="add-col">+ Столбец</button>
      <button type="button" data-tbl-act="del-col">− Столбец</button>
      <button type="button" data-tbl-act="toggle-header">Заголовок</button>
      <button type="button" data-tbl-act="toggle-title">Название</button>
      <button type="button" data-tbl-act="del-tbl" class="danger">Удалить</button>
    </div>
    ${titleHtml}
    <table class="doc-table">${theadHtml}<tbody>${bodyRows}</tbody></table>
  `;

  insertNodeAtCursor(wrap);
  ensureCursorAfterMedia(wrap);
  attachTableResizers(wrap);
  const hostSheet = wrap.closest(".word-sheet");
  if (hostSheet) checkPageOverflowAndCreateNext(hostSheet);
  setActiveTable(wrap);
  switchRibbonTab("tables");
  const firstCell = wrap.querySelector("tbody td, thead th");
  if (firstCell) {
    firstCell.focus();
    const sel = window.getSelection();
    if (sel) {
      const r = document.createRange();
      r.selectNodeContents(firstCell);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
      savedRange = r.cloneRange();
    }
  }
  updateStats();
  saveDocumentDraft(true);
  showToast("Таблица вставлена — кликните вне неё, чтобы скрыть панель управления");
}

function handleTableAction(wrap, act) {
  if (!wrap) return;
  const table = wrap.querySelector(".doc-table");
  if (!table) return;
  const tbody = table.querySelector("tbody");
  const theadRow = table.querySelector("thead tr");

  const hostSheet = wrap.closest(".word-sheet");
  if (act === "del-tbl") {
    if (window.activeTableWrap === wrap) clearActiveTable();
    wrap.remove();
    if (hostSheet) pullContentUpFromNextSheet(hostSheet);
  } else if (act === "toggle-title") {
    const existing = wrap.querySelector(".doc-table-title");
    if (existing) {
      existing.remove();
      wrap.dataset.noTitle = "1";
    } else {
      delete wrap.dataset.noTitle;
      const titleDiv = document.createElement("div");
      titleDiv.className = "doc-table-title";
      titleDiv.contentEditable = "true";
      titleDiv.dataset.placeholder = "Название таблицы…";
      const tools = wrap.querySelector(".doc-table-tools");
      if (tools) tools.after(titleDiv);
      else wrap.prepend(titleDiv);
      titleDiv.focus();
    }
  } else if (act === "toggle-header") {
    const existingThead = table.querySelector("thead");
    if (existingThead) {
      existingThead.remove();
    } else {
      const colCount = tbody?.rows[0]?.cells.length || 3;
      const thead = document.createElement("thead");
      const tr = document.createElement("tr");
      for (let c = 0; c < colCount; c++) {
        const th = document.createElement("th");
        th.contentEditable = "true";
        th.textContent = `Колонка ${c + 1}`;
        tr.appendChild(th);
      }
      thead.appendChild(tr);
      table.prepend(thead);
    }
    attachTableResizers(wrap);
  } else if (act === "add-row" && tbody) {
    const colCount = tbody.rows[0]?.cells.length || theadRow?.cells.length || 3;
    const tr = document.createElement("tr");
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement("td");
      td.contentEditable = "true";
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
    attachTableResizers(wrap);
    if (hostSheet) checkPageOverflowAndCreateNext(hostSheet);
    tr.cells[0]?.focus();
  } else if (act === "del-row" && tbody && tbody.rows.length > 1) {
    tbody.deleteRow(tbody.rows.length - 1);
    if (hostSheet) pullContentUpFromNextSheet(hostSheet);
  } else if (act === "add-col") {
    if (theadRow) {
      const th = document.createElement("th");
      th.contentEditable = "true";
      th.textContent = `Колонка ${theadRow.cells.length + 1}`;
      theadRow.appendChild(th);
    }
    Array.from(tbody.rows).forEach(row => {
      const td = document.createElement("td");
      td.contentEditable = "true";
      row.appendChild(td);
    });
    attachTableResizers(wrap);
  } else if (act === "del-col") {
    const colCount = tbody.rows[0]?.cells.length || 0;
    if (colCount > 1) {
      if (theadRow && theadRow.cells.length > 1) theadRow.deleteCell(theadRow.cells.length - 1);
      Array.from(tbody.rows).forEach(row => {
        if (row.cells.length > 1) row.deleteCell(row.cells.length - 1);
      });
    }
  }

  if (activeRibbonId === "tables") switchRibbonTab("tables");
  updateStats();
  saveDocumentDraft(true);
}

function tableActionActive(act) {
  if (!window.activeTableWrap) return showToast("Сначала кликните внутрь таблицы");
  const wrap = window.activeTableWrap;
  handleTableAction(wrap, act);
  if (act !== "del-tbl" && document.body.contains(wrap)) setActiveTable(wrap);
}

function toggleActiveTableHeader() {
  if (!window.activeTableWrap) return showToast("Сначала кликните внутрь таблицы");
  const wrap = window.activeTableWrap;
  handleTableAction(wrap, "toggle-header");
  if (document.body.contains(wrap)) setActiveTable(wrap);
}

function toggleActiveTableTitle() {
  if (!window.activeTableWrap) return showToast("Сначала кликните внутрь таблицы");
  const wrap = window.activeTableWrap;
  handleTableAction(wrap, "toggle-title");
  if (document.body.contains(wrap)) setActiveTable(wrap);
}

function updateActiveTableBorder(prop, val) {
  if (!window.activeTableWrap) return showToast("Сначала кликните внутрь таблицы");
  const wrap = window.activeTableWrap;
  if (prop === "scope") {
    wrap.dataset.borderScope = val;
    wrap.classList.remove("is-borderless");
  } else if (prop === "style") {
    wrap.style.setProperty("--tbl-border-style", val);
  } else if (prop === "width") {
    wrap.style.setProperty("--tbl-border-width", `${parseInt(val, 10) || 1}px`);
  } else if (prop === "color") {
    wrap.style.setProperty("--tbl-border-color", val);
  }
  saveDocumentDraft(true);
}

function toggleActiveTableStyle(cls) {
  if (!window.activeTableWrap) return showToast("Сначала кликните внутрь таблицы");
  const wrap = window.activeTableWrap;
  wrap.classList.toggle(cls);
  switchRibbonTab("tables");
  setActiveTable(wrap);
  saveDocumentDraft(true);
}

function resetActiveTableSizes() {
  if (!window.activeTableWrap) return showToast("Сначала кликните внутрь таблицы");
  const table = window.activeTableWrap.querySelector(".doc-table");
  if (!table) return;
  Array.from(table.rows).forEach(row => {
    row.style.height = "";
    Array.from(row.cells).forEach(cell => {
      cell.style.width = "";
      cell.style.height = "";
    });
  });
  saveDocumentDraft(true);
  showToast("Размеры строк и столбцов сброшены");
}

document.addEventListener("click", (e) => {
  if (!e.target || !document.contains(e.target)) return;
  if (
    !e.target.closest(".doc-table-wrap") &&
    !e.target.closest(".ribbon-content") &&
    !e.target.closest(".ribbon-tabs") &&
    !e.target.closest(".ribbon-tabs-row") &&
    !e.target.closest(".toolbar") &&
    !e.target.closest("#table-modal") &&
    !e.target.closest(".modal-card")
  ) {
    clearActiveTable();
  }
});

/* Навигация по Tab в таблицах обрабатывается в word-academic.js (без дубля) */

/* === Конструкции === */
function openConstructsModal() {
  saveSelection();
  const modal = document.getElementById("constructs-modal");
  modal.querySelectorAll(".construct-preview[data-latex]").forEach(el => {
    el.innerHTML = renderLatexToHtml(el.dataset.latex);
  });
  switchConstructTab("systems");
  modal.classList.remove("hidden");
}

function switchConstructTab(tab) {
  ["systems", "matrices", "brackets"].forEach(name => {
    document.getElementById(`construct-tab-${name}`).classList.toggle("active", name === tab);
    document.getElementById(`construct-pane-${name}`).classList.toggle("hidden", name !== tab);
  });
}

function insertConstructLatex(latex) {
  closeModal("constructs-modal");
  if (activeTabId !== "document") return insertSnippet(latex);
  insertMathIntoDocument(latex);
}

function insertCustomMatrix() {
  const env = document.getElementById("matrix-env-select").value || "pmatrix";
  const rows = Math.max(1, Math.min(8, parseInt(document.getElementById("matrix-rows-input").value, 10) || 3));
  const cols = Math.max(1, Math.min(8, parseInt(document.getElementById("matrix-cols-input").value, 10) || 3));
  const rowStrs = [];
  for (let r = 1; r <= rows; r++) {
    const colStrs = [];
    for (let c = 1; c <= cols; c++) colStrs.push(`a_{${r}${c}}`);
    rowStrs.push(colStrs.join(" & "));
  }
  insertConstructLatex(`\\begin{${env}} ${rowStrs.join(" \\\\ ")} \\end{${env}}`);
}

function insertGeneralMatrix() {
  const env = document.getElementById("matrix-env-select").value || "pmatrix";
  insertConstructLatex(`A = \\begin{${env}} a_{11} & a_{12} & \\cdots & a_{1n} \\\\ a_{21} & a_{22} & \\cdots & a_{2n} \\\\ \\vdots & \\vdots & \\ddots & \\vdots \\\\ a_{m1} & a_{m2} & \\cdots & a_{mn} \\end{${env}}`);
}

/* === Символы === */
function openSymbolsModal() {
  saveSelection();
  renderModalSymbolPalette();
  document.getElementById("symbols-modal").classList.remove("hidden");
}

function renderModalSymbolPalette() {
  const tabsEl = document.getElementById("modal-symbol-tabs");
  const gridEl = document.getElementById("modal-symbol-grid");
  if (!tabsEl || !gridEl) return;

  tabsEl.innerHTML = SYMBOL_CATEGORIES
    .map((cat, idx) => `<button type="button" class="symbol-tab ${idx === activeModalSymbolCat ? "active" : ""}" onclick="selectModalSymbolCategory(${idx})">${cat.name}</button>`)
    .join("");

  const items = SYMBOL_CATEGORIES[activeModalSymbolCat].items;
  gridEl.innerHTML = items
    .map(([label, code]) => `<button type="button" class="symbol-btn" data-label="${escapeHtml(label)}" data-code="${escapeHtml(code)}" title="${escapeHtml(code)}">${escapeHtml(label)}</button>`)
    .join("");

  gridEl.querySelectorAll(".symbol-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      insertSymbolIntoActiveTarget(btn.dataset.label, btn.dataset.code);
      closeModal("symbols-modal");
    });
  });
}

function selectModalSymbolCategory(idx) {
  activeModalSymbolCat = idx;
  renderModalSymbolPalette();
}

function insertSymbolIntoActiveTarget(label, code) {
  if (activeTabId !== "document") return insertSnippet(code);
  if (activeInlineBlock && pagesStackEl.contains(activeInlineBlock)) return insertMathIntoDocument(code.trim());
  if (code.includes("\\begin{") || code.includes("\\left") || code.includes("\\vec")) return insertMathIntoDocument(code.trim());
  insertNodeAtCursor(document.createTextNode(label));
  updateStats();
  saveDocumentDraft(true);
}

/* === Загрузка и сжатие изображений (вынесено в shared/image.js) === */
function convertImageFileToJpegDataUrl(file, quality = 0.86) {
  if (window.SCSImage && typeof window.SCSImage.convertImageFileToJpegDataUrl === "function") {
    return window.SCSImage.convertImageFileToJpegDataUrl(file, quality);
  }
  return Promise.reject(new Error("Модуль shared/image.js не загружен"));
}

function ensureCursorAfterMedia(node) {
  if (!node || !node.parentNode) return;
  let next = node.nextSibling;
  if (!next || (next.nodeType === 1 && next.getAttribute && next.getAttribute("contenteditable") === "false")) {
    const p = document.createElement("p");
    p.appendChild(document.createElement("br"));
    node.parentNode.insertBefore(p, next || null);
    next = p;
  }
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  r.setStart(next, 0);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
  savedRange = r.cloneRange();
}

function triggerImageInsert() {
  saveSelection();
  document.getElementById("doc-image-input")?.click();
}

document.getElementById("doc-image-input")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  convertImageFileToJpegDataUrl(file)
    .then((dataUrl) => {
      if (activeTabId !== "document") switchTab("document");
      const wrap = buildResizableImage(dataUrl, file.name, 460);
      insertNodeAtCursor(wrap);
      ensureCursorAfterMedia(wrap);
      updateStats();
      saveDocumentDraft(true);
      showToast("Фото вставлено (можно ужимать и растягивать пропорционально)");
    })
    .catch((err) => showToast(err.message || "Ошибка загрузки изображения"))
    .finally(() => { e.target.value = ""; });
});

function insertNodeAtCursor(node) {
  const page = getActivePage();
  page.focus();
  const sel = window.getSelection();
  if (savedRange && page.contains(savedRange.commonAncestorContainer)) {
    sel.removeAllRanges();
    sel.addRange(savedRange);
    savedRange.deleteContents();
    savedRange.insertNode(node);
    const newRange = document.createRange();
    newRange.setStartAfter(node);
    newRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(newRange);
    savedRange = newRange.cloneRange();
  } else {
    page.appendChild(node);
  }
}

/* === Графики (с клавиатурой, таблицей пресетов, подписями осей, делениями и шагом) === */
let activeGraphSymbolCat = 0;

function latexToJsExpr(raw) {
  if (window.SCSGraph && typeof window.SCSGraph.latexToJsExpr === "function") {
    return window.SCSGraph.latexToJsExpr(raw);
  }
  return String(raw || "").trim();
}

function renderGraphSymbolPalette() {
  const tabsEl = document.getElementById("graph-symbol-tabs");
  const gridEl = document.getElementById("graph-symbol-grid");
  if (!tabsEl || !gridEl) return;

  tabsEl.innerHTML = SYMBOL_CATEGORIES
    .map((cat, idx) => `<button type="button" class="symbol-tab ${idx === activeGraphSymbolCat ? "active" : ""}" onclick="selectGraphSymbolCategory(${idx})">${cat.name}</button>`)
    .join("");

  const items = SYMBOL_CATEGORIES[activeGraphSymbolCat].items;
  gridEl.innerHTML = items
    .map(([label, code]) => `<button type="button" class="symbol-btn" data-code="${escapeHtml(code)}" title="${escapeHtml(code)}">${escapeHtml(label)}</button>`)
    .join("");

  gridEl.querySelectorAll(".symbol-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById("graph-expr-input");
      if (!inp) return;
      const start = inp.selectionStart ?? inp.value.length;
      const end = inp.selectionEnd ?? inp.value.length;
      inp.setRangeText(btn.dataset.code, start, end, "end");
      inp.focus();
      drawGraphPreview();
    });
  });
}

function selectGraphSymbolCategory(idx) {
  activeGraphSymbolCat = idx;
  renderGraphSymbolPalette();
}

function renderGraphPresetsTable() {
  const wrap = document.getElementById("graph-presets-list");
  if (!wrap) return;

  const rows = [];
  for (const preset of presets || []) {
    const pName = (preset.name || "Пресет").trim();
    for (const f of preset.formulas || []) {
      const latex = (f.latex || "").trim();
      if (!latex) continue;
      rows.push({ pName, latex });
    }
  }

  if (!rows.length) {
    wrap.innerHTML = `<div class="empty-state">Нет сохранённых пресетов. Создай их в правой панели редактора.</div>`;
    return;
  }

  wrap.innerHTML = `
    <table class="graph-presets-table">
      <thead>
        <tr>
          <th>Пресет</th>
          <th>Формула</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((r, i) => `
          <tr class="graph-preset-row" data-idx="${i}">
            <td style="color:var(--text-muted);font-size:12px;">${escapeHtml(r.pName)}</td>
            <td>${renderLatexToHtml(r.latex)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;

  wrap.querySelectorAll(".graph-preset-row").forEach((tr, i) => {
    tr.addEventListener("click", () => {
      const inp = document.getElementById("graph-expr-input");
      if (!inp) return;
      inp.value = rows[i].latex;
      drawGraphPreview();
    });
  });
}

function openGraphModal() {
  saveSelection();
  renderGraphSymbolPalette();
  renderGraphPresetsTable();
  document.getElementById("graph-modal").classList.remove("hidden");
  drawGraphPreview();
}

function quickInsertEmbed(url) {
  document.getElementById("graph-embed-url").value = url;
  insertEmbedGraph();
}

function formatTickVal(v) {
  return Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
}

function drawGraphPreview() {
  const canvas = document.getElementById("graph-preview-canvas");
  if (!canvas || !window.SCSGraph || typeof window.SCSGraph.renderToCanvas !== "function") return;
  const rawExpr = (document.getElementById("graph-expr-input")?.value || "").trim();
  const xLabel = (document.getElementById("graph-xlabel")?.value || "x").trim();
  const yLabel = (document.getElementById("graph-ylabel")?.value || "y").trim();
  const xmin = parseFloat(document.getElementById("graph-xmin")?.value);
  const xmax = parseFloat(document.getElementById("graph-xmax")?.value);
  const showTicks = Boolean(document.getElementById("graph-show-ticks")?.checked);
  const stepX = Math.max(0.05, parseFloat(document.getElementById("graph-step-x")?.value) || 2);
  const stepY = Math.max(0.05, parseFloat(document.getElementById("graph-step-y")?.value) || 0.5);

  window.SCSGraph.renderToCanvas(
    canvas,
    {
      expr: rawExpr,
      xLabel,
      yLabel,
      xmin: Number.isFinite(xmin) ? xmin : -10,
      xmax: Number.isFinite(xmax) ? xmax : 10,
      stepX,
      stepY,
      showTicks,
      lineColor: "#6366f1"
    },
    {
      graphBg: "#0b1220",
      graphGrid: "#1e293b",
      graphAxis: "#64748b",
      graphTick: "#94a3b8",
      graphLine: "#6366f1",
      text: "#e2e8f0"
    },
    1
  );
}

function insertCanvasGraph() {
  drawGraphPreview();
  const canvas = document.getElementById("graph-preview-canvas");
  const rawExpr = (document.getElementById("graph-expr-input")?.value || "").trim();
  closeModal("graph-modal");
  if (activeTabId !== "document") switchTab("document");
  insertNodeAtCursor(buildResizableImage(canvas.toDataURL("image/png"), `График: ${rawExpr}`, 480));
  updateStats();
  saveDocumentDraft(true);
  showToast("График вставлен");
}

function insertEmbedGraph() {
  const raw = (document.getElementById("graph-embed-url")?.value || "").trim();
  if (!raw) return showToast("Вставь ссылку на GeoGebra");

  let embedUrl = raw;
  try {
    const u = new URL(raw);
    if (u.hostname.includes("geogebra.org") && u.pathname.startsWith("/m/")) {
      const id = u.pathname.split("/m/")[1]?.split("/")[0];
      if (id) embedUrl = `https://www.geogebra.org/material/iframe/id/${id}`;
    }
  } catch { return showToast("Некорректный URL"); }

  const wrap = document.createElement("div");
  wrap.className = "resizable-media embed-media";
  wrap.contentEditable = "false";
  wrap.style.width = "100%";
  wrap.style.height = "380px";

  const iframe = document.createElement("iframe");
  iframe.src = embedUrl;
  iframe.loading = "lazy";

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "media-delete-btn";
  delBtn.title = "Удалить";
  delBtn.innerHTML = "&times;";

  const handle = document.createElement("div");
  handle.className = "media-resize-handle";
  handle.title = "Потяните, чтобы изменить размер";

  wrap.appendChild(iframe); wrap.appendChild(delBtn); wrap.appendChild(handle);
  closeModal("graph-modal");
  if (activeTabId !== "document") switchTab("document");
  insertNodeAtCursor(wrap);
  updateStats();
  saveDocumentDraft(true);
  showToast("Интерактивный график GeoGebra добавлен");
}
/* === Конструктор пресетов === */
function updateScriptModeUI() {
  const subBtn = document.getElementById("btn-mode-sub");
  const supBtn = document.getElementById("btn-mode-sup");
  const statusEl = document.getElementById("mode-status");
  if (!subBtn || !supBtn || !statusEl) return;

  subBtn.classList.toggle("active", scriptMode === "sub");
  supBtn.classList.toggle("active", scriptMode === "sup");

  if (scriptMode === "sub") statusEl.textContent = "Режим: НИЖНИЙ ИНДЕКС · Esc или повторный клик — выйти";
  else if (scriptMode === "sup") statusEl.textContent = "Режим: ВЕРХНЯЯ СТЕПЕНЬ · Esc или повторный клик — выйти";
  else statusEl.textContent = "Обычный ввод · Esc — выйти из режима";
}

function toggleScriptMode(mode) {
  if (scriptMode === mode) scriptMode = null;
  else {
    scriptMode = mode;
    const input = formulaLatexInputEl;
    const prefix = mode === "sub" ? "_{}" : "^{}";
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.setRangeText(prefix, start, end, "end");
    input.setSelectionRange(start + 2, start + 2);
    input.dispatchEvent(new Event("input"));
  }
  updateScriptModeUI();
  formulaLatexInputEl.focus();
}

formulaLatexInputEl.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && scriptMode) {
    e.preventDefault();
    scriptMode = null;
    updateScriptModeUI();
    const pos = formulaLatexInputEl.selectionStart;
    if (formulaLatexInputEl.value[pos] === "}") formulaLatexInputEl.setSelectionRange(pos + 1, pos + 1);
    return;
  }
  if (e.altKey && e.key === "-") { e.preventDefault(); toggleScriptMode("sub"); }
  else if (e.altKey && e.key === "=") { e.preventDefault(); toggleScriptMode("sup"); }
});

function renderLatexToHtml(latex, editable = false) {
  const trimmed = (latex || "").trim();
  if (!trimmed) return editable ? "" : '<span style="color: var(--text-muted); font-size: 13px;">Пустая формула</span>';
  if (typeof SCSLatex === "undefined") return `<code>${escapeHtml(trimmed)}</code>`;
  return SCSLatex.renderToString(trimmed, false, editable);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderSymbolPalette() {
  const tabsEl = document.getElementById("symbol-tabs");
  const gridEl = document.getElementById("symbol-grid");
  if (!tabsEl || !gridEl) return;

  tabsEl.innerHTML = SYMBOL_CATEGORIES
    .map((cat, idx) => `<button type="button" class="symbol-tab ${idx === activeSymbolCat ? "active" : ""}" onclick="selectSymbolCategory(${idx})">${cat.name}</button>`)
    .join("");

  const items = SYMBOL_CATEGORIES[activeSymbolCat].items;
  gridEl.innerHTML = items
    .map(([label, code]) => `<button type="button" class="symbol-btn" data-code="${escapeHtml(code)}" title="${escapeHtml(code)}">${escapeHtml(label)}</button>`)
    .join("");

  gridEl.querySelectorAll(".symbol-btn").forEach(btn => {
    btn.addEventListener("click", () => insertSnippet(btn.dataset.code));
  });
}

function selectSymbolCategory(idx) {
  activeSymbolCat = idx;
  renderSymbolPalette();
}

function tokenizeLatex(latex) {
  const tokens = [];
  const regex = /(\\(?:begin|end|text|textrm|mathrm|mathbf|mathbb|mathcal|mathfrak|operatorname)\{[^{}]*\})|(\\[a-zA-Z]+(?:_(?:\{[^{}]*\}|[a-zA-Z0-9]+))?)|([a-zA-Z](?:_(?:\{[^{}]*\}|[a-zA-Z0-9]+))?)|(\\\\|\\[^a-zA-Z])|([^\\a-zA-Z]+)/g;
  let match;
  while ((match = regex.exec(latex)) !== null) {
    if (match[1]) tokens.push({ type: "raw", value: match[1] });
    else if (match[2]) {
      const baseCmd = match[2].split("_")[0];
      tokens.push({ type: GREEK_VARS.has(baseCmd) ? "var" : "raw", value: match[2] });
    } else if (match[3]) tokens.push({ type: "var", value: match[3] });
    else if (match[4]) tokens.push({ type: "raw", value: match[4] });
    else tokens.push({ type: "raw", value: match[5] });
  }
  return tokens;
}

function extractVariables(latex) {
  const seen = new Set();
  const vars = [];
  for (const tok of tokenizeLatex(latex)) {
    if (tok.type === "var" && !seen.has(tok.value)) { seen.add(tok.value); vars.push(tok.value); }
  }
  return vars;
}

function applySubstitutions(latex, map) {
  const tokens = tokenizeLatex(latex);
  let out = "";
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === "var" && map[tok.value] && map[tok.value].trim() !== "") {
      const rep = map[tok.value].trim();
      out += rep;
      const next = tokens[i + 1];
      if (/\\[a-zA-Z]+$/.test(rep) && next && /^[a-zA-Z]/.test(next.value)) out += " ";
    } else out += tok.value;
  }
  return out;
}

function extractFormulasFromText(raw) {
  const text = String(raw || "");
  const displayFound = [];
  const inlineFound = [];
  const seenDisplay = new Set();
  const seenInline = new Set();
  const add = (list, set, expr) => { const clean = expr.trim(); if (clean && !set.has(clean)) { set.add(clean); list.push(clean); } };

  text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => { add(displayFound, seenDisplay, expr); return ""; });
  text.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => { add(displayFound, seenDisplay, expr); return ""; });
  if (displayFound.length) return displayFound;

  text.replace(/\$([^$\n]+?)\$/g, (_, expr) => { add(inlineFound, seenInline, expr); return ""; });
  text.replace(/\\\(([^)\n]+?)\\\)/g, (_, expr) => { add(inlineFound, seenInline, expr); return ""; });
  const substantive = inlineFound.filter(f => f.length > 2 && /[=+\-*/^_\\]/.test(f));
  return substantive.length ? substantive : inlineFound;
}

function addFormulaToPreset(latex) {
  let targetPreset = getActivePreset() || presets[0];
  if (!targetPreset) {
    const firstFormulaId = makeId();
    targetPreset = { id: makeId(), name: "Пресет 1", folderId: "", formulas: [{ id: firstFormulaId, latex }] };
    presets.push(targetPreset);
    openTabIds.push(targetPreset.id);
    activeFormulaId = firstFormulaId;
  } else {
    const emptySlot = targetPreset.formulas.find(f => !f.latex.trim());
    if (emptySlot) { emptySlot.latex = latex; activeFormulaId = emptySlot.id; }
    else { const nf = { id: makeId(), latex }; targetPreset.formulas.push(nf); activeFormulaId = nf.id; }
  }
  persistPresets(); renderTabs(); renderPresetsSidebar();
  if (activeTabId === targetPreset.id) renderActivePresetSheet();
  showToast(`Формула добавлена в «${targetPreset.name || "Пресет"}»`);
}

function appendAiTextActions(msgEl, rawText) {
  const text = String(rawText || "").trim();
  if (!text) return;
  const bar = document.createElement("div");
  bar.className = "ai-formula-btns";
  bar.style.marginTop = "6px";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "ai-action-btn";
  copyBtn.textContent = "Копировать";
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Ответ скопирован в буфер обмена");
    } catch {
      showToast("Не удалось скопировать ответ");
    }
  });

  const insertBtn = document.createElement("button");
  insertBtn.type = "button";
  insertBtn.className = "ai-action-btn";
  insertBtn.textContent = "Вставить в документ";
  insertBtn.addEventListener("click", () => {
    const span = document.createElement("span");
    span.innerHTML = safeRenderRichText(text);
    insertNodeAtCursor(span);
    updateStats();
    saveDocumentDraft(true);
    showToast("Ответ вставлен в документ");
  });

  bar.appendChild(copyBtn);
  bar.appendChild(insertBtn);
  msgEl.appendChild(bar);
}

function appendAiFormulaActions(msgEl, formulas) {
  if (!formulas.length) return;
  const box = document.createElement("div");
  box.className = "ai-formula-actions";
  const prompt = document.createElement("div");
  prompt.className = "ai-formula-prompt";
  prompt.textContent = formulas.length > 1
    ? "Хотите добавить эти формулы в пресет или вставить на место курсора?"
    : "Хотите добавить формулу в пресет или вставить на место курсора?";
  box.appendChild(prompt);

  const btns = document.createElement("div");
  btns.className = "ai-formula-btns";
  const insertBtn = document.createElement("button");
  insertBtn.type = "button";
  insertBtn.className = "ai-action-btn primary";
  insertBtn.textContent = "Вставить на место курсора";
  insertBtn.addEventListener("click", () => {
    formulas.forEach(f => insertMathIntoDocument(f));
    showToast(formulas.length > 1 ? "Формулы вставлены в документ" : "Формула вставлена в документ");
  });

  const presetBtn = document.createElement("button");
  presetBtn.type = "button";
  presetBtn.className = "ai-action-btn";
  presetBtn.textContent = "Добавить в пресет";
  presetBtn.addEventListener("click", () => formulas.forEach(f => addFormulaToPreset(f)));

  btns.appendChild(insertBtn); btns.appendChild(presetBtn);
  box.appendChild(btns);
  msgEl.appendChild(box);
}

function safeRenderRichText(raw) {
  if (typeof SCSLatex !== "undefined" && typeof SCSLatex.renderRichText === "function") return SCSLatex.renderRichText(raw);
  return escapeHtml(raw || "").replace(/\n/g, "<br>");
}

async function sendAiMessage(event) {
  event.preventDefault();
  const input = document.getElementById("ai-input");
  const sendBtn = event.target.querySelector(".ai-send-btn");
  const text = input.value.trim();
  if (!text) return;

  const list = document.getElementById("ai-messages");
  const userMsg = document.createElement("div");
  userMsg.className = "ai-msg user";
  userMsg.textContent = text;
  list.appendChild(userMsg);

  input.value = ""; input.disabled = true;
  if (sendBtn) sendBtn.disabled = true;

  const reply = document.createElement("div");
  reply.className = "ai-msg assistant";
  reply.textContent = "Думаю...";
  list.appendChild(reply);
  list.scrollTop = list.scrollHeight;

  const allText = getAllPagesText().trim();
  const fullContext = [docTitleEl.value ? `Заголовок: ${docTitleEl.value}` : "", allText ? `Текст:\n${allText}` : ""].filter(Boolean).join("\n\n");
  const AI_CONTEXT_LIMIT = 20000;
  const wasTruncated = fullContext.length > AI_CONTEXT_LIMIT;
  const docContext = wasTruncated ? fullContext.slice(0, AI_CONTEXT_LIMIT) : fullContext;

  if (wasTruncated) {
    const notice = document.createElement("div");
    notice.className = "ai-msg assistant";
    notice.style.fontSize = "12px";
    notice.style.opacity = "0.85";
    notice.textContent = `Внимание: документ длинный (${fullContext.length} симв.) — AI видит первые ${AI_CONTEXT_LIMIT} символов.`;
    list.appendChild(notice);
  }

  try {
    const { reply: replyText } = await window.SCSAiChat.ask({
      message: text,
      context: docContext || null,
      history: aiHistory,
      contextLimit: AI_CONTEXT_LIMIT
    });
    reply.innerHTML = safeRenderRichText(replyText);
    appendAiFormulaActions(reply, extractFormulasFromText(replyText));
    appendAiTextActions(reply, replyText);
    aiHistory.push({ role: "user", text });
    aiHistory.push({ role: "model", text: replyText });
    saveDocumentDraft(true);
  } catch (err) {
    reply.textContent = `Ошибка: ${err.message}`;
  } finally {
    input.disabled = false;
    if (sendBtn) sendBtn.disabled = false;
    input.focus();
    list.scrollTop = list.scrollHeight;
  }
}

function renderAiHistory() {
  const list = document.getElementById("ai-messages");
  list.innerHTML = `<div class="ai-msg assistant">Готов помочь с научным текстом, логикой и формулами LaTeX. Формулы в ответах сразу отображаются в привычном виде.</div>`;
  for (const item of aiHistory) {
    const el = document.createElement("div");
    if (item.role === "user") { el.className = "ai-msg user"; el.textContent = item.text; }
    else { el.className = "ai-msg assistant"; el.innerHTML = safeRenderRichText(item.text); appendAiFormulaActions(el, extractFormulasFromText(item.text)); appendAiTextActions(el, item.text); }
    list.appendChild(el);
  }
  list.scrollTop = list.scrollHeight;
}

/* === Папки === */
function createTabFolder() {
  const name = prompt("Название папки для группировки листов:");
  if (!name || !name.trim()) return;
  tabFolders.push({ id: makeId(), name: name.trim(), tabIds: [], open: true });
  localStorage.setItem(STORAGE_TAB_FOLDERS_KEY, JSON.stringify(tabFolders));
  renderTabs();
  showToast(`Создана папка листов «${name.trim()}»`);
}

function deleteTabFolder(id) {
  tabFolders = tabFolders.filter(f => f.id !== id);
  localStorage.setItem(STORAGE_TAB_FOLDERS_KEY, JSON.stringify(tabFolders));
  renderTabs();
}

function createPresetFolder() {
  const name = prompt("Название папки для пресетов:");
  if (!name || !name.trim()) return;
  presetFolders.push({ id: makeId(), name: name.trim() });
  localStorage.setItem(STORAGE_PRESET_FOLDERS_KEY, JSON.stringify(presetFolders));
  renderPresetFolderOptions();
  renderPresetsSidebar();
  showToast(`Создана папка пресетов «${name.trim()}»`);
}

function deletePresetFolder(id) {
  presetFolders = presetFolders.filter(f => f.id !== id);
  presets.forEach(p => { if (p.folderId === id) p.folderId = ""; });
  localStorage.setItem(STORAGE_PRESET_FOLDERS_KEY, JSON.stringify(presetFolders));
  persistPresets();
  renderPresetFolderOptions();
  renderPresetsSidebar();
}

function renderPresetFolderOptions() {
  if (!presetFolderSelectEl) return;
  const activePreset = getActivePreset();
  const currentVal = activePreset?.folderId || "";
  presetFolderSelectEl.innerHTML = `<option value="">Без папки</option>` + presetFolders.map(f => `<option value="${f.id}">${escapeHtml(f.name)}</option>`).join("");
  presetFolderSelectEl.value = currentVal;
}

function assignActivePresetFolder(folderId) {
  const preset = getActivePreset();
  if (!preset) return;
  preset.folderId = folderId || "";
  persistPresets();
  renderPresetsSidebar();
}

window.onTabDragStart = function (e, tabId) {
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", JSON.stringify({ type: "tab", id: tabId }));
};

window.onTabFolderDrop = function (e, folderId) {
  e.preventDefault();
  e.currentTarget.classList.remove("dragover");
  try {
    const data = JSON.parse(e.dataTransfer.getData("text/plain") || "{}");
    if (data.type === "tab" && data.id) {
      const folder = tabFolders.find(f => f.id === folderId);
      if (!folder) return;
      tabFolders.forEach(f => { f.tabIds = (f.tabIds || []).filter(id => id !== data.id); });
      if (!Array.isArray(folder.tabIds)) folder.tabIds = [];
      folder.tabIds.push(data.id);
      localStorage.setItem(STORAGE_TAB_FOLDERS_KEY, JSON.stringify(tabFolders));
      renderTabs();
      showToast(`Лист перемещён в папку «${folder.name}»`);
    }
  } catch {}
};

window.renameTabFolder = function (folderId) {
  const folder = tabFolders.find(f => f.id === folderId);
  if (!folder) return;
  const next = prompt("Новое название папки листов:", folder.name || "");
  if (!next || !next.trim()) return;
  folder.name = next.trim();
  localStorage.setItem(STORAGE_TAB_FOLDERS_KEY, JSON.stringify(tabFolders));
  renderTabs();
};

window.toggleTabFolderOpen = function (folderId) {
  const folder = tabFolders.find(f => f.id === folderId);
  if (!folder) return;
  folder.open = !folder.open;
  localStorage.setItem(STORAGE_TAB_FOLDERS_KEY, JSON.stringify(tabFolders));
  renderTabs();
};

function renderTabs() {
  const tabInFolder = new Set();
  tabFolders.forEach(f => (f.tabIds || []).forEach(id => tabInFolder.add(id)));

  const makeTabHtml = (preset) => {
    const style = preset.color ? `style="border-color:${escapeHtml(preset.color)}; color:${escapeHtml(preset.color)};"` : "";
    return `
      <div class="sheet-tab ${activeTabId === preset.id ? "active" : ""}" ${style} draggable="true" ondragstart="onTabDragStart(event, '${preset.id}')" ondblclick="renamePresetById('${preset.id}')" onclick="switchTab('${preset.id}')" title="Перетащи в папку · Двойной клик — переименовать">
        <span>${escapeHtml(preset.name || "Без названия")}</span>
        <button class="tab-mini-btn tab-color-dot" onclick="event.stopPropagation();recolorPresetById('${preset.id}')" title="Изменить цвет" aria-label="Изменить цвет"></button>
        <button class="tab-close" onclick="closePresetTab(event, '${preset.id}')" title="Закрыть вкладку">&times;</button>
      </div>
    `;
  };

  const docTabHtml = `<button class="sheet-tab ${activeTabId === "document" ? "active" : ""}" onclick="switchTab('document')"><span>Документ</span></button>`;

  const foldersHtml = tabFolders.map(f => {
    const innerTabs = (f.tabIds || []).map(id => presets.find(p => p.id === id)).filter(Boolean);
    const expanded = f.open ? innerTabs.map(makeTabHtml).join("") : "";
    return `
      <div class="tabs-folder-chip" ondragover="event.preventDefault();this.classList.add('dragover')" ondragleave="this.classList.remove('dragover')" ondrop="onTabFolderDrop(event, '${f.id}')">
        <span onclick="toggleTabFolderOpen('${f.id}')" ondblclick="renameTabFolder('${f.id}')" title="Клик — открыть/скрыть · Двойной клик — переименовать">${escapeHtml(f.name)} (${innerTabs.length})</span>
        <button class="tab-close" onclick="deleteTabFolder('${f.id}')" title="Удалить папку">&times;</button>
      </div>
      ${expanded}
    `;
  }).join("");

  const presetTabsHtml = openTabIds
    .filter(id => !tabInFolder.has(id))
    .map(id => presets.find(p => p.id === id))
    .filter(Boolean)
    .map(makeTabHtml)
    .join("");

  tabsBarEl.innerHTML = docTabHtml + foldersHtml + presetTabsHtml;
}

function switchTab(tabId) {
  if (activeInlineBlock) closeInlineEditor(activeInlineBlock);
  scriptMode = null;
  updateScriptModeUI();
  activeTabId = tabId;
  if (tabId === "document") {
    documentViewEl.classList.remove("hidden");
    presetViewEl.classList.add("hidden");
  } else {
    const preset = presets.find(p => p.id === tabId);
    if (!preset) { switchTab("document"); return; }
    if (!openTabIds.includes(tabId)) openTabIds.push(tabId);
    documentViewEl.classList.add("hidden");
    presetViewEl.classList.remove("hidden");
    if (!preset.formulas.length) preset.formulas.push({ id: makeId(), latex: "" });
    if (!preset.formulas.some(f => f.id === activeFormulaId)) activeFormulaId = preset.formulas[preset.formulas.length - 1].id;
    renderActivePresetSheet();
  }
  renderTabs();
}

function closePresetTab(event, presetId) {
  event.stopPropagation();
  openTabIds = openTabIds.filter(id => id !== presetId);
  if (activeTabId === presetId) activeTabId = openTabIds.length ? openTabIds[openTabIds.length - 1] : "document";
  switchTab(activeTabId);
}

function makeId() { return "id_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7); }
function openAddPresetModal() { document.getElementById("add-preset-modal").classList.remove("hidden"); }
function loadExistingPresetStub() { closeModal("add-preset-modal"); showToast("Загрузка существующих пресетов пока в разработке"); }

function createNewPreset() {
  closeModal("add-preset-modal");
  const index = presets.length + 1;
  const firstFormulaId = makeId();
  const newPreset = { id: makeId(), name: `Пресет ${index}`, folderId: "", formulas: [{ id: firstFormulaId, latex: "" }] };
  presets.push(newPreset);
  openTabIds.push(newPreset.id);
  activeFormulaId = firstFormulaId;
  persistPresets(); switchTab(newPreset.id); renderPresetsSidebar();
  formulaLatexInputEl.focus();
  showToast(`Создан лист «${newPreset.name}»`);
}

function getActivePreset() { return presets.find(p => p.id === activeTabId) || null; }

function renderActivePresetSheet() {
  const preset = getActivePreset();
  if (!preset) return;
  presetNameInputEl.value = preset.name;
  const colorInput = document.getElementById("preset-color-input");
  if (colorInput) colorInput.value = preset.color || "#6366f1";
  renderPresetFolderOptions();
  const activeIdx = preset.formulas.findIndex(f => f.id === activeFormulaId);
  const activeFormula = activeIdx >= 0 ? preset.formulas[activeIdx] : preset.formulas[0];
  activeFormulaId = activeFormula.id;
  activeFormulaLabelEl.textContent = `Формула #${activeIdx >= 0 ? activeIdx + 1 : 1} (LaTeX)`;
  formulaLatexInputEl.value = activeFormula.latex;
  formulaLivePreviewEl.innerHTML = renderLatexToHtml(activeFormula.latex, true);
  presetActiveCaseRow = null;
  document.getElementById("preset-add-case-row-btn")?.classList.add("hidden");
  renderActivePresetSheetListOnly(preset);
}

window.onFormulaDragStart = function (e, latex) {
  e.dataTransfer.setData("text/plain", JSON.stringify({ type: "formula", latex }));
};

function renderActivePresetSheetListOnly(preset) {
  presetFormulasListEl.innerHTML = preset.formulas
    .map((f, idx) => `
      <div class="preset-formula-item ${f.id === activeFormulaId ? "active" : ""}" draggable="true" data-latex="${escapeHtml(f.latex || "")}" onclick="selectPresetFormula('${f.id}')">
        <div class="formula-item-content">
          <div class="formula-item-render">${renderLatexToHtml(f.latex)}</div>
          <div class="formula-item-raw">#${idx + 1} · ${escapeHtml(f.latex || "пусто")}</div>
        </div>
        <button class="formula-delete-btn" onclick="deletePresetFormula(event, '${f.id}')" title="Удалить формулу">&times;</button>
      </div>
    `)
    .join("");
}

if (presetFormulasListEl && !presetFormulasListEl._dragDelegated) {
  presetFormulasListEl._dragDelegated = true;
  presetFormulasListEl.addEventListener("dragstart", (e) => {
    const item = e.target.closest(".preset-formula-item[data-latex]");
    if (item) window.onFormulaDragStart(e, item.dataset.latex || "");
  });
}

function selectPresetFormula(formulaId) { activeFormulaId = formulaId; scriptMode = null; updateScriptModeUI(); renderActivePresetSheet(); formulaLatexInputEl.focus(); }

function startNewFormula() {
  const preset = getActivePreset();
  if (!preset) return;
  scriptMode = null; updateScriptModeUI();
  const newFormula = { id: makeId(), latex: "" };
  preset.formulas.push(newFormula);
  activeFormulaId = newFormula.id;
  persistPresets(); renderActivePresetSheet(); renderPresetsSidebar();
  formulaLatexInputEl.focus();
}

function deletePresetFormula(event, formulaId) {
  event.stopPropagation();
  const preset = getActivePreset();
  if (!preset) return;
  preset.formulas = preset.formulas.filter(f => f.id !== formulaId);
  if (!preset.formulas.length) preset.formulas.push({ id: makeId(), latex: "" });
  if (activeFormulaId === formulaId) activeFormulaId = preset.formulas[preset.formulas.length - 1].id;
  persistPresets(); renderActivePresetSheet(); renderPresetsSidebar();
}

function deletePresetById(presetId) {
  const target = presets.find(p => p.id === presetId);
  if (!target) return;
  presets = presets.filter(p => p.id !== presetId);
  openTabIds = openTabIds.filter(id => id !== presetId);
  persistPresets(); renderPresetsSidebar();
  if (activeTabId === presetId) switchTab(openTabIds.length ? openTabIds[openTabIds.length - 1] : "document");
  else renderTabs();
  showToast(`Пресет «${target.name}» удалён`);
}

function deleteActivePreset() { const preset = getActivePreset(); if (preset) deletePresetById(preset.id); }

function insertSnippet(snippet) {
  const input = formulaLatexInputEl;
  input.setRangeText(snippet, input.selectionStart, input.selectionEnd, "end");
  input.dispatchEvent(new Event("input"));
  input.focus();
}

function mergeDuplicatePresetsByName() {
  const byName = new Map();
  const result = [];
  for (const p of presets) {
    const key = (p.name || "").trim().toLowerCase();
    if (!key) { result.push(p); continue; }
    if (!byName.has(key)) { byName.set(key, p); result.push(p); }
    else {
      const target = byName.get(key);
      const existingFormulas = new Set(target.formulas.map(f => (f.latex || "").trim()));
      for (const f of p.formulas || []) {
        const clean = (f.latex || "").trim();
        if (clean && !existingFormulas.has(clean)) { target.formulas.push(f); existingFormulas.add(clean); }
      }
      if (!target.color && p.color) target.color = p.color;
      if (activeTabId === p.id) activeTabId = target.id;
      openTabIds = openTabIds.map(id => (id === p.id ? target.id : id)).filter((id, i, arr) => arr.indexOf(id) === i);
    }
  }
  presets = result;
}

function changeActivePresetColor(color) { const preset = getActivePreset(); if (!preset) return; preset.color = color; persistPresets(); renderTabs(); renderPresetsSidebar(); }

function renamePresetById(presetId) {
  const preset = presets.find(p => p.id === presetId);
  if (!preset) return;
  const nextName = prompt("Новое название пресета (одинаковые имена объединятся):", preset.name || "");
  if (nextName === null) return;
  preset.name = nextName.trim() || "Пресет";
  mergeDuplicatePresetsByName();
  persistPresets(); renderTabs(); renderPresetsSidebar();
  if (getActivePreset()) renderActivePresetSheet();
  showToast("Название пресета обновлено");
}

function recolorPresetById(presetId) {
  const preset = presets.find(p => p.id === presetId);
  if (!preset) return;
  const nextColor = prompt("Введите цвет (например: #6366f1, #22c55e, #ef4444):", preset.color || "#6366f1");
  if (!nextColor) return;
  preset.color = nextColor.trim();
  persistPresets(); renderTabs(); renderPresetsSidebar();
}

presetNameInputEl.addEventListener("input", () => {
  const preset = getActivePreset();
  if (!preset) return;
  preset.name = presetNameInputEl.value;
  persistPresets(); renderTabs(); renderPresetsSidebar();
});

presetNameInputEl.addEventListener("blur", () => {
  const before = presets.length;
  mergeDuplicatePresetsByName();
  if (presets.length < before) {
    persistPresets(); renderTabs(); renderPresetsSidebar();
    if (getActivePreset()) renderActivePresetSheet();
    showToast("Пресеты с одинаковым названием объединены");
  }
});

formulaLatexInputEl.addEventListener("input", () => {
  const preset = getActivePreset();
  if (!preset) return;
  const formula = preset.formulas.find(f => f.id === activeFormulaId);
  if (!formula) return;
  formula.latex = formulaLatexInputEl.value;
  formulaLivePreviewEl.innerHTML = renderLatexToHtml(formula.latex, true);
  persistPresets(); renderActivePresetSheetListOnly(preset); renderPresetsSidebar();
});

formulaLivePreviewEl.addEventListener("input", () => {
  if (typeof SCSLatex === "undefined") return;
  const preset = getActivePreset();
  if (!preset) return;
  const formula = preset.formulas.find(f => f.id === activeFormulaId);
  if (!formula) return;
  const updatedLatex = SCSLatex.domToLatex(formulaLivePreviewEl).trim();
  formula.latex = updatedLatex;
  formulaLatexInputEl.value = updatedLatex;
  persistPresets(); renderActivePresetSheetListOnly(preset); renderPresetsSidebar();
});

["focusin", "mouseup", "keyup"].forEach(evt => {
  formulaLivePreviewEl.addEventListener(evt, () => {
    const cell = findFocusedCaseCell(formulaLivePreviewEl);
    const btn = document.getElementById("preset-add-case-row-btn");
    if (cell) { presetActiveCaseRow = cell.closest("tr"); if (btn) btn.classList.remove("hidden"); }
    else { presetActiveCaseRow = null; if (btn) btn.classList.add("hidden"); }
  });
});

function addCaseRowInPreset() {
  if (!presetActiveCaseRow || !formulaLivePreviewEl.contains(presetActiveCaseRow)) return;
  const newCell = appendSystemRowAfter(presetActiveCaseRow);
  formulaLivePreviewEl.dispatchEvent(new Event("input"));
  if (newCell) newCell.focus();
}

function renderPresetsSidebar() {
  window.onPresetDragStart = function (e, presetId) {
    e.dataTransfer.setData("text/plain", JSON.stringify({ type: "preset", id: presetId }));
  };

  window.onPresetFolderDrop = function (e, folderId) {
    e.preventDefault();
    e.currentTarget.classList.remove("dragover");
    try {
      const data = JSON.parse(e.dataTransfer.getData("text/plain") || "{}");
      if (data.type === "preset") {
        const preset = presets.find(p => p.id === data.id);
        if (!preset) return;
        preset.folderId = folderId || "";
        persistPresets(); renderPresetFolderOptions(); renderPresetsSidebar();
        showToast(`Пресет «${preset.name}» перемещён в папку`);
      } else if (data.type === "formula" && (data.latex || "").trim()) {
        const folder = presetFolders.find(f => f.id === folderId);
        if (!folder) return;
        let targetPreset = presets.find(p => p.folderId === folderId);
        if (!targetPreset) { targetPreset = { id: makeId(), name: folder.name, folderId, formulas: [] }; presets.push(targetPreset); }
        targetPreset.formulas.push({ id: makeId(), latex: data.latex.trim() });
        persistPresets(); renderPresetFolderOptions(); renderPresetsSidebar();
        if (activeTabId === targetPreset.id) renderActivePresetSheet();
        showToast(`Формула добавлена в папку «${folder.name}»`);
      }
    } catch {}
  };

  const chipHtml = (p) => {
    const borderStyle = p.color ? `style="border-color:${escapeHtml(p.color)};"` : "";
    const textStyle = p.color ? `style="color:${escapeHtml(p.color)};"` : "";
    return `
      <div class="preset-chip-wrap" ${borderStyle} draggable="true" ondragstart="onPresetDragStart(event, '${p.id}')">
        <button class="preset-chip" ${textStyle} onclick="switchTab('${p.id}')" ondblclick="renamePresetById('${p.id}')" title="Клик — открыть · Двойной клик — переименовать · Перетащи в папку">${escapeHtml(p.name || "Пресет")}</button>
        <button class="tab-mini-btn tab-color-dot" onclick="event.stopPropagation();recolorPresetById('${p.id}')" title="Изменить цвет" aria-label="Изменить цвет"></button>
        <button class="preset-chip-del" onclick="deletePresetById('${p.id}')" title="Удалить пресет">&times;</button>
      </div>
    `;
  };

  if (presetsFoldersEl) {
    presetsFoldersEl.innerHTML = presetFolders.map(folder => {
      const items = presets.filter(p => p.folderId === folder.id);
      return `
        <div class="folder-block" ondragover="event.preventDefault();this.classList.add('dragover')" ondragleave="this.classList.remove('dragover')" ondrop="onPresetFolderDrop(event, '${folder.id}')">
          <div class="folder-header">
            <span>${escapeHtml(folder.name)}</span>
            <button class="tab-close" onclick="deletePresetFolder('${folder.id}')" title="Удалить папку">&times;</button>
          </div>
          <div class="folder-items">${items.length ? items.map(chipHtml).join("") : '<span style="font-size:11px;color:var(--text-muted)">Перетащите пресет сюда</span>'}</div>
        </div>
      `;
    }).join("");
  }

  const rootPresets = presets.filter(p => !p.folderId || !presetFolders.some(f => f.id === p.folderId));
  presetsChipsEl.innerHTML = rootPresets.map(chipHtml).join("");

  window.togglePresetBlockHidden = function (groupKey) {
    window._hiddenPresetBlocks = window._hiddenPresetBlocks || {};
    window._hiddenPresetBlocks[groupKey] = !window._hiddenPresetBlocks[groupKey];
    renderPresetsSidebar();
  };

  const groupsMap = new Map();
  const combined = [];

  for (const preset of presets) {
    const name = (preset.name || "Пресет").trim();
    const key = name.toLowerCase();
    for (const formula of preset.formulas || []) {
      const latex = (formula.latex || "").trim();
      if (!latex) continue;
      if (!groupsMap.has(key)) groupsMap.set(key, { key, name, color: preset.color || "", items: [] });
      const idx = combined.length;
      combined.push({ presetName: name, latex });
      groupsMap.get(key).items.push({ idx, latex });
    }
  }

  if (!combined.length) {
    presetsFeedEl.innerHTML = `<div class="empty-state">Пока нет формул. Нажми «+ Пресет», создай набор и введи формулы.</div>`;
    return;
  }

  window._hiddenPresetBlocks = window._hiddenPresetBlocks || {};

  presetsFeedEl.innerHTML = Array.from(groupsMap.values())
    .map(group => {
      const isHidden = Boolean(window._hiddenPresetBlocks[group.key]);
      const borderStyle = group.color ? `style="border-color:${escapeHtml(group.color)};"` : "";
      const titleStyle = group.color ? `style="color:${escapeHtml(group.color)};"` : "";
      const bodyHtml = isHidden
        ? ""
        : `<div class="feed-group-body">` +
          group.items.map(it => `
            <button class="feed-formula-card" draggable="true" data-latex="${escapeHtml(it.latex)}" onclick="openVarsModal(${it.idx})">
              <div class="feed-formula-render">${renderLatexToHtml(it.latex)}</div>
            </button>
          `).join("") +
          `</div>`;

      return `
        <div class="feed-group-block" ${borderStyle}>
          <div class="feed-group-header">
            <span ${titleStyle}>${escapeHtml(group.name)} (${group.items.length})</span>
            <button type="button" class="inline-mini-btn" data-group-key="${escapeHtml(group.key)}" title="${isHidden ? "Показать" : "Скрыть"} формулы">${isHidden ? "Показать" : "Скрыть"}</button>
          </div>
          ${bodyHtml}
        </div>
      `;
    })
    .join("");

  if (presetsFeedEl && !presetsFeedEl._delegated) {
    presetsFeedEl._delegated = true;
    presetsFeedEl.addEventListener("dragstart", (e) => {
      const card = e.target.closest(".feed-formula-card[data-latex]");
      if (card) window.onFormulaDragStart(e, card.dataset.latex || "");
    });
    presetsFeedEl.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("button[data-group-key]");
      if (toggleBtn) window.togglePresetBlockHidden(toggleBtn.dataset.groupKey);
    });
  }

  presetsFeedEl.dataset.combined = JSON.stringify(combined);
}

function openVarsModal(index) {
  saveSelection();
  const combined = JSON.parse(presetsFeedEl.dataset.combined || "[]");
  const item = combined[index];
  if (!item) return;

  selectedFormulaForModal = item.latex;
  currentVarSubstitutions = {};

  const vars = extractVariables(selectedFormulaForModal);
  const varsListEl = document.getElementById("vars-list");
  document.getElementById("vars-modal-preview").innerHTML = renderLatexToHtml(selectedFormulaForModal);

  if (!vars.length) varsListEl.innerHTML = `<div class="empty-state">В этой формуле нет буквенных обозначений для замены.</div>`;
  else {
    varsListEl.innerHTML = vars
      .map((v, i) => `
        <div class="var-row">
          <div class="var-badge">${renderLatexToHtml(v)}</div>
          <span class="var-arrow">&rarr;</span>
          <input type="text" class="var-input" data-var-index="${i}" placeholder="Оставить ${escapeHtml(v)} или введи замену" autocomplete="off" />
        </div>
      `)
      .join("");

    varsListEl.querySelectorAll(".var-input").forEach((input, i) => {
      const originalVar = vars[i];
      input.addEventListener("input", () => {
        currentVarSubstitutions[originalVar] = input.value;
        document.getElementById("vars-modal-preview").innerHTML = renderLatexToHtml(applySubstitutions(selectedFormulaForModal, currentVarSubstitutions));
      });
    });
  }
  document.getElementById("vars-modal").classList.remove("hidden");
}

function insertFormulaWithDefault() { if (!selectedFormulaForModal) return; closeModal("vars-modal"); insertMathIntoDocument(selectedFormulaForModal); }
function insertFormulaWithSubstitutions() { if (!selectedFormulaForModal) return; const finalLatex = applySubstitutions(selectedFormulaForModal, currentVarSubstitutions); closeModal("vars-modal"); insertMathIntoDocument(finalLatex); }

/* === Встроенное редактирование формул === */
function findFocusedCaseCell(container) {
  const sel = window.getSelection();
  let node = sel && sel.rangeCount > 0 ? sel.anchorNode : document.activeElement;
  if (!node) return null;
  if (node.nodeType === 3) node = node.parentElement;
  const cell = node?.closest?.(".scs-m-case-cell");
  return cell && container.contains(cell) ? cell : null;
}

function appendSystemRowAfter(tr) {
  const colCount = Math.max(1, tr.cells.length);
  const newRow = document.createElement("tr");
  for (let i = 0; i < colCount; i++) {
    const td = document.createElement("td");
    td.className = "scs-m-case-cell";
    td.contentEditable = "true";
    newRow.appendChild(td);
  }
  tr.after(newRow);
  return newRow.cells[0];
}

function saveSelection() {
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const range = sel.getRangeAt(0);
    const page = (range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)?.closest?.(".word-sheet");
    if (page && pagesStackEl.contains(page)) { activePageEl = page; savedRange = range.cloneRange(); }
  }
}

function updateFormulaModeBtn() {
  const btn = document.getElementById("formula-mode-btn");
  const constructsBtn = document.getElementById("formula-constructs-btn");
  if (btn) { btn.classList.toggle("active", formulaModeActive); btn.textContent = formulaModeActive ? "Готово (выйти из формулы)" : "Режим формулы"; }
  if (constructsBtn) constructsBtn.classList.toggle("hidden", !formulaModeActive);
}

function toggleFormulaMode() {
  if (activeTabId !== "document") switchTab("document");
  if (activeInlineBlock && pagesStackEl.contains(activeInlineBlock)) { closeInlineEditor(activeInlineBlock); return; }

  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const node = sel.anchorNode;
    const el = node && node.nodeType === 1 ? node : node?.parentElement;
    const nearbyMath = el?.closest?.(".doc-math");
    if (nearbyMath && pagesStackEl.contains(nearbyMath)) { openInlineEditor(nearbyMath); return; }
  }

  saveSelection();
  const span = document.createElement("span");
  span.className = "doc-math";
  span.contentEditable = "false";
  span.dataset.latex = "";
  span.dataset.font = "latex";
  const space = document.createTextNode(" ");

  const page = getActivePage();
  if (savedRange && page.contains(savedRange.commonAncestorContainer)) {
    sel.removeAllRanges(); sel.addRange(savedRange);
    savedRange.deleteContents(); savedRange.insertNode(space); savedRange.insertNode(span);
  } else { page.appendChild(span); page.appendChild(space); }
  openInlineEditor(span);
}

function applyMathFontClass(mathEl) {
  const isPlain = mathEl.dataset.font === "plain";
  mathEl.classList.toggle("plain-font", isPlain);
  const btn = mathEl.querySelector("[data-toggle-font]");
  if (btn) btn.textContent = isPlain ? "Шрифт: Обычный" : "Шрифт: LaTeX";
}

function openLatexModeEditor(mathEl, currentLatex) {
  activeInlineBlock = mathEl; activeCaseRow = null; formulaModeActive = true; updateFormulaModeBtn();
  const isPlain = mathEl.dataset.font === "plain";
  mathEl.removeAttribute("title");
  mathEl.classList.remove("editing"); mathEl.classList.add("latex-mode"); mathEl.classList.toggle("plain-font", isPlain);
  mathEl.innerHTML = `
    <input type="text" class="inline-math-input" placeholder="Вводи LaTeX, например: \\frac{a}{b} + x^2" autocomplete="off" />
    <div class="inline-math-preview">${renderLatexToHtml(currentLatex)}</div>
    <div class="inline-math-bar">
      <span class="inline-math-hint">Режим LaTeX · Enter — сохранить</span>
      <div class="inline-math-actions">
        <button type="button" class="inline-mini-btn" data-toggle-font>${isPlain ? "Шрифт: Обычный" : "Шрифт: LaTeX"}</button>
        <button type="button" class="inline-mini-btn" data-switch="visual">Визуально</button>
      </div>
    </div>
  `;

  const input = mathEl.querySelector(".inline-math-input");
  const preview = mathEl.querySelector(".inline-math-preview");
  const switchBtn = mathEl.querySelector('[data-switch="visual"]');
  const fontBtn = mathEl.querySelector("[data-toggle-font]");
  input.value = currentLatex;

  input.addEventListener("input", () => { mathEl.dataset.latex = input.value; preview.innerHTML = renderLatexToHtml(input.value); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); closeInlineEditor(mathEl); } });
  fontBtn.addEventListener("click", (e) => { e.stopPropagation(); mathEl.dataset.font = mathEl.dataset.font === "plain" ? "latex" : "plain"; applyMathFontClass(mathEl); });
  switchBtn.addEventListener("click", (e) => { e.stopPropagation(); mathEl.dataset.latex = input.value; openInlineEditor(mathEl); });

  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

function openInlineEditor(mathEl) {
  if (activeInlineBlock && activeInlineBlock !== mathEl) closeInlineEditor(activeInlineBlock);
  activeInlineBlock = mathEl; activeCaseRow = null; formulaModeActive = true; updateFormulaModeBtn();

  const currentLatex = mathEl.dataset.latex || "";
  const isPlain = mathEl.dataset.font === "plain";
  mathEl.removeAttribute("title");
  mathEl.classList.remove("latex-mode"); mathEl.classList.add("editing"); mathEl.classList.toggle("plain-font", isPlain);
  mathEl.innerHTML = `
    <div class="live-math-surface" contenteditable="true">${renderLatexToHtml(currentLatex, true)}</div>
    <div class="inline-math-bar">
      <span class="inline-math-hint">Редактируй вживую · Enter — сохранить</span>
      <div class="inline-math-actions">
        <button type="button" class="inline-mini-btn accent hidden" data-add-case-row>+ Строка системы</button>
        <button type="button" class="inline-mini-btn" data-toggle-font>${isPlain ? "Шрифт: Обычный" : "Шрифт: LaTeX"}</button>
        <button type="button" class="inline-mini-btn" data-switch="latex">LaTeX</button>
      </div>
    </div>
  `;

  const surface = mathEl.querySelector(".live-math-surface");
  const switchBtn = mathEl.querySelector('[data-switch="latex"]');
  const fontBtn = mathEl.querySelector("[data-toggle-font]");
  const addCaseRowBtn = mathEl.querySelector("[data-add-case-row]");

  const updateCaseButtonVisibility = () => {
    const cell = findFocusedCaseCell(surface);
    if (cell) { activeCaseRow = cell.closest("tr"); addCaseRowBtn.classList.remove("hidden"); }
    else { activeCaseRow = null; addCaseRowBtn.classList.add("hidden"); }
  };

  ["focusin", "mouseup", "keyup"].forEach(evt => surface.addEventListener(evt, updateCaseButtonVisibility));
  addCaseRowBtn.addEventListener("mousedown", (e) => e.preventDefault());
  addCaseRowBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const targetRow = (activeCaseRow && surface.contains(activeCaseRow)) ? activeCaseRow : surface.querySelector(".scs-m-cases-table tbody tr:last-child");
    if (!targetRow) return;
    const newCell = appendSystemRowAfter(targetRow);
    if (typeof SCSLatex !== "undefined") mathEl.dataset.latex = SCSLatex.domToLatex(surface).trim();
    if (newCell) { newCell.focus(); activeCaseRow = newCell.closest("tr"); }
    saveDocumentDraft(true);
  });

  surface.addEventListener("input", () => { if (typeof SCSLatex !== "undefined") mathEl.dataset.latex = SCSLatex.domToLatex(surface).trim(); });
  surface.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); closeInlineEditor(mathEl); } });
  fontBtn.addEventListener("click", (e) => { e.stopPropagation(); mathEl.dataset.font = mathEl.dataset.font === "plain" ? "latex" : "plain"; applyMathFontClass(mathEl); });
  switchBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const latex = typeof SCSLatex !== "undefined" ? SCSLatex.domToLatex(surface).trim() : (mathEl.dataset.latex || "");
    mathEl.dataset.latex = latex;
    openLatexModeEditor(mathEl, latex);
  });

  const firstCaseCell = surface.querySelector(".scs-m-case-cell");
  if (firstCaseCell) { firstCaseCell.focus(); updateCaseButtonVisibility(); } else surface.focus();
}

function closeInlineEditor(mathEl) {
  if (!mathEl) return;
  const latexInput = mathEl.querySelector(".inline-math-input");
  const surface = mathEl.querySelector(".live-math-surface");
  const latex = (latexInput ? latexInput.value : (surface && typeof SCSLatex !== "undefined") ? SCSLatex.domToLatex(surface) : mathEl.dataset.latex || "").trim();

  if (!latex) mathEl.remove();
  else {
    mathEl.classList.remove("editing", "latex-mode");
    mathEl.dataset.latex = latex;
    mathEl.title = "Нажми, чтобы редактировать формулу вживую";
    mathEl.innerHTML = renderLatexToHtml(latex);
    applyMathFontClass(mathEl);
  }
  if (activeInlineBlock === mathEl) activeInlineBlock = null;
  activeCaseRow = null; formulaModeActive = false; updateFormulaModeBtn();
  updateStats(); saveDocumentDraft(true);
}

document.addEventListener("click", (event) => {
  if (!activeInlineBlock || activeInlineBlock.contains(event.target)) return;
  if (
    event.target.closest(".feed-formula-card") ||
    event.target.closest(".modal-card") ||
    event.target.closest("#formula-mode-btn") ||
    event.target.closest("#formula-constructs-btn") ||
    event.target.closest(".ribbon-content") ||
    event.target.closest("#calc-window")
  ) return;
  closeInlineEditor(activeInlineBlock);
});

function insertMathIntoDocument(latex) {
  if (activeTabId !== "document") switchTab("document");
  if (activeInlineBlock && pagesStackEl.contains(activeInlineBlock)) {
    const latexInput = activeInlineBlock.querySelector(".inline-math-input");
    if (latexInput) {
      const current = latexInput.value.trim();
      const combined = current ? `${current} ${latex}` : latex;
      latexInput.value = combined;
      activeInlineBlock.dataset.latex = combined;
      const preview = activeInlineBlock.querySelector(".inline-math-preview");
      if (preview) preview.innerHTML = renderLatexToHtml(combined);
      latexInput.focus(); saveDocumentDraft(true);
      showToast("Формула добавлена внутрь блока");
      return;
    }
    const surface = activeInlineBlock.querySelector(".live-math-surface");
    if (surface) {
      const current = typeof SCSLatex !== "undefined" ? SCSLatex.domToLatex(surface).trim() : (activeInlineBlock.dataset.latex || "");
      const combined = current ? `${current} ${latex}` : latex;
      activeInlineBlock.dataset.latex = combined;
      surface.innerHTML = renderLatexToHtml(combined, true);
      surface.focus(); saveDocumentDraft(true);
      showToast("Формула добавлена внутрь блока");
      return;
    }
  }

  const page = getActivePage();
  page.focus();

  const span = document.createElement("span");
  span.className = "doc-math";
  span.contentEditable = "false";
  span.dataset.latex = latex;
  span.dataset.font = "latex";
  span.title = "Нажми, чтобы редактировать формулу вживую";
  span.innerHTML = renderLatexToHtml(latex);

  const space = document.createTextNode(" ");
  const sel = window.getSelection();
  if (savedRange && page.contains(savedRange.commonAncestorContainer)) {
    sel.removeAllRanges(); sel.addRange(savedRange);
    savedRange.deleteContents(); savedRange.insertNode(space); savedRange.insertNode(span);
    const newRange = document.createRange();
    newRange.setStartAfter(space); newRange.collapse(true);
    sel.removeAllRanges(); sel.addRange(newRange); savedRange = newRange.cloneRange();
  } else { page.appendChild(span); page.appendChild(space); }

  updateStats(); saveDocumentDraft(true);
}

function closeModal(id) { document.getElementById(id).classList.add("hidden"); }
function closeModalOnBackdrop(event, id) { if (event.target.id === id) closeModal(id); }

function updateStats() {
  const pages = getPages();
  const text = getAllPagesText();
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  document.getElementById("word-count").textContent = `Листов: ${pages.length} · Слов: ${words} · Символов: ${text.length}`;
}

function persistPresets() { localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(presets)); }

function saveDocumentDraft(silent = false) {
  if (activeInlineBlock && !silent) closeInlineEditor(activeInlineBlock);
  const pagesEls = getPages();
  const pagesHtml = pagesEls.map(p => p.innerHTML);
  const landscapeFlags = pagesEls.map(p => Boolean(p.closest(".page-frame")?.classList.contains("page-landscape")));
  const footnotes = pagesEls.map(p => p.closest(".page-paper")?.querySelector(".page-footnotes")?.innerHTML || "");
  const { headersFooters, bibliography, bibStyle, comments } = collectPerDocMeta();
  const draft = {
    workId: activeWorkId,
    isPrivate: activeWorkPrivate,
    title: docTitleEl.value,
    tag: docTagEl.value,
    pages: pagesHtml,
    landscapeFlags,
    footnotes,
    headersFooters,
    bibliography,
    bibStyle,
    comments,
    html: pagesHtml[0] || "",
    aiHistory,
    updatedAt: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
  };
  try {
    localStorage.setItem(STORAGE_DOC_KEY, JSON.stringify(draft));
    document.getElementById("save-state").textContent = `Сохранено в ${draft.updatedAt}`;
    if (!silent) showToast("Документ и пресеты сохранены");
  } catch (err) {
    const isQuota = err && (err.name === "QuotaExceededError" || err.code === 22 || err.code === 1014);
    document.getElementById("save-state").textContent = isQuota ? "Ошибка: память браузера переполнена" : "Ошибка сохранения";
    showToast(
      isQuota
        ? "Лимит localStorage исчерпан (~5 МБ). Удалите лишние картинки или скачайте резервную копию .json."
        : "Не удалось сохранить документ в localStorage"
    );
  }
  if (window.SCSCollab && window.SCSCollab.isActive()) {
    window.SCSCollab.notifyLocalChange();
  }
}

window.exportDocumentBackup = function () {
  const pagesEls = getPages();
  const { headersFooters, bibliography, bibStyle, comments } = collectPerDocMeta();
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    title: docTitleEl?.value || "",
    tag: docTagEl?.value || "",
    pages: pagesEls.map(p => p.innerHTML),
    landscapeFlags: pagesEls.map(p => Boolean(p.closest(".page-frame")?.classList.contains("page-landscape"))),
    footnotes: pagesEls.map(p => p.closest(".page-paper")?.querySelector(".page-footnotes")?.innerHTML || ""),
    headersFooters,
    bibliography,
    bibStyle,
    comments,
    presets,
    aiHistory
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = (docTitleEl?.value || "scs-backup").replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, "_").slice(0, 50) || "scs-backup";
  a.href = url;
  a.download = `${safeName}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Резервная копия .json скачана");
  try {
    if (activeWorkId && window.SCSApi && window.SCSApi.isLoggedIn()) {
      window.SCSApi.uploadWorkExport(activeWorkId, `${safeName}.json`, blob, "application/json")
        .then(() => showToast(`Файл ${safeName}.json отправлен в архив`))
        .catch((err) => showToast(`JSON скачан, но не отправлен в архив: ${(err && err.message) || "ошибка"}`));
    }
  } catch {}
};

window.importDocumentBackup = function () {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = ".json,application/json";
  inp.onchange = () => {
    const file = inp.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || "{}"));
        if (typeof data.title === "string" && docTitleEl) docTitleEl.value = data.title;
        if (typeof data.tag === "string" && docTagEl) docTagEl.value = data.tag;
        if (Array.isArray(data.pages) && data.pages.length) {
          pagesStackEl.innerHTML = "";
          const lFlags = Array.isArray(data.landscapeFlags) ? data.landscapeFlags : [];
          const fNotes = Array.isArray(data.footnotes) ? data.footnotes : [];
          data.pages.forEach((html, i) => {
            activePageEl = createPageElement(html);
            if (lFlags[i]) activePageEl.closest(".page-frame")?.classList.add("page-landscape");
            if (fNotes[i]) restorePageFootnotes(activePageEl, fNotes[i]);
          });
        }
        applyPerDocMeta(data, false);
        if (typeof window.syncHeadersFooters === "function") window.syncHeadersFooters();
        if (Array.isArray(data.presets)) { presets = data.presets; persistPresets(); renderPresetsSidebar(); }
        if (Array.isArray(data.aiHistory)) { aiHistory = data.aiHistory; renderAiHistory(); }
        updateStats();
        saveDocumentDraft(true);
        showToast("Резервная копия восстановлена");
      } catch {
        showToast("Некорректный файл резервной копии .json");
      }
    };
    reader.readAsText(file);
  };
  inp.click();
};

function restorePageFootnotes(sheetEl, fnHtml) {
  if (!sheetEl || !fnHtml) return;
  const paper = sheetEl.closest(".page-paper");
  if (!paper) return;
  let box = paper.querySelector(":scope > .page-footnotes");
  if (!box) {
    box = document.createElement("div");
    box.className = "page-footnotes";
    const botHf = paper.querySelector(":scope > .scs-hf-bottom");
    if (botHf) paper.insertBefore(box, botHf);
    else paper.appendChild(box);
  }
  box.innerHTML = fnHtml;
}

function saveAll() {
  persistPresets();
  saveDocumentDraft(false);
  if (activeWorkId) saveToLocalProfile(activeWorkPrivate, false, true);
}

function clearDocument() {
  activeInlineBlock = null; activeCaseRow = null; formulaModeActive = false; updateFormulaModeBtn();
  clearActiveTable();
  activeWorkId = null;
  activeWorkPrivate = false;
  updateWorkPrivacyButton();
  docTitleEl.value = ""; docTagEl.value = "";
  pagesStackEl.innerHTML = ""; activePageEl = createPageElement("");
  aiHistory = []; renderAiHistory();
  applyPerDocMeta({}, true);
  if (typeof window.syncHeadersFooters === "function") window.syncHeadersFooters();
  localStorage.removeItem(STORAGE_DOC_KEY);
  document.getElementById("save-state").textContent = "Лист очищен";
  updateStats();
  showToast("Лист документа очищен");
}

async function loadState() {
  pagesStackEl.innerHTML = "";
  let loadedPages = [];
  let loadedLandscapes = [];
  let loadedFootnotes = [];

  const params = new URLSearchParams(window.location.search);
  const reqWorkId = params.get("work");
  const isNewDoc = params.get("new") === "1";

  if (isNewDoc) {
    activeWorkId = null;
    activeWorkPrivate = false;
    docTitleEl.value = "";
    docTagEl.value = "";
    aiHistory = [];
    loadedPages = [""];
    applyPerDocMeta({}, true);
  } else if (reqWorkId) {
    let found = null;
    if (window.SCSApi && window.SCSApi.isLoggedIn()) {
      try {
        found = await window.SCSApi.getWork(reqWorkId);
      } catch (err) {
        if (err && err.status === 401) {
          handleEditorAuthError(err);
          return;
        }
        if (!err || err.status !== 404) {
          showToast("Не удалось загрузить работу из облака — открываю локальную копию");
        }
      }
    }
    if (!found) {
      const works = loadProfileWorksList();
      found = works.find(w => w.id === reqWorkId) || null;
    }
    if (found) {
      activeWorkId = found.id;
      activeWorkPrivate = Boolean(found.isPrivate);
      const cachedUserId = window.SCSApi && window.SCSApi.getCachedUser && window.SCSApi.getCachedUser()?.id;
      activeWorkAccessRole = found.accessRole || (found.authorId && cachedUserId && found.authorId !== cachedUserId ? "editor" : "owner");
      docTitleEl.value = found.title || "";
      docTagEl.value = found.tag || "";
      loadedPages = Array.isArray(found.pages) && found.pages.length ? found.pages : [""];
      loadedLandscapes = Array.isArray(found.landscapeFlags) ? found.landscapeFlags : [];
      loadedFootnotes = Array.isArray(found.footnotes) ? found.footnotes : [];
      applyPerDocMeta(found, true);
      cacheWorkInLocalList(found);
      document.getElementById("save-state").textContent = `Открыта работа из профиля`;
    } else {
      showToast("Работа не найдена");
    }
  }

  if (!loadedPages.length && !isNewDoc) {
    try {
      const rawDoc = localStorage.getItem(STORAGE_DOC_KEY);
      if (rawDoc) {
        const draft = JSON.parse(rawDoc);
        activeWorkId = draft.workId || null;
        activeWorkPrivate = Boolean(draft.isPrivate);
        docTitleEl.value = draft.title || "";
        docTagEl.value = draft.tag || "";
        if (Array.isArray(draft.pages) && draft.pages.length) loadedPages = draft.pages;
        else if (draft.html) loadedPages = [draft.html];
        loadedLandscapes = Array.isArray(draft.landscapeFlags) ? draft.landscapeFlags : [];
        loadedFootnotes = Array.isArray(draft.footnotes) ? draft.footnotes : [];
        applyPerDocMeta(draft, false);
        aiHistory = Array.isArray(draft.aiHistory) ? draft.aiHistory : [];
        if (draft.updatedAt) document.getElementById("save-state").textContent = `Загружен черновик от ${draft.updatedAt}`;
      }
    } catch {}
  }

  if (!loadedPages.length) loadedPages = [""];
  loadedPages.forEach((html, i) => {
    const sh = createPageElement(html);
    if (loadedLandscapes[i]) sh.closest(".page-frame")?.classList.add("page-landscape");
    if (loadedFootnotes[i]) restorePageFootnotes(sh, loadedFootnotes[i]);
  });
  activePageEl = getPages()[0] || null;
  updateWorkPrivacyButton();

  try { presets = JSON.parse(localStorage.getItem(STORAGE_PRESETS_KEY) || "[]") || []; mergeDuplicatePresetsByName(); } catch { presets = []; }
  try { presetFolders = JSON.parse(localStorage.getItem(STORAGE_PRESET_FOLDERS_KEY) || "[]") || []; } catch { presetFolders = []; }
  try { tabFolders = JSON.parse(localStorage.getItem(STORAGE_TAB_FOLDERS_KEY) || "[]") || []; } catch { tabFolders = []; }

  loadWorkspaceLayout();
  if (typeof window.applyPageSize === "function") window.applyPageSize();
  if (typeof window.syncHeadersFooters === "function") window.syncHeadersFooters();
  loadDocFont();
  renderAiHistory();
  updateStats();
  renderSymbolPalette();
  renderTabs();
  renderPresetFolderOptions();
  renderPresetsSidebar();
  switchRibbonTab("text");
}

let toastTimer;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2300);
}

/* Приём формулы LaTeX из внешнего окна (вкладка «Текст → Презентация» → Пресеты) */
window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin) return;
  const data = event.data;
  if (!data || data.type !== "scs-tts-insert-latex") return;
  let ok = false;
  try {
    const latex = String(data.latex || "").trim();
    if (latex && typeof insertMathIntoDocument === "function") {
      insertMathIntoDocument(latex);
      ok = true;
    }
  } catch (err) {
    console.error("[SCS editor] insert latex error", err);
  }
  try {
    if (event.source && event.source.postMessage) {
      event.source.postMessage({ type: "scs-tts-latex-inserted", ok, target: "text" }, event.origin);
    }
  } catch {}
});

applyTheme();
docTitleEl?.addEventListener("input", () => saveDocumentDraft(true));
docTagEl?.addEventListener("input", () => saveDocumentDraft(true));
if (ensureAuthenticated()) {
  loadState().then(() => {
    if (activeWorkId) startEditorCollab(activeWorkId);
    else bindEditorShareButton();
  });
}
