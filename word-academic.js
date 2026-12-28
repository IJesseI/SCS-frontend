/* === SCS Word Academic: Альбомные листы, Tab/Merge/Split таблиц, формулы с номером (N), обтекание и подписи рисунков, сноски, автонумерация и перекрёстные ссылки, библиография ГОСТ/APA === */
(function (global) {
  const STORAGE_BIB_KEY = "scs-bibliography-v1";
  const STORAGE_BIB_STYLE_KEY = "scs-bib-style-v1";

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  /* 1. Альбомная / книжная ориентация отдельного листа (раздел) */
  global.toggleActiveSheetLandscape = function () {
    const sheet = typeof getActivePage === "function" ? getActivePage() : null;
    const frame = sheet?.closest?.(".page-frame");
    if (!frame) return;
    if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
    const isLand = frame.classList.toggle("page-landscape");
    if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
    if (typeof window.refreshRulers === "function") window.refreshRulers();
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    if (typeof showToast === "function") {
      showToast(isLand ? "Лист переключён в альбомную ориентацию" : "Лист возвращён в книжную ориентацию");
    }
  };

  /* 2. Продвинутые таблицы: Tab / Shift+Tab, выделение ячеек (Shift+Click), Merge/Split, заливка, вертикальное выравнивание */
  let selectedCells = [];
  let lastClickedCell = null;

  function clearCellSelection() {
    document.querySelectorAll(".doc-table td.cell-selected, .doc-table th.cell-selected").forEach(c => c.classList.remove("cell-selected"));
    selectedCells = [];
  }

  document.addEventListener("keydown", (e) => {
    const cell = e.target?.closest?.(".doc-table td, .doc-table th");
    if (!cell || e.key !== "Tab") return;
    const table = cell.closest(".doc-table");
    const wrap = cell.closest(".doc-table-wrap");
    if (!table || !wrap) return;

    e.preventDefault();
    const allCells = Array.from(table.querySelectorAll("thead th, tbody td"));
    const idx = allCells.indexOf(cell);
    if (idx === -1) return;

    if (e.shiftKey) {
      if (idx > 0) allCells[idx - 1].focus();
    } else {
      if (idx < allCells.length - 1) {
        allCells[idx + 1].focus();
      } else {
        // Tab в самой последней ячейке — автоматически добавляем новую строку!
        if (typeof handleTableAction === "function") handleTableAction(wrap, "add-row");
      }
    }
  }, true);

  document.addEventListener("mousedown", (e) => {
    const cell = e.target?.closest?.(".doc-table td, .doc-table th");
    if (!cell) {
      if (!e.target?.closest?.(".ribbon-content")) clearCellSelection();
      return;
    }
    if (e.shiftKey && lastClickedCell && lastClickedCell.closest(".doc-table") === cell.closest(".doc-table")) {
      e.preventDefault();
      const table = cell.closest(".doc-table");
      const r1 = lastClickedCell.parentElement.rowIndex;
      const c1 = lastClickedCell.cellIndex;
      const r2 = cell.parentElement.rowIndex;
      const c2 = cell.cellIndex;
      const rMin = Math.min(r1, r2), rMax = Math.max(r1, r2);
      const cMin = Math.min(c1, c2), cMax = Math.max(c1, c2);
      clearCellSelection();
      for (let r = rMin; r <= rMax; r++) {
        const row = table.rows[r];
        if (!row) continue;
        for (let c = cMin; c <= cMax; c++) {
          const td = row.cells[c];
          if (td) {
            td.classList.add("cell-selected");
            selectedCells.push(td);
          }
        }
      }
    } else {
      clearCellSelection();
      lastClickedCell = cell;
    }
  });

  function getActiveTableCell() {
    const sel = window.getSelection();
    let n = sel?.anchorNode;
    if (n && n.nodeType === 3) n = n.parentElement;
    return n?.closest?.(".doc-table td, .doc-table th") || lastClickedCell;
  }

  global.mergeSelectedTableCells = function () {
    if (selectedCells.length < 2) {
      return showToast("Удерживайте Shift и кликните по конечной ячейке, чтобы выделить диапазон для объединения");
    }
    if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
    const first = selectedCells[0];
    const table = first.closest(".doc-table");
    const rowsSet = new Set(selectedCells.map(c => c.parentElement.rowIndex));
    const colsPerRow = new Map();
    selectedCells.forEach(c => {
      const r = c.parentElement.rowIndex;
      colsPerRow.set(r, (colsPerRow.get(r) || 0) + (c.colSpan || 1));
    });
    const maxColSpan = Math.max(...colsPerRow.values());
    const totalRowSpan = rowsSet.size;

    const combinedText = selectedCells.map(c => (c.innerText || "").trim()).filter(Boolean).join(" ");
    first.colSpan = maxColSpan;
    first.rowSpan = totalRowSpan;
    first.textContent = combinedText;

    selectedCells.slice(1).forEach(c => c.remove());
    clearCellSelection();
    if (typeof attachTableResizers === "function") attachTableResizers(table?.closest(".doc-table-wrap"));
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    showToast("Ячейки объединены");
  };

  global.splitActiveTableCell = function () {
    const cell = getActiveTableCell();
    if (!cell) return showToast("Поставьте курсор в объединённую ячейку");
    const cs = cell.colSpan || 1;
    const rs = cell.rowSpan || 1;
    if (cs <= 1 && rs <= 1) return showToast("Эта ячейка не объединена");
    if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
    const table = cell.closest(".doc-table");
    const row = cell.parentElement;
    const startRowIdx = row.rowIndex;
    const tag = cell.tagName.toLowerCase();

    cell.colSpan = 1;
    cell.rowSpan = 1;

    for (let c = 1; c < cs; c++) {
      const nc = document.createElement(tag);
      nc.contentEditable = "true";
      cell.after(nc);
    }
    for (let r = 1; r < rs; r++) {
      const targetRow = table.rows[startRowIdx + r];
      if (!targetRow) continue;
      for (let c = 0; c < cs; c++) {
        const nc = document.createElement("td");
        nc.contentEditable = "true";
        targetRow.appendChild(nc);
      }
    }
    if (typeof attachTableResizers === "function") attachTableResizers(table?.closest(".doc-table-wrap"));
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    showToast("Ячейка разбита");
  };

  global.applyActiveCellFill = function (color) {
    const targets = selectedCells.length ? selectedCells : [getActiveTableCell()].filter(Boolean);
    if (!targets.length) return showToast("Сначала кликните в ячейку таблицы");
    targets.forEach(c => { c.style.backgroundColor = color; });
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
  };

  global.applyActiveCellVAlign = function (align) {
    const targets = selectedCells.length ? selectedCells : [getActiveTableCell()].filter(Boolean);
    if (!targets.length) return showToast("Сначала кликните в ячейку таблицы");
    targets.forEach(c => { c.style.verticalAlign = align; });
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
  };

  /* 3. Выключная (блочная) формула с автонумерацией справа (1), (2), ... */
  global.insertDisplayNumberedFormula = function (latexStr) {
    const expr = typeof latexStr === "string"
      ? latexStr
      : prompt("Введите LaTeX-выражение выключной формулы:", "E = mc^2");
    if (expr === null || !expr.trim()) return;
    if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);

    const row = document.createElement("div");
    row.className = "scs-eq-block";
    row.contentEditable = "false";
    row.dataset.objType = "formula";
    row.dataset.objId = uid("eq");

    const center = document.createElement("div");
    center.className = "scs-eq-center";

    const mathSpan = document.createElement("span");
    mathSpan.className = "doc-math";
    mathSpan.dataset.latex = expr.trim();
    mathSpan.dataset.display = "1";
    mathSpan.contentEditable = "false";
    mathSpan.innerHTML = typeof renderLatexToHtml === "function"
      ? renderLatexToHtml(expr.trim(), true)
      : escapeHtml(expr.trim());
    center.appendChild(mathSpan);

    const num = document.createElement("span");
    num.className = "scs-eq-num";
    num.textContent = "(1)";

    row.appendChild(center);
    row.appendChild(num);

    if (typeof insertNodeAtCursor === "function") insertNodeAtCursor(row);
    if (typeof ensureCursorAfterMedia === "function") ensureCursorAfterMedia(row);
    global.renumberAcademicObjects();
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    showToast("Вставлена нумерованная формула");
  };

  /* 4. Изображения: режимы расположения (в тексте / центр / обтекание слева / справа) + привязанная подпись */
  let activeMediaWrap = null;

  function ensureMediaBar() {
    let bar = document.getElementById("scs-media-toolbar");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "scs-media-toolbar";
    bar.className = "scs-media-toolbar hidden";
    bar.innerHTML = `
      <button type="button" onclick="setActiveMediaAlign('inline')" title="В тексте">В тексте</button>
      <button type="button" onclick="setActiveMediaAlign('center')" title="По центру">По центру</button>
      <button type="button" onclick="setActiveMediaAlign('left')" title="Обтекание слева">Обтек. слева</button>
      <button type="button" onclick="setActiveMediaAlign('right')" title="Обтекание справа">Обтек. справа</button>
      <button type="button" onclick="openCropModalForActiveMedia()" title="Обрезать изображение">Обрезать</button>
      <button type="button" onclick="toggleActiveMediaCaption()" title="Привязанная подпись рисунка">+ Подпись</button>
    `;
    document.body.appendChild(bar);
    return bar;
  }

  document.addEventListener("click", (e) => {
    const media = e.target?.closest?.(".resizable-media");
    const bar = document.getElementById("scs-media-toolbar");
    if (!media) {
      if (!e.target?.closest?.("#scs-media-toolbar")) {
        activeMediaWrap = null;
        if (bar) bar.classList.add("hidden");
      }
      return;
    }
    activeMediaWrap = media;
    const tb = ensureMediaBar();
    const r = media.getBoundingClientRect();
    tb.classList.remove("hidden");
    tb.style.top = `${Math.max(8, Math.round(r.top - 36))}px`;
    tb.style.left = `${Math.max(8, Math.min(window.innerWidth - 360, Math.round(r.left)))}px`;
  });

  global.setActiveMediaAlign = function (mode) {
    if (!activeMediaWrap) return;
    activeMediaWrap.classList.remove("media-align-inline", "media-align-center", "media-align-left", "media-align-right");
    activeMediaWrap.classList.add(`media-align-${mode}`);
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
  };

  /* 4b. Обрезка изображений (Crop) прямо на листе через canvas */
  let cropTargetImg = null;
  let cropOrigSrc = "";
  let cropOrigWidth = 0;
  let cropOrigHeight = 0;

  function ensureCropModal() {
    let modal = document.getElementById("scs-crop-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "scs-crop-modal";
    modal.className = "modal-backdrop hidden";
    modal.setAttribute("onclick", "if(event.target===this) closeCropModal()");
    modal.innerHTML = `
      <div class="modal-card scs-crop-card">
        <div class="modal-header">
          <h2>Обрезка изображения</h2>
          <button type="button" class="icon-close" onclick="closeCropModal()" aria-label="Закрыть">&times;</button>
        </div>
        <div class="scs-crop-stage">
          <canvas id="scs-crop-canvas"></canvas>
        </div>
        <div class="scs-crop-controls">
          <label>Сверху (%): <input type="range" id="crop-top" min="0" max="45" value="0" oninput="updateCropPreview()" /> <span id="crop-top-val">0%</span></label>
          <label>Снизу (%): <input type="range" id="crop-bottom" min="0" max="45" value="0" oninput="updateCropPreview()" /> <span id="crop-bottom-val">0%</span></label>
          <label>Слева (%): <input type="range" id="crop-left" min="0" max="45" value="0" oninput="updateCropPreview()" /> <span id="crop-left-val">0%</span></label>
          <label>Справа (%): <input type="range" id="crop-right" min="0" max="45" value="0" oninput="updateCropPreview()" /> <span id="crop-right-val">0%</span></label>
        </div>
        <div class="modal-footer">
          <button type="button" class="flat-btn" onclick="resetCropSliders()">Сбросить</button>
          <button type="button" class="flat-btn" onclick="closeCropModal()">Отмена</button>
          <button type="button" class="flat-btn primary" onclick="applyCropToImage()">Применить обрезку</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  global.openCropModalForActiveMedia = function () {
    const img = activeMediaWrap?.querySelector("img");
    if (!img || !img.src) return showToast("Сначала выберите изображение");
    cropTargetImg = img;
    cropOrigSrc = img.dataset.origSrc || img.src;
    img.dataset.origSrc = cropOrigSrc;

    const modal = ensureCropModal();
    resetCropSliders(true);

    const loader = new Image();
    loader.onload = () => {
      cropOrigWidth = loader.naturalWidth || 1;
      cropOrigHeight = loader.naturalHeight || 1;
      global._cropLoaderImg = loader;
      modal.classList.remove("hidden");
      global.updateCropPreview();
    };
    loader.onerror = () => showToast("Не удалось загрузить изображение для обрезки");
    loader.src = cropOrigSrc;
  };

  global.closeCropModal = function () {
    document.getElementById("scs-crop-modal")?.classList.add("hidden");
  };

  global.resetCropSliders = function (silent = false) {
    ["top", "bottom", "left", "right"].forEach(side => {
      const el = document.getElementById(`crop-${side}`);
      const lbl = document.getElementById(`crop-${side}-val`);
      if (el) el.value = "0";
      if (lbl) lbl.textContent = "0%";
    });
    if (!silent) global.updateCropPreview();
  };

  global.updateCropPreview = function () {
    const img = global._cropLoaderImg;
    const canvas = document.getElementById("scs-crop-canvas");
    if (!img || !canvas) return;
    const t = parseInt(document.getElementById("crop-top")?.value || "0", 10);
    const b = parseInt(document.getElementById("crop-bottom")?.value || "0", 10);
    const l = parseInt(document.getElementById("crop-left")?.value || "0", 10);
    const r = parseInt(document.getElementById("crop-right")?.value || "0", 10);

    document.getElementById("crop-top-val").textContent = `${t}%`;
    document.getElementById("crop-bottom-val").textContent = `${b}%`;
    document.getElementById("crop-left-val").textContent = `${l}%`;
    document.getElementById("crop-right-val").textContent = `${r}%`;

    const maxW = 540, maxH = 340;
    const scale = Math.min(maxW / cropOrigWidth, maxH / cropOrigHeight, 1);
    const dw = Math.max(40, Math.round(cropOrigWidth * scale));
    const dh = Math.max(40, Math.round(cropOrigHeight * scale));
    canvas.width = dw;
    canvas.height = dh;

    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, dw, dh);
    ctx.drawImage(img, 0, 0, dw, dh);

    const x1 = Math.round(dw * (l / 100));
    const y1 = Math.round(dh * (t / 100));
    const x2 = Math.round(dw * (1 - r / 100));
    const y2 = Math.round(dh * (1 - b / 100));

    // Затемняем обрезаемые края
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    ctx.fillRect(0, 0, dw, y1);
    ctx.fillRect(0, y2, dw, dh - y2);
    ctx.fillRect(0, y1, x1, y2 - y1);
    ctx.fillRect(x2, y1, dw - x2, y2 - y1);

    // Рамка области обрезки
    ctx.strokeStyle = "#6366f1";
    ctx.lineWidth = 2;
    ctx.strokeRect(x1 + 1, y1 + 1, Math.max(1, x2 - x1 - 2), Math.max(1, y2 - y1 - 2));
  };

  global.applyCropToImage = function () {
    const img = global._cropLoaderImg;
    if (!img || !cropTargetImg) return;
    const t = parseInt(document.getElementById("crop-top")?.value || "0", 10) / 100;
    const b = parseInt(document.getElementById("crop-bottom")?.value || "0", 10) / 100;
    const l = parseInt(document.getElementById("crop-left")?.value || "0", 10) / 100;
    const r = parseInt(document.getElementById("crop-right")?.value || "0", 10) / 100;

    if (l + r >= 0.95 || t + b >= 0.95) {
      return showToast("Слишком сильная обрезка — оставьте хотя бы 5% изображения");
    }

    const sx = Math.round(cropOrigWidth * l);
    const sy = Math.round(cropOrigHeight * t);
    const sw = Math.max(1, Math.round(cropOrigWidth * (1 - l - r)));
    const sh = Math.max(1, Math.round(cropOrigHeight * (1 - t - b)));

    const outCanvas = document.createElement("canvas");
    outCanvas.width = sw;
    outCanvas.height = sh;
    const ctx = outCanvas.getContext("2d");
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    try {
      const mime = cropOrigSrc.startsWith("data:image/png") ? "image/png" : "image/jpeg";
      const dataUrl = outCanvas.toDataURL(mime, 0.92);
      if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
      cropTargetImg.src = dataUrl;
      if (activeMediaWrap) {
        activeMediaWrap.style.height = "";
      }
      global.closeCropModal();
      if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
      showToast("Изображение обрезано");
    } catch {
      showToast("Не удалось применить обрезку (ограничение CORS)");
    }
  };

  global.toggleActiveMediaCaption = function () {
    if (!activeMediaWrap) return;
    let cap = activeMediaWrap.querySelector(".media-caption");
    if (cap) {
      cap.remove();
      delete activeMediaWrap.dataset.objType;
    } else {
      activeMediaWrap.dataset.objType = "figure";
      if (!activeMediaWrap.dataset.objId) activeMediaWrap.dataset.objId = uid("fig");
      cap = document.createElement("div");
      cap.className = "media-caption";
      cap.innerHTML = `<span class="media-fig-label">Рисунок 1.</span> <span class="media-fig-text" contenteditable="true" data-placeholder="Подпись рисунка…"></span>`;
      activeMediaWrap.appendChild(cap);
      cap.querySelector(".media-fig-text")?.focus();
    }
    global.renumberAcademicObjects();
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
  };

  /* 5. Сноски (постраничные с автоматической перенумерацией) */
  function ensureFootnotesContainer(sheet) {
    const paper = sheet?.closest?.(".page-paper");
    if (!paper) return null;
    let box = paper.querySelector(":scope > .page-footnotes");
    if (!box) {
      box = document.createElement("div");
      box.className = "page-footnotes";
      const bottomHf = paper.querySelector(":scope > .scs-hf-bottom");
      paper.insertBefore(box, bottomHf || null);
    }
    return box;
  }

  global.setPageFootnotesHtml = function (sheet, html) {
    if (!html || !html.trim()) return;
    const box = ensureFootnotesContainer(sheet);
    if (box) box.innerHTML = html;
  };

  global.renumberFootnotes = function () {
    const pages = typeof getPages === "function" ? getPages() : [];
    let counter = 0;
    const idToNum = new Map();

    pages.forEach(sheet => {
      sheet.querySelectorAll("sup.scs-fn-ref").forEach(ref => {
        counter++;
        const fnId = ref.dataset.fnId || uid("fn");
        ref.dataset.fnId = fnId;
        ref.textContent = String(counter);
        idToNum.set(fnId, counter);
      });
    });

    // Обновляем номера сносок внизу листов и удаляем осиротевшие
    document.querySelectorAll(".page-footnotes").forEach(box => {
      box.querySelectorAll(".scs-fn-item").forEach(item => {
        const num = idToNum.get(item.dataset.fnId);
        if (!num) {
          item.remove();
        } else {
          const numEl = item.querySelector(".scs-fn-num");
          if (numEl) numEl.textContent = `${num}.`;
        }
      });
      if (!box.querySelector(".scs-fn-item")) box.remove();
    });
  };

  global.insertFootnote = function () {
    const sheet = typeof getActivePage === "function" ? getActivePage() : null;
    if (!sheet) return;
    const text = prompt("Текст постраничной сноски:");
    if (text === null || !text.trim()) return;
    if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);

    const fnId = uid("fn");
    const ref = document.createElement("sup");
    ref.className = "scs-fn-ref";
    ref.dataset.fnId = fnId;
    ref.contentEditable = "false";
    ref.title = text.trim();
    ref.textContent = "1";

    if (typeof insertNodeAtCursor === "function") insertNodeAtCursor(ref);

    const box = ensureFootnotesContainer(sheet);
    if (box) {
      const item = document.createElement("div");
      item.className = "scs-fn-item";
      item.dataset.fnId = fnId;
      item.innerHTML = `<span class="scs-fn-num">1.</span> <span class="scs-fn-body" contenteditable="true">${escapeHtml(text.trim())}</span>`;
      box.appendChild(item);
    }

    global.renumberFootnotes();
    if (typeof window.refreshRulers === "function") window.refreshRulers();
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    showToast("Сноска добавлена внизу листа");
  };

  /* 6. Автонумерация объектов (Формула (N), Таблица N, Рисунок N) и перекрёстные ссылки */
  global.renumberAcademicObjects = function () {
    const pages = typeof getPages === "function" ? getPages() : [];
    let eqN = 0, figN = 0, tblN = 0;
    const labels = new Map();

    pages.forEach(sheet => {
      sheet.querySelectorAll(".scs-eq-block").forEach(el => {
        eqN++;
        if (!el.dataset.objId) el.dataset.objId = uid("eq");
        const numEl = el.querySelector(".scs-eq-num");
        if (numEl) numEl.textContent = `(${eqN})`;
        labels.set(el.dataset.objId, `(${eqN})`);
      });
      sheet.querySelectorAll(".resizable-media .media-fig-label").forEach(lbl => {
        figN++;
        const wrap = lbl.closest(".resizable-media");
        if (wrap && !wrap.dataset.objId) wrap.dataset.objId = uid("fig");
        lbl.textContent = `Рисунок ${figN}.`;
        if (wrap) labels.set(wrap.dataset.objId, `Рисунок ${figN}`);
      });
      sheet.querySelectorAll(".doc-table-wrap").forEach(wrap => {
        tblN++;
        if (!wrap.dataset.objId) wrap.dataset.objId = uid("tbl");
        labels.set(wrap.dataset.objId, `Таблица ${tblN}`);
      });
    });

    // Обновляем все динамические перекрёстные ссылки в документе
    document.querySelectorAll("a.scs-xref[data-ref-id]").forEach(a => {
      const nextLabel = labels.get(a.dataset.refId);
      if (nextLabel) a.textContent = nextLabel;
    });
  };

  document.addEventListener("click", (e) => {
    const xref = e.target?.closest?.("a.scs-xref[data-ref-id]");
    if (!xref) return;
    e.preventDefault();
    const target = document.querySelector(`[data-obj-id="${xref.dataset.refId}"]`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.add("outline-flash");
      setTimeout(() => target.classList.remove("outline-flash"), 900);
    }
  });

  global.openCrossRefModal = function () {
    global.renumberAcademicObjects();
    saveSelection();
    let modal = document.getElementById("scs-xref-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "scs-xref-modal";
      modal.className = "modal-backdrop hidden";
      modal.setAttribute("onclick", "closeModalOnBackdrop(event, 'scs-xref-modal')");
      modal.innerHTML = `
        <div class="modal-card" style="max-width:520px;">
          <div class="modal-header">
            <h2>Перекрёстная ссылка</h2>
            <button type="button" class="icon-close" onclick="closeModal('scs-xref-modal')" aria-label="Закрыть">&times;</button>
          </div>
          <div class="ribbon-hint" style="margin-bottom:8px;">Ссылка автоматически обновит номер при вставке новых формул, таблиц или рисунков выше:</div>
          <div id="scs-xref-list" class="xref-list"></div>
          <div class="modal-footer">
            <button type="button" class="flat-btn" onclick="closeModal('scs-xref-modal')">Закрыть</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const list = document.getElementById("scs-xref-list");
    const items = [];
    document.querySelectorAll(".scs-eq-block[data-obj-id]").forEach(el => {
      items.push({ id: el.dataset.objId, label: el.querySelector(".scs-eq-num")?.textContent || "(1)", preview: `Формула ${el.querySelector(".scs-eq-num")?.textContent}` });
    });
    document.querySelectorAll(".doc-table-wrap[data-obj-id]").forEach((el, i) => {
      const t = (el.querySelector(".doc-table-title")?.textContent || "").trim();
      items.push({ id: el.dataset.objId, label: `Таблица ${i + 1}`, preview: `Таблица ${i + 1}${t ? " — " + t : ""}` });
    });
    document.querySelectorAll(".resizable-media[data-obj-id]").forEach((el, i) => {
      if (!el.querySelector(".media-fig-label")) return;
      const t = (el.querySelector(".media-fig-text")?.textContent || "").trim();
      items.push({ id: el.dataset.objId, label: `Рисунок ${i + 1}`, preview: `Рисунок ${i + 1}${t ? " — " + t : ""}` });
    });

    if (!items.length) {
      list.innerHTML = `<div class="outline-empty">В документе пока нет нумерованных формул, таблиц или подписанных рисунков.</div>`;
    } else {
      list.innerHTML = "";
      items.forEach(it => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "flat-btn";
        btn.style.textAlign = "left";
        btn.textContent = it.preview;
        btn.onclick = () => {
          closeModal("scs-xref-modal");
          const a = document.createElement("a");
          a.className = "scs-xref";
          a.href = `#${it.id}`;
          a.dataset.refId = it.id;
          a.contentEditable = "false";
          a.textContent = it.label;
          insertNodeAtCursor(a);
          saveDocumentDraft(true);
          showToast(`Вставлена живая ссылка: ${it.label}`);
        };
        list.appendChild(btn);
      });
    }
    modal.classList.remove("hidden");
  };

  /* 7. Библиография и цитирование (ГОСТ Р 7.0.5 / APA + BibTeX + импорт по DOI) */
  function loadBibSources() {
    try { return JSON.parse(localStorage.getItem(STORAGE_BIB_KEY) || "[]") || []; }
    catch { return []; }
  }
  function saveBibSources(arr) {
    try { localStorage.setItem(STORAGE_BIB_KEY, JSON.stringify(arr)); } catch {}
  }
  function getBibStyle() {
    return localStorage.getItem(STORAGE_BIB_STYLE_KEY) || "gost";
  }

  function formatBibEntry(src, idx, style) {
    const authors = src.authors || "Автор неизвестен";
    const year = src.year || "б.г.";
    const title = src.title || "Без названия";
    const pub = src.venue || "";
    const doi = src.doi ? ` DOI: ${src.doi}.` : "";
    if (style === "apa") {
      return `${authors} (${year}). ${title}.${pub ? " " + pub + "." : ""}${doi}`;
    }
    // ГОСТ Р 7.0.5
    return `${idx + 1}. ${authors} ${title}${pub ? " // " + pub : ""}. — ${year}.${doi}`;
  }

  function parseBibTexEntry(raw) {
    const getField = (name) => {
      const m = raw.match(new RegExp(`${name}\\s*=\\s*[{\"]([^}\"]+)[}\"]`, "i"));
      return m ? m[1].trim() : "";
    };
    const title = getField("title");
    if (!title) return null;
    return {
      id: uid("bib"),
      authors: getField("author") || "Автор",
      title,
      year: getField("year") || "",
      venue: getField("journal") || getField("booktitle") || getField("publisher") || "",
      doi: getField("doi") || ""
    };
  }

  function renderBibModalList() {
    const list = document.getElementById("bib-sources-list");
    if (!list) return;
    const sources = loadBibSources();
    const style = document.getElementById("bib-style-select")?.value || getBibStyle();
    if (!sources.length) {
      list.innerHTML = `<div class="outline-empty">Источники ещё не добавлены. Добавьте вручную, вставьте BibTeX или загрузите по DOI.</div>`;
      return;
    }
    list.innerHTML = "";
    sources.forEach((src, i) => {
      const row = document.createElement("div");
      row.className = "bib-row";
      row.innerHTML = `
        <div class="bib-row-text">${escapeHtml(formatBibEntry(src, i, style))}</div>
        <div class="bib-row-btns">
          <button type="button" class="tool-btn accent-tool" onclick="insertCitationByIndex(${i})">Цитировать</button>
          <button type="button" class="tool-btn danger-inline" onclick="deleteBibSource(${i})">&times;</button>
        </div>
      `;
      list.appendChild(row);
    });
  }

  global.openBibliographyModal = function () {
    saveSelection();
    let modal = document.getElementById("scs-bib-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "scs-bib-modal";
      modal.className = "modal-backdrop hidden";
      modal.setAttribute("onclick", "closeModalOnBackdrop(event, 'scs-bib-modal')");
      modal.innerHTML = `
        <div class="modal-card modal-table-wide">
          <div class="modal-header">
            <h2>Библиография и цитирование (ГОСТ / APA)</h2>
            <button type="button" class="icon-close" onclick="closeModal('scs-bib-modal')" aria-label="Закрыть">&times;</button>
          </div>
          <div class="graph-range-row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <label>Стиль оформления:
              <select id="bib-style-select" class="font-select" onchange="changeBibStyle(this.value)">
                <option value="gost">ГОСТ Р 7.0.5 — [1]</option>
                <option value="apa">APA — (Автор, 2025)</option>
              </select>
            </label>
            <div style="display:flex;gap:6px;">
              <input type="text" id="bib-doi-input" class="axis-dark-input" placeholder="DOI (напр. 10.1038/nature12373)" style="width:220px;" />
              <button type="button" class="flat-btn" onclick="fetchBibByDoi()">Загрузить по DOI</button>
            </div>
          </div>
          <div class="rs-grid-2">
            <input type="text" id="bib-authors" class="axis-dark-input" placeholder="Авторы (Иванов И.И.)" />
            <input type="text" id="bib-year" class="axis-dark-input" placeholder="Год (2025)" />
            <input type="text" id="bib-title" class="axis-dark-input" placeholder="Название статьи / книги" />
            <input type="text" id="bib-venue" class="axis-dark-input" placeholder="Журнал / Издательство" />
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="flat-btn primary" onclick="addBibSourceManual()">+ Добавить источник</button>
            <button type="button" class="flat-btn" onclick="importBibTexPrompt()">Импорт BibTeX</button>
            <button type="button" class="flat-btn" onclick="insertBibliographyBlock()">Вставить список литературы в документ</button>
          </div>
          <div id="bib-sources-list" class="bib-list"></div>
          <div class="modal-footer">
            <button type="button" class="flat-btn" onclick="closeModal('scs-bib-modal')">Закрыть</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }
    document.getElementById("bib-style-select").value = getBibStyle();
    renderBibModalList();
    modal.classList.remove("hidden");
  };

  global.changeBibStyle = function (st) {
    try { localStorage.setItem(STORAGE_BIB_STYLE_KEY, st); } catch {}
    renderBibModalList();
  };

  global.addBibSourceManual = function () {
    const title = (document.getElementById("bib-title")?.value || "").trim();
    if (!title) return showToast("Введите название источника");
    const sources = loadBibSources();
    sources.push({
      id: uid("bib"),
      authors: (document.getElementById("bib-authors")?.value || "").trim() || "Автор",
      year: (document.getElementById("bib-year")?.value || "").trim() || String(new Date().getFullYear()),
      title,
      venue: (document.getElementById("bib-venue")?.value || "").trim(),
      doi: (document.getElementById("bib-doi-input")?.value || "").trim()
    });
    saveBibSources(sources);
    ["bib-authors", "bib-year", "bib-title", "bib-venue", "bib-doi-input"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    renderBibModalList();
    showToast("Источник добавлен в базу документа");
  };

  global.importBibTexPrompt = function () {
    const raw = prompt("Вставьте запись BibTeX (@article{...}):");
    if (!raw || !raw.trim()) return;
    const entry = parseBibTexEntry(raw);
    if (!entry) return showToast("Не удалось распознать BibTeX (нужно хотя бы поле title)");
    const sources = loadBibSources();
    sources.push(entry);
    saveBibSources(sources);
    renderBibModalList();
    showToast("Запись BibTeX импортирована");
  };

  global.fetchBibByDoi = async function () {
    const doi = (document.getElementById("bib-doi-input")?.value || "").trim().replace(/^https?:\/\/doi\.org\//i, "");
    if (!doi) return showToast("Введите DOI");
    try {
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
      if (!res.ok) throw new Error(`DOI не найден (${res.status})`);
      const data = await res.json();
      const msg = data.message || {};
      const authors = (msg.author || []).map(a => `${a.family || ""} ${a.given ? a.given[0] + "." : ""}`.trim()).join(", ");
      const year = String(msg.published?.["date-parts"]?.[0]?.[0] || msg.created?.["date-parts"]?.[0]?.[0] || "");
      const title = Array.isArray(msg.title) ? msg.title[0] : (msg.title || "");
      const venue = Array.isArray(msg["container-title"]) ? msg["container-title"][0] : "";
      const sources = loadBibSources();
      sources.push({ id: uid("bib"), authors: authors || "Автор", year, title, venue, doi });
      saveBibSources(sources);
      renderBibModalList();
      showToast("Метаданные загружены по DOI");
    } catch (err) {
      showToast(err.message || "Не удалось загрузить DOI");
    }
  };

  global.deleteBibSource = function (idx) {
    const sources = loadBibSources();
    sources.splice(idx, 1);
    saveBibSources(sources);
    renderBibModalList();
  };

  global.insertCitationByIndex = function (idx) {
    const sources = loadBibSources();
    const src = sources[idx];
    if (!src) return;
    const style = getBibStyle();
    const firstAuthor = (src.authors || "Автор").split(/[,\s]+/)[0];
    const citeText = style === "apa" ? `(${firstAuthor}, ${src.year || "н.д."})` : `[${idx + 1}]`;
    closeModal("scs-bib-modal");
    const span = document.createElement("span");
    span.className = "scs-cite";
    span.dataset.bibId = src.id;
    span.textContent = citeText;
    insertNodeAtCursor(span);
    saveDocumentDraft(true);
    showToast(`Вставлена цитата ${citeText}`);
  };

  global.insertBibliographyBlock = function () {
    const sources = loadBibSources();
    if (!sources.length) return showToast("Список источников пуст");
    const style = getBibStyle();
    closeModal("scs-bib-modal");
    if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);

    const pages = getPages();
    const lastSheet = pages[pages.length - 1];
    if (!lastSheet) return;
    lastSheet.querySelector(".scs-bib-block")?.remove();

    const block = document.createElement("div");
    block.className = "scs-bib-block";
    const itemsHtml = sources.map((s, i) => `<p class="scs-bib-item">${escapeHtml(formatBibEntry(s, i, style))}</p>`).join("");
    block.innerHTML = `<h2>Список литературы</h2>${itemsHtml}`;
    lastSheet.appendChild(block);

    if (typeof checkPageOverflowAndCreateNext === "function") checkPageOverflowAndCreateNext(lastSheet);
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    showToast("Список литературы добавлен в конец документа");
  };
})(window);
