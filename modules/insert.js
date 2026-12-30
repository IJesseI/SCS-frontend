/* Модуль подблока «Вставка» — символы, фото, графики, интерактивная ось, листы */
window.SCSModules = window.SCSModules || {};

(function () {
  let axisState = {
    label: "x",
    useBounds: true,
    min: -5,
    max: 5,
    showTicks: true,
    step: 1,
    points: [
      { id: "p1", x: -2, type: "open", top: "", bottom: "-2", left: "", right: "" },
      { id: "p2", x: 1, type: "filled", top: "A", bottom: "1", left: "", right: "" },
      { id: "p3", x: 3, type: "tick", top: "", bottom: "3", left: "", right: "" }
    ],
    // Подписи интервалов: ключ "start|p1", "p1|p2", "p3|end"
    intervals: {}
  };

  let axisDragPointId = null;

  const SVG_W = 560;
  const SVG_H = 160;
  const PAD_L = 36;
  const PAD_R = 44;
  const AXIS_Y = 82;

  function getActiveBounds() {
    if (!axisState.useBounds) return { min: 0, max: 10 };
    const min = Number.isFinite(axisState.min) ? axisState.min : -5;
    const max = Number.isFinite(axisState.max) && axisState.max > min ? axisState.max : min + 1;
    return { min, max };
  }

  function toSvgX(val) {
    const { min, max } = getActiveBounds();
    const span = max - min || 1;
    return PAD_L + ((val - min) / span) * (SVG_W - PAD_L - PAD_R);
  }

  function fromSvgX(px) {
    const { min, max } = getActiveBounds();
    const usable = SVG_W - PAD_L - PAD_R;
    const raw = min + ((px - PAD_L) / usable) * (max - min);
    return Math.round(raw * 100) / 100;
  }

  function fmtNum(v) {
    return Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
  }

  function getSortedPoints() {
    return [...axisState.points].sort((a, b) => a.x - b.x);
  }

  function getIntervalDescriptors() {
    const sorted = getSortedPoints();
    const list = [];
    if (!sorted.length) {
      list.push({
        key: "start|end",
        label: "Вся ось",
        x1: PAD_L,
        x2: SVG_W - PAD_R
      });
      return list;
    }

    // До первой точки
    list.push({
      key: `start|${sorted[0].id}`,
      label: `До точки 1`,
      x1: PAD_L - 4,
      x2: toSvgX(sorted[0].x)
    });

    // Между точками
    for (let i = 0; i < sorted.length - 1; i++) {
      list.push({
        key: `${sorted[i].id}|${sorted[i + 1].id}`,
        label: `Между точкой ${i + 1} и ${i + 2}`,
        x1: toSvgX(sorted[i].x),
        x2: toSvgX(sorted[i + 1].x)
      });
    }

    // После последней точки
    const last = sorted[sorted.length - 1];
    list.push({
      key: `${last.id}|end`,
      label: `После точки ${sorted.length}`,
      x1: toSvgX(last.x),
      x2: SVG_W - PAD_R + 4
    });

    return list;
  }

  function buildAxisSvgString() {
    const { min: xmin, max: xmax } = getActiveBounds();
    const step = axisState.step > 0 ? axisState.step : 1;

    let ticksSvg = "";
    if (axisState.useBounds && axisState.showTicks) {
      const effStep = (xmax - xmin) / step > 120 ? (xmax - xmin) / 20 : step;
      const start = Math.ceil(xmin / effStep) * effStep;
      for (let v = start; v <= xmax + 1e-9; v += effStep) {
        const px = toSvgX(v);
        ticksSvg += `<line x1="${px}" y1="${AXIS_Y - 6}" x2="${px}" y2="${AXIS_Y + 6}" stroke="#64748b" stroke-width="1.4"/>`;
        ticksSvg += `<text x="${px}" y="${AXIS_Y + 20}" fill="#64748b" font-size="10" font-family="system-ui, sans-serif" text-anchor="middle">${fmtNum(v)}</text>`;
      }
    }

    // Текст над и под интервалами
    let intervalsSvg = "";
    const intervals = getIntervalDescriptors();
    for (const iv of intervals) {
      const data = axisState.intervals[iv.key];
      if (!data) continue;
      const cx = (iv.x1 + iv.x2) / 2;
      if (data.top) {
        intervalsSvg += `<text x="${cx}" y="${AXIS_Y - 26}" fill="#c7d2fe" font-size="13" font-family="Cambria Math, Georgia, serif" text-anchor="middle">${escapeHtml(data.top)}</text>`;
      }
      if (data.bottom) {
        intervalsSvg += `<text x="${cx}" y="${AXIS_Y + 46}" fill="#94a3b8" font-size="13" font-family="Cambria Math, Georgia, serif" text-anchor="middle">${escapeHtml(data.bottom)}</text>`;
      }
    }

    // Точки
    let pointsSvg = "";
    for (const pt of axisState.points) {
      const px = toSvgX(pt.x);
      let marker = "";
      if (pt.type === "filled") {
        marker = `<circle cx="${px}" cy="${AXIS_Y}" r="5.5" fill="#6366f1" stroke="#c7d2fe" stroke-width="1.2"/>`;
      } else if (pt.type === "open") {
        marker = `<circle cx="${px}" cy="${AXIS_Y}" r="5.5" fill="#0b1220" stroke="#6366f1" stroke-width="2.2"/>`;
      } else {
        marker = `<line x1="${px}" y1="${AXIS_Y - 10}" x2="${px}" y2="${AXIS_Y + 10}" stroke="#f8fafc" stroke-width="2.2"/>`;
      }

      const labels = [];
      if (pt.top) {
        labels.push(`<text x="${px}" y="${AXIS_Y - 16}" fill="#f8fafc" font-size="13" font-family="Cambria Math, Georgia, serif" text-anchor="middle">${escapeHtml(pt.top)}</text>`);
      }
      if (pt.bottom) {
        labels.push(`<text x="${px}" y="${AXIS_Y + 34}" fill="#e2e8f0" font-size="13" font-family="Cambria Math, Georgia, serif" text-anchor="middle">${escapeHtml(pt.bottom)}</text>`);
      }
      if (pt.left) {
        labels.push(`<text x="${px - 10}" y="${AXIS_Y - 4}" fill="#cbd5e1" font-size="12" font-family="Cambria Math, Georgia, serif" text-anchor="end">${escapeHtml(pt.left)}</text>`);
      }
      if (pt.right) {
        labels.push(`<text x="${px + 10}" y="${AXIS_Y - 4}" fill="#cbd5e1" font-size="12" font-family="Cambria Math, Georgia, serif" text-anchor="start">${escapeHtml(pt.right)}</text>`);
      }

      pointsSvg += `<g class="axis-pt-group" data-pt-id="${pt.id}" style="cursor:ew-resize">${marker}${labels.join("")}</g>`;
    }

    const labelSvg = axisState.label
      ? `<text x="${SVG_W - 10}" y="${AXIS_Y - 10}" fill="#f8fafc" font-size="15" font-style="italic" font-family="Cambria Math, Georgia, serif" text-anchor="end">${escapeHtml(axisState.label)}</text>`
      : "";

    return `<svg id="axis-preview-svg" xmlns="http://www.w3.org/2000/svg" width="${SVG_W}" height="${SVG_H}" viewBox="0 0 ${SVG_W} ${SVG_H}" style="width:100%;height:auto;display:block;border:1px solid var(--border);background:#0b1220;cursor:crosshair;">
      <rect width="100%" height="100%" fill="#0b1220"/>
      <line x1="${PAD_L - 12}" y1="${AXIS_Y}" x2="${SVG_W - PAD_R + 16}" y2="${AXIS_Y}" stroke="#e2e8f0" stroke-width="2"/>
      <polygon points="${SVG_W - PAD_R + 22},${AXIS_Y} ${SVG_W - PAD_R + 10},${AXIS_Y - 5} ${SVG_W - PAD_R + 10},${AXIS_Y + 5}" fill="#e2e8f0"/>
      ${ticksSvg}
      ${intervalsSvg}
      ${pointsSvg}
      ${labelSvg}
    </svg>`;
  }

  function renderAxisPreviewOnly() {
    const wrap = document.getElementById("axis-preview-wrap");
    if (!wrap) return;
    wrap.innerHTML = buildAxisSvgString();

    const svg = document.getElementById("axis-preview-svg");
    if (!svg) return;

    svg.addEventListener("pointerdown", (e) => {
      const ptGroup = e.target.closest(".axis-pt-group");
      if (ptGroup) {
        axisDragPointId = ptGroup.dataset.ptId;
        e.stopPropagation();
        e.preventDefault();
        return;
      }

      const rect = svg.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
      const { min, max } = getActiveBounds();
      const clampedX = Math.max(min, Math.min(max, fromSvgX(svgX)));
      window.addAxisPoint(clampedX);
    });
  }

  function renderAxisPointsList() {
    const listEl = document.getElementById("axis-points-list");
    if (!listEl) return;

    const sorted = getSortedPoints();
    if (!sorted.length) {
      listEl.innerHTML = `<div class="empty-state">Нет точек. Кликни прямо по оси слева или нажми «+ Точка».</div>`;
      return;
    }

    listEl.innerHTML = sorted.map((pt, idx) => `
      <div class="axis-pt-card" data-id="${pt.id}">
        <div class="axis-pt-top-row">
          <span class="axis-pt-badge">Точка ${idx + 1}</span>
          <input type="number" class="axis-dark-input axis-coord-input" step="0.1" value="${pt.x}" title="Позиция на оси" onchange="updateAxisPoint('${pt.id}', 'x', parseFloat(this.value))" />
          <select class="font-select axis-type-select" onchange="updateAxisPoint('${pt.id}', 'type', this.value)">
            <option value="filled" ${pt.type === "filled" ? "selected" : ""}>● Кружок</option>
            <option value="open" ${pt.type === "open" ? "selected" : ""}>○ Выколотый</option>
            <option value="tick" ${pt.type === "tick" ? "selected" : ""}>| Чёрточка</option>
          </select>
          <button type="button" class="formula-delete-btn" onclick="removeAxisPoint('${pt.id}')" title="Удалить точку">&times;</button>
        </div>
        <div class="axis-pt-labels-grid">
          <input type="text" class="axis-dark-input" placeholder="Над осью" value="${escapeHtml(pt.top)}" oninput="updateAxisPoint('${pt.id}', 'top', this.value)" />
          <input type="text" class="axis-dark-input" placeholder="Под осью" value="${escapeHtml(pt.bottom)}" oninput="updateAxisPoint('${pt.id}', 'bottom', this.value)" />
          <input type="text" class="axis-dark-input" placeholder="Слева" value="${escapeHtml(pt.left)}" oninput="updateAxisPoint('${pt.id}', 'left', this.value)" />
          <input type="text" class="axis-dark-input" placeholder="Справа" value="${escapeHtml(pt.right)}" oninput="updateAxisPoint('${pt.id}', 'right', this.value)" />
        </div>
      </div>
    `).join("");
  }

  function renderAxisIntervalsList() {
    const el = document.getElementById("axis-intervals-list");
    if (!el) return;

    const intervals = getIntervalDescriptors();
    el.innerHTML = intervals.map(iv => {
      const data = axisState.intervals[iv.key] || { top: "", bottom: "" };
      return `
        <div class="axis-iv-row">
          <span class="axis-iv-label">${escapeHtml(iv.label)}</span>
          <input type="text" class="axis-dark-input" placeholder="Над" value="${escapeHtml(data.top || "")}" oninput="updateAxisInterval('${iv.key}', 'top', this.value)" />
          <input type="text" class="axis-dark-input" placeholder="Под" value="${escapeHtml(data.bottom || "")}" oninput="updateAxisInterval('${iv.key}', 'bottom', this.value)" />
        </div>
      `;
    }).join("");
  }

  document.addEventListener("pointermove", (e) => {
    if (!axisDragPointId) return;
    const svg = document.getElementById("axis-preview-svg");
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const { min, max } = getActiveBounds();
    const newX = Math.max(min, Math.min(max, fromSvgX(svgX)));
    const pt = axisState.points.find(p => p.id === axisDragPointId);
    if (pt) {
      pt.x = newX;
      renderAxisPreviewOnly();
    }
  });

  document.addEventListener("pointerup", () => {
    if (axisDragPointId) {
      axisDragPointId = null;
      renderAxisPointsList();
      renderAxisIntervalsList();
    }
  });

  window.openAxisModal = function () {
    saveSelection();
    const modal = document.getElementById("axis-modal");
    if (!modal) return showToast("Добавьте #axis-modal в editor.html");

    const labelEl = document.getElementById("axis-label-input");
    const boundsEl = document.getElementById("axis-use-bounds");
    const minEl = document.getElementById("axis-min-input");
    const maxEl = document.getElementById("axis-max-input");
    const ticksEl = document.getElementById("axis-show-ticks");
    const stepEl = document.getElementById("axis-step-input");

    if (labelEl) labelEl.value = axisState.label;
    if (boundsEl) boundsEl.checked = axisState.useBounds;
    if (minEl) { minEl.value = axisState.min; minEl.disabled = !axisState.useBounds; }
    if (maxEl) { maxEl.value = axisState.max; maxEl.disabled = !axisState.useBounds; }
    if (ticksEl) { ticksEl.checked = axisState.showTicks; ticksEl.disabled = !axisState.useBounds; }
    if (stepEl) { stepEl.value = axisState.step; stepEl.disabled = !axisState.useBounds || !axisState.showTicks; }

    renderAxisPreviewOnly();
    renderAxisPointsList();
    renderAxisIntervalsList();
    modal.classList.remove("hidden");
  };

  window.syncAxisSettings = function () {
    const labelEl = document.getElementById("axis-label-input");
    const boundsEl = document.getElementById("axis-use-bounds");
    const minEl = document.getElementById("axis-min-input");
    const maxEl = document.getElementById("axis-max-input");
    const ticksEl = document.getElementById("axis-show-ticks");
    const stepEl = document.getElementById("axis-step-input");

    axisState.label = (labelEl?.value ?? "").trim();
    axisState.useBounds = Boolean(boundsEl?.checked);
    const minV = parseFloat(minEl?.value);
    const maxV = parseFloat(maxEl?.value);
    axisState.min = Number.isFinite(minV) ? minV : -5;
    axisState.max = Number.isFinite(maxV) && maxV > axisState.min ? maxV : axisState.min + 1;
    axisState.showTicks = Boolean(ticksEl?.checked);
    const stepV = parseFloat(stepEl?.value);
    axisState.step = Number.isFinite(stepV) && stepV > 0 ? stepV : 1;

    if (minEl) minEl.disabled = !axisState.useBounds;
    if (maxEl) maxEl.disabled = !axisState.useBounds;
    if (ticksEl) ticksEl.disabled = !axisState.useBounds;
    if (stepEl) stepEl.disabled = !axisState.useBounds || !axisState.showTicks;

    renderAxisPreviewOnly();
    renderAxisIntervalsList();
  };

  window.addAxisPoint = function (xVal) {
    const { min, max } = getActiveBounds();
    const val = Number.isFinite(xVal)
      ? xVal
      : Math.round(((min + max) / 2) * 100) / 100;
    axisState.points.push({
      id: "pt_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      x: val,
      type: "filled",
      top: "",
      bottom: axisState.useBounds ? fmtNum(val) : "",
      left: "",
      right: ""
    });
    renderAxisPreviewOnly();
    renderAxisPointsList();
    renderAxisIntervalsList();
  };

  window.updateAxisPoint = function (id, field, value) {
    const pt = axisState.points.find(p => p.id === id);
    if (!pt) return;
    if (field === "x") {
      pt.x = Number.isFinite(value) ? value : 0;
      renderAxisPointsList();
      renderAxisIntervalsList();
    } else {
      pt[field] = value;
    }
    renderAxisPreviewOnly();
  };

  window.updateAxisInterval = function (key, side, value) {
    if (!axisState.intervals[key]) axisState.intervals[key] = { top: "", bottom: "" };
    axisState.intervals[key][side] = value;
    renderAxisPreviewOnly();
  };

  window.removeAxisPoint = function (id) {
    axisState.points = axisState.points.filter(p => p.id !== id);
    renderAxisPreviewOnly();
    renderAxisPointsList();
    renderAxisIntervalsList();
  };

  window.clearAxisPoints = function () {
    axisState.points = [];
    axisState.intervals = {};
    renderAxisPreviewOnly();
    renderAxisPointsList();
    renderAxisIntervalsList();
  };

  window.insertAxisFromModal = function () {
    const svgRaw = buildAxisSvgString()
      .replace(/\s+id="axis-preview-svg"/, "")
      .replace(/cursor:crosshair;/g, "")
      .replace(/cursor:ew-resize/g, "");
    const dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgRaw);
    closeModal("axis-modal");
    if (activeTabId !== "document") switchTab("document");
    insertNodeAtCursor(buildResizableImage(dataUrl, `Ось ${axisState.label || ""}`.trim(), 520));
    updateStats();
    saveDocumentDraft(true);
    showToast("Числовая ось вставлена на лист");
  };

  window.insertAxisBlock = window.openAxisModal;

  /* === Колонтитулы (верхний и нижний) === */
  const HF_STORAGE_KEY = "scs-headers-footers-v1";
  const HF_STYLES = [
    { id: "classic", label: "Классический (тонкая линия)" },
    { id: "minimal", label: "Минимализм (без линий)" },
    { id: "accent", label: "Акцентный (цветная линия)" },
    { id: "boxed", label: "В рамке (с фоном)" },
    { id: "gost", label: "Академический / ГОСТ" }
  ];

  function loadHfConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(HF_STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        if (!saved.overrides || typeof saved.overrides !== "object") saved.overrides = {};
        return saved;
      }
    } catch {}
    return {
      style: "classic",
      differentFirstPage: false,
      startPageNumber: 1,
      headerEnabled: false,
      headerLine: true,
      headerLeft: "",
      headerCenter: "",
      headerRight: "",
      footerEnabled: true,
      footerLine: true,
      footerLeft: "",
      footerCenter: "",
      footerRight: "",
      overrides: {}
    };
  }

  function resolveHfTokens(tpl, pageNum, totalPages) {
    const title = (document.getElementById("doc-title")?.value || "").trim();
    const date = new Date().toLocaleDateString("ru-RU");
    return String(tpl || "")
      .replace(/\{page\}/gi, String(pageNum))
      .replace(/\{total\}/gi, String(totalPages))
      .replace(/\{title\}/gi, title)
      .replace(/\{date\}/gi, date);
  }

  function saveHfCellOverride(pageIdx, kind, slotIdx, value) {
    const cfg = loadHfConfig();
    if (!cfg.overrides) cfg.overrides = {};
    if (!cfg.overrides[pageIdx]) cfg.overrides[pageIdx] = {};
    if (!Array.isArray(cfg.overrides[pageIdx][kind])) cfg.overrides[pageIdx][kind] = [null, null, null];
    cfg.overrides[pageIdx][kind][slotIdx] = value;
    try {
      localStorage.setItem(HF_STORAGE_KEY, JSON.stringify(cfg));
    } catch {}
  }

  function buildHfBar(kind, texts, styleId, pageIdx, showLine = true) {
    const bar = document.createElement("div");
    bar.className = `scs-hf scs-hf-${kind} scs-hf-style-${styleId}${showLine === false ? " scs-hf-no-line" : ""}`;
    bar.dataset.scsHf = kind;

    const specs = [
      { cls: "scs-hf-left", ph: "Слева", idx: 0 },
      { cls: "scs-hf-center", ph: "По центру", idx: 1 },
      { cls: "scs-hf-right", ph: "Справа", idx: 2 }
    ];

    specs.forEach(({ cls, ph, idx }) => {
      const span = document.createElement("span");
      span.className = `scs-hf-cell ${cls}`;
      // Редактирование опциональное — только по двойному клику
      span.setAttribute("contenteditable", "false");
      span.title = "Двойной клик — редактировать";
      span.dataset.placeholder = ph;
      span.textContent = texts[idx] || "";
      span.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        span.setAttribute("contenteditable", "true");
        span.focus();
      });
      span.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          span.blur();
        }
      });
      span.addEventListener("blur", () => {
        span.setAttribute("contenteditable", "false");
        saveHfCellOverride(pageIdx, kind, idx, span.textContent || "");
        if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
      });
      bar.appendChild(span);
    });

    return bar;
  }

  function renderHeadersFootersOnPages(cfg, shouldSaveDraft) {
    const pages = typeof getPages === "function" ? getPages() : Array.from(document.querySelectorAll(".word-sheet"));
    const total = pages.length || 1;

    pages.forEach((sheet, idx) => {
      // Удаляем любые старые колонтитулы, которые раньше могли попасть внутрь .word-sheet
      sheet.querySelectorAll(".scs-hf").forEach(el => el.remove());

      const paper = sheet.closest(".page-paper") || sheet.parentElement;
      if (!paper) return;
      paper.querySelectorAll(":scope > .scs-hf").forEach(el => el.remove());

      if (!cfg || (!cfg.headerEnabled && !cfg.footerEnabled)) return;

      // Особый колонтитул для первой страницы (титульник без номера)
      if (idx === 0 && cfg.differentFirstPage) return;

      const startNum = Math.max(1, parseInt(cfg.startPageNumber, 10) || 1);
      const num = idx + startNum;
      const totalDisplay = total + startNum - 1;
      const ov = (cfg.overrides && cfg.overrides[idx]) || {};

      if (cfg.headerEnabled) {
        const topTexts = [
          ov.top && ov.top[0] != null ? ov.top[0] : resolveHfTokens(cfg.headerLeft, num, totalDisplay),
          ov.top && ov.top[1] != null ? ov.top[1] : resolveHfTokens(cfg.headerCenter, num, totalDisplay),
          ov.top && ov.top[2] != null ? ov.top[2] : resolveHfTokens(cfg.headerRight, num, totalDisplay)
        ];
        const topBar = buildHfBar("top", topTexts, cfg.style || "classic", idx, cfg.headerLine !== false);
        paper.insertBefore(topBar, sheet);
      }

      if (cfg.footerEnabled) {
        const botTexts = [
          ov.bottom && ov.bottom[0] != null ? ov.bottom[0] : resolveHfTokens(cfg.footerLeft, num, totalDisplay),
          ov.bottom && ov.bottom[1] != null ? ov.bottom[1] : resolveHfTokens(cfg.footerCenter, num, totalDisplay),
          ov.bottom && ov.bottom[2] != null ? ov.bottom[2] : resolveHfTokens(cfg.footerRight, num, totalDisplay)
        ];
        const botBar = buildHfBar("bottom", botTexts, cfg.style || "classic", idx, cfg.footerLine !== false);
        paper.appendChild(botBar);
      }
    });

    if (shouldSaveDraft && typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    if (typeof window.refreshRulers === "function") window.refreshRulers();
  }

  window.applyHeadersFooters = function (cfg) {
    renderHeadersFootersOnPages(cfg, true);
  };

  window.syncHeadersFooters = function () {
    const raw = localStorage.getItem(HF_STORAGE_KEY);
    if (!raw) {
      renderHeadersFootersOnPages(null, false);
      return;
    }
    const cfg = loadHfConfig();
    renderHeadersFootersOnPages(cfg, false);
  };

  function ensureHfModal() {
    let modal = document.getElementById("scs-hf-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "scs-hf-modal";
    modal.className = "modal-backdrop hidden";
    modal.setAttribute("onclick", "closeModalOnBackdrop(event, 'scs-hf-modal')");
    modal.innerHTML = `
      <div class="modal-card" style="max-width:560px;">
        <div class="modal-header">
          <h2>Колонтитулы (верхний и нижний)</h2>
          <button type="button" class="icon-close" onclick="closeModal('scs-hf-modal')" aria-label="Закрыть">&times;</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <label class="ribbon-field" style="justify-content:space-between;">
            <span>Стиль оформления:</span>
            <select id="hf-style-select" class="font-select" style="min-width:240px;">
              ${HF_STYLES.map(s => `<option value="${s.id}">${s.label}</option>`).join("")}
            </select>
          </label>
          <div style="font-size:12px;opacity:0.78;">
            Доступные подстановки: <code>{page}</code> — номер листа, <code>{total}</code> — всего листов, <code>{title}</code> — заголовок, <code>{date}</code> — дата.
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;font-size:12px;">
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" id="hf-diff-first" /> Особый колонтитул (скрыть на 1-й / титульной странице)
            </label>
            <label style="display:inline-flex;align-items:center;gap:6px;">
              Начать нумерацию с:
              <input type="number" id="hf-start-page" class="axis-dark-input" min="1" max="999" value="1" style="width:64px;" />
            </label>
          </div>

          <fieldset style="border:1px solid var(--border);border-radius:8px;padding:10px;">
            <legend style="padding:0 6px;font-size:13px;">
              <label><input type="checkbox" id="hf-top-enabled" /> Верхний колонтитул</label>
            </legend>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
              <input id="hf-top-left" class="axis-dark-input" type="text" placeholder="Слева" />
              <input id="hf-top-center" class="axis-dark-input" type="text" placeholder="По центру" />
              <input id="hf-top-right" class="axis-dark-input" type="text" placeholder="Справа" />
            </div>
            <label style="display:inline-flex;align-items:center;gap:6px;margin-top:8px;font-size:12px;opacity:0.85;cursor:pointer;">
              <input type="checkbox" id="hf-top-line" checked /> Показывать линию
            </label>
          </fieldset>

          <fieldset style="border:1px solid var(--border);border-radius:8px;padding:10px;">
            <legend style="padding:0 6px;font-size:13px;">
              <label><input type="checkbox" id="hf-bot-enabled" /> Нижний колонтитул</label>
            </legend>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
              <input id="hf-bot-left" class="axis-dark-input" type="text" placeholder="Слева" />
              <input id="hf-bot-center" class="axis-dark-input" type="text" placeholder="По центру" />
              <input id="hf-bot-right" class="axis-dark-input" type="text" placeholder="Справа" />
            </div>
            <label style="display:inline-flex;align-items:center;gap:6px;margin-top:8px;font-size:12px;opacity:0.85;cursor:pointer;">
              <input type="checkbox" id="hf-bot-line" checked /> Показывать линию
            </label>
          </fieldset>
        </div>
        <div class="modal-footer">
          <button type="button" class="flat-btn" onclick="removeHeadersFooters()">Убрать все</button>
          <button type="button" class="flat-btn" onclick="closeModal('scs-hf-modal')">Отмена</button>
          <button type="button" class="flat-btn primary" onclick="saveAndApplyHeadersFooters()">Применить</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  window.openHeadersFootersModal = function () {
    const modal = ensureHfModal();
    const cfg = loadHfConfig();
    document.getElementById("hf-style-select").value = cfg.style || "classic";
    document.getElementById("hf-diff-first").checked = Boolean(cfg.differentFirstPage);
    document.getElementById("hf-start-page").value = String(Math.max(1, parseInt(cfg.startPageNumber, 10) || 1));
    document.getElementById("hf-top-enabled").checked = Boolean(cfg.headerEnabled);
    document.getElementById("hf-top-line").checked = cfg.headerLine !== false;
    document.getElementById("hf-top-left").value = cfg.headerLeft || "";
    document.getElementById("hf-top-center").value = cfg.headerCenter || "";
    document.getElementById("hf-top-right").value = cfg.headerRight || "";
    document.getElementById("hf-bot-enabled").checked = Boolean(cfg.footerEnabled);
    document.getElementById("hf-bot-line").checked = cfg.footerLine !== false;
    document.getElementById("hf-bot-left").value = cfg.footerLeft || "";
    document.getElementById("hf-bot-center").value = cfg.footerCenter || "";
    document.getElementById("hf-bot-right").value = cfg.footerRight || "";
    modal.classList.remove("hidden");
  };

  window.saveAndApplyHeadersFooters = function () {
    const cfg = {
      style: document.getElementById("hf-style-select").value || "classic",
      differentFirstPage: Boolean(document.getElementById("hf-diff-first").checked),
      startPageNumber: Math.max(1, parseInt(document.getElementById("hf-start-page").value, 10) || 1),
      headerEnabled: Boolean(document.getElementById("hf-top-enabled").checked),
      headerLine: Boolean(document.getElementById("hf-top-line").checked),
      headerLeft: document.getElementById("hf-top-left").value,
      headerCenter: document.getElementById("hf-top-center").value,
      headerRight: document.getElementById("hf-top-right").value,
      footerEnabled: Boolean(document.getElementById("hf-bot-enabled").checked),
      footerLine: Boolean(document.getElementById("hf-bot-line").checked),
      footerLeft: document.getElementById("hf-bot-left").value,
      footerCenter: document.getElementById("hf-bot-center").value,
      footerRight: document.getElementById("hf-bot-right").value,
      overrides: {}
    };
    localStorage.setItem(HF_STORAGE_KEY, JSON.stringify(cfg));
    window.applyHeadersFooters(cfg);
    closeModal("scs-hf-modal");
    showToast("Колонтитулы применены ко всем листам");
  };

  window.removeHeadersFooters = function () {
    localStorage.removeItem(HF_STORAGE_KEY);
    window.applyHeadersFooters(null);
    closeModal("scs-hf-modal");
    showToast("Колонтитулы удалены");
  };
})();

window.SCSModules.insert = {
  id: "insert",
  title: "Вставка",
  render() {
    return `
      <!-- Группа 1: Математика и графики -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn accent-tool ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Математика, формулы и графики"
          data-tip-desc="Символы и греческие буквы, матрицы/системы, выключные формулы с номером (N), графики функций, GeoGebra и числовые оси.">
          Математика и графики <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Формулы и символы</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openSymbolsModal()" data-close-group="1"
              data-tip-title="Символ / Греческая буква"
              data-tip-desc="Палитра кванторов, стрелок, множеств, операторов и греческого алфавита для быстрой вставки.">Символ / Буква</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openConstructsModal()" data-close-group="1"
              data-tip-title="Матрицы и системы уравнений"
              data-tip-desc="Конструктор матриц, определителей, систем с фигурной скобкой и сложных математических блоков.">Матрица / Система</button>
            <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="insertDisplayNumberedFormula()" data-close-group="1"
              data-tip-title="Выключная формула с номером" data-tip-key="/eq"
              data-tip-desc="Вставляет крупную формулу по центру листа с автоматическим номером (1), (2)… прижатым к правому полю.">Формула с номером</button>
          </div>
          <div class="ribbon-sub-title">Визуализация</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openGraphModal()" data-close-group="1"
              data-tip-title="График функции / GeoGebra" data-tip-key="/graph"
              data-tip-desc="Построение графиков f(x) с настройкой осей и шага или вставка интерактивного апплета GeoGebra.">График / GeoGebra</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openAxisModal()" data-close-group="1"
              data-tip-title="Интерактивная числовая ось" data-tip-key="/axis"
              data-tip-desc="Конструктор координатной прямой с выколотыми/закрашенными точками и подписями интервалов.">Числовая ось</button>
          </div>
        </div>
      </div>

      <!-- Группа 2: Медиа, таблицы и ссылки -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Медиа, таблицы и ссылки"
          data-tip-desc="Загрузка изображений (JPEG/PNG/WebP), создание/импорт таблиц из Excel и вставка гиперссылок.">
          Медиа и объекты <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Объекты на лист</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="triggerImageInsert()" data-close-group="1"
              data-tip-title="Вставить изображение" data-tip-key="Ctrl+V"
              data-tip-desc="Поддерживает JPEG, PNG и WebP (до 5 МБ, PNG/WebP сжимаются в JPEG). После вставки картинку можно тянуть за 8 маркеров и подписать.">Фото (JPG/PNG/WebP)</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openTableModal()" data-close-group="1"
              data-tip-title="Таблица / Импорт Excel" data-tip-key="/table"
              data-tip-desc="Открывает конструктор таблицы с заполнением ячеек, настройкой границ и импортом .xlsx / .csv.">Таблица / Excel</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertHyperlinkPrompt()" data-close-group="1"
              data-tip-title="Вставить гиперссылку" data-tip-key="Ctrl+K"
              data-tip-desc="Превращает выделенный текст в кликабельную ссылку или вставляет новый URL.">Гиперссылка</button>
          </div>
        </div>
      </div>

      <!-- Группа 3: Академический аппарат -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Научный и академический аппарат"
          data-tip-desc="Живое оглавление, постраничные сноски, динамические перекрёстные ссылки на формулы/таблицы/рисунки и библиография ГОСТ/APA.">
          Научный аппарат <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Ссылки, сноски и источники</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openTocInsertModal()" data-close-group="1"
              data-tip-title="Живое оглавление" data-tip-key="/toc"
              data-tip-desc="Собирает автоматическое оглавление по заголовкам документа с номерами страниц и стилем отточий.">Оглавление</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertFootnote()" data-close-group="1"
              data-tip-title="Постраничная сноска" data-tip-key="/footnote"
              data-tip-desc="Ставит надстрочный номер в тексте и выносит текст сноски с разделительной чертой внизу текущего листа.">Сноска</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openCrossRefModal()" data-close-group="1"
              data-tip-title="Перекрёстная ссылка" data-tip-key="/xref"
              data-tip-desc="Вставляет динамическую ссылку на Формулу (N), Таблицу N или Рисунок N — номер обновляется сам при добавлении объектов выше.">Ссылка на объект</button>
            <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="openBibliographyModal()" data-close-group="1"
              data-tip-title="Библиография и цитирование" data-tip-key="/cite"
              data-tip-desc="База источников (ручной ввод, BibTeX, загрузка по DOI), вставка цитат [1] / (Автор, Год) и автосборка списка литературы по ГОСТ Р 7.0.5 и APA.">Библиография</button>
          </div>
        </div>
      </div>

      <!-- Группа 4: Страница и колонтитулы -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Страница, разрывы и колонтитулы"
          data-tip-desc="Верхний и нижний колонтитулы (с опцией титульной страницы), разрыв страницы, альбомная ориентация и добавление нового листа.">
          Страница и колонтитулы <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Оформление страниц</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openHeadersFootersModal()" data-close-group="1"
              data-tip-title="Верхний и нижний колонтитулы"
              data-tip-desc="Настройка колонтитулов, стилей, линии, особого режима первой (титульной) страницы и стартового номера.">Колонтитулы</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertForcedPageBreak()" data-close-group="1"
              data-tip-title="Разрыв страницы" data-tip-key="Ctrl+Enter"
              data-tip-desc="Принудительно переносит весь текст после курсора на новый следующий лист.">Разрыв страницы</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="toggleActiveSheetLandscape()" data-close-group="1"
              data-tip-title="Альбомная / книжная ориентация" data-tip-key="/landscape"
              data-tip-desc="Поворачивает только текущий лист в альбомный формат (297×210 мм) — удобно для широких таблиц из Excel и больших матриц.">Альбомный лист</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertNewSheet()" data-close-group="1"
              data-tip-title="Добавить новый лист"
              data-tip-desc="Создаёт пустой лист в конце документа с сохранением колонтитулов и нумерации.">Новый лист</button>
          </div>
        </div>
      </div>
    `;
  }
};
