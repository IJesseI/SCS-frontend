/* Модуль оглавления (Table of Contents) */
window.SCSModules = window.SCSModules || {};

(function () {
  window.SCS_TOC_STYLES = {
    dots: { label: "Точки (Заголовок ····· 1)", cls: "toc-leader-dots" },
    dashes: { label: "Тире (Заголовок ----- 1)", cls: "toc-leader-dashes" },
    solid: { label: "Линия (Заголовок _____ 1)", cls: "toc-leader-solid" },
    none: { label: "Пусто (Заголовок       1)", cls: "toc-leader-none" }
  };

  function makeHeadingId() {
    return "hd_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
  }

  function getHeadingPageNumber(el) {
    const pages = typeof getPages === "function" ? getPages() : [];
    const sheet = el.closest(".word-sheet");
    if (!sheet) return 1;
    const idx = pages.indexOf(sheet);
    return idx >= 0 ? idx + 1 : 1;
  }

  function collectHeadings() {
    const result = [];
    const pages = typeof getPages === "function" ? getPages() : [];
    pages.forEach((page, pIdx) => {
      page.querySelectorAll("[data-toc-level]").forEach(el => {
        const text = (el.innerText || "").trim();
        if (!text) return;
        if (!el.id) el.id = makeHeadingId();
        const level = Math.max(1, Math.min(3, parseInt(el.dataset.tocLevel, 10) || 1));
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

  window.openTocAddModal = function () {
    saveSelection();
    const sel = window.getSelection();
    const selectedText = sel && !sel.isCollapsed ? sel.toString().trim() : "";
    const preview = document.getElementById("toc-add-preview");
    if (preview) {
      preview.textContent = selectedText || "Текущий абзац (где стоит курсор)";
    }
    const modal = document.getElementById("toc-add-modal");
    if (modal) modal.classList.remove("hidden");
  };

  window.confirmAddToToc = function (level) {
    const lvl = Math.max(1, Math.min(3, Number(level) || 1));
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

    let block = node?.closest?.("p, h1, h2, h3, div, blockquote, li");
    if (block && block !== page && page.contains(block)) {
      if (!block.id) block.id = makeHeadingId();
      block.dataset.tocLevel = String(lvl);
      block.classList.add("toc-heading-target", `toc-lvl-${lvl}`);
      // Убираем другие классы уровней, если меняли уровень
      [1, 2, 3].forEach(n => {
        if (n !== lvl) block.classList.remove(`toc-lvl-${n}`);
      });
    } else if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const span = document.createElement("span");
      span.id = makeHeadingId();
      span.dataset.tocLevel = String(lvl);
      span.className = `toc-heading-target toc-lvl-${lvl}`;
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
    showToast(`Добавлено в оглавление (уровень ${lvl})`);
  };

  window.openTocInsertModal = function () {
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
      ? headings.map(h => `
          <div class="toc-item toc-item-lvl-${h.level} ${styleCfg.cls}" onclick="jumpToTocHeading('${h.id}')">
            <span class="toc-item-title">${escapeHtml(h.text)}</span>
            <span class="toc-item-leader"></span>
            ${showPages ? `<span class="toc-item-page">${h.page} ${escapeHtml(pageSuffix)}</span>` : ""}
          </div>
        `).join("")
      : `<div class="toc-empty">Заголовков пока нет. Выдели текст и нажми «В оглавление» во вкладке «Текст».</div>`;

    wrap.innerHTML = `
      <div class="toc-block-tools">
        <span class="toc-block-badge">Оглавление</span>
        <button type="button" onclick="refreshAllTocs()">↻ Обновить</button>
        <button type="button" onclick="openTocSettingsFor(this.closest('.doc-toc-wrap'))">⚙ Стиль</button>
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
    window.renderTocBlockInner(wrap);
    updateStats();
    saveDocumentDraft(true);
    showToast("Блок оглавления вставлен");
  };
})();
