/* Модуль подблока «Стили» — готовые и пользовательские стили абзацев */
window.SCSModules = window.SCSModules || {};

const STORAGE_CUSTOM_STYLES_KEY = "scs-custom-text-styles-v1";

const DEFAULT_STYLES = [
  { id: "normal", name: "Обычный", tag: "P", fontSize: 16, fontWeight: "400", fontStyle: "normal", lineHeight: "1.7", indent: false },
  { id: "h1", name: "Заголовок 1", tag: "H1", fontSize: 28, fontWeight: "700", fontStyle: "normal", lineHeight: "1.25", indent: false },
  { id: "h2", name: "Заголовок 2", tag: "H2", fontSize: 22, fontWeight: "600", fontStyle: "normal", lineHeight: "1.3", indent: false },
  { id: "subtitle", name: "Подзаголовок", tag: "H3", fontSize: 18, fontWeight: "500", fontStyle: "italic", color: "#94a3b8", lineHeight: "1.4", indent: false },
  { id: "thesis", name: "Теорема", tag: "P", fontSize: 16, fontWeight: "400", fontStyle: "italic", borderLeft: "3px solid #6366f1", bg: "rgba(99,102,241,0.10)", padding: "8px 12px", lineHeight: "1.6", indent: false },
  { id: "def", name: "Определение", tag: "P", fontSize: 16, fontWeight: "400", fontStyle: "normal", borderLeft: "3px solid #22c55e", bg: "rgba(34,197,94,0.08)", padding: "8px 12px", lineHeight: "1.6", indent: false },
  { id: "quote", name: "Цитата", tag: "BLOCKQUOTE", fontSize: 15, fontWeight: "400", fontStyle: "italic", color: "#cbd5e1", lineHeight: "1.6", indent: false },
  { id: "code", name: "Код", tag: "P", fontSize: 14, fontWeight: "400", fontFamily: '"JetBrains Mono", Consolas, monospace', bg: "rgba(15,23,42,0.5)", padding: "6px 10px", lineHeight: "1.5", indent: false }
];

function getCustomStyles() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_CUSTOM_STYLES_KEY) || "[]") || [];
  } catch {
    return [];
  }
}

window.applyWordStyle = function (styleId) {
  const all = [...DEFAULT_STYLES, ...getCustomStyles()];
  const st = all.find(s => s.id === styleId);
  if (!st) return;

  const page = getActivePage();
  page.focus();

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;

  const range = sel.getRangeAt(0);
  if (!page.contains(range.commonAncestorContainer)) return;

  const applyInlineProps = (el) => {
    if (st.fontSize) el.style.fontSize = `${st.fontSize}px`;
    el.style.fontWeight = st.fontWeight || "400";
    el.style.fontStyle = st.fontStyle || "normal";
    if (st.lineHeight) el.style.lineHeight = String(st.lineHeight);
    if (st.color) el.style.color = st.color;
    if (st.bg) el.style.backgroundColor = st.bg;
    if (st.fontFamily) el.style.fontFamily = st.fontFamily;
    if (st.borderLeft) el.style.borderLeft = st.borderLeft;
    if (st.padding) el.style.padding = st.padding;
    el.style.textIndent = st.indent ? "1.25cm" : "";
  };

  const isBlockStyle = Boolean(st.borderLeft || st.bg || st.indent || ["H1", "H2", "H3", "BLOCKQUOTE"].includes(st.tag));

  if (!sel.isCollapsed) {
    // 1. Есть выделение — применяем стиль ТОЛЬКО к выделенному фрагменту
    const wrapper = document.createElement(isBlockStyle ? (st.tag || "DIV") : "SPAN");
    wrapper.className = isBlockStyle ? "scs-styled-block" : "scs-styled-run";
    applyInlineProps(wrapper);

    const frag = range.extractContents();
    wrapper.appendChild(frag);
    range.insertNode(wrapper);

    // Ставим курсор сразу после применённого фрагмента
    const after = document.createRange();
    after.setStartAfter(wrapper);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
  } else {
    // 2. Нет выделения — создаём контейнер для ПОСЛЕДУЮЩЕГО ввода с места курсора
    const target = document.createElement(isBlockStyle ? (st.tag || "P") : "SPAN");
    target.className = isBlockStyle ? "scs-styled-block" : "scs-styled-run";
    applyInlineProps(target);
    // Неразрывный пробел нулевой ширины, чтобы браузер удержал курсор внутри нового стиля
    const zwsp = document.createTextNode("\u200B");
    target.appendChild(zwsp);

    range.insertNode(target);
    const inside = document.createRange();
    inside.setStart(zwsp, 1);
    inside.collapse(true);
    sel.removeAllRanges();
    sel.addRange(inside);
  }

  saveDocumentDraft(true);
  showToast(`Применён стиль «${st.name}»`);
};
  if (!block || !page.contains(block) || block === page) {
    document.execCommand("formatBlock", false, st.tag || "P");
    const newSel = window.getSelection();
    if (newSel && newSel.rangeCount > 0) {
      let n = newSel.anchorNode;
      if (n && n.nodeType === 3) n = n.parentElement;
      block = n?.closest?.("p, h1, h2, h3, blockquote, div");
    }
  }

  if (block && block !== page) {
    block.style.fontSize = `${st.fontSize || 16}px`;
    block.style.fontWeight = st.fontWeight || "400";
    block.style.fontStyle = st.fontStyle || "normal";
    block.style.lineHeight = st.lineHeight || "1.7";
    block.style.textIndent = st.indent ? "1.25cm" : "";
    block.style.color = st.color || "";
    block.style.backgroundColor = st.bg || "";
    block.style.borderLeft = st.borderLeft || "";
    block.style.padding = st.padding || "";
    if (st.fontFamily) block.style.fontFamily = st.fontFamily;
  }

  if (st.fontSize) {
    window.currentDocFontSize = st.fontSize;
    page.style.fontSize = `${st.fontSize}px`;
  }
  if (st.lineHeight) {
    window.currentLineHeight = st.lineHeight;
  }

  saveDocumentDraft(true);
  showToast(`Применён стиль «${st.name}»`);
};

window.saveCurrentAsCustomStyle = function () {
  const name = prompt("Название нового стиля:");
  if (!name || !name.trim()) return;
  const custom = getCustomStyles();
  const id = "custom_" + Date.now().toString(36);
  custom.push({
    id,
    name: name.trim(),
    tag: "P",
    fontSize: window.currentDocFontSize || 16,
    fontFamily: currentDocFont || "",
    lineHeight: window.currentLineHeight || "1.7",
    color: document.getElementById("text-color-input")?.value || "",
    indent: Boolean(window.currentFirstLineIndent)
  });
  localStorage.setItem(STORAGE_CUSTOM_STYLES_KEY, JSON.stringify(custom));
  switchRibbonTab("styles");
  showToast(`Стиль «${name.trim()}» сохранён`);
};

window.SCSModules.styles = {
  id: "styles",
  title: "Стили",
  render() {
    const all = [...DEFAULT_STYLES, ...getCustomStyles()];
    const cards = all.map(st => `
      <button type="button" class="style-preset-btn" onmousedown="event.preventDefault()" onclick="applyWordStyle('${st.id}')">
        <span style="font-size:${Math.min(18, Math.max(12, Math.round((st.fontSize || 14) * 0.78)))}px; font-weight:${st.fontWeight || 400}; font-style:${st.fontStyle || "normal"};">${escapeHtml(st.name)}</span>
      </button>
    `).join("");

    return `
      <div class="styles-ribbon-list">${cards}</div>
      <span class="ribbon-sep"></span>
      <button type="button" class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="saveCurrentAsCustomStyle()">+ Сохранить текущий стиль</button>
    `;
  }
};
