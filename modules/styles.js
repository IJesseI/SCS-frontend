/* Модуль подблока «Стили» — сгруппированные стили абзацев, научных блоков и пользовательские шаблоны */
window.SCSModules = window.SCSModules || {};

const STORAGE_CUSTOM_STYLES_KEY = "scs-custom-text-styles-v1";

const DEFAULT_STYLES = [
  { id: "normal", name: "Обычный", group: "base", desc: "Стандартный текст абзаца (16 px, интервал 1.7).", tag: "P", fontSize: 16, fontWeight: "400", fontStyle: "normal", lineHeight: "1.7", indent: false },
  { id: "h1", name: "Заголовок 1", group: "base", desc: "Крупный заголовок раздела (H1) — попадает в структуру документа.", tag: "H1", fontSize: 28, fontWeight: "700", fontStyle: "normal", lineHeight: "1.25", indent: false },
  { id: "h2", name: "Заголовок 2", group: "base", desc: "Заголовок подраздела (H2) — попадает в дерево документа и оглавление.", tag: "H2", fontSize: 22, fontWeight: "600", fontStyle: "normal", lineHeight: "1.3", indent: false },
  { id: "subtitle", name: "Подзаголовок", group: "base", desc: "Второстепенный подзаголовок курсивом (H3).", tag: "H3", fontSize: 18, fontWeight: "500", fontStyle: "italic", color: "#94a3b8", lineHeight: "1.4", indent: false },
  { id: "thesis", name: "Теорема", group: "science", desc: "Выделенный научный блок для теорем и лемм с фиолетовой полосой.", tag: "P", fontSize: 16, fontWeight: "400", fontStyle: "italic", borderLeft: "3px solid #6366f1", bg: "rgba(99,102,241,0.10)", padding: "8px 12px", lineHeight: "1.6", indent: false },
  { id: "def", name: "Определение", group: "science", desc: "Акцентный блок для строгих определений с зелёной полосой слева.", tag: "P", fontSize: 16, fontWeight: "400", fontStyle: "normal", borderLeft: "3px solid #22c55e", bg: "rgba(34,197,94,0.08)", padding: "8px 12px", lineHeight: "1.6", indent: false },
  { id: "quote", name: "Цитата", group: "science", desc: "Оформление выдержки или эпиграфа курсивом (blockquote).", tag: "BLOCKQUOTE", fontSize: 15, fontWeight: "400", fontStyle: "italic", color: "#cbd5e1", lineHeight: "1.6", indent: false },
  { id: "code", name: "Код", group: "science", desc: "Моноширинный блок (JetBrains Mono) для фрагментов кода и алгоритмов.", tag: "P", fontSize: 14, fontWeight: "400", fontFamily: '"JetBrains Mono", Consolas, monospace', bg: "rgba(15,23,42,0.5)", padding: "6px 10px", lineHeight: "1.5", indent: false }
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

  const isBlockStyle = Boolean(st.borderLeft || st.bg || st.indent || ["H1", "H2", "H3", "BLOCKQUOTE"].includes(st.tag) || st.id === "normal");

  if (isBlockStyle) {
    let anchorEl = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
    const blockEl = anchorEl?.closest?.("p, div, h1, h2, h3, h4, h5, h6, blockquote");
    const canReplaceBlock =
      blockEl &&
      blockEl !== page &&
      page.contains(blockEl) &&
      !blockEl.closest(".doc-table-wrap, .doc-toc-wrap, .resizable-media, .doc-math");

    if (canReplaceBlock) {
      const nextTag = (st.tag || "P").toLowerCase();
      const replacement = document.createElement(nextTag);
      replacement.className = "scs-styled-block";
      if (blockEl.id) replacement.id = blockEl.id;
      if (blockEl.dataset.tocLevel) {
        replacement.dataset.tocLevel = blockEl.dataset.tocLevel;
        replacement.classList.add("toc-heading-target");
      }
      applyInlineProps(replacement);
      while (blockEl.firstChild) replacement.appendChild(blockEl.firstChild);
      if (!replacement.childNodes.length) replacement.appendChild(document.createTextNode("\u200B"));
      blockEl.replaceWith(replacement);

      const newRange = document.createRange();
      newRange.selectNodeContents(replacement);
      newRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(newRange);
    } else if (!sel.isCollapsed) {
      const wrapper = document.createElement((st.tag || "P").toLowerCase());
      wrapper.className = "scs-styled-block";
      applyInlineProps(wrapper);
      const frag = range.extractContents();
      wrapper.appendChild(frag);
      range.insertNode(wrapper);

      const after = document.createRange();
      after.setStartAfter(wrapper);
      after.collapse(true);
      sel.removeAllRanges();
      sel.addRange(after);
    } else {
      const target = document.createElement((st.tag || "P").toLowerCase());
      target.className = "scs-styled-block";
      applyInlineProps(target);
      const zwsp = document.createTextNode("\u200B");
      target.appendChild(zwsp);
      range.insertNode(target);

      const inside = document.createRange();
      inside.setStart(zwsp, 1);
      inside.collapse(true);
      sel.removeAllRanges();
      sel.addRange(inside);
    }
  } else if (!sel.isCollapsed) {
    const wrapper = document.createElement("SPAN");
    wrapper.className = "scs-styled-run";
    applyInlineProps(wrapper);

    const frag = range.extractContents();
    wrapper.appendChild(frag);
    range.insertNode(wrapper);

    const after = document.createRange();
    after.setStartAfter(wrapper);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
  } else {
    const target = document.createElement("SPAN");
    target.className = "scs-styled-run";
    applyInlineProps(target);
    const zwsp = document.createTextNode("\u200B");
    target.appendChild(zwsp);

    range.insertNode(target);
    const inside = document.createRange();
    inside.setStart(zwsp, 1);
    inside.collapse(true);
    sel.removeAllRanges();
    sel.addRange(inside);
  }

  if (typeof window.refreshOutlinePanel === "function") window.refreshOutlinePanel();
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

function renderStyleCard(st) {
  const desc = st.desc || `Пользовательский стиль (${st.fontSize || 16} px, интервал ${st.lineHeight || 1.7}). Применяется к выделенному тексту или с места курсора.`;
  return `
    <button type="button" class="style-preset-btn" onmousedown="event.preventDefault()" onclick="applyWordStyle('${st.id}')" data-close-group="1"
      data-tip-title="Стиль «${escapeHtml(st.name)}»"
      data-tip-desc="${escapeHtml(desc)}">
      <span style="font-size:${Math.min(17, Math.max(12, Math.round((st.fontSize || 14) * 0.78)))}px; font-weight:${st.fontWeight || 400}; font-style:${st.fontStyle || "normal"};">${escapeHtml(st.name)}</span>
    </button>
  `;
}

window.SCSModules.styles = {
  id: "styles",
  title: "Стили",
  render() {
    const baseStyles = DEFAULT_STYLES.filter(s => s.group === "base").map(renderStyleCard).join("");
    const scienceStyles = DEFAULT_STYLES.filter(s => s.group === "science").map(renderStyleCard).join("");
    const customList = getCustomStyles();
    const customCards = customList.length
      ? customList.map(renderStyleCard).join("")
      : `<span class="ribbon-hint">Пользовательских стилей пока нет — нажмите «+ Сохранить текущий стиль».</span>`;

    return `
      <div class="styles-ribbon-list">${baseStyles}</div>
      <span class="ribbon-sep"></span>

      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Научные блоки"
          data-tip-desc="Готовые оформления для теорем, определений, цитат и листингов кода.">
          Научные блоки <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Академические блоки</div>
          <div class="ribbon-sub-row">${scienceStyles}</div>
        </div>
      </div>

      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Мои сохранённые стили"
          data-tip-desc="Пользовательские пресеты оформления и сохранение текущего шрифта/интервала в свой стиль.">
          Мои стили (${customList.length}) <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Пользовательские стили</div>
          <div class="ribbon-sub-row">${customCards}</div>
          <div class="ribbon-sub-row" style="margin-top:6px;">
            <button type="button" class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="saveCurrentAsCustomStyle()" data-close-group="1"
              data-tip-title="Сохранить текущий стиль"
              data-tip-desc="Запоминает текущие шрифт, размер, цвет, интервал и красную строку как новый переиспользуемый стиль.">+ Сохранить текущий стиль</button>
          </div>
        </div>
      </div>
    `;
  }
};
