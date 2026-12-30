/* Модуль оглавления (Table of Contents) — динамические уровни 1, 2, 3, 4... + курсор после блока */
window.SCSModules = window.SCSModules || {};

(function () {
  const STORAGE_TOC_LEVELS_KEY = "scs-toc-max-level-v1";

  window.SCS_TOC_STYLES = {
    dots: { label: "Точки (Заголовок ····· 1)", cls: "toc-leader-dots" },
    dashes: { label: "Тире (Заголовок ----- 1)", cls: "toc-leader-dashes" },
    solid: { label: "Линия (Заголовок _____ 1)", cls: "toc-leader-solid" },
    none: { label: "Пусто (Заголовок       1)", cls: "toc-leader-none" }
  };

  function getMaxTocLevel() {
    const saved = parseInt(localStorage.getItem(STORAGE_TOC_LEVELS_KEY), 10);
    return Number.isFinite(saved) && saved >= 3 ? Math.min(12, saved) : 3;
  }

  function setMaxTocLevel(lvl) {
    const clamped = Math.max(3, Math.min(12, Number(lvl) || 3));
    localStorage.setItem(STORAGE_TOC_LEVELS_KEY, String(clamped));
  }

  function makeHeadingId() {
    return "hd_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
  }

  function collectHeadings() {
    const result = [];
    const pages = typeof getPages === "function" ? getPages() : [];
    pages.forEach((page, pIdx) => {
      page.querySelectorAll("h1, h2, h3, h4, [data-toc-level]").forEach(el => {
        // Игнорируем сам блок оглавления и всё внутри него
        if (el.classList.contains("doc-toc-wrap") || el.closest(".doc-toc-wrap")) {
          el.removeAttribute("data-toc-level");
          el.classList.remove("toc-heading-target");
          return;
        }
        const text = (el.innerText || "").trim();
        if (!text) return;
        if (!el.id) el.id = makeHeadingId();
        const tagLvl = /^H([1-6])$/i.test(el.tagName) ? parseInt(el.tagName.slice(1), 10) : 1;
        const level = Math.max(1, Math.min(12, parseInt(el.dataset.tocLevel, 10) || tagLvl));
        result.push({
          id: el.id,
          level,
          text,
          page: pIdx + 1
        });
      });
    });
    return result;
  }

  function getLevelLabel(lvl) {
    if (lvl === 1) return "Заголовок 1 (основной раздел)";
    if (lvl === 2) return "Заголовок 2 (подраздел)";
    if (lvl === 3) return "Заголовок 3 (подпункт)";
    return `Заголовок ${lvl}`;
  }

  function renderTocAddButtons() {
    const box = document.getElementById("toc-add-levels-list");
    if (!box) return;
    const maxLvl = getMaxTocLevel();
    const btns = [];
    for (let i = 1; i <= maxLvl; i++) {
      btns.push(
        `<button type="button" class="flat-btn ${i === 1 ? "primary" : ""}" onclick="confirmAddToToc(${i})">${getLevelLabel(i)}</button>`
      );
    }
    box.innerHTML = btns.join("");
  }

  window.addNewTocLevelOption = function () {
    const next = getMaxTocLevel() + 1;
    setMaxTocLevel(next);
    renderTocAddButtons();
    showToast(`Добавлен уровень «Заголовок ${next}»`);
  };

  window.openTocAddModal = function () {
    saveSelection();
    const sel = window.getSelection();
    const selectedText = sel && !sel.isCollapsed ? sel.toString().trim() : "";
    const preview = document.getElementById("toc-add-preview");
    if (preview) {
      preview.textContent = selectedText || "Текущий абзац (где стоит курсор)";
    }
    renderTocAddButtons();
    const modal = document.getElementById("toc-add-modal");
    if (modal) modal.classList.remove("hidden");
  };

  window.confirmAddToToc = function (level) {
    const lvl = Math.max(1, Math.min(12, Number(level) || 1));
    if (lvl > getMaxTocLevel()) setMaxTocLevel(lvl);
    closeModal("toc-add-modal");
    if (activeTabId !== "document") switchTab("document");

    const page = getActivePage();
    page.focus();

    const sel = window.getSelection();
    if (savedRange && page.contains(savedRange.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }

    let node = sel && sel.rangeCount > 0 ? sel.anchorNode : null;
    if (node && node.nodeType === 3) node = node.parentElement;

    let block = node?.closest?.("p, h1, h2, h3, h4, h5, h6, div, blockquote, li");
    if (block && (block.classList.contains("doc-toc-wrap") || block.closest(".doc-toc-wrap"))) {
      showToast("Нельзя добавить в оглавление само оглавление");
      return;
    }

    if (block && block !== page && page.contains(block)) {
      if (!block.id) block.id = makeHeadingId();
      block.dataset.tocLevel = String(lvl);
      block.classList.add("toc-heading-target");
    } else if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const span = document.createElement("span");
      span.id = makeHeadingId();
      span.dataset.tocLevel = String(lvl);
      span.className = "toc-heading-target";
      try {
        sel.getRangeAt(0).surroundContents(span);
      } catch {
        const frag = sel.getRangeAt(0).extractContents();
        span.appendChild(frag);
        sel.getRangeAt(0).insertNode(span);
      }
    } else {
      showToast("Поставь курсор в абзац или выдели текст");
      return;
    }

    refreshAllTocs();
    saveDocumentDraft(true);
    showToast(`Добавлено в оглавление (Заголовок ${lvl})`);
  };

  window.openTocInsertModal = function () {
    editingTocWrap = null;
    saveSelection();
    const modal = document.getElementById("toc-insert-modal");
    if (modal) modal.classList.remove("hidden");
  };

  window.renderTocBlockInner = function (wrap) {
    if (!wrap) return;
    const styleKey = wrap.dataset.tocStyle || "dots";
    const showPages = wrap.dataset.tocPages !== "false";
    const pageSuffix = wrap.dataset.tocSuffix || "стр.";
    const titleText = wrap.dataset.tocTitle || "Оглавление";
    const headings = collectHeadings();

    const styleCfg = window.SCS_TOC_STYLES[styleKey] || window.SCS_TOC_STYLES.dots;

    const listHtml = headings.length
      ? headings.map(h => {
          const indentPx = (h.level - 1) * 22;
          const weight = h.level === 1 ? "600" : "400";
          const size = Math.max(12, 14.5 - (h.level - 1) * 0.7);
          const color = h.level >= 3 ? "var(--text-muted)" : "var(--text)";
          return `
            <div class="toc-item ${styleCfg.cls}" style="padding-left:${indentPx}px;font-weight:${weight};font-size:${size}px;color:${color};" onclick="jumpToTocHeading('${h.id}')">
              <span class="toc-item-title">${escapeHtml(h.text)}</span>
              <span class="toc-item-leader"></span>
              ${showPages ? `<span class="toc-item-page">${h.page} ${escapeHtml(pageSuffix)}</span>` : ""}
            </div>
          `;
        }).join("")
      : `<div class="toc-empty" style="font-size:11px;opacity:0.55;">Нет заголовков</div>`;

    wrap.innerHTML = `
      <div class="toc-block-tools">
        <span class="toc-block-badge">Оглавление</span>
        <button type="button" onclick="refreshAllTocs()">Обновить</button>
        <button type="button" onclick="openTocSettingsFor(this.closest('.doc-toc-wrap'))">Стиль</button>
        <button type="button" class="danger" onclick="this.closest('.doc-toc-wrap').remove();saveDocumentDraft(true);">Удалить</button>
      </div>
      <div class="toc-block-title" contenteditable="true" oninput="this.closest('.doc-toc-wrap').dataset.tocTitle=this.innerText">${escapeHtml(titleText)}</div>
      <div class="toc-list">${listHtml}</div>
    `;
  };

  window.refreshAllTocs = function () {
    document.querySelectorAll(".doc-toc-wrap").forEach(wrap => {
      window.renderTocBlockInner(wrap);
    });
  };

  window.jumpToTocHeading = function (id) {
    const el = document.getElementById(id);
    if (!el) return showToast("Заголовок не найден");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("toc-jump-flash");
    setTimeout(() => el.classList.remove("toc-jump-flash"), 1200);
  };

  let editingTocWrap = null;

  window.openTocSettingsFor = function (wrap) {
    editingTocWrap = wrap;
    const styleEl = document.getElementById("toc-style-select");
    const pagesEl = document.getElementById("toc-show-pages");
    const suffixEl = document.getElementById("toc-page-suffix");
    if (styleEl) styleEl.value = wrap.dataset.tocStyle || "dots";
    if (pagesEl) pagesEl.checked = wrap.dataset.tocPages !== "false";
    if (suffixEl) suffixEl.value = wrap.dataset.tocSuffix || "стр.";
    document.getElementById("toc-insert-modal")?.classList.remove("hidden");
  };

  window.confirmInsertOrUpdateToc = function () {
    const styleKey = document.getElementById("toc-style-select")?.value || "dots";
    const showPages = Boolean(document.getElementById("toc-show-pages")?.checked);
    const suffix = (document.getElementById("toc-page-suffix")?.value || "стр.").trim();
    closeModal("toc-insert-modal");

    if (editingTocWrap && document.body.contains(editingTocWrap)) {
      editingTocWrap.dataset.tocStyle = styleKey;
      editingTocWrap.dataset.tocPages = showPages ? "true" : "false";
      editingTocWrap.dataset.tocSuffix = suffix;
      window.renderTocBlockInner(editingTocWrap);
      editingTocWrap = null;
      saveDocumentDraft(true);
      showToast("Стиль оглавления обновлён");
      return;
    }

    if (activeTabId !== "document") switchTab("document");
    const wrap = document.createElement("div");
    wrap.className = "doc-toc-wrap";
    wrap.contentEditable = "false";
    wrap.dataset.tocStyle = styleKey;
    wrap.dataset.tocPages = showPages ? "true" : "false";
    wrap.dataset.tocSuffix = suffix;
    wrap.dataset.tocTitle = "Оглавление";

    insertNodeAtCursor(wrap);

    // Обязательно создаём пустой абзац после оглавления, чтобы можно было поставить курсор
    const afterP = document.createElement("p");
    afterP.innerHTML = "<br>";
    wrap.after(afterP);

    window.renderTocBlockInner(wrap);

    // Ставим курсор в новый абзац под оглавлением
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      range.setStart(afterP, 0);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }

    updateStats();
    saveDocumentDraft(true);
    showToast("Блок оглавления вставлен");
  };
})();
