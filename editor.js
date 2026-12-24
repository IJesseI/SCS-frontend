const API_URL = "http://aeagbohztksdqiqzuzrpsp3a.147.45.75.150.sslip.io";
const STORAGE_DOC_KEY = "scs-editor-doc-v2";
const STORAGE_PRESETS_KEY = "scs-editor-presets-v1";
const STORAGE_FONT_KEY = "scs-editor-font-v1";
const STORAGE_LAYOUT_KEY = "scs-editor-layout-v1";

const DEFAULT_LAYOUT = {
  aiWidth: 400,
  presetsWidth: 380,
  sheetWidth: 794,
  sheetPad: 56
};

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
      ["ℓ", "\\ell "], ["ℏ", "\\hbar "], ["℘", "\\wp "], ["ℜ", "\\Re "], ["ℑ", "\\Im "]
    ]
  },
  {
    name: "Скобки / Топология",
    items: [
      ["⟨", "\\langle "], ["⟩", "\\rangle "], ["⌊", "\\lfloor "], ["⌋", "\\rfloor "],
      ["⌈", "\\lceil "], ["⌉", "\\rceil "], ["‖", "\\| "], ["⟦", "[["], ["⟧", "]]"],
      ["…", "\\ldots "], ["⋯", "\\cdots "], ["⋮", "\\vdots "], ["⋱", "\\ddots "],
      ["′", "\\prime "], ["°", "\\degree "], ["∠", "\\angle "], ["△", "\\triangle "],
      ["∩", "\\cap "], ["∪", "\\cup "], ["∂", "\\partial "], ["∅", "\\emptyset "]
    ]
  }
];

let presets = [];
let openTabIds = [];
let activeTabId = "document";
let activeFormulaId = null;
let activeSymbolCat = 0;
let activeModalSymbolCat = 0;
let scriptMode = null;

let savedRange = null;
let selectedFormulaForModal = null;
let currentVarSubstitutions = {};
let activeInlineBlock = null;
let aiHistory = [];
let formulaModeActive = false;

const docTitleEl = document.getElementById("doc-title");
const docTagEl = document.getElementById("doc-tag");
const docBodyEl = document.getElementById("doc-body");
const tabsBarEl = document.getElementById("tabs-bar");
const documentViewEl = document.getElementById("document-view");
const presetViewEl = document.getElementById("preset-view");
const presetNameInputEl = document.getElementById("preset-name-input");
const formulaLatexInputEl = document.getElementById("formula-latex-input");
const formulaLivePreviewEl = document.getElementById("formula-live-preview");
const activeFormulaLabelEl = document.getElementById("active-formula-label");
const presetFormulasListEl = document.getElementById("preset-formulas-list");
const presetsFeedEl = document.getElementById("presets-feed");
const presetsChipsEl = document.getElementById("presets-chips");

function applyTheme() {
  document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light");
}

function changeDocFont(fontValue) {
  docBodyEl.style.fontFamily = fontValue;
  localStorage.setItem(STORAGE_FONT_KEY, fontValue);
}

function loadDocFont() {
  const saved = localStorage.getItem(STORAGE_FONT_KEY);
  const select = document.getElementById("font-select");
  if (saved) {
    docBodyEl.style.fontFamily = saved;
    if (select) select.value = saved;
  }
}

/* === Настройка и сброс рабочего места === */

function applyWorkspaceLayout(cfg) {
  const root = document.documentElement;
  root.style.setProperty("--ai-width", `${cfg.aiWidth}px`);
  root.style.setProperty("--presets-width", `${cfg.presetsWidth}px`);
  root.style.setProperty("--sheet-width", `${cfg.sheetWidth}px`);
  root.style.setProperty("--sheet-pad", `${cfg.sheetPad}px`);

  const setVal = (id, val, labelId) => {
    const el = document.getElementById(id);
    const lbl = document.getElementById(labelId);
    if (el) el.value = val;
    if (lbl) lbl.textContent = `${val}px`;
  };
  setVal("ws-ai-width", cfg.aiWidth, "ws-ai-val");
  setVal("ws-presets-width", cfg.presetsWidth, "ws-presets-val");
  setVal("ws-sheet-width", cfg.sheetWidth, "ws-sheet-val");
  setVal("ws-sheet-pad", cfg.sheetPad, "ws-pad-val");
}

function loadWorkspaceLayout() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_LAYOUT_KEY) || "null");
    applyWorkspaceLayout({ ...DEFAULT_LAYOUT, ...(saved || {}) });
  } catch {
    applyWorkspaceLayout(DEFAULT_LAYOUT);
  }
}

function openWorkspaceModal() {
  document.getElementById("workspace-modal").classList.remove("hidden");
}

function previewWorkspaceLayout() {
  const cfg = {
    aiWidth: Number(document.getElementById("ws-ai-width").value),
    presetsWidth: Number(document.getElementById("ws-presets-width").value),
    sheetWidth: Number(document.getElementById("ws-sheet-width").value),
    sheetPad: Number(document.getElementById("ws-sheet-pad").value)
  };
  applyWorkspaceLayout(cfg);
  localStorage.setItem(STORAGE_LAYOUT_KEY, JSON.stringify(cfg));
}

function resetWorkspaceLayout() {
  localStorage.removeItem(STORAGE_LAYOUT_KEY);
  applyWorkspaceLayout(DEFAULT_LAYOUT);
  showToast("Рабочее место сброшено по умолчанию");
}

/* === Панель разработчика: шрифты, символы, фото, графики, новый лист === */

document.getElementById("custom-font-input").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const familyName = file.name.replace(/\.(ttf|otf|woff2?)$/i, "").replace(/[^a-zA-Z0-9а-яА-Я _-]/g, "").trim() || "CustomFont";
  try {
    const buffer = await file.arrayBuffer();
    const fontFace = new FontFace(familyName, buffer);
    await fontFace.load();
    document.fonts.add(fontFace);

    const select = document.getElementById("font-select");
    const optionValue = `"${familyName}", system-ui, sans-serif`;
    if (select && !Array.from(select.options).some(o => o.value === optionValue)) {
      const opt = document.createElement("option");
      opt.value = optionValue;
      opt.textContent = `${familyName} (свой)`;
      select.appendChild(opt);
    }
    if (select) select.value = optionValue;
    changeDocFont(optionValue);
    showToast(`Шрифт «${familyName}» загружен и применён`);
  } catch (err) {
    showToast(`Не удалось загрузить шрифт: ${err.message}`);
  } finally {
    e.target.value = "";
  }
});

function insertNewSheet() {
  saveSelection();
  if (activeTabId !== "document") switchTab("document");
  const br = document.createElement("div");
  br.className = "doc-page-break";
  br.contentEditable = "false";
  const p = document.createElement("p");
  p.innerHTML = "<br>";
  insertNodeAtCursor(br);
  br.after(p);
  updateStats();
  saveDocumentDraft(true);
  showToast("Добавлен новый лист");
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
  if (activeTabId !== "document") {
    insertSnippet(code);
    return;
  }
  if (activeInlineBlock && docBodyEl.contains(activeInlineBlock)) {
    insertMathIntoDocument(code.trim());
    return;
  }
  insertNodeAtCursor(document.createTextNode(label));
  updateStats();
  saveDocumentDraft(true);
}

function triggerImageInsert() {
  saveSelection();
  document.getElementById("doc-image-input").click();
}

document.getElementById("doc-image-input").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (activeTabId !== "document") switchTab("document");
    const wrap = document.createElement("div");
    wrap.className = "resizable-media";
    wrap.contentEditable = "false";
    wrap.style.width = "420px";
    wrap.style.height = "auto";

    const img = document.createElement("img");
    img.src = reader.result;
    img.alt = file.name;
    wrap.appendChild(img);

    insertNodeAtCursor(wrap);
    updateStats();
    saveDocumentDraft(true);
    showToast("Фото вставлено (можно растягивать за правый нижний угол)");
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

function insertNodeAtCursor(node) {
  docBodyEl.focus();
  const sel = window.getSelection();
  if (savedRange && docBodyEl.contains(savedRange.commonAncestorContainer)) {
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
    docBodyEl.appendChild(node);
  }
}

function openGraphModal() {
  saveSelection();
  switchGraphTab("canvas");
  document.getElementById("graph-modal").classList.remove("hidden");
  drawGraphPreview();
}

function switchGraphTab(tab) {
  const isCanvas = tab === "canvas";
  document.getElementById("graph-tab-canvas").classList.toggle("active", isCanvas);
  document.getElementById("graph-tab-embed").classList.toggle("active", !isCanvas);
  document.getElementById("graph-canvas-pane").classList.toggle("hidden", !isCanvas);
  document.getElementById("graph-embed-pane").classList.toggle("hidden", isCanvas);
}

function drawGraphPreview() {
  const canvas = document.getElementById("graph-preview-canvas");
  const ctx = canvas.getContext("2d");
  const expr = (document.getElementById("graph-expr-input").value || "").trim();
  const xmin = parseFloat(document.getElementById("graph-xmin").value) || -10;
  const xmax = parseFloat(document.getElementById("graph-xmax").value) || 10;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, w, h);

  if (!expr || xmax <= xmin) return;

  let fn;
  try {
    fn = new Function("x", `with (Math) { return (${expr}); }`);
  } catch {
    showToast("Ошибка в выражении функции");
    return;
  }

  const samples = [];
  let ymin = Infinity;
  let ymax = -Infinity;
  const steps = w;
  for (let i = 0; i <= steps; i++) {
    const x = xmin + (i / steps) * (xmax - xmin);
    let y;
    try { y = Number(fn(x)); } catch { y = NaN; }
    samples.push({ x, y });
    if (Number.isFinite(y)) {
      if (y < ymin) ymin = y;
      if (y > ymax) ymax = y;
    }
  }

  if (!Number.isFinite(ymin) || !Number.isFinite(ymax)) return;
  if (Math.abs(ymax - ymin) < 1e-9) { ymin -= 1; ymax += 1; }
  const pad = (ymax - ymin) * 0.1;
  ymin -= pad;
  ymax += pad;

  const toX = (x) => ((x - xmin) / (xmax - xmin)) * w;
  const toY = (y) => h - ((y - ymin) / (ymax - ymin)) * h;

  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1;
  for (let i = 1; i < 10; i++) {
    const gx = (i / 10) * w;
    const gy = (i / 10) * h;
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
  }

  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.5;
  if (xmin <= 0 && xmax >= 0) {
    const ox = toX(0);
    ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, h); ctx.stroke();
  }
  if (ymin <= 0 && ymax >= 0) {
    const oy = toY(0);
    ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w, oy); ctx.stroke();
  }

  ctx.strokeStyle = "#6366f1";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  let started = false;
  for (const pt of samples) {
    if (!Number.isFinite(pt.y)) { started = false; continue; }
    const px = toX(pt.x);
    const py = toY(pt.y);
    if (!started) { ctx.moveTo(px, py); started = true; }
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function insertCanvasGraph() {
  drawGraphPreview();
  const canvas = document.getElementById("graph-preview-canvas");

  const wrap = document.createElement("div");
  wrap.className = "resizable-media";
  wrap.contentEditable = "false";
  wrap.style.width = "480px";
  wrap.style.height = "240px";

  const img = document.createElement("img");
  img.src = canvas.toDataURL("image/png");
  img.alt = `График: ${document.getElementById("graph-expr-input").value}`;
  wrap.appendChild(img);

  closeModal("graph-modal");
  if (activeTabId !== "document") switchTab("document");
  insertNodeAtCursor(wrap);
  updateStats();
  saveDocumentDraft(true);
  showToast("График вставлен (можно растягивать за правый нижний угол)");
}

function insertEmbedGraph() {
  const raw = (document.getElementById("graph-embed-url").value || "").trim();
  if (!raw) {
    showToast("Вставь ссылку на Desmos или GeoGebra");
    return;
  }

  let embedUrl = raw;
  try {
    const u = new URL(raw);
    if (u.hostname.includes("desmos.com") && !u.searchParams.has("embed")) {
      u.searchParams.set("embed", "");
      embedUrl = u.toString();
    } else if (u.hostname.includes("geogebra.org") && u.pathname.startsWith("/m/")) {
      const id = u.pathname.split("/m/")[1]?.split("/")[0];
      if (id) embedUrl = `https://www.geogebra.org/material/iframe/id/${id}`;
    }
  } catch {
    showToast("Некорректный URL");
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "resizable-media embed-media";
  wrap.contentEditable = "false";

  const iframe = document.createElement("iframe");
  iframe.src = embedUrl;
  iframe.loading = "lazy";
  wrap.appendChild(iframe);

  closeModal("graph-modal");
  if (activeTabId !== "document") switchTab("document");
  insertNodeAtCursor(wrap);
  updateStats();
  saveDocumentDraft(true);
  showToast("Интерактивный график добавлен");
}

/* === Существующий функционал редактора === */

function updateScriptModeUI() {
  const subBtn = document.getElementById("btn-mode-sub");
  const supBtn = document.getElementById("btn-mode-sup");
  const statusEl = document.getElementById("mode-status");
  if (!subBtn || !supBtn || !statusEl) return;

  subBtn.classList.toggle("active", scriptMode === "sub");
  supBtn.classList.toggle("active", scriptMode === "sup");

  if (scriptMode === "sub") {
    statusEl.textContent = "Режим: НИЖНИЙ ИНДЕКС · Esc или повторный клик — выйти";
  } else if (scriptMode === "sup") {
    statusEl.textContent = "Режим: ВЕРХНЯЯ СТЕПЕНЬ · Esc или повторный клик — выйти";
  } else {
    statusEl.textContent = "Обычный ввод · Esc — выйти из режима";
  }
}

function toggleScriptMode(mode) {
  if (scriptMode === mode) {
    scriptMode = null;
  } else {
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
    if (formulaLatexInputEl.value[pos] === "}") {
      formulaLatexInputEl.setSelectionRange(pos + 1, pos + 1);
    }
    return;
  }
  if (e.altKey && e.key === "-") {
    e.preventDefault();
    toggleScriptMode("sub");
  } else if (e.altKey && e.key === "=") {
    e.preventDefault();
    toggleScriptMode("sup");
  }
});

function renderLatexToHtml(latex, editable = false) {
  const trimmed = (latex || "").trim();
  if (!trimmed) {
    return editable
      ? ""
      : '<span style="color: var(--text-muted); font-size: 13px;">Пустая формула</span>';
  }
  return SCSLatex.renderToString(trimmed, false, editable);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
  const regex = /(\\(?:begin|end|text|textrm|mathrm|mathbf|mathbb|mathcal|operatorname)\{[^{}]*\})|(\\[a-zA-Z]+(?:_(?:\{[^{}]*\}|[a-zA-Z0-9]+))?)|([a-zA-Z](?:_(?:\{[^{}]*\}|[a-zA-Z0-9]+))?)|(\\\\|\\[^a-zA-Z])|([^\\a-zA-Z]+)/g;
  let match;
  while ((match = regex.exec(latex)) !== null) {
    if (match[1]) {
      tokens.push({ type: "raw", value: match[1] });
    } else if (match[2]) {
      const baseCmd = match[2].split("_")[0];
      tokens.push({ type: GREEK_VARS.has(baseCmd) ? "var" : "raw", value: match[2] });
    } else if (match[3]) {
      tokens.push({ type: "var", value: match[3] });
    } else if (match[4]) {
      tokens.push({ type: "raw", value: match[4] });
    } else {
      tokens.push({ type: "raw", value: match[5] });
    }
  }
  return tokens;
}

function extractVariables(latex) {
  const seen = new Set();
  const vars = [];
  for (const tok of tokenizeLatex(latex)) {
    if (tok.type === "var" && !seen.has(tok.value)) {
      seen.add(tok.value);
      vars.push(tok.value);
    }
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
    } else {
      out += tok.value;
    }
  }
  return out;
}

function extractFormulasFromText(raw) {
  const text = String(raw || "");
  const found = [];
  const seen = new Set();

  const add = (expr) => {
    const clean = expr.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      found.push(clean);
    }
  };

  text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => { add(expr); return ""; });
  text.replace(/\$([^$\n]+?)\$/g, (_, expr) => { add(expr); return ""; });

  return found;
}

function addFormulaToPreset(latex) {
  let targetPreset = getActivePreset() || presets[0];

  if (!targetPreset) {
    const firstFormulaId = makeId();
    targetPreset = {
      id: makeId(),
      name: "Пресет 1",
      formulas: [{ id: firstFormulaId, latex }]
    };
    presets.push(targetPreset);
    openTabIds.push(targetPreset.id);
    activeFormulaId = firstFormulaId;
  } else {
    const emptySlot = targetPreset.formulas.find(f => !f.latex.trim());
    if (emptySlot) {
      emptySlot.latex = latex;
      activeFormulaId = emptySlot.id;
    } else {
      const newFormula = { id: makeId(), latex };
      targetPreset.formulas.push(newFormula);
      activeFormulaId = newFormula.id;
    }
  }

  persistPresets();
  renderTabs();
  renderPresetsSidebar();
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
  presetBtn.addEventListener("click", () => {
    formulas.forEach(f => addFormulaToPreset(f));
  });

  btns.appendChild(insertBtn);
  btns.appendChild(presetBtn);
  box.appendChild(btns);
  msgEl.appendChild(box);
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

  input.value = "";
  input.disabled = true;
  if (sendBtn) sendBtn.disabled = true;

  const reply = document.createElement("div");
  reply.className = "ai-msg assistant";
  reply.textContent = "Думаю...";
  list.appendChild(reply);
  list.scrollTop = list.scrollHeight;

  const docContext = [
    docTitleEl.value ? `Заголовок: ${docTitleEl.value}` : "",
    docBodyEl.innerText ? `Текст:\n${docBodyEl.innerText}` : ""
  ].filter(Boolean).join("\n\n");

  try {
    const res = await fetch(`${API_URL}/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        context: docContext || null,
        history: aiHistory
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || `Ошибка сервера (${res.status})`);
    const replyText = data.reply || "Пустой ответ от модели.";
    reply.innerHTML = SCSLatex.renderRichText(replyText);

    const formulas = extractFormulasFromText(replyText);
    appendAiFormulaActions(reply, formulas);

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
  list.innerHTML = `
    <div class="ai-msg assistant">
      Готов помочь с научным текстом, логикой и формулами LaTeX. Формулы в ответах сразу отображаются в привычном виде.
    </div>
  `;
  for (const item of aiHistory) {
    const el = document.createElement("div");
    if (item.role === "user") {
      el.className = "ai-msg user";
      el.textContent = item.text;
    } else {
      el.className = "ai-msg assistant";
      el.innerHTML = SCSLatex.renderRichText(item.text);
      const formulas = extractFormulasFromText(item.text);
      appendAiFormulaActions(el, formulas);
    }
    list.appendChild(el);
  }
  list.scrollTop = list.scrollHeight;
}

function renderTabs() {
  const docTabHtml = `<button class="sheet-tab ${activeTabId === "document" ? "active" : ""}" onclick="switchTab('document')"><span>Документ</span></button>`;
  const presetTabsHtml = openTabIds
    .map(id => presets.find(p => p.id === id))
    .filter(Boolean)
    .map(preset => `
      <div class="sheet-tab ${activeTabId === preset.id ? "active" : ""}" onclick="switchTab('${preset.id}')">
        <span>${escapeHtml(preset.name || "Без названия")}</span>
        <button class="tab-close" onclick="closePresetTab(event, '${preset.id}')" title="Закрыть вкладку">&times;</button>
      </div>
    `)
    .join("");
  tabsBarEl.innerHTML = docTabHtml + presetTabsHtml;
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
    if (!preset.formulas.some(f => f.id === activeFormulaId)) {
      activeFormulaId = preset.formulas[preset.formulas.length - 1].id;
    }
    renderActivePresetSheet();
  }
  renderTabs();
}

function closePresetTab(event, presetId) {
  event.stopPropagation();
  openTabIds = openTabIds.filter(id => id !== presetId);
  if (activeTabId === presetId) {
    activeTabId = openTabIds.length ? openTabIds[openTabIds.length - 1] : "document";
  }
  switchTab(activeTabId);
}

function makeId() {
  return "id_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
}

function openAddPresetModal() {
  document.getElementById("add-preset-modal").classList.remove("hidden");
}

function loadExistingPresetStub() {
  closeModal("add-preset-modal");
  showToast("Загрузка существующих пресетов пока в разработке");
}

function createNewPreset() {
  closeModal("add-preset-modal");
  const index = presets.length + 1;
  const firstFormulaId = makeId();
  const newPreset = { id: makeId(), name: `Пресет ${index}`, formulas: [{ id: firstFormulaId, latex: "" }] };
  presets.push(newPreset);
  openTabIds.push(newPreset.id);
  activeFormulaId = firstFormulaId;
  persistPresets();
  switchTab(newPreset.id);
  renderPresetsSidebar();
  formulaLatexInputEl.focus();
  showToast(`Создан лист «${newPreset.name}»`);
}

function getActivePreset() {
  return presets.find(p => p.id === activeTabId) || null;
}

function renderActivePresetSheet() {
  const preset = getActivePreset();
  if (!preset) return;
  presetNameInputEl.value = preset.name;
  const activeIdx = preset.formulas.findIndex(f => f.id === activeFormulaId);
  const activeFormula = activeIdx >= 0 ? preset.formulas[activeIdx] : preset.formulas[0];
  activeFormulaId = activeFormula.id;
  activeFormulaLabelEl.textContent = `Формула #${activeIdx >= 0 ? activeIdx + 1 : 1} (LaTeX)`;
  formulaLatexInputEl.value = activeFormula.latex;
  formulaLivePreviewEl.innerHTML = renderLatexToHtml(activeFormula.latex, true);
  renderActivePresetSheetListOnly(preset);
}

function renderActivePresetSheetListOnly(preset) {
  presetFormulasListEl.innerHTML = preset.formulas
    .map((f, idx) => `
      <div class="preset-formula-item ${f.id === activeFormulaId ? "active" : ""}" onclick="selectPresetFormula('${f.id}')">
        <div class="formula-item-content">
          <div class="formula-item-render">${renderLatexToHtml(f.latex)}</div>
          <div class="formula-item-raw">#${idx + 1} · ${escapeHtml(f.latex || "пусто")}</div>
        </div>
        <button class="formula-delete-btn" onclick="deletePresetFormula(event, '${f.id}')" title="Удалить формулу">&times;</button>
      </div>
    `)
    .join("");
}

function selectPresetFormula(formulaId) {
  activeFormulaId = formulaId;
  scriptMode = null;
  updateScriptModeUI();
  renderActivePresetSheet();
  formulaLatexInputEl.focus();
}

function startNewFormula() {
  const preset = getActivePreset();
  if (!preset) return;
  scriptMode = null;
  updateScriptModeUI();
  const newFormula = { id: makeId(), latex: "" };
  preset.formulas.push(newFormula);
  activeFormulaId = newFormula.id;
  persistPresets();
  renderActivePresetSheet();
  renderPresetsSidebar();
  formulaLatexInputEl.focus();
}

function deletePresetFormula(event, formulaId) {
  event.stopPropagation();
  const preset = getActivePreset();
  if (!preset) return;
  preset.formulas = preset.formulas.filter(f => f.id !== formulaId);
  if (!preset.formulas.length) preset.formulas.push({ id: makeId(), latex: "" });
  if (activeFormulaId === formulaId) activeFormulaId = preset.formulas[preset.formulas.length - 1].id;
  persistPresets();
  renderActivePresetSheet();
  renderPresetsSidebar();
}

function deletePresetById(presetId) {
  const target = presets.find(p => p.id === presetId);
  if (!target) return;
  presets = presets.filter(p => p.id !== presetId);
  openTabIds = openTabIds.filter(id => id !== presetId);
  persistPresets();
  renderPresetsSidebar();
  if (activeTabId === presetId) {
    switchTab(openTabIds.length ? openTabIds[openTabIds.length - 1] : "document");
  } else {
    renderTabs();
  }
  showToast(`Пресет «${target.name}» удалён`);
}

function deleteActivePreset() {
  const preset = getActivePreset();
  if (preset) deletePresetById(preset.id);
}

function insertSnippet(snippet) {
  const input = formulaLatexInputEl;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  input.setRangeText(snippet, start, end, "end");
  input.dispatchEvent(new Event("input"));
  input.focus();
}

presetNameInputEl.addEventListener("input", () => {
  const preset = getActivePreset();
  if (!preset) return;
  preset.name = presetNameInputEl.value;
  persistPresets();
  renderTabs();
  renderPresetsSidebar();
});

formulaLatexInputEl.addEventListener("input", () => {
  const preset = getActivePreset();
  if (!preset) return;
  const formula = preset.formulas.find(f => f.id === activeFormulaId);
  if (!formula) return;
  formula.latex = formulaLatexInputEl.value;
  formulaLivePreviewEl.innerHTML = renderLatexToHtml(formula.latex, true);
  persistPresets();
  renderActivePresetSheetListOnly(preset);
  renderPresetsSidebar();
});

formulaLivePreviewEl.addEventListener("input", () => {
  const preset = getActivePreset();
  if (!preset) return;
  const formula = preset.formulas.find(f => f.id === activeFormulaId);
  if (!formula) return;
  const updatedLatex = SCSLatex.domToLatex(formulaLivePreviewEl).trim();
  formula.latex = updatedLatex;
  formulaLatexInputEl.value = updatedLatex;
  persistPresets();
  renderActivePresetSheetListOnly(preset);
  renderPresetsSidebar();
});

function renderPresetsSidebar() {
  presetsChipsEl.innerHTML = presets
    .map(p => `
      <div class="preset-chip-wrap">
        <button class="preset-chip" onclick="switchTab('${p.id}')" title="Открыть лист пресета">${escapeHtml(p.name || "Пресет")}</button>
        <button class="preset-chip-del" onclick="deletePresetById('${p.id}')" title="Удалить пресет">&times;</button>
      </div>
    `)
    .join("");

  const combined = [];
  for (const preset of presets) {
    for (const formula of preset.formulas) {
      if (formula.latex.trim()) {
        combined.push({ presetName: preset.name || "Пресет", latex: formula.latex.trim() });
      }
    }
  }

  if (!combined.length) {
    presetsFeedEl.innerHTML = `<div class="empty-state">Пока нет формул. Нажми «+ Добавить пресет», создай набор и введи формулы.</div>`;
    return;
  }

  presetsFeedEl.innerHTML = combined
    .map((item, idx) => `
      <button class="feed-formula-card" onclick="openVarsModal(${idx})">
        <div class="feed-formula-source">${escapeHtml(item.presetName)}</div>
        <div class="feed-formula-render">${renderLatexToHtml(item.latex)}</div>
      </button>
    `)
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

  if (!vars.length) {
    varsListEl.innerHTML = `<div class="empty-state">В этой формуле нет буквенных обозначений для замены.</div>`;
  } else {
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
        const updatedLatex = applySubstitutions(selectedFormulaForModal, currentVarSubstitutions);
        document.getElementById("vars-modal-preview").innerHTML = renderLatexToHtml(updatedLatex);
      });
    });
  }

  document.getElementById("vars-modal").classList.remove("hidden");
}

function insertFormulaWithDefault() {
  if (!selectedFormulaForModal) return;
  closeModal("vars-modal");
  insertMathIntoDocument(selectedFormulaForModal);
}

function insertFormulaWithSubstitutions() {
  if (!selectedFormulaForModal) return;
  const finalLatex = applySubstitutions(selectedFormulaForModal, currentVarSubstitutions);
  closeModal("vars-modal");
  insertMathIntoDocument(finalLatex);
}

function saveSelection() {
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const range = sel.getRangeAt(0);
    if (docBodyEl.contains(range.commonAncestorContainer)) {
      savedRange = range.cloneRange();
    }
  }
}

docBodyEl.addEventListener("keyup", saveSelection);
docBodyEl.addEventListener("mouseup", saveSelection);
docBodyEl.addEventListener("input", updateStats);

docBodyEl.addEventListener("mousedown", (event) => {
  const mathEl = event.target.closest(".doc-math");
  if (!mathEl || mathEl.classList.contains("editing") || mathEl.classList.contains("latex-mode")) return;
  event.preventDefault();
  event.stopPropagation();
  openInlineEditor(mathEl);
});

function updateFormulaModeBtn() {
  const btn = document.getElementById("formula-mode-btn");
  if (!btn) return;
  btn.classList.toggle("active", formulaModeActive);
  btn.textContent = formulaModeActive ? "Готово (выйти из формулы)" : "Режим формулы";
}

function toggleFormulaMode() {
  if (activeTabId !== "document") switchTab("document");

  if (activeInlineBlock && docBodyEl.contains(activeInlineBlock)) {
    closeInlineEditor(activeInlineBlock);
    return;
  }

  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const node = sel.anchorNode;
    const el = node && node.nodeType === 1 ? node : node?.parentElement;
    const nearbyMath = el?.closest?.(".doc-math");
    if (nearbyMath && docBodyEl.contains(nearbyMath)) {
      openInlineEditor(nearbyMath);
      return;
    }
  }

  saveSelection();
  const span = document.createElement("span");
  span.className = "doc-math";
  span.contentEditable = "false";
  span.dataset.latex = "";
  const space = document.createTextNode(" ");

  if (savedRange && docBodyEl.contains(savedRange.commonAncestorContainer)) {
    sel.removeAllRanges();
    sel.addRange(savedRange);
    savedRange.deleteContents();
    savedRange.insertNode(space);
    savedRange.insertNode(span);
  } else {
    docBodyEl.appendChild(span);
    docBodyEl.appendChild(space);
  }

  openInlineEditor(span);
}

function openLatexModeEditor(mathEl, currentLatex) {
  activeInlineBlock = mathEl;
  formulaModeActive = true;
  updateFormulaModeBtn();

  mathEl.removeAttribute("title");
  mathEl.classList.remove("editing");
  mathEl.classList.add("latex-mode");
  mathEl.innerHTML = `
    <input type="text" class="inline-math-input" placeholder="Вводи LaTeX, например: \\frac{a}{b} + x^2" autocomplete="off" />
    <div class="inline-math-preview">${renderLatexToHtml(currentLatex)}</div>
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <span class="inline-math-hint">Режим LaTeX · Enter — сохранить</span>
      <button type="button" class="tool-btn" data-switch="visual" style="padding:2px 8px; font-size:11px;">Визуально</button>
    </div>
  `;

  const input = mathEl.querySelector(".inline-math-input");
  const preview = mathEl.querySelector(".inline-math-preview");
  const switchBtn = mathEl.querySelector('[data-switch="visual"]');
  input.value = currentLatex;

  input.addEventListener("input", () => {
    mathEl.dataset.latex = input.value;
    preview.innerHTML = renderLatexToHtml(input.value);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      closeInlineEditor(mathEl);
    }
  });

  switchBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    mathEl.dataset.latex = input.value;
    openInlineEditor(mathEl);
  });

  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

function openInlineEditor(mathEl) {
  if (activeInlineBlock && activeInlineBlock !== mathEl) closeInlineEditor(activeInlineBlock);
  activeInlineBlock = mathEl;
  formulaModeActive = true;
  updateFormulaModeBtn();

  const currentLatex = mathEl.dataset.latex || "";
  mathEl.removeAttribute("title");
  mathEl.classList.remove("latex-mode");
  mathEl.classList.add("editing");
  mathEl.innerHTML = `
    <div class="live-math-surface" contenteditable="true">${SCSLatex.renderToString(currentLatex, false, true)}</div>
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <span class="inline-math-hint">Кликай и меняй символы вживую · Enter — сохранить</span>
      <button type="button" class="tool-btn" data-switch="latex" style="padding:2px 8px; font-size:11px;">LaTeX</button>
    </div>
  `;

  const surface = mathEl.querySelector(".live-math-surface");
  const switchBtn = mathEl.querySelector('[data-switch="latex"]');

  surface.addEventListener("input", () => {
    mathEl.dataset.latex = SCSLatex.domToLatex(surface).trim();
  });

  surface.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      closeInlineEditor(mathEl);
    }
  });

  switchBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const latex = SCSLatex.domToLatex(surface).trim();
    mathEl.dataset.latex = latex;
    openLatexModeEditor(mathEl, latex);
  });

  surface.focus();
}

function closeInlineEditor(mathEl) {
  if (!mathEl) return;
  const latexInput = mathEl.querySelector(".inline-math-input");
  const surface = mathEl.querySelector(".live-math-surface");
  const latex = (
    latexInput ? latexInput.value :
    surface ? SCSLatex.domToLatex(surface) :
    mathEl.dataset.latex || ""
  ).trim();

  if (!latex) {
    mathEl.remove();
  } else {
    mathEl.classList.remove("editing", "latex-mode");
    mathEl.dataset.latex = latex;
    mathEl.title = "Нажми, чтобы редактировать формулу вживую";
    mathEl.innerHTML = renderLatexToHtml(latex);
  }

  if (activeInlineBlock === mathEl) activeInlineBlock = null;
  formulaModeActive = false;
  updateFormulaModeBtn();
  updateStats();
  saveDocumentDraft(true);
}

document.addEventListener("click", (event) => {
  if (!activeInlineBlock) return;
  if (activeInlineBlock.contains(event.target)) return;
  if (
    event.target.closest(".feed-formula-card") ||
    event.target.closest(".modal-card") ||
    event.target.closest("#formula-mode-btn") ||
    event.target.closest(".dev-toolbar")
  ) return;
  closeInlineEditor(activeInlineBlock);
});

function insertMathIntoDocument(latex) {
  if (activeTabId !== "document") switchTab("document");

  if (activeInlineBlock && docBodyEl.contains(activeInlineBlock)) {
    const latexInput = activeInlineBlock.querySelector(".inline-math-input");
    if (latexInput) {
      const current = latexInput.value.trim();
      const combined = current ? `${current} ${latex}` : latex;
      latexInput.value = combined;
      activeInlineBlock.dataset.latex = combined;
      const preview = activeInlineBlock.querySelector(".inline-math-preview");
      if (preview) preview.innerHTML = renderLatexToHtml(combined);
      latexInput.focus();
      saveDocumentDraft(true);
      showToast("Формула добавлена внутрь блока");
      return;
    }

    const surface = activeInlineBlock.querySelector(".live-math-surface");
    if (surface) {
      const current = SCSLatex.domToLatex(surface).trim();
      const combined = current ? `${current} ${latex}` : latex;
      activeInlineBlock.dataset.latex = combined;
      surface.innerHTML = SCSLatex.renderToString(combined, false, true);
      surface.focus();
      saveDocumentDraft(true);
      showToast("Формула добавлена внутрь блока");
      return;
    }
  }

  docBodyEl.focus();

  const span = document.createElement("span");
  span.className = "doc-math";
  span.contentEditable = "false";
  span.dataset.latex = latex;
  span.title = "Нажми, чтобы редактировать формулу вживую";
  span.innerHTML = renderLatexToHtml(latex);

  const space = document.createTextNode(" ");

  const sel = window.getSelection();
  if (savedRange && docBodyEl.contains(savedRange.commonAncestorContainer)) {
    sel.removeAllRanges();
    sel.addRange(savedRange);
    savedRange.deleteContents();
    savedRange.insertNode(space);
    savedRange.insertNode(span);
    const newRange = document.createRange();
    newRange.setStartAfter(space);
    newRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(newRange);
    savedRange = newRange.cloneRange();
  } else {
    docBodyEl.appendChild(span);
    docBodyEl.appendChild(space);
  }

  updateStats();
  saveDocumentDraft(true);
}

function openInlineFormulaModal() {
  saveSelection();
  const input = document.getElementById("inline-formula-input");
  const preview = document.getElementById("inline-formula-preview");
  input.value = "";
  preview.innerHTML = renderLatexToHtml("");
  document.getElementById("inline-formula-modal").classList.remove("hidden");
  input.focus();
}

document.getElementById("inline-formula-input").addEventListener("input", (e) => {
  document.getElementById("inline-formula-preview").innerHTML = renderLatexToHtml(e.target.value);
});

function confirmInlineFormula() {
  const latex = document.getElementById("inline-formula-input").value.trim();
  closeModal("inline-formula-modal");
  if (!latex) return;
  insertMathIntoDocument(latex);
}

function execFormat(command, value = null) {
  docBodyEl.focus();
  document.execCommand(command, false, value);
  updateStats();
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function closeModalOnBackdrop(event, id) {
  if (event.target.id === id) closeModal(id);
}

function updateStats() {
  const text = docBodyEl.innerText || "";
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  document.getElementById("word-count").textContent = `Слов: ${words} · Символов: ${text.length}`;
}

function persistPresets() {
  localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(presets));
}

function saveDocumentDraft(silent = false) {
  if (activeInlineBlock && !silent) closeInlineEditor(activeInlineBlock);
  const draft = {
    title: docTitleEl.value,
    tag: docTagEl.value,
    html: docBodyEl.innerHTML,
    aiHistory,
    updatedAt: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
  };
  localStorage.setItem(STORAGE_DOC_KEY, JSON.stringify(draft));
  document.getElementById("save-state").textContent = `Сохранено в ${draft.updatedAt}`;
  if (!silent) showToast("Документ и пресеты сохранены");
}

function saveAll() {
  persistPresets();
  saveDocumentDraft(false);
}

function clearDocument() {
  activeInlineBlock = null;
  formulaModeActive = false;
  updateFormulaModeBtn();
  docTitleEl.value = "";
  docTagEl.value = "";
  docBodyEl.innerHTML = "";
  aiHistory = [];
  renderAiHistory();
  localStorage.removeItem(STORAGE_DOC_KEY);
  document.getElementById("save-state").textContent = "Лист очищен";
  updateStats();
  showToast("Лист документа очищен");
}

function loadState() {
  try {
    const rawDoc = localStorage.getItem(STORAGE_DOC_KEY);
    if (rawDoc) {
      const draft = JSON.parse(rawDoc);
      docTitleEl.value = draft.title || "";
      docTagEl.value = draft.tag || "";
      docBodyEl.innerHTML = draft.html || "";
      aiHistory = Array.isArray(draft.aiHistory) ? draft.aiHistory : [];
      if (draft.updatedAt) {
        document.getElementById("save-state").textContent = `Загружен черновик от ${draft.updatedAt}`;
      }
    }
  } catch {}

  try {
    const rawPresets = localStorage.getItem(STORAGE_PRESETS_KEY);
    if (rawPresets) presets = JSON.parse(rawPresets) || [];
  } catch { presets = []; }

  loadWorkspaceLayout();
  loadDocFont();
  renderAiHistory();
  updateStats();
  renderSymbolPalette();
  renderTabs();
  renderPresetsSidebar();
}

let toastTimer;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2300);
}

applyTheme();
loadState();
