/* === SCS Word Core: Undo/Redo стек, умная вставка, горячие клавиши, поиск/замена, Outline, Zoom, ¶, автотипографика, слэш-команды, плавающая панель === */
(function (global) {
  const STORAGE_AUTOTYPO_KEY = "scs-autotypo-v1";
  const STORAGE_ZOOM_KEY = "scs-zoom-v1";

  /* 1. Стек Undo / Redo (снимки документа + группировка набора) */
  const undoStack = [];
  const redoStack = [];
  const MAX_HISTORY = 80;
  let isApplyingHistory = false;
  let historyDebounce = null;
  let lastSnapshotJson = "";

  function captureDocSnapshot() {
    const pages = typeof getPages === "function" ? getPages() : Array.from(document.querySelectorAll(".word-sheet"));
    return {
      title: document.getElementById("doc-title")?.value || "",
      tag: document.getElementById("doc-tag")?.value || "",
      pages: pages.map(p => ({
        html: p.innerHTML,
        landscape: p.closest(".page-frame")?.classList.contains("page-landscape") || false,
        footnotes: p.closest(".page-paper")?.querySelector(".page-footnotes")?.innerHTML || ""
      }))
    };
  }

  function pushHistorySnapshot(force = false) {
    if (isApplyingHistory) return;
    const snap = captureDocSnapshot();
    const json = JSON.stringify(snap);
    if (!force && json === lastSnapshotJson) return;
    lastSnapshotJson = json;
    undoStack.push(snap);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
  }

  function scheduleHistorySnapshot() {
    if (isApplyingHistory) return;
    clearTimeout(historyDebounce);
    historyDebounce = setTimeout(() => pushHistorySnapshot(false), 600);
  }

  function restoreDocSnapshot(snap) {
    if (!snap || !Array.isArray(snap.pages)) return;
    isApplyingHistory = true;
    try {
      const titleEl = document.getElementById("doc-title");
      const tagEl = document.getElementById("doc-tag");
      const stackEl = document.getElementById("pages-stack");
      if (titleEl) titleEl.value = snap.title || "";
      if (tagEl) tagEl.value = snap.tag || "";
      if (stackEl) {
        stackEl.innerHTML = "";
        snap.pages.forEach(p => {
          const sheet = createPageElement(typeof p === "string" ? p : (p.html || ""));
          if (p && typeof p === "object") {
            if (p.landscape) sheet.closest(".page-frame")?.classList.add("page-landscape");
            if (p.footnotes && typeof window.setPageFootnotesHtml === "function") {
              window.setPageFootnotesHtml(sheet, p.footnotes);
            }
          }
        });
        activePageEl = getPages()[0] || null;
      }
      if (typeof refreshPageNumbers === "function") refreshPageNumbers();
      if (typeof updateStats === "function") updateStats();
      if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
      if (typeof window.refreshOutlinePanel === "function") window.refreshOutlinePanel();
      if (typeof window.refreshRulers === "function") window.refreshRulers();
      lastSnapshotJson = JSON.stringify(snap);
    } finally {
      isApplyingHistory = false;
    }
  }

  global.scsUndo = function () {
    clearTimeout(historyDebounce);
    pushHistorySnapshot(false);
    if (undoStack.length <= 1) {
      if (typeof showToast === "function") showToast("Нечего отменять");
      return;
    }
    const current = undoStack.pop();
    redoStack.push(current);
    const prev = undoStack[undoStack.length - 1];
    restoreDocSnapshot(prev);
    if (typeof showToast === "function") showToast("Отменено (Ctrl+Z)");
  };

  global.scsRedo = function () {
    if (!redoStack.length) {
      if (typeof showToast === "function") showToast("Нечего повторить");
      return;
    }
    const next = redoStack.pop();
    undoStack.push(next);
    restoreDocSnapshot(next);
    if (typeof showToast === "function") showToast("Повторено (Ctrl+Y)");
  };

  global.pushHistorySnapshot = pushHistorySnapshot;

  /* 2. Умная очистка HTML при вставке из буфера (Word / PDF / сайты) */
  function sanitizePastedHtml(rawHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(rawHtml || ""), "text/html");
    doc.querySelectorAll("script, style, meta, link, title, iframe, object, embed, form, input, button, svg").forEach(el => el.remove());

    const ALLOWED_TAGS = new Set([
      "P", "BR", "STRONG", "B", "EM", "I", "U", "S", "SUB", "SUP",
      "H1", "H2", "H3", "H4", "UL", "OL", "LI", "BLOCKQUOTE",
      "A", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "CODE", "PRE"
    ]);

    function cleanNode(node) {
      if (node.nodeType === 3) {
        return document.createTextNode(node.nodeValue.replace(/\r\n/g, "\n"));
      }
      if (node.nodeType !== 1) return document.createDocumentFragment();
      const tag = node.tagName.toUpperCase();

      if (tag === "DIV" || tag === "SECTION" || tag === "ARTICLE" || tag === "HEADER") {
        const p = document.createElement("p");
        Array.from(node.childNodes).forEach(ch => p.appendChild(cleanNode(ch)));
        return p;
      }

      if (!ALLOWED_TAGS.has(tag)) {
        const frag = document.createDocumentFragment();
        Array.from(node.childNodes).forEach(ch => frag.appendChild(cleanNode(ch)));
        return frag;
      }

      const el = document.createElement(tag.toLowerCase());
      if (tag === "A") {
        const href = node.getAttribute("href") || "";
        if (/^(https?:|mailto:|#)/i.test(href)) {
          el.setAttribute("href", href);
          el.setAttribute("target", "_blank");
          el.setAttribute("rel", "noopener noreferrer");
        }
      }
      Array.from(node.childNodes).forEach(ch => el.appendChild(cleanNode(ch)));
      return el;
    }

    const out = document.createElement("div");
    Array.from(doc.body.childNodes).forEach(ch => out.appendChild(cleanNode(ch)));
    // Убираем пустые обёртки <p></p>
    out.querySelectorAll("p").forEach(p => {
      if (!p.textContent.trim() && !p.querySelector("br, table")) p.remove();
    });
    return out.innerHTML;
  }

  let shiftPastePending = false;
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "KeyV") {
      shiftPastePending = true;
      setTimeout(() => { shiftPastePending = false; }, 400);
    }
  }, true);

  document.addEventListener("paste", (e) => {
    const sheet = e.target?.closest?.(".word-sheet");
    if (!sheet || e.target.closest(".doc-table-wrap") || e.target.closest(".doc-math")) return;
    const items = e.clipboardData?.items;
    if (items) {
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) return; // обрабатывается обработчиком изображений
      }
    }
    const plain = e.clipboardData?.getData("text/plain") || "";
    const html = e.clipboardData?.getData("text/html") || "";
    if (shiftPastePending || !html) {
      if (!plain) return;
      e.preventDefault();
      pushHistorySnapshot(true);
      document.execCommand("insertText", false, plain);
      shiftPastePending = false;
      requestAnimationFrame(() => {
        if (typeof window.reflowAllPagesForCurrentSize === "function") {
          window.reflowAllPagesForCurrentSize();
        } else if (typeof checkPageOverflowAndCreateNext === "function") {
          checkPageOverflowAndCreateNext(sheet);
        }
        if (typeof updateStats === "function") updateStats();
        scheduleHistorySnapshot();
      });
      return;
    }
    e.preventDefault();
    pushHistorySnapshot(true);
    const cleaned = sanitizePastedHtml(html);
    if (cleaned.trim()) {
      document.execCommand("insertHTML", false, cleaned);
    } else if (plain) {
      document.execCommand("insertText", false, plain);
    }
    setTimeout(() => {
      if (typeof window.reflowAllPagesForCurrentSize === "function") {
        window.reflowAllPagesForCurrentSize();
      } else if (typeof checkPageOverflowAndCreateNext === "function") {
        checkPageOverflowAndCreateNext(sheet);
      }
      if (typeof updateStats === "function") updateStats();
      if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
      scheduleHistorySnapshot();
    }, 30);
  }, true);

  /* 3. Горячие клавиши стандарта Word */
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const inSheet = Boolean(e.target?.closest?.(".word-sheet"));
    const inInput = e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA");

    // Ctrl+S — сохранить документ
    if (mod && e.code === "KeyS") {
      e.preventDefault();
      if (typeof saveAll === "function") saveAll();
      if (typeof window.saveDocumentToIndexedDb === "function") window.saveDocumentToIndexedDb(true);
      return;
    }

    // Ctrl+F / Ctrl+H — поиск и замена
    if (mod && (e.code === "KeyF" || e.code === "KeyH")) {
      e.preventDefault();
      window.openFindReplaceBar(e.code === "KeyH");
      return;
    }

    // Ctrl+Z / Ctrl+R / Ctrl+Y / Ctrl+Shift+Z внутри редактора (работает на любой раскладке)
    if (mod && !inInput && e.code === "KeyZ" && !e.shiftKey) {
      e.preventDefault();
      window.scsUndo();
      return;
    }
    if (mod && !inInput && (e.code === "KeyR" || e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey))) {
      e.preventDefault();
      window.scsRedo();
      return;
    }

    if (!inSheet) return;

    // Alt+= — быстрый вход в режим формулы (стандарт Word)
    if (e.altKey && !mod && e.key === "=") {
      e.preventDefault();
      if (typeof toggleFormulaMode === "function") toggleFormulaMode();
      return;
    }

    // Ctrl+Enter — принудительный разрыв страницы
    if (mod && e.key === "Enter") {
      e.preventDefault();
      window.insertForcedPageBreak();
      return;
    }

    if (!mod) return;
    if (e.code === "KeyL") { e.preventDefault(); execFormat("justifyLeft"); }
    else if (e.code === "KeyE") { e.preventDefault(); execFormat("justifyCenter"); }
    else if (e.code === "KeyR") { e.preventDefault(); execFormat("justifyRight"); }
    else if (e.code === "KeyJ") { e.preventDefault(); execFormat("justifyFull"); }
    else if (e.code === "KeyK") { e.preventDefault(); window.insertHyperlinkPrompt(); }
  });

  /* 4. Разрыв страницы (Ctrl+Enter) и вставка ссылки (Ctrl+K) */
  global.insertForcedPageBreak = function () {
    pushHistorySnapshot(true);
    const currentSheet = typeof getActivePage === "function" ? getActivePage() : null;
    const pages = typeof getPages === "function" ? getPages() : [];
    const idx = pages.indexOf(currentSheet);
    const newSheet = createPageElement("");

    // Перемещаем созданный фрейм сразу ПОСЛЕ текущего листа
    if (currentSheet && idx !== -1 && idx < pages.length - 1) {
      const curFrame = currentSheet.closest(".page-frame");
      const newFrame = newSheet.closest(".page-frame");
      if (curFrame && newFrame) curFrame.after(newFrame);
      if (typeof refreshPageNumbers === "function") refreshPageNumbers();
    }

    // Если после курсора на текущем листе остался текст — переносим его на новый лист
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && currentSheet && currentSheet.contains(sel.getRangeAt(0).endContainer)) {
      try {
        const afterRange = document.createRange();
        afterRange.setStart(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
        afterRange.setEnd(currentSheet, currentSheet.childNodes.length);
        const frag = afterRange.extractContents();
        if ((frag.textContent || "").trim().length > 0 || frag.querySelector("*")) {
          newSheet.appendChild(frag);
        }
      } catch {}
    }

    if (typeof focusSheetBoundary === "function") focusSheetBoundary(newSheet, false);
    else { activePageEl = newSheet; newSheet.focus(); }
    if (typeof updateStats === "function") updateStats();
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    pushHistorySnapshot(true);
    if (typeof showToast === "function") showToast("Вставлен разрыв страницы (Ctrl+Enter)");
  };

  global.insertHyperlinkPrompt = function () {
    saveSelection();
    const url = prompt("Введите URL ссылки (https://...):", "https://");
    if (!url || !url.trim()) return;
    if (!/^(https?:|mailto:|#)/i.test(url.trim())) {
      if (typeof showToast === "function") showToast("Ссылка должна начинаться с https://, http://, mailto: или #");
      return;
    }
    pushHistorySnapshot(true);
    focusEditableWithoutLosingTableSelection();
    const sel = window.getSelection();
    if (sel && sel.isCollapsed) {
      const a = document.createElement("a");
      a.href = url.trim();
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = url.trim();
      insertNodeAtCursor(a);
    } else {
      document.execCommand("createLink", false, url.trim());
    }
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    pushHistorySnapshot(true);
  };

  /* 5. Текстовые инструменты: Очистить форматирование, Формат по образцу, x²/x₂, ¶, автотипографика, отступы абзаца */
  global.clearSelectionFormatting = function () {
    pushHistorySnapshot(true);
    focusEditableWithoutLosingTableSelection();
    document.execCommand("removeFormat", false, null);
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      let el = sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
      const blk = el?.closest?.("p, div, h1, h2, h3, h4, blockquote");
      if (blk && !blk.classList.contains("word-sheet")) {
        blk.removeAttribute("style");
      }
    }
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    if (typeof showToast === "function") showToast("Форматирование очищено");
  };

  let formatPainterStyle = null;
  global.toggleFormatPainter = function () {
    const btn = document.getElementById("format-painter-btn");
    if (formatPainterStyle) {
      formatPainterStyle = null;
      document.body.classList.remove("format-painter-active");
      if (btn) btn.classList.remove("active");
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return showToast("Поставьте курсор на образец текста");
    let el = sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
    if (!el || !el.closest(".word-sheet")) return showToast("Выберите текст на листе как образец");
    const cs = getComputedStyle(el);
    formatPainterStyle = {
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      fontStyle: cs.fontStyle,
      textDecoration: cs.textDecorationLine,
      color: cs.color,
      backgroundColor: cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : "",
      lineHeight: el.style?.lineHeight || ""
    };
    document.body.classList.add("format-painter-active");
    if (btn) btn.classList.add("active");
    showToast("Формат скопирован — выделите целевой текст на листе");
  };

  document.addEventListener("mouseup", (e) => {
    if (!formatPainterStyle) return;
    if (!e.target?.closest?.(".word-sheet")) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    pushHistorySnapshot(true);
    const range = sel.getRangeAt(0);
    const span = document.createElement("span");
    span.style.fontFamily = formatPainterStyle.fontFamily;
    span.style.fontSize = formatPainterStyle.fontSize;
    span.style.fontWeight = formatPainterStyle.fontWeight;
    span.style.fontStyle = formatPainterStyle.fontStyle;
    if (formatPainterStyle.textDecoration && formatPainterStyle.textDecoration !== "none") {
      span.style.textDecoration = formatPainterStyle.textDecoration;
    }
    span.style.color = formatPainterStyle.color;
    if (formatPainterStyle.backgroundColor) span.style.backgroundColor = formatPainterStyle.backgroundColor;
    try {
      const frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);
    } catch {}
    formatPainterStyle = null;
    document.body.classList.remove("format-painter-active");
    document.getElementById("format-painter-btn")?.classList.remove("active");
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    showToast("Формат применён");
  });

  global.toggleNonPrintingChars = function () {
    const active = document.body.classList.toggle("show-nonprinting");
    document.getElementById("nonprinting-btn")?.classList.toggle("active", active);
    showToast(active ? "Непечатаемые символы (¶) показаны" : "Непечатаемые символы скрыты");
  };

  global.isAutoTypoEnabled = function () {
    const v = localStorage.getItem(STORAGE_AUTOTYPO_KEY);
    return v === null ? true : v === "1";
  };

  global.toggleAutoTypography = function () {
    const next = !global.isAutoTypoEnabled();
    try { localStorage.setItem(STORAGE_AUTOTYPO_KEY, next ? "1" : "0"); } catch {}
    document.getElementById("autotypo-btn")?.classList.toggle("active", next);
    showToast(next ? "Автотипографика («ёлочки», —, неразрывные пробелы) включена" : "Автотипографика выключена");
  };

  global.applyParagraphSpacing = function (side, ptVal) {
    const pt = Math.max(0, Math.min(72, parseFloat(ptVal) || 0));
    const page = getActivePage();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !page) return;
    let el = sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
    const blk = el?.closest?.("p, div, h1, h2, h3, h4, blockquote, li");
    if (blk && blk !== page && page.contains(blk)) {
      if (side === "before") blk.style.marginTop = `${pt}pt`;
      else blk.style.marginBottom = `${pt}pt`;
      saveDocumentDraft(true);
    }
  };

  // Применить текущий шрифт, размер и интервал ко всему документу (стиль «Обычный»)
  global.applyNormalStyleToWholeDocument = function () {
    pushHistorySnapshot(true);
    const pages = getPages();
    const lh = window.currentLineHeight || "1.5";
    const size = window.currentDocFontSize || 14;
    pages.forEach(p => {
      p.style.fontSize = `${size}px`;
      p.style.lineHeight = String(lh);
      p.querySelectorAll("p, .scs-lh-block").forEach(el => {
        el.style.lineHeight = String(lh);
      });
    });
    if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
    showToast(`Стиль «Обычный» (${size}px, интервал ${lh}) применён ко всему документу`);
  };

  // Автотипографика при вводе: "--" -> "—", "..." -> "«...»", неразрывный пробел после 1-буквенных предлогов
  document.addEventListener("input", (e) => {
    const sheet = e.target?.closest?.(".word-sheet");
    if (!sheet || e.target.closest(".doc-math")) return;
    scheduleHistorySnapshot();
    if (typeof window.refreshOutlinePanel === "function") {
      clearTimeout(outlineTimer);
      outlineTimer = setTimeout(window.refreshOutlinePanel, 300);
    }

    if (!global.isAutoTypoEnabled()) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return;
    const node = sel.anchorNode;
    if (!node || node.nodeType !== 3) return;
    const off = sel.anchorOffset;
    const text = node.nodeValue || "";
    const before = text.slice(0, off);

    let replacement = null;
    let replaceLen = 0;

    if (before.endsWith("--")) {
      replacement = "—";
      replaceLen = 2;
    } else if (before.endsWith(" — ")) {
      replacement = "\u00A0— ";
      replaceLen = 3;
    } else if (/(?:^|[\s(«])([вВкКсСуУоОиИаАяЯ])\s$/.test(before)) {
      const m = before.match(/([вВкКсСуУоОиИаАяЯ])\s$/);
      if (m) {
        replacement = `${m[1]}\u00A0`;
        replaceLen = 2;
      }
    } else if (before.endsWith('"')) {
      const prevChar = before.length >= 2 ? before[before.length - 2] : "";
      const isOpening = !prevChar || /[\s(\[{—\-]/.test(prevChar);
      replacement = isOpening ? "«" : "»";
      replaceLen = 1;
    }

    if (replacement !== null) {
      const start = off - replaceLen;
      node.nodeValue = text.slice(0, start) + replacement + text.slice(off);
      const newOff = start + replacement.length;
      const r = document.createRange();
      r.setStart(node, newOff);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  });

  /* 6. Поиск и замена (Ctrl+F / Ctrl+H) */
  let findMatches = [];
  let findIdx = -1;

  function ensureFindBar() {
    let bar = document.getElementById("scs-find-bar");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "scs-find-bar";
    bar.className = "scs-find-bar hidden";
    bar.innerHTML = `
      <div class="find-row">
        <input type="text" id="scs-find-input" class="axis-dark-input" placeholder="Найти в документе (и формулах)..." autocomplete="off" />
        <span id="scs-find-count" class="find-count">0 / 0</span>
        <button type="button" class="tool-btn" id="scs-find-case" title="Учитывать регистр">Aa</button>
        <button type="button" class="tool-btn" id="scs-find-word" title="Только целые слова">\\b</button>
        <button type="button" class="tool-btn" onclick="findNavigate(-1)" title="Предыдущее">↑</button>
        <button type="button" class="tool-btn" onclick="findNavigate(1)" title="Следующее">↓</button>
        <button type="button" class="icon-close" onclick="closeFindReplaceBar()" aria-label="Закрыть">&times;</button>
      </div>
      <div class="find-row" id="scs-replace-row">
        <input type="text" id="scs-replace-input" class="axis-dark-input" placeholder="Заменить на..." autocomplete="off" />
        <button type="button" class="tool-btn" onclick="replaceCurrentMatch()">Заменить</button>
        <button type="button" class="tool-btn accent-tool" onclick="replaceAllMatches()">Заменить всё</button>
      </div>
    `;
    document.body.appendChild(bar);

    document.getElementById("scs-find-input").addEventListener("input", runDocumentFind);
    document.getElementById("scs-find-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); findNavigate(e.shiftKey ? -1 : 1); }
      else if (e.key === "Escape") closeFindReplaceBar();
    });
    document.getElementById("scs-find-case").addEventListener("click", function () {
      this.classList.toggle("active");
      runDocumentFind();
    });
    document.getElementById("scs-find-word").addEventListener("click", function () {
      this.classList.toggle("active");
      runDocumentFind();
    });
    return bar;
  }

  function clearFindHighlights() {
    document.querySelectorAll("mark.scs-find-hl").forEach(mark => {
      const parent = mark.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(mark.textContent || ""), mark);
      parent.normalize();
    });
    findMatches = [];
    findIdx = -1;
  }

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function runDocumentFind() {
    clearFindHighlights();
    const query = document.getElementById("scs-find-input")?.value || "";
    const countEl = document.getElementById("scs-find-count");
    if (!query) {
      if (countEl) countEl.textContent = "0 / 0";
      return;
    }

    const caseSens = document.getElementById("scs-find-case")?.classList.contains("active");
    const wholeWord = document.getElementById("scs-find-word")?.classList.contains("active");
    const pattern = wholeWord ? `\\b${escapeRegex(query)}\\b` : escapeRegex(query);
    const re = new RegExp(pattern, caseSens ? "g" : "gi");

    const pages = getPages();
    for (const page of pages) {
      const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let n;
      while ((n = walker.nextNode())) {
        if (!n.nodeValue || !n.nodeValue.trim()) continue;
        if (n.parentElement?.closest(".doc-table-tools, .doc-math")) continue;
        textNodes.push(n);
      }

      for (const tn of textNodes) {
        const val = tn.nodeValue;
        re.lastIndex = 0;
        let m;
        const ranges = [];
        while ((m = re.exec(val)) !== null) {
          if (m[0].length === 0) break;
          ranges.push([m.index, m.index + m[0].length]);
        }
        if (!ranges.length) continue;

        const frag = document.createDocumentFragment();
        let lastEnd = 0;
        for (const [s, end] of ranges) {
          if (s > lastEnd) frag.appendChild(document.createTextNode(val.slice(lastEnd, s)));
          const mark = document.createElement("mark");
          mark.className = "scs-find-hl";
          mark.textContent = val.slice(s, end);
          frag.appendChild(mark);
          findMatches.push(mark);
          lastEnd = end;
        }
        if (lastEnd < val.length) frag.appendChild(document.createTextNode(val.slice(lastEnd)));
        tn.parentNode.replaceChild(frag, tn);
      }
    }

    if (findMatches.length) {
      findIdx = 0;
      focusFindMatch(0);
    }
    if (countEl) countEl.textContent = findMatches.length ? `1 / ${findMatches.length}` : "0 / 0";
  }

  function focusFindMatch(idx) {
    findMatches.forEach((m, i) => m.classList.toggle("active", i === idx));
    const el = findMatches[idx];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    const countEl = document.getElementById("scs-find-count");
    if (countEl) countEl.textContent = findMatches.length ? `${idx + 1} / ${findMatches.length}` : "0 / 0";
  }

  global.openFindReplaceBar = function (showReplace = false) {
    const bar = ensureFindBar();
    bar.classList.remove("hidden");
    const repRow = document.getElementById("scs-replace-row");
    if (repRow) repRow.classList.toggle("hidden", !showReplace);
    const inp = document.getElementById("scs-find-input");
    const selText = window.getSelection()?.toString()?.trim();
    if (selText && selText.length < 80) inp.value = selText;
    inp.focus();
    inp.select();
    runDocumentFind();
  };

  global.closeFindReplaceBar = function () {
    clearFindHighlights();
    document.getElementById("scs-find-bar")?.classList.add("hidden");
  };

  global.findNavigate = function (delta) {
    if (!findMatches.length) return;
    findIdx = (findIdx + delta + findMatches.length) % findMatches.length;
    focusFindMatch(findIdx);
  };

  global.replaceCurrentMatch = function () {
    if (!findMatches.length || findIdx < 0) return;
    pushHistorySnapshot(true);
    const rep = document.getElementById("scs-replace-input")?.value ?? "";
    const cur = findMatches[findIdx];
    if (cur && cur.parentNode) {
      cur.parentNode.replaceChild(document.createTextNode(rep), cur);
    }
    runDocumentFind();
    saveDocumentDraft(true);
  };

  global.replaceAllMatches = function () {
    if (!findMatches.length) return;
    pushHistorySnapshot(true);
    const rep = document.getElementById("scs-replace-input")?.value ?? "";
    const count = findMatches.length;
    findMatches.forEach(m => {
      if (m.parentNode) m.parentNode.replaceChild(document.createTextNode(rep), m);
    });
    clearFindHighlights();
    runDocumentFind();
    saveDocumentDraft(true);
    showToast(`Заменено совпадений: ${count}`);
  };

  /* 7. Масштаб (Zoom 50%–200% и «По ширине») в статус-баре */
  let currentZoom = Math.max(50, Math.min(200, parseInt(localStorage.getItem(STORAGE_ZOOM_KEY), 10) || 100));

  global.setEditorZoom = function (pct) {
    const z = Math.max(50, Math.min(200, Math.round(Number(pct) || 100)));
    currentZoom = z;
    try { localStorage.setItem(STORAGE_ZOOM_KEY, String(z)); } catch {}
    const stack = document.getElementById("pages-stack");
    if (stack) {
      stack.style.zoom = `${z}%`;
    }
    const slider = document.getElementById("zoom-slider");
    const label = document.getElementById("zoom-label");
    if (slider) slider.value = String(z);
    if (label) label.textContent = `${z}%`;
    if (typeof window.refreshRulers === "function") window.refreshRulers();
  };

  global.stepEditorZoom = function (delta) {
    global.setEditorZoom(currentZoom + delta);
  };

  global.fitEditorZoomToWidth = function () {
    const vp = document.getElementById("pages-viewport");
    const frame = document.querySelector(".page-frame");
    if (!vp || !frame) return;
    const rawW = frame.offsetWidth || 794;
    const avail = Math.max(300, vp.clientWidth - 40);
    const pct = Math.max(50, Math.min(180, Math.floor((avail / rawW) * 100)));
    global.setEditorZoom(pct);
  };

  function mountZoomControls() {
    const footer = document.querySelector(".footer-info");
    if (!footer || document.getElementById("zoom-controls")) return;
    const box = document.createElement("div");
    box.id = "zoom-controls";
    box.className = "zoom-controls";
    box.innerHTML = `
      <button type="button" class="zoom-btn" onclick="toggleOutlinePanel()" title="Дерево документа (заголовки)">Структура</button>
      <button type="button" class="zoom-btn" onclick="openFindReplaceBar(false)" title="Поиск и замена (Ctrl+F)">Поиск</button>
      <button type="button" class="zoom-btn" onclick="stepEditorZoom(-10)" title="Уменьшить">−</button>
      <input type="range" id="zoom-slider" min="50" max="200" step="5" value="${currentZoom}" oninput="setEditorZoom(this.value)" />
      <button type="button" class="zoom-btn" onclick="stepEditorZoom(10)" title="Увеличить">+</button>
      <span id="zoom-label" class="zoom-label" onclick="setEditorZoom(100)" title="Сбросить на 100%">${currentZoom}%</span>
      <button type="button" class="zoom-btn" onclick="fitEditorZoomToWidth()" title="По ширине окна">По ширине</button>
    `;
    footer.insertBefore(box, document.getElementById("save-state"));
    if (currentZoom !== 100) global.setEditorZoom(currentZoom);
  }

  /* 8. Дерево документа (Outline панель навигации по заголовкам H1-H4) */
  let outlineTimer = null;

  function ensureOutlinePanel() {
    let panel = document.getElementById("scs-outline-panel");
    if (panel) return panel;
    panel = document.createElement("aside");
    panel.id = "scs-outline-panel";
    panel.className = "scs-outline-panel hidden";
    panel.innerHTML = `
      <div class="outline-header">
        <span>Дерево документа</span>
        <button type="button" class="icon-close" onclick="toggleOutlinePanel(false)" aria-label="Закрыть">&times;</button>
      </div>
      <div id="scs-outline-list" class="outline-list"></div>
    `;
    document.body.appendChild(panel);
    return panel;
  }

  global.refreshOutlinePanel = function () {
    const list = document.getElementById("scs-outline-list");
    if (!list) return;
    const pages = getPages();
    const items = [];
    pages.forEach((page, pIdx) => {
      page.querySelectorAll("h1, h2, h3, h4, [data-toc-level]").forEach(el => {
        const text = (el.textContent || "").trim();
        if (!text) return;
        const level = Number(el.dataset.tocLevel) || parseInt(el.tagName.replace("H", ""), 10) || 2;
        items.push({ el, text, level: Math.max(1, Math.min(4, level)), pageNum: pIdx + 1 });
      });
    });

    if (!items.length) {
      list.innerHTML = `<div class="outline-empty">Заголовки (H1–H4) пока не добавлены.</div>`;
      return;
    }

    list.innerHTML = "";
    items.forEach(item => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `outline-item lvl-${item.level}`;
      btn.innerHTML = `<span class="outline-text">${escapeHtml(item.text)}</span><span class="outline-pg">с.${item.pageNum}</span>`;
      btn.addEventListener("click", () => {
        item.el.scrollIntoView({ behavior: "smooth", block: "center" });
        item.el.classList.add("outline-flash");
        setTimeout(() => item.el.classList.remove("outline-flash"), 900);
      });
      list.appendChild(btn);
    });
  };

  global.toggleOutlinePanel = function (force) {
    const panel = ensureOutlinePanel();
    const show = typeof force === "boolean" ? force : panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !show);
    if (show) global.refreshOutlinePanel();
  };

  /* 9. Плавающая мини-панель над выделением (Floating Toolbar) */
  function ensureFloatingToolbar() {
    let tb = document.getElementById("scs-float-toolbar");
    if (tb) return tb;
    tb = document.createElement("div");
    tb.id = "scs-float-toolbar";
    tb.className = "scs-float-toolbar hidden";
    tb.innerHTML = `
      <button type="button" onmousedown="event.preventDefault()" onclick="execFormat('bold')" title="Жирный"><b>Ж</b></button>
      <button type="button" onmousedown="event.preventDefault()" onclick="execFormat('italic')" title="Курсив"><i>К</i></button>
      <button type="button" onmousedown="event.preventDefault()" onclick="execFormat('underline')" title="Подчёркнутый"><u>Ч</u></button>
      <button type="button" onmousedown="event.preventDefault()" onclick="execFormat('superscript')" title="Надстрочный">x²</button>
      <button type="button" onmousedown="event.preventDefault()" onclick="execFormat('subscript')" title="Подстрочный">x₂</button>
      <button type="button" onmousedown="event.preventDefault()" onclick="execFormat('formatBlock', 'H2')" title="Заголовок 2">H2</button>
      <button type="button" onmousedown="event.preventDefault()" onclick="insertHyperlinkPrompt()" title="Ссылка">Ссылка</button>
      <button type="button" onmousedown="event.preventDefault()" onclick="addMarginComment()" title="Комментарий на полях">Коммент.</button>
      <button type="button" onmousedown="event.preventDefault()" onclick="clearSelectionFormatting()" title="Очистить формат">Сброс</button>
    `;
    document.body.appendChild(tb);
    return tb;
  }

  function updateFloatingToolbar() {
    const tb = document.getElementById("scs-float-toolbar");
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      if (tb) tb.classList.add("hidden");
      return;
    }
    const range = sel.getRangeAt(0);
    const sheet = range.commonAncestorContainer?.nodeType === 3
      ? range.commonAncestorContainer.parentElement?.closest?.(".word-sheet")
      : range.commonAncestorContainer?.closest?.(".word-sheet");
    if (!sheet || !sel.toString().trim()) {
      if (tb) tb.classList.add("hidden");
      return;
    }
    const rect = range.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) return;

    const bar = ensureFloatingToolbar();
    bar.classList.remove("hidden");
    const top = Math.max(8, rect.top - 40);
    const left = Math.max(8, Math.min(window.innerWidth - 320, rect.left + rect.width / 2 - 140));
    bar.style.top = `${Math.round(top)}px`;
    bar.style.left = `${Math.round(left)}px`;
  }

  document.addEventListener("mouseup", () => setTimeout(updateFloatingToolbar, 15));
  document.addEventListener("keyup", () => setTimeout(updateFloatingToolbar, 15));
  document.addEventListener("mousedown", (e) => {
    if (!e.target?.closest?.("#scs-float-toolbar")) {
      document.getElementById("scs-float-toolbar")?.classList.add("hidden");
    }
  });

  /* 10. Слэш-команды (/table, /formula, /h2, /footnote, /landscape, /cite, ...) */
  const SLASH_COMMANDS = [
    { cmd: "/h1", label: "Заголовок 1", run: () => execFormat("formatBlock", "H1") },
    { cmd: "/h2", label: "Заголовок 2", run: () => execFormat("formatBlock", "H2") },
    { cmd: "/h3", label: "Заголовок 3", run: () => execFormat("formatBlock", "H3") },
    { cmd: "/table", label: "Вставить таблицу / Excel", run: () => openTableModal() },
    { cmd: "/formula", label: "Строчная формула LaTeX", run: () => toggleFormulaMode() },
    { cmd: "/eq", label: "Выключная формула с номером (N)", run: () => window.insertDisplayNumberedFormula && window.insertDisplayNumberedFormula() },
    { cmd: "/matrix", label: "Матрица / Система", run: () => openConstructsModal() },
    { cmd: "/graph", label: "График функции / GeoGebra", run: () => openGraphModal() },
    { cmd: "/axis", label: "Числовая ось", run: () => openAxisModal() },
    { cmd: "/footnote", label: "Постраничная сноска", run: () => window.insertFootnote && window.insertFootnote() },
    { cmd: "/xref", label: "Перекрёстная ссылка", run: () => window.openCrossRefModal && window.openCrossRefModal() },
    { cmd: "/cite", label: "Цитата / Библиография", run: () => window.openBibliographyModal && window.openBibliographyModal() },
    { cmd: "/toc", label: "Живое оглавление", run: () => openTocInsertModal() },
    { cmd: "/pagebreak", label: "Разрыв страницы", run: () => window.insertForcedPageBreak() },
    { cmd: "/landscape", label: "Альбомная ориентация листа", run: () => window.toggleActiveSheetLandscape && window.toggleActiveSheetLandscape() }
  ];

  let slashState = null;

  function ensureSlashMenu() {
    let menu = document.getElementById("scs-slash-menu");
    if (menu) return menu;
    menu = document.createElement("div");
    menu.id = "scs-slash-menu";
    menu.className = "scs-slash-menu hidden";
    document.body.appendChild(menu);
    return menu;
  }

  function closeSlashMenu() {
    document.getElementById("scs-slash-menu")?.classList.add("hidden");
    slashState = null;
  }

  function executeSlashCommand(item) {
    if (slashState && slashState.node && slashState.node.nodeType === 3) {
      const val = slashState.node.nodeValue || "";
      slashState.node.nodeValue = val.slice(0, slashState.slashStart) + val.slice(slashState.slashEnd);
      const sel = window.getSelection();
      if (sel) {
        const r = document.createRange();
        r.setStart(slashState.node, Math.min(slashState.slashStart, slashState.node.nodeValue.length));
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }
    closeSlashMenu();
    item.run();
  }

  document.addEventListener("input", (e) => {
    const sheet = e.target?.closest?.(".word-sheet");
    if (!sheet || e.target.closest(".doc-math")) { closeSlashMenu(); return; }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) { closeSlashMenu(); return; }
    const node = sel.anchorNode;
    if (!node || node.nodeType !== 3) { closeSlashMenu(); return; }
    const off = sel.anchorOffset;
    const before = (node.nodeValue || "").slice(0, off);
    const m = before.match(/(?:^|\s)(\/[a-z0-9-]*)$/i);
    if (!m) { closeSlashMenu(); return; }

    const query = m[1].toLowerCase();
    const matches = SLASH_COMMANDS.filter(c => c.cmd.startsWith(query) || c.label.toLowerCase().includes(query.slice(1)));
    if (!matches.length) { closeSlashMenu(); return; }

    const menu = ensureSlashMenu();
    slashState = { node, slashStart: off - m[1].length, slashEnd: off, matches, activeIdx: 0 };

    menu.innerHTML = "";
    matches.slice(0, 8).forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `slash-item ${idx === 0 ? "active" : ""}`;
      btn.innerHTML = `<code>${item.cmd}</code><span>${item.label}</span>`;
      btn.addEventListener("mousedown", (ev) => { ev.preventDefault(); executeSlashCommand(item); });
      menu.appendChild(btn);
    });

    const rect = sel.getRangeAt(0).getBoundingClientRect();
    menu.style.top = `${Math.min(window.innerHeight - 240, Math.round(rect.bottom + 6))}px`;
    menu.style.left = `${Math.min(window.innerWidth - 260, Math.round(rect.left))}px`;
    menu.classList.remove("hidden");
  });

  document.addEventListener("keydown", (e) => {
    if (!slashState) return;
    if (e.key === "Escape") { closeSlashMenu(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const len = Math.min(8, slashState.matches.length);
      slashState.activeIdx = (slashState.activeIdx + (e.key === "ArrowDown" ? 1 : -1) + len) % len;
      document.querySelectorAll("#scs-slash-menu .slash-item").forEach((el, i) => el.classList.toggle("active", i === slashState.activeIdx));
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const chosen = slashState.matches[slashState.activeIdx];
      if (chosen) executeSlashCommand(chosen);
    }
  }, true);

  document.addEventListener("click", (e) => {
    if (!e.target?.closest?.("#scs-slash-menu")) closeSlashMenu();
  });

  /* 11. Инициализация после загрузки редактора */
  function initWordCore() {
    mountZoomControls();
    // Включаем spellcheck="true" и lang="ru" на всех листах
    document.querySelectorAll(".word-sheet").forEach(s => {
      s.setAttribute("spellcheck", "true");
      s.setAttribute("lang", "ru");
    });
    // Начальный снимок истории Undo/Redo
    setTimeout(() => pushHistorySnapshot(true), 400);

    // Оборачиваем clearDocument с подтверждением и сохранением в Undo
    if (typeof window.clearDocument === "function" && !window.clearDocument._wrapped) {
      const origClear = window.clearDocument;
      const wrapped = function () {
        if (!confirm("Очистить весь документ? (Действие можно будет вернуть через Ctrl+Z)")) return;
        pushHistorySnapshot(true);
        origClear();
        pushHistorySnapshot(true);
      };
      wrapped._wrapped = true;
      window.clearDocument = wrapped;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initWordCore);
  } else {
    initWordCore();
  }
})(window);
