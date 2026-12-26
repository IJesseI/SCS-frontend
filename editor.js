const API_URL = "http://aeagbohztksdqiqzuzrpsp3a.147.45.75.150.sslip.io";
const STORAGE_DOC_KEY = "scs-editor-doc-v2";
const STORAGE_PRESETS_KEY = "scs-editor-presets-v1";
const STORAGE_PRESET_FOLDERS_KEY = "scs-preset-folders-v1";
const STORAGE_TAB_FOLDERS_KEY = "scs-tab-folders-v1";
const STORAGE_PROFILE_WORK_KEY = "scs-profile-saved-work-v1";
const STORAGE_FONT_KEY = "scs-editor-font-v1";
const STORAGE_LAYOUT_KEY = "scs-editor-layout-v3";
const STORAGE_SPLIT3_KEY = "scs-split3-mode-v1";

const DEFAULT_LAYOUT = {
  pdfWidth: 280,
  aiWidth: 380,
  presetsWidth: 360,
  aiHeight: 260,
  presetsHeight: 260,
  splitAiPct: 24,
  splitPresetsPct: 24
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

const SYMBOL_CATEGORIES = [
  {
    name: "Кванторы",
    items: [
      ["∀", "\\forall "], ["∃", "\\exists "], ["∄", "\\nexists "], ["¬", "\\neg "],
      ["∧", "\\land "], ["∨", "\\lor "], ["⊻", "\\veebar "], ["⊤", "\\top "], ["⊥", "\\bot "],
      ["⊢", "\\vdash "], ["⊨", "\\vDash "], ["⊭", "\\nvDash "], ["≡", "\\equiv "],
      ["∴", "\\therefore "], ["∵", "\\because "], ["∎", "\\blacksquare "], ["□", "\\square "]
    ]
  },
  {
    name: "Стрелки",
    items: [
      ["→", "\\to "], ["←", "\\leftarrow "], ["↔", "\\leftrightarrow "],
      ["⇒", "\\Rightarrow "], ["⇐", "\\Leftarrow "], ["⇔", "\\Leftrightarrow "],
      ["↦", "\\mapsto "], ["⟶", "\\longrightarrow "], ["⟵", "\\longleftarrow "],
      ["⟹", "\\Longrightarrow "], ["⟸", "\\Longleftarrow "], ["⟺", "\\Longleftrightarrow "],
      ["↑", "\\uparrow "], ["↓", "\\downarrow "], ["↕", "\\updownarrow "],
      ["↗", "\\nearrow "], ["↘", "\\searrow "], ["↙", "\\swarrow "], ["↖", "\\nwarrow "],
      ["↪", "\\hookrightarrow "], ["↩", "\\hookleftarrow "], ["↠", "\\twoheadrightarrow "]
    ]
  },
  {
    name: "Множества",
    items: [
      ["∈", "\\in "], ["∉", "\\notin "], ["∋", "\\ni "], ["⊂", "\\subset "], ["⊆", "\\subseteq "],
      ["⊊", "\\subsetneq "], ["⊃", "\\supset "], ["⊇", "\\supseteq "], ["⊋", "\\supsetneq "],
      ["∪", "\\cup "], ["∩", "\\cap "], ["⋃", "\\bigcup "], ["⋂", "\\bigcap "],
      ["∅", "\\emptyset "], ["∖", "\\setminus "], ["×", "\\times "], ["ℵ", "\\aleph "],
      ["ℝ", "\\mathbb{R}"], ["ℕ", "\\mathbb{N}"], ["ℤ", "\\mathbb{Z}"], ["ℚ", "\\mathbb{Q}"],
      ["ℂ", "\\mathbb{C}"], ["ℙ", "\\mathbb{P}"], ["𝔼", "\\mathbb{E}"], ["𝔽", "\\mathbb{F}"],
      ["𝕀", "\\mathbb{I}"], ["𝕂", "\\mathbb{K}"]
    ]
  },
  {
    name: "Отношения",
    items: [
      ["=", "="], ["≠", "\\neq "], ["≈", "\\approx "], ["≡", "\\equiv "], ["≅", "\\cong "],
      ["≃", "\\simeq "], ["∼", "\\sim "], ["∝", "\\propto "], ["≜", "\\triangleq "],
      ["<", "<"], ["≤", "\\le "], [">", ">"], ["≥", "\\ge "], ["≪", "\\ll "], ["≫", "\\gg "],
      ["≺", "\\prec "], ["⪯", "\\preceq "], ["≻", "\\succ "], ["⪰", "\\succeq "],
      ["⊥", "\\perp "], ["∥", "\\parallel "], ["∣", "\\mid "], ["∤", "\\nmid "]
    ]
  },
  {
    name: "Операторы",
    items: [
      ["∑", "\\sum_{i=1}^{n}"], ["∏", "\\prod_{i=1}^{n}"], ["∐", "\\coprod "],
      ["∫", "\\int_{a}^{b}"], ["∬", "\\iint "], ["∭", "\\iiint "], ["∮", "\\oint "],
      ["∂", "\\partial "], ["∇", "\\nabla "], ["√", "\\sqrt{x}"], ["a/b", "\\frac{a}{b}"],
      ["∞", "\\infty "], ["±", "\\pm "], ["∓", "\\mp "], ["×", "\\times "], ["·", "\\cdot "],
      ["÷", "\\div "], ["∘", "\\circ "], ["•", "\\bullet "], ["∗", "\\ast "],
      ["⊕", "\\oplus "], ["⊗", "\\otimes "], ["⊖", "\\ominus "], ["⊙", "\\odot "],
      ["†", "\\dagger "], ["‡", "\\ddagger "], ["★", "\\star "]
    ]
  },
  {
    name: "Греческие",
    items: [
      ["α", "\\alpha "], ["β", "\\beta "], ["γ", "\\gamma "], ["δ", "\\delta "],
      ["ε", "\\varepsilon "], ["ϵ", "\\epsilon "], ["ζ", "\\zeta "], ["η", "\\eta "],
      ["θ", "\\theta "], ["ϑ", "\\vartheta "], ["ι", "\\iota "], ["κ", "\\kappa "],
      ["λ", "\\lambda "], ["μ", "\\mu "], ["ν", "\\nu "], ["ξ", "\\xi "],
      ["π", "\\pi "], ["ϖ", "\\varpi "], ["ρ", "\\rho "], ["ϱ", "\\varrho "],
      ["σ", "\\sigma "], ["ς", "\\varsigma "], ["τ", "\\tau "], ["υ", "\\upsilon "],
      ["φ", "\\varphi "], ["ϕ", "\\phi "], ["χ", "\\chi "], ["ψ", "\\psi "], ["ω", "\\omega "],
      ["Γ", "\\Gamma "], ["Δ", "\\Delta "], ["Θ", "\\Theta "], ["Λ", "\\Lambda "],
      ["Ξ", "\\Xi "], ["Π", "\\Pi "], ["Σ", "\\Sigma "], ["Υ", "\\Upsilon "],
      ["Φ", "\\Phi "], ["Ψ", "\\Psi "], ["Ω", "\\Omega "]
    ]
  },
  {
    name: "Буквы / Шрифты",
    items: [
      ["𝒜", "\\mathcal{A}"], ["ℬ", "\\mathcal{B}"], ["𝒞", "\\mathcal{C}"], ["𝒟", "\\mathcal{D}"],
      ["ℰ", "\\mathcal{E}"], ["ℱ", "\\mathcal{F}"], ["𝒢", "\\mathcal{G}"], ["ℋ", "\\mathcal{H}"],
      ["𝒥", "\\mathcal{J}"], ["𝒦", "\\mathcal{K}"], ["ℒ", "\\mathcal{L}"], ["ℳ", "\\mathcal{M}"],
      ["𝒩", "\\mathcal{N}"], ["𝒪", "\\mathcal{O}"], ["𝒫", "\\mathcal{P}"], ["𝒬", "\\mathcal{Q}"],
      ["ℛ", "\\mathcal{R}"], ["𝒮", "\\mathcal{S}"], ["𝒯", "\\mathcal{T}"], ["𝒰", "\\mathcal{U}"],
      ["𝒱", "\\mathcal{V}"], ["𝒲", "\\mathcal{W}"], ["𝒳", "\\mathcal{X}"], ["𝒴", "\\mathcal{Y}"], ["𝒵", "\\mathcal{Z}"],
      ["𝔤", "\\mathfrak{g}"], ["𝔥", "\\mathfrak{h}"], ["𝔭", "\\mathfrak{p}"], ["𝔮", "\\mathfrak{q}"],
      ["ℓ", "\\ell "], ["ℏ", "\\hbar "], ["℘", "\\wp "], ["Re", "\\Re "], ["Im", "\\Im "]
    ]
  },
  {
    name: "Скобки / Системы",
    items: [
      ["{⋮", "\\begin{cases} a_1 x + b_1 y = c_1 \\\\ a_2 x + b_2 y = c_2 \\end{cases}"],
      ["(∶)", "\\begin{pmatrix} a_{11} & a_{12} \\\\ a_{21} & a_{22} \\end{pmatrix}"],
      ["[∶]", "\\begin{bmatrix} a_{11} & a_{12} \\\\ a_{21} & a_{22} \\end{bmatrix}"],
      ["( )", "\\left( x \\right)"], ["[ ]", "\\left[ x \\right]"], ["{ }", "\\left\\{ x \\right\\}"],
      ["| |", "\\left| x \\right|"], ["‖ ‖", "\\left\\| x \\right\\|"],
      ["⟨ ⟩", "\\left\\langle x, y \\right\\rangle"], ["⌊ ⌋", "\\left\\lfloor x \\right\\rfloor"],
      ["⌈ ⌉", "\\left\\lceil x \\right\\rceil"], ["→x", "\\vec{x}"],
      ["…", "\\ldots "], ["⋯", "\\cdots "], ["⋮", "\\vdots "], ["⋱", "\\ddots "],
      ["′", "\\prime "], ["°", "\\degree "], ["∠", "\\angle "], ["△", "\\triangle "]
    ]
  }
];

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

function saveToLocalProfile() {
  const snapshot = {
    title: docTitleEl.value,
    tag: docTagEl.value,
    pages: getPages().map(p => p.innerHTML),
    presets,
    presetFolders,
    tabFolders,
    savedAt: new Date().toLocaleString("ru-RU")
  };
  localStorage.setItem(STORAGE_PROFILE_WORK_KEY, JSON.stringify(snapshot));
  showToast(`Работа сохранена в локальный профиль (${snapshot.savedAt})`);
}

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
  if (id === "dev") ensureDevSplit3Button(contentEl);
}

let split3Mode = localStorage.getItem(STORAGE_SPLIT3_KEY) === "1";

function ensureDevSplit3Button(container) {
  if (!container || container.querySelector("#btn-split3-mode")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "btn-split3-mode";
  btn.className = "tool-btn" + (split3Mode ? " active" : "");
  btn.textContent = "⊞ Экран на 3";
  btn.title = "Разделить экран на 3 фиксированные части: ИИ сверху, текст посередине, пресеты снизу";
  btn.addEventListener("click", () => toggleSplit3Mode());
  container.appendChild(btn);
}

function applySplit3Mode() {
  document.body.classList.toggle("split3-mode", split3Mode);
  const btn = document.getElementById("btn-split3-mode");
  if (btn) btn.classList.toggle("active", split3Mode);
  ensureMobileResizeHandles();
}

function toggleSplit3Mode(forceState) {
  split3Mode = typeof forceState === "boolean" ? forceState : !split3Mode;
  localStorage.setItem(STORAGE_SPLIT3_KEY, split3Mode ? "1" : "0");
  applySplit3Mode();
  showToast(split3Mode ? "Экран разделён на 3 части (можно тянуть в режиме макета)" : "Обычный режим экрана");
}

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
    const expr = normalizeCalcPowersForEval(inp.value)
      .replace(/\bpi\b/gi, "Math.PI")
      .replace(/\bans\b/gi, `(${calcLastAns})`)
      .replace(/\bln\s*\(/gi, "Math.log(")
      .replace(/\be\b/g, "Math.E")
      .replace(/−/g, "-");
    const res = new Function("fact", `with (Math) { return (${expr}); }`)(calcFactorial);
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

function getPages() { return Array.from(pagesStackEl.querySelectorAll(".word-sheet")); }
function getActivePage() {
  if (activePageEl && pagesStackEl.contains(activePageEl)) return activePageEl;
  return getPages()[0] || createPageElement("");
}
function getAllPagesText() { return getPages().map(p => p.innerText || "").join("\n\n"); }

function checkPageOverflowAndCreateNext(sheet) {
  if (!sheet) return;
  const stack = document.getElementById("pages-stack");
  if (!stack || !stack.classList.contains("fixed-page-mode")) return;

  if (sheet.scrollHeight > sheet.clientHeight + 2) {
    const pages = getPages();
    const idx = pages.indexOf(sheet);
    let nextSheet = pages[idx + 1];

    if (!nextSheet) {
      nextSheet = createPageElement("");
      showToast(`Лист ${idx + 1} заполнен — создан лист ${idx + 2}`);
    }

    const lastNode = sheet.lastChild;
    if (lastNode && sheet.childNodes.length > 1) {
      if (nextSheet.firstChild) {
        nextSheet.insertBefore(lastNode, nextSheet.firstChild);
      } else {
        nextSheet.appendChild(lastNode);
      }
    }

    activePageEl = nextSheet;
    nextSheet.focus();
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      range.selectNodeContents(nextSheet);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }

    updateStats();
    saveDocumentDraft(true);
  }
}

function createPageElement(initialHtml = "") {
  const frame = document.createElement("div");
  frame.className = "page-frame";

  const caption = document.createElement("div");
  caption.className = "page-caption";
  caption.innerHTML = `<span class="page-num-label">Лист 1</span><button type="button" class="page-del-btn" title="Удалить этот лист">Удалить лист</button>`;

  const sheet = document.createElement("div");
  sheet.className = "word-sheet";
  sheet.contentEditable = "true";
  sheet.dataset.placeholder = "Начни писать научный текст здесь... Нажми на любую формулу, чтобы редактировать её вживую.";
  sheet.innerHTML = initialHtml;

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
  sheet.addEventListener("input", () => {
    activePageEl = sheet;
    normalizePageMedia(sheet);
    updateStats();
    clearTimeout(autoPageTimer);
    autoPageTimer = setTimeout(() => checkPageOverflowAndCreateNext(sheet), 40);
  });

  sheet.addEventListener("paste", (event) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type && item.type.startsWith("image/")) {
        event.preventDefault();
        if (item.type !== "image/jpeg") {
          showToast("Разрешена вставка фото только в формате JPEG (.jpg / .jpeg)");
          return;
        }
        const file = item.getAsFile();
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          activePageEl = sheet;
          saveSelection();
          const wrap = buildResizableImage(reader.result, "Вставленное изображение");
          insertNodeAtCursor(wrap);
          updateStats();
          saveDocumentDraft(true);
          showToast("Картинка вставлена (пропорционально тянется и ужимается за угол)");
        };
        reader.readAsDataURL(file);
        return;
      }
    }
    setTimeout(() => { normalizePageMedia(sheet); updateStats(); }, 30);
  });

  frame.appendChild(caption);
  frame.appendChild(sheet);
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
  window.currentLineHeight = String(val);
  localStorage.setItem("scs-editor-line-height-v1", window.currentLineHeight);
  const target = getActiveEditableTarget();
  const sel = window.getSelection();
  let block = null;
  if (sel && sel.rangeCount > 0) {
    let n = sel.anchorNode;
    if (n && n.nodeType === 3) n = n.parentElement;
    block = n?.closest?.("p, h1, h2, h3, blockquote, td, th, .doc-table-title, div");
  }
  if (block && block !== target && target.contains(block)) {
    block.style.lineHeight = window.currentLineHeight;
  } else {
    target.style.lineHeight = window.currentLineHeight;
  }
  saveDocumentDraft(true);
}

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
  } catch {}
}

document.addEventListener("selectionchange", updateFormatToolbarState);

function applyWorkspaceLayout(cfg) {
  currentLayout = {
    pdfWidth: Math.max(180, Math.min(600, Number(cfg.pdfWidth) || DEFAULT_LAYOUT.pdfWidth)),
    aiWidth: Math.max(180, Math.min(680, Number(cfg.aiWidth) || DEFAULT_LAYOUT.aiWidth)),
    presetsWidth: Math.max(180, Math.min(680, Number(cfg.presetsWidth) || DEFAULT_LAYOUT.presetsWidth)),
    aiHeight: Math.max(100, Math.min(800, Number(cfg.aiHeight) || DEFAULT_LAYOUT.aiHeight)),
    presetsHeight: Math.max(100, Math.min(800, Number(cfg.presetsHeight) || DEFAULT_LAYOUT.presetsHeight)),
    splitAiPct: Math.max(12, Math.min(55, Number(cfg.splitAiPct) || DEFAULT_LAYOUT.splitAiPct)),
    splitPresetsPct: Math.max(12, Math.min(55, Number(cfg.splitPresetsPct) || DEFAULT_LAYOUT.splitPresetsPct))
  };
  const root = document.documentElement;
  root.style.setProperty("--pdf-width", `${currentLayout.pdfWidth}px`);
  root.style.setProperty("--ai-width", `${currentLayout.aiWidth}px`);
  root.style.setProperty("--presets-width", `${currentLayout.presetsWidth}px`);
  root.style.setProperty("--ai-height", `${currentLayout.aiHeight}px`);
  root.style.setProperty("--presets-height", `${currentLayout.presetsHeight}px`);
  root.style.setProperty("--split-ai-pct", `${currentLayout.splitAiPct}%`);
  root.style.setProperty("--split-presets-pct", `${currentLayout.splitPresetsPct}%`);

  const aiBadge = document.getElementById("badge-ai-width");
  const prBadge = document.getElementById("badge-presets-width");
  if (aiBadge) aiBadge.textContent = split3Mode ? `${Math.round(currentLayout.splitAiPct)}%` : `${Math.round(currentLayout.aiWidth)}px`;
  if (prBadge) prBadge.textContent = split3Mode ? `${Math.round(currentLayout.splitPresetsPct)}%` : `${Math.round(currentLayout.presetsWidth)}px`;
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

function ensureMobileResizeHandles() {
  const aiEl = document.getElementById("ai-sidebar");
  const prEl = document.getElementById("presets-sidebar");
  if (aiEl && !aiEl.querySelector('[data-panel="ai-bottom"]')) {
    const h = document.createElement("div");
    h.className = "panel-resize-handle bottom-handle";
    h.dataset.panel = "ai-bottom";
    h.title = "Потяните, чтобы изменить высоту панели AI";
    aiEl.appendChild(h);
  }
  if (prEl && !prEl.querySelector('[data-panel="presets-top"]')) {
    const h = document.createElement("div");
    h.className = "panel-resize-handle top-handle";
    h.dataset.panel = "presets-top";
    h.title = "Потяните, чтобы изменить высоту панели пресетов";
    prEl.appendChild(h);
  }
}

document.addEventListener("pointerdown", (e) => {
  const handle = e.target.closest(".panel-resize-handle");
  if (!handle || !layoutEditMode) return;
  e.preventDefault();
  e.stopPropagation();
  const panel = handle.dataset.panel;
  let startWidth = currentLayout.aiWidth;
  if (panel === "pdf-right") startWidth = currentLayout.pdfWidth;
  else if (panel.startsWith("presets")) startWidth = currentLayout.presetsWidth;

  activePanelDrag = {
    panel,
    handle,
    startX: e.clientX,
    startY: e.clientY,
    startWidth,
    startAiHeight: currentLayout.aiHeight,
    startPresetsHeight: currentLayout.presetsHeight,
    startSplitAiPct: currentLayout.splitAiPct,
    startSplitPresetsPct: currentLayout.splitPresetsPct
  };
  handle.classList.add("dragging");
  document.body.classList.add("is-resizing-panel");
});

document.addEventListener("pointermove", (e) => {
  if (activePanelDrag) {
    const dx = e.clientX - activePanelDrag.startX;
    const dy = e.clientY - activePanelDrag.startY;
    const vh = Math.max(300, window.innerHeight || 700);

    if (activePanelDrag.panel === "ai-right") applyWorkspaceLayout({ ...currentLayout, aiWidth: activePanelDrag.startWidth + dx });
    else if (activePanelDrag.panel === "ai-left") applyWorkspaceLayout({ ...currentLayout, aiWidth: activePanelDrag.startWidth - dx });
    else if (activePanelDrag.panel === "presets-left") applyWorkspaceLayout({ ...currentLayout, presetsWidth: activePanelDrag.startWidth - dx });
    else if (activePanelDrag.panel === "presets-right") applyWorkspaceLayout({ ...currentLayout, presetsWidth: activePanelDrag.startWidth + dx });
    else if (activePanelDrag.panel === "ai-bottom") {
      if (split3Mode) {
        const dpct = (dy / vh) * 100;
        applyWorkspaceLayout({ ...currentLayout, splitAiPct: activePanelDrag.startSplitAiPct + dpct });
      } else {
        applyWorkspaceLayout({ ...currentLayout, aiHeight: activePanelDrag.startAiHeight + dy });
      }
    } else if (activePanelDrag.panel === "presets-top") {
      if (split3Mode) {
        const dpct = (-dy / vh) * 100;
        applyWorkspaceLayout({ ...currentLayout, splitPresetsPct: activePanelDrag.startSplitPresetsPct + dpct });
      } else {
        applyWorkspaceLayout({ ...currentLayout, presetsHeight: activePanelDrag.startPresetsHeight - dy });
      }
    }
    return;
  }

  if (activeMediaDrag) {
    const dx = e.clientX - activeMediaDrag.startX;
    const dy = e.clientY - activeMediaDrag.startY;
    const newW = Math.max(60, Math.min(activeMediaDrag.maxWidth, activeMediaDrag.startWidth + dx));
    const newH = Math.max(40, Math.min(900, activeMediaDrag.startHeight + dy));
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

document.addEventListener("pointerup", () => {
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

  const handle = document.createElement("div");
  handle.className = "media-resize-handle";
  handle.title = "Потяните, чтобы пропорционально изменить размер";

  wrap.appendChild(img);
  wrap.appendChild(delBtn);
  wrap.appendChild(handle);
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
    if (!wrap.querySelector(".media-resize-handle")) {
      const handle = document.createElement("div");
      handle.className = "media-resize-handle";
      handle.title = "Потяните, чтобы пропорционально изменить размер";
      wrap.appendChild(handle);
    }
  });
}

pagesStackEl.addEventListener("pointerdown", (e) => {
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
    wrap.classList.add("resizing");
    activeMediaDrag = {
      wrap,
      startX: e.clientX,
      startY: e.clientY,
      startWidth: wrap.getBoundingClientRect().width,
      startHeight: wrap.getBoundingClientRect().height,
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

function openTableModal() {
  saveSelection();
  const titleEl = document.getElementById("table-title-input");
  if (titleEl) titleEl.value = "";
  document.getElementById("table-modal").classList.remove("hidden");
  setTimeout(() => titleEl?.focus(), 40);
}

function quickInsertTable(rows, cols) {
  document.getElementById("table-rows-input").value = rows;
  document.getElementById("table-cols-input").value = cols;
  const titleEl = document.getElementById("table-title-input");
  if (titleEl) titleEl.value = "";
  confirmInsertTable();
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
  if (!wrap.querySelector(".doc-table-title")) {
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
  const rows = Math.max(1, Math.min(30, parseInt(document.getElementById("table-rows-input").value, 10) || 3));
  const cols = Math.max(1, Math.min(15, parseInt(document.getElementById("table-cols-input").value, 10) || 3));
  const withHeader = document.getElementById("table-header-check")?.checked ?? true;
  const isStriped = document.getElementById("table-striped-check")?.checked ?? false;
  const titleText = (document.getElementById("table-title-input")?.value || "").trim();

  closeModal("table-modal");
  if (activeTabId !== "document") switchTab("document");

  const wrap = document.createElement("div");
  wrap.className = "doc-table-wrap" + (isStriped ? " is-striped" : "");
  wrap.contentEditable = "false";

  let theadHtml = "";
  if (withHeader) {
    const ths = Array.from({ length: cols }, (_, c) => `<th contenteditable="true">Колонка ${c + 1}</th>`).join("");
    theadHtml = `<thead><tr>${ths}</tr></thead>`;
  }
  const bodyRows = Array.from({ length: rows }, () => {
    const tds = Array.from({ length: cols }, () => `<td contenteditable="true"></td>`).join("");
    return `<tr>${tds}</tr>`;
  }).join("");

  wrap.innerHTML = `
    <div class="doc-table-tools">
      <button type="button" data-tbl-act="add-row">+ Строка</button>
      <button type="button" data-tbl-act="del-row">− Строка</button>
      <button type="button" data-tbl-act="add-col">+ Столбец</button>
      <button type="button" data-tbl-act="del-col">− Столбец</button>
      <button type="button" data-tbl-act="toggle-header">Заголовок</button>
      <button type="button" data-tbl-act="del-tbl" class="danger">Удалить</button>
    </div>
    <div class="doc-table-title" contenteditable="true" data-placeholder="Название таблицы…">${escapeHtml(titleText)}</div>
    <table class="doc-table">${theadHtml}<tbody>${bodyRows}</tbody></table>
  `;

  insertNodeAtCursor(wrap);
  attachTableResizers(wrap);
  setActiveTable(wrap);
  switchRibbonTab("tables");
  wrap.querySelector("tbody td, thead th")?.focus();
  updateStats();
  saveDocumentDraft(true);
  showToast("Блок таблицы вставлен — тяните границы строк и столбцов мышью");
}

function handleTableAction(wrap, act) {
  if (!wrap) return;
  const table = wrap.querySelector(".doc-table");
  if (!table) return;
  const tbody = table.querySelector("tbody");
  const theadRow = table.querySelector("thead tr");

  if (act === "del-tbl") {
    if (window.activeTableWrap === wrap) clearActiveTable();
    wrap.remove();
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
    tr.cells[0]?.focus();
  } else if (act === "del-row" && tbody && tbody.rows.length > 1) {
    tbody.deleteRow(tbody.rows.length - 1);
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

pagesStackEl.addEventListener("keydown", (e) => {
  if (e.key !== "Tab") return;
  const cell = e.target.closest(".doc-table td, .doc-table th");
  if (!cell) return;
  e.preventDefault();
  const table = cell.closest(".doc-table");
  const cells = Array.from(table.querySelectorAll("th, td"));
  const idx = cells.indexOf(cell);
  if (idx === -1) return;
  if (e.shiftKey) { if (idx > 0) cells[idx - 1].focus(); }
  else if (idx + 1 < cells.length) cells[idx + 1].focus();
  else handleTableAction(table.closest(".doc-table-wrap"), "add-row");
});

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

function triggerImageInsert() {
  saveSelection();
  document.getElementById("doc-image-input")?.click();
}

document.getElementById("doc-image-input")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const isJpeg = file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name);
  if (!isJpeg) {
    showToast("Можно загружать только изображения JPEG (.jpg / .jpeg)");
    e.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (activeTabId !== "document") switchTab("document");
    insertNodeAtCursor(buildResizableImage(reader.result, file.name, 460));
    updateStats();
    saveDocumentDraft(true);
    showToast("Фото вставлено (можно ужимать и растягивать пропорционально)");
  };
  reader.readAsDataURL(file);
  e.target.value = "";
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

let activeGraphSymbolCat = 0;

function latexToJsExpr(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";

  s = s.replace(/^\$+|\$+$/g, "").replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, "");

  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1)/($2))");
  }
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, "sqrt($1)");
  s = s.replace(/\^\s*\{([^{}]*)\}/g, "**($1)");
  s = s.replace(/\^\s*([a-zA-Z0-9]+)/g, "**($1)");
  s = s.replace(/\\left\||\\right\|/g, "|");
  s = s.replace(/\|([^|]+)\|/g, "abs($1)");
  s = s.replace(/\\cdot|\\times/g, "*");
  s = s.replace(/\\pi\b/g, "PI");
  s = s.replace(/\\left|\\right/g, "");
  s = s.replace(/\\(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|exp|abs|floor|ceil)\b/g, "$1");
  s = s.replace(/\\ln\b/g, "log");
  s = s.replace(/\\log_?\{?10\}?/g, "log10");
  s = s.replace(/\{/g, "(").replace(/\}/g, ")");
  s = s.replace(/\b(sin|cos|tan|sqrt|log|log10|exp|abs)\s+\(/g, "$1(");

  return s;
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
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const rawExpr = (document.getElementById("graph-expr-input")?.value || "").trim();
  const jsExpr = latexToJsExpr(rawExpr);
  const xLabel = (document.getElementById("graph-xlabel")?.value || "x").trim();
  const yLabel = (document.getElementById("graph-ylabel")?.value || "y").trim();
  const xmin = parseFloat(document.getElementById("graph-xmin")?.value) || -10;
  const xmax = parseFloat(document.getElementById("graph-xmax")?.value) || 10;
  const showTicks = Boolean(document.getElementById("graph-show-ticks")?.checked);
  const stepX = Math.max(0.05, parseFloat(document.getElementById("graph-step-x")?.value) || 2);
  const stepY = Math.max(0.05, parseFloat(document.getElementById("graph-step-y")?.value) || 0.5);
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, w, h);
  if (!jsExpr || xmax <= xmin) return;

  let fn;
  try { fn = new Function("x", `with (Math) { return (${jsExpr}); }`); }
  catch { return; }

  const samples = [];
  let ymin = Infinity;
  let ymax = -Infinity;
  for (let i = 0; i <= w; i++) {
    const x = xmin + (i / w) * (xmax - xmin);
    let y;
    try { y = Number(fn(x)); } catch { y = NaN; }
    samples.push({ x, y });
    if (Number.isFinite(y)) { if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
  }
  if (!Number.isFinite(ymin) || !Number.isFinite(ymax)) return;
  if (Math.abs(ymax - ymin) < 1e-9) { ymin -= 1; ymax += 1; }
  const pad = (ymax - ymin) * 0.12;
  ymin -= pad; ymax += pad;

  const toX = (x) => ((x - xmin) / (xmax - xmin)) * w;
  const toY = (y) => h - ((y - ymin) / (ymax - ymin)) * h;

  const ox = xmin <= 0 && xmax >= 0 ? toX(0) : 28;
  const oy = ymin <= 0 && ymax >= 0 ? toY(0) : h - 22;

  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1;
  const startX = Math.ceil(xmin / stepX) * stepX;
  for (let x = startX; x <= xmax; x += stepX) {
    const px = toX(x);
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
  }
  const startY = Math.ceil(ymin / stepY) * stepY;
  for (let y = startY; y <= ymax; y += stepY) {
    const py = toY(y);
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
  }

  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w, oy); ctx.stroke();

  if (showTicks) {
    ctx.strokeStyle = "#94a3b8";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px system-ui, sans-serif";
    ctx.lineWidth = 1;

    ctx.textAlign = "center";
    for (let x = startX; x <= xmax; x += stepX) {
      if (Math.abs(x) < 1e-6 && xmin <= 0 && xmax >= 0) continue;
      const px = toX(x);
      ctx.beginPath(); ctx.moveTo(px, oy - 4); ctx.lineTo(px, oy + 4); ctx.stroke();
      ctx.fillText(formatTickVal(x), px, Math.min(h - 4, oy + 14));
    }

    ctx.textAlign = "right";
    for (let y = startY; y <= ymax; y += stepY) {
      if (Math.abs(y) < 1e-6 && ymin <= 0 && ymax >= 0) continue;
      const py = toY(y);
      ctx.beginPath(); ctx.moveTo(ox - 4, py); ctx.lineTo(ox + 4, py); ctx.stroke();
      ctx.fillText(formatTickVal(y), Math.max(24, ox - 7), py + 3);
    }
  }

  ctx.strokeStyle = "#6366f1";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  let started = false;
  for (const pt of samples) {
    if (!Number.isFinite(pt.y)) { started = false; continue; }
    const px = toX(pt.x);
    const py = toY(pt.y);
    if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
  }
  ctx.stroke();

  ctx.fillStyle = "#e2e8f0";
  ctx.font = 'italic 13px "Cambria Math", Georgia, serif';
  ctx.textAlign = "right";
  ctx.fillText(xLabel, w - 10, Math.min(h - 8, Math.max(18, oy - 8)));
  ctx.textAlign = "left";
  ctx.fillText(yLabel, Math.min(w - 60, Math.max(8, ox + 8)), 16);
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
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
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
  const docContext = [docTitleEl.value ? `Заголовок: ${docTitleEl.value}` : "", allText ? `Текст:\n${allText}` : ""].filter(Boolean).join("\n\n");

  try {
    const res = await fetch(`${API_URL}/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, context: docContext || null, history: aiHistory })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || `Ошибка сервера (${res.status})`);
    const replyText = data.reply || "Пустой ответ от модели.";
    reply.innerHTML = safeRenderRichText(replyText);
    appendAiFormulaActions(reply, extractFormulasFromText(replyText));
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
    else { el.className = "ai-msg assistant"; el.innerHTML = safeRenderRichText(item.text); appendAiFormulaActions(el, extractFormulasFromText(item.text)); }
    list.appendChild(el);
  }
  list.scrollTop = list.scrollHeight;
}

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
      <div class="sheet-tab ${activeTabId === preset.id ? "active" : ""}" data-tab-id="${preset.id}" ${style} draggable="true" ondragstart="onTabDragStart(event, '${preset.id}')" ondblclick="renamePresetById('${preset.id}')" onclick="switchTab('${preset.id}')" title="Перетащи в папку · Двойной клик — переименовать">
        <span>${escapeHtml(preset.name || "Без названия")}</span>
        <button class="tab-mini-btn" onclick="event.stopPropagation();recolorPresetById('${preset.id}')" title="Цвет">●</button>
        <button class="tab-close" onclick="closePresetTab(event, '${preset.id}')" title="Закрыть вкладку">&times;</button>
      </div>
    `;
  };

  const docTabHtml = `<button class="sheet-tab ${activeTabId === "document" ? "active" : ""}" onclick="switchTab('document')"><span>Документ</span></button>`;

  const foldersHtml = tabFolders.map(f => {
    const innerTabs = (f.tabIds || []).map(id => presets.find(p => p.id === id)).filter(Boolean);
    const expanded = f.open ? innerTabs.map(makeTabHtml).join("") : "";
    return `
      <div class="tabs-folder-chip" data-tab-folder-id="${f.id}" ondragover="event.preventDefault();this.classList.add('dragover')" ondragleave="this.classList.remove('dragover')" ondrop="onTabFolderDrop(event, '${f.id}')">
        <span onclick="toggleTabFolderOpen('${f.id}')" ondblclick="renameTabFolder('${f.id}')" title="Клик — открыть/скрыть · Двойной клик — переименовать">📁 ${escapeHtml(f.name)} (${innerTabs.length})</span>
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
      <div class="preset-formula-item ${f.id === activeFormulaId ? "active" : ""}" draggable="true" ondragstart='onFormulaDragStart(event, ${JSON.stringify(f.latex || "")})' onclick="selectPresetFormula('${f.id}')">
        <div class="formula-item-content">
          <div class="formula-item-render">${renderLatexToHtml(f.latex)}</div>
          <div class="formula-item-raw">#${idx + 1} · ${escapeHtml(f.latex || "пусто")}</div>
        </div>
        <button class="formula-delete-btn" onclick="deletePresetFormula(event, '${f.id}')" title="Удалить формулу">&times;</button>
      </div>
    `)
    .join("");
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

let lastPresetLiveRange = null;

document.addEventListener("selectionchange", () => {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !formulaLivePreviewEl) return;
  const r = sel.getRangeAt(0);
  if (formulaLivePreviewEl.contains(r.commonAncestorContainer)) {
    lastPresetLiveRange = r.cloneRange();
  }
});

function insertSnippet(snippet) {
  if (
    lastPresetLiveRange &&
    formulaLivePreviewEl &&
    formulaLivePreviewEl.contains(lastPresetLiveRange.commonAncestorContainer) &&
    typeof SCSLatex !== "undefined"
  ) {
    const html = renderLatexToHtml(snippet, true);
    const tmp = document.createElement("span");
    tmp.innerHTML = html;
    const frag = document.createDocumentFragment();
    while (tmp.firstChild) frag.appendChild(tmp.firstChild);

    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(lastPresetLiveRange);
    lastPresetLiveRange.deleteContents();
    const lastNode = frag.lastChild;
    lastPresetLiveRange.insertNode(frag);

    if (lastNode) {
      const nextRange = document.createRange();
      nextRange.setStartAfter(lastNode);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      lastPresetLiveRange = nextRange.cloneRange();
    }

    formulaLivePreviewEl.dispatchEvent(new Event("input"));
    formulaLivePreviewEl.focus();
    return;
  }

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
      <div class="preset-chip-wrap" data-preset-id="${p.id}" ${borderStyle} draggable="true" ondragstart="onPresetDragStart(event, '${p.id}')">
        <button class="preset-chip" ${textStyle} onclick="switchTab('${p.id}')" ondblclick="renamePresetById('${p.id}')" title="Клик — открыть · Двойной клик — переименовать · Перетащи в папку">${escapeHtml(p.name || "Пресет")}</button>
        <button class="tab-mini-btn" onclick="event.stopPropagation();recolorPresetById('${p.id}')" title="Изменить цвет">●</button>
        <button class="preset-chip-del" onclick="deletePresetById('${p.id}')" title="Удалить пресет">&times;</button>
      </div>
    `;
  };

  if (presetsFoldersEl) {
    presetsFoldersEl.innerHTML = presetFolders.map(folder => {
      const items = presets.filter(p => p.folderId === folder.id);
      return `
        <div class="folder-block" data-folder-id="${folder.id}" ondragover="event.preventDefault();this.classList.add('dragover')" ondragleave="this.classList.remove('dragover')" ondrop="onPresetFolderDrop(event, '${folder.id}')">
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
            <button class="feed-formula-card" draggable="true" ondragstart='onFormulaDragStart(event, ${JSON.stringify(it.latex)})' onclick="openVarsModal(${it.idx})">
              <div class="feed-formula-render">${renderLatexToHtml(it.latex)}</div>
            </button>
          `).join("") +
          `</div>`;

      return `
        <div class="feed-group-block" ${borderStyle}>
          <div class="feed-group-header">
            <span ${titleStyle}>${escapeHtml(group.name)} (${group.items.length})</span>
            <button type="button" class="inline-mini-btn" onclick="togglePresetBlockHidden('${escapeHtml(group.key)}')" title="${isHidden ? "Показать" : "Скрыть"} формулы">${isHidden ? "👁‍🗨" : "👁"}</button>
          </div>
          ${bodyHtml}
        </div>
      `;
    })
    .join("");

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
  const space = document.createTextNode("\u200B ");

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

  const space = document.createTextNode("\u200B ");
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
  const pagesHtml = getPages().map(p => p.innerHTML);
  const draft = {
    title: docTitleEl.value,
    tag: docTagEl.value,
    pages: pagesHtml,
    html: pagesHtml[0] || "",
    aiHistory,
    updatedAt: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
  };
  localStorage.setItem(STORAGE_DOC_KEY, JSON.stringify(draft));
  document.getElementById("save-state").textContent = `Сохранено в ${draft.updatedAt}`;
  if (!silent) showToast("Документ и пресеты сохранены");
}

function saveAll() { persistPresets(); saveDocumentDraft(false); }

function clearDocument() {
  activeInlineBlock = null; activeCaseRow = null; formulaModeActive = false; updateFormulaModeBtn();
  clearActiveTable();
  docTitleEl.value = ""; docTagEl.value = "";
  pagesStackEl.innerHTML = ""; activePageEl = createPageElement("");
  aiHistory = []; renderAiHistory();
  localStorage.removeItem(STORAGE_DOC_KEY);
  document.getElementById("save-state").textContent = "Лист очищен";
  updateStats();
  showToast("Лист документа очищен");
}

function loadState() {
  pagesStackEl.innerHTML = "";
  let loadedPages = [];

  try {
    const rawDoc = localStorage.getItem(STORAGE_DOC_KEY);
    if (rawDoc) {
      const draft = JSON.parse(rawDoc);
      docTitleEl.value = draft.title || "";
      docTagEl.value = draft.tag || "";
      if (Array.isArray(draft.pages) && draft.pages.length) loadedPages = draft.pages;
      else if (draft.html) loadedPages = [draft.html];
      aiHistory = Array.isArray(draft.aiHistory) ? draft.aiHistory : [];
      if (draft.updatedAt) document.getElementById("save-state").textContent = `Загружен черновик от ${draft.updatedAt}`;
    }
  } catch {}

  if (!loadedPages.length) loadedPages = [""];
  loadedPages.forEach(html => createPageElement(html));
  activePageEl = getPages()[0] || null;

  try { presets = JSON.parse(localStorage.getItem(STORAGE_PRESETS_KEY) || "[]") || []; mergeDuplicatePresetsByName(); } catch { presets = []; }
  try { presetFolders = JSON.parse(localStorage.getItem(STORAGE_PRESET_FOLDERS_KEY) || "[]") || []; } catch { presetFolders = []; }
  try { tabFolders = JSON.parse(localStorage.getItem(STORAGE_TAB_FOLDERS_KEY) || "[]") || []; } catch { tabFolders = []; }

  ensureMobileResizeHandles();
  applySplit3Mode();
  loadWorkspaceLayout();
  if (typeof window.applyPageSize === "function") window.applyPageSize();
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

function insertAxisBlock() {
  if (activeTabId !== "document") switchTab("document");

  const wrap = document.createElement("div");
  wrap.className = "doc-axis-wrap";
  wrap.contentEditable = "false";

  wrap.innerHTML = `
    <div class="doc-axis-tools">
      <button type="button" data-axis-act="add-dot">+ Точка</button>
      <button type="button" data-axis-act="add-tick">+ Чёрточка</button>
      <button type="button" data-axis-act="del-axis" class="danger">Удалить ось</button>
    </div>
    <div class="doc-axis-canvas">
      <div class="doc-axis-line">
        <div class="doc-axis-arrow"></div>
        <div class="doc-axis-label" contenteditable="true" title="Подпись оси">x</div>
      </div>
    </div>
  `;

  insertNodeAtCursor(wrap);
  const afterP = document.createElement("p");
  afterP.innerHTML = "<br>";
  wrap.after(afterP);
  const line = wrap.querySelector(".doc-axis-line");
  addAxisPoint(line, 25, "dot", "A");
  addAxisPoint(line, 75, "dot", "B");
  rebuildAxisIntervals(line);
  updateStats();
  saveDocumentDraft(true);
  showToast("Ось вставлена: тяните точки, подписывайте и пишите в блоках между ними");
}

function addAxisPoint(line, posPercent, type = "dot", labelText = "") {
  if (!line) return;
  const clamped = Math.max(2, Math.min(96, posPercent));

  const pt = document.createElement("div");
  pt.className = `doc-axis-point ${type === "tick" ? "is-tick" : "is-dot"}`;
  pt.dataset.pos = String(clamped);
  pt.style.left = `${clamped}%`;
  pt.innerHTML = `
    <button type="button" class="doc-axis-pt-del" title="Удалить метку">&times;</button>
    <div class="doc-axis-marker" title="Потяните, чтобы переместить"></div>
    <div class="doc-axis-pt-label" contenteditable="true" title="Кликните, чтобы подписать">${escapeHtml(labelText)}</div>
  `;

  line.appendChild(pt);
  return pt;
}

function rebuildAxisIntervals(line) {
  if (!line) return;

  const prevTop = {};
  const prevBottom = {};
  line.querySelectorAll(".doc-axis-interval").forEach(el => {
    const idx = el.dataset.idx;
    if (el.classList.contains("pos-top")) prevTop[idx] = el.innerHTML;
    else prevBottom[idx] = el.innerHTML;
  });
  line.querySelectorAll(".doc-axis-interval").forEach(el => el.remove());

  const pts = Array.from(line.querySelectorAll(".doc-axis-point"))
    .map(el => ({ el, pos: parseFloat(el.dataset.pos) || 0 }))
    .sort((a, b) => a.pos - b.pos);

  const boundaries = [0, ...pts.map(p => p.pos), 98];

  for (let i = 0; i < boundaries.length - 1; i++) {
    const left = boundaries[i];
    const width = Math.max(4, boundaries[i + 1] - left);

    const topBox = document.createElement("div");
    topBox.className = "doc-axis-interval pos-top";
    topBox.contentEditable = "true";
    topBox.dataset.idx = String(i);
    topBox.dataset.placeholder = "Текст сверху";
    topBox.style.left = `${left}%`;
    topBox.style.width = `${width}%`;
    if (prevTop[i]) topBox.innerHTML = prevTop[i];

    const botBox = document.createElement("div");
    botBox.className = "doc-axis-interval pos-bottom";
    botBox.contentEditable = "true";
    botBox.dataset.idx = String(i);
    botBox.dataset.placeholder = "Текст снизу";
    botBox.style.left = `${left}%`;
    botBox.style.width = `${width}%`;
    if (prevBottom[i]) botBox.innerHTML = prevBottom[i];

    line.appendChild(topBox);
    line.appendChild(botBox);
  }
}

let activeAxisDrag = null;

pagesStackEl.addEventListener("click", (e) => {
  const axisBtn = e.target.closest("[data-axis-act]");
  if (axisBtn) {
    e.preventDefault();
    e.stopPropagation();
    const wrap = axisBtn.closest(".doc-axis-wrap");
    const line = wrap?.querySelector(".doc-axis-line");
    const act = axisBtn.dataset.axisAct;

    if (act === "del-axis") {
      wrap?.remove();
    } else if (act === "add-dot" || act === "add-tick") {
      const existing = line.querySelectorAll(".doc-axis-point").length;
      const pos = Math.min(92, 15 + existing * 18);
      addAxisPoint(line, pos, act === "add-tick" ? "tick" : "dot", `t${existing + 1}`);
      rebuildAxisIntervals(line);
    }
    saveDocumentDraft(true);
    return;
  }

  const delPt = e.target.closest(".doc-axis-pt-del");
  if (delPt) {
    e.preventDefault();
    e.stopPropagation();
    const pt = delPt.closest(".doc-axis-point");
    const line = pt?.closest(".doc-axis-line");
    pt?.remove();
    rebuildAxisIntervals(line);
    saveDocumentDraft(true);
  }
});

pagesStackEl.addEventListener("pointerdown", (e) => {
  const marker = e.target.closest(".doc-axis-marker");
  if (!marker) return;
  const pt = marker.closest(".doc-axis-point");
  const line = pt?.closest(".doc-axis-line");
  if (!pt || !line) return;

  e.preventDefault();
  e.stopPropagation();
  activeAxisDrag = { pt, line, rect: line.getBoundingClientRect() };
});

document.addEventListener("pointermove", (e) => {
  if (!activeAxisDrag) return;
  const { pt, line, rect } = activeAxisDrag;
  const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
  const clamped = Math.max(2, Math.min(96, pct));
  pt.dataset.pos = String(clamped);
  pt.style.left = `${clamped}%`;
  rebuildAxisIntervals(line);
});

document.addEventListener("pointerup", () => {
  if (!activeAxisDrag) return;
  activeAxisDrag = null;
  saveDocumentDraft(true);
});

pagesStackEl.addEventListener("mouseup", (e) => {
  const sheet = e.target.closest(".word-sheet");
  if (!sheet) return;
  if (e.target.closest(".doc-math, .doc-axis-wrap, .doc-table-wrap, .resizable-media")) return;

  const clickX = e.clientX;
  const clickY = e.clientY;

  setTimeout(() => {
    const sel = window.getSelection();
    if (!sel || !sel.isCollapsed) return;

    const nonEditables = Array.from(sheet.querySelectorAll(".doc-math"));
    for (const el of nonEditables) {
      const r = el.getBoundingClientRect();
      const sameRow = clickY >= r.top - 6 && clickY <= r.bottom + 6;
      if (sameRow && clickX > r.right - 2) {
        let next = el.nextSibling;
        if (!next || next.nodeType !== 3 || next.nodeValue === "") {
          next = document.createTextNode("\u200B");
          el.after(next);
        }
        const range = document.createRange();
        range.setStart(next, next.nodeValue.length);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        sheet.focus();
        break;
      }
    }
  }, 0);
});


let touchDndState = null;

function clearDndHighlights() {
  document.querySelectorAll(".folder-block.dragover, .tabs-folder-chip.dragover").forEach(el => {
    el.classList.remove("dragover");
  });
}

function movePresetToFolder(presetId, folderId) {
  const preset = presets.find(p => p.id === presetId);
  const folder = presetFolders.find(f => f.id === folderId);
  if (!preset || !folder) return;
  preset.folderId = folderId || "";
  persistPresets();
  renderPresetFolderOptions();
  renderPresetsSidebar();
  showToast(`Пресет «${preset.name}» перемещён в папку «${folder.name}»`);
}

function moveTabToFolder(tabId, folderId) {
  const folder = tabFolders.find(f => f.id === folderId);
  if (!folder) return;
  tabFolders.forEach(f => { f.tabIds = (f.tabIds || []).filter(id => id !== tabId); });
  if (!Array.isArray(folder.tabIds)) folder.tabIds = [];
  folder.tabIds.push(tabId);
  localStorage.setItem(STORAGE_TAB_FOLDERS_KEY, JSON.stringify(tabFolders));
  renderTabs();
  showToast(`Лист перемещён в папку «${folder.name}»`);
}

document.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
  if (e.target.closest("button.tab-close, button.tab-mini-btn, button.preset-chip-del")) return;

  const presetEl = e.target.closest(".preset-chip-wrap[data-preset-id]");
  if (presetEl) {
    touchDndState = {
      type: "preset",
      id: presetEl.dataset.presetId,
      el: presetEl,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghost: null,
      targetFolder: null
    };
    return;
  }

  const tabEl = e.target.closest(".sheet-tab[data-tab-id]");
  if (tabEl) {
    touchDndState = {
      type: "tab",
      id: tabEl.dataset.tabId,
      el: tabEl,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghost: null,
      targetFolder: null
    };
  }
}, { passive: true });

document.addEventListener("pointermove", (e) => {
  if (!touchDndState) return;
  const dx = e.clientX - touchDndState.startX;
  const dy = e.clientY - touchDndState.startY;
  if (!touchDndState.active) {
    if (Math.hypot(dx, dy) < 10) return;
    touchDndState.active = true;
    const ghost = touchDndState.el.cloneNode(true);
    ghost.className += " touch-dnd-ghost";
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    document.body.appendChild(ghost);
    touchDndState.ghost = ghost;
  }

  if (touchDndState.ghost) {
    touchDndState.ghost.style.left = `${e.clientX}px`;
    touchDndState.ghost.style.top = `${e.clientY}px`;
    touchDndState.ghost.style.display = "none";
    const under = document.elementFromPoint(e.clientX, e.clientY);
    touchDndState.ghost.style.display = "";

    clearDndHighlights();
    touchDndState.targetFolder = null;

    if (touchDndState.type === "preset") {
      const folderEl = under?.closest?.(".folder-block[data-folder-id]");
      if (folderEl) {
        folderEl.classList.add("dragover");
        touchDndState.targetFolder = folderEl.dataset.folderId;
      }
    } else if (touchDndState.type === "tab") {
      const folderEl = under?.closest?.(".tabs-folder-chip[data-tab-folder-id]");
      if (folderEl) {
        folderEl.classList.add("dragover");
        touchDndState.targetFolder = folderEl.dataset.tabFolderId;
      }
    }
  }
}, { passive: true });

document.addEventListener("pointerup", () => {
  if (!touchDndState) return;
  const state = touchDndState;
  touchDndState = null;

  if (state.ghost) state.ghost.remove();
  clearDndHighlights();

  if (state.active && state.targetFolder) {
    if (state.type === "preset") movePresetToFolder(state.id, state.targetFolder);
    else if (state.type === "tab") moveTabToFolder(state.id, state.targetFolder);
  }
});

applyTheme();
loadState();
