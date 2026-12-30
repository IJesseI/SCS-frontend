/* Линейки как в Microsoft Word (сотые деления, тонкая настройка и режим изменения макета листа) */
(function (global) {
  const STORAGE_MARGINS_KEY = "scs-page-margins-v1";
  const STORAGE_HF_OFFSETS_KEY = "scs-hf-offsets-v1";
  const STORAGE_RULER_SETTINGS_KEY = "scs-ruler-settings-v1";

  const DEFAULT_MARGINS = Object.freeze({ left: 15, right: 15, top: 12, bottom: 12 });
  const GOST_MARGINS = Object.freeze({ left: 30, right: 15, top: 20, bottom: 20 });
  const DEFAULT_HF_OFFSETS = Object.freeze({ topMm: 4, bottomMm: 4 });
  const DEFAULT_RULER_SETTINGS = Object.freeze({
    unit: "cm",       // "cm" | "mm"
    subdivisions: 100, // 100 (сотые 0.01 см), 20 (0.05 см), 10 (0.10 см), 4 (0.25 см)
    snapCm: 0.01      // шаг привязки в см (0.01 = сотые)
  });

  const PX_PER_MM = 96 / 25.4;

  function getZoomFactor() {
    const z = parseFloat(document.getElementById("pages-stack")?.style.zoom);
    return Number.isFinite(z) && z > 0 ? z / 100 : 1;
  }

  function getZoomedPxPerMm() {
    return PX_PER_MM * getZoomFactor();
  }

  let rafId = null;
  let dragState = null;

  function roundToTenthMm(val) {
    return Math.round(val * 10) / 10; // 0.1 мм = 0.01 см (сотые!)
  }

  function clampFloat(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return roundToTenthMm(Math.max(min, Math.min(max, n)));
  }

  function loadRulerSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_RULER_SETTINGS_KEY) || "null");
      if (saved && typeof saved === "object") {
        return {
          unit: saved.unit === "mm" ? "mm" : "cm",
          subdivisions: [4, 10, 20, 100].includes(Number(saved.subdivisions)) ? Number(saved.subdivisions) : 100,
          snapCm: [0.01, 0.05, 0.1, 0.25, 0.5].includes(Number(saved.snapCm)) ? Number(saved.snapCm) : 0.01
        };
      }
    } catch {}
    return { ...DEFAULT_RULER_SETTINGS };
  }

  function saveRulerSettings(settings) {
    const clean = {
      unit: settings?.unit === "mm" ? "mm" : "cm",
      subdivisions: [4, 10, 20, 100].includes(Number(settings?.subdivisions)) ? Number(settings.subdivisions) : 100,
      snapCm: [0.01, 0.05, 0.1, 0.25, 0.5].includes(Number(settings?.snapCm)) ? Number(settings.snapCm) : 0.01
    };
    try { localStorage.setItem(STORAGE_RULER_SETTINGS_KEY, JSON.stringify(clean)); } catch {}
    const corner = document.getElementById("ruler-corner");
    if (corner) corner.textContent = clean.unit === "mm" ? "мм" : "см";
    scheduleRulerDraw();
    return clean;
  }

  function snapMm(rawMm, settings) {
    const stepMm = Math.max(0.1, (settings?.snapCm || 0.01) * 10);
    return roundToTenthMm(Math.round(rawMm / stepMm) * stepMm);
  }

  function loadPageMargins() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_MARGINS_KEY) || "null");
      if (saved && typeof saved === "object") {
        return {
          left: clampFloat(saved.left, 5, 100, DEFAULT_MARGINS.left),
          right: clampFloat(saved.right, 5, 100, DEFAULT_MARGINS.right),
          top: clampFloat(saved.top, 3, 100, DEFAULT_MARGINS.top),
          bottom: clampFloat(saved.bottom, 3, 100, DEFAULT_MARGINS.bottom)
        };
      }
    } catch {}
    return { ...DEFAULT_MARGINS };
  }

  function applyPageMargins(margins, save = true) {
    const m = {
      left: clampFloat(margins?.left, 5, 100, DEFAULT_MARGINS.left),
      right: clampFloat(margins?.right, 5, 100, DEFAULT_MARGINS.right),
      top: clampFloat(margins?.top, 3, 100, DEFAULT_MARGINS.top),
      bottom: clampFloat(margins?.bottom, 3, 100, DEFAULT_MARGINS.bottom)
    };
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--sheet-pad-left", `${m.left}mm`);
    rootStyle.setProperty("--sheet-pad-right", `${m.right}mm`);
    rootStyle.setProperty("--sheet-pad-top", `${m.top}mm`);
    rootStyle.setProperty("--sheet-pad-bottom", `${m.bottom}mm`);
    if (save) {
      try { localStorage.setItem(STORAGE_MARGINS_KEY, JSON.stringify(m)); } catch {}
    }
    scheduleRulerDraw();
    return m;
  }

  function loadHfOffsets() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_HF_OFFSETS_KEY) || "null");
      if (saved && typeof saved === "object") {
        return {
          topMm: clampFloat(saved.topMm, 0, 60, DEFAULT_HF_OFFSETS.topMm),
          bottomMm: clampFloat(saved.bottomMm, 0, 60, DEFAULT_HF_OFFSETS.bottomMm)
        };
      }
    } catch {}
    return { ...DEFAULT_HF_OFFSETS };
  }

  function applyHfOffsets(offsets, save = true) {
    const o = {
      topMm: clampFloat(offsets?.topMm, 0, 60, DEFAULT_HF_OFFSETS.topMm),
      bottomMm: clampFloat(offsets?.bottomMm, 0, 60, DEFAULT_HF_OFFSETS.bottomMm)
    };
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--hf-top-offset", `${o.topMm}mm`);
    rootStyle.setProperty("--hf-bottom-offset", `${o.bottomMm}mm`);
    if (save) {
      try { localStorage.setItem(STORAGE_HF_OFFSETS_KEY, JSON.stringify(o)); } catch {}
    }
    scheduleRulerDraw();
    return o;
  }

  function isRulerVisible() {
    return true;
  }

  function getAllPapers() {
    const stack = document.getElementById("pages-stack");
    if (!stack) return [];
    return Array.from(stack.querySelectorAll(".page-paper"));
  }

  function getTrackedPaper() {
    const viewport = document.getElementById("pages-viewport");
    const papers = getAllPapers();
    if (!viewport || !papers.length) return papers[0] || null;

    const vpRect = viewport.getBoundingClientRect();
    const visTop = Math.max(vpRect.top, 0);
    const visBottom = Math.min(vpRect.bottom, window.innerHeight || vpRect.bottom);

    let bestPaper = null;
    let bestOverlap = -1;

    for (const paper of papers) {
      const r = paper.getBoundingClientRect();
      const overlap = Math.max(0, Math.min(r.bottom, visBottom) - Math.max(r.top, visTop));
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestPaper = paper;
      }
    }
    return bestPaper || papers[0];
  }

  function getThemeColors() {
    const cs = getComputedStyle(document.body);
    const isLight = document.body.classList.contains("light");
    return {
      bg: (cs.getPropertyValue("--surface") || (isLight ? "#ffffff" : "#131c2e")).trim(),
      trackBg: (cs.getPropertyValue("--paper") || (isLight ? "#ffffff" : "#192338")).trim(),
      marginBg: isLight ? "#dde4ee" : "#0d1526",
      border: (cs.getPropertyValue("--border") || (isLight ? "#cbd5e1" : "#334155")).trim(),
      tick: (cs.getPropertyValue("--text-muted") || (isLight ? "#64748b" : "#9aa9bf")).trim(),
      fineTick: isLight ? "rgba(100,116,139,0.35)" : "rgba(154,169,191,0.32)",
      text: (cs.getPropertyValue("--text-muted") || (isLight ? "#475569" : "#9aa9bf")).trim(),
      accent: (cs.getPropertyValue("--accent") || "#6366f1").trim()
    };
  }

  function setupHiDpiCanvas(canvas, cssW, cssH) {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(cssW));
    const h = Math.max(1, Math.floor(cssH));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function positionHandle(el, axis, coord, minBound, maxBound) {
    if (!el) return;
    if (!Number.isFinite(coord) || coord < minBound || coord > maxBound) {
      el.style.display = "none";
      return;
    }
    el.style.display = "block";
    if (axis === "h") el.style.left = `${Math.round(coord)}px`;
    else el.style.top = `${Math.round(coord)}px`;
  }

  function getRenderSubdivisions(settings) {
    // Визуальные штрихи на шкале 1:1 (1 см ≈ 37.8 px):
    // при 100 (сотые) или 20 рисуем плотную сетку каждые 0.5 мм (20 делений/см) с чёткими 1 мм и 5 мм рисками,
    // а вся арифметика, подсказки и привязка работают в сотых (0.01 см).
    const s = settings?.subdivisions || 100;
    if (s === 4) return 4;
    if (s === 10) return 10;
    return 20;
  }

  function drawHorizontalRuler(paper, sheet, colors, settings) {
    const wrap = document.getElementById("ruler-h-wrap");
    const canvas = document.getElementById("ruler-h-canvas");
    if (!wrap || !canvas) return;

    const wrapRect = wrap.getBoundingClientRect();
    if (wrapRect.width <= 0 || wrapRect.height <= 0) return;

    const { ctx, w, h } = setupHiDpiCanvas(canvas, wrapRect.width, wrapRect.height);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);

    if (!paper || !sheet) return;

    const zoom = getZoomFactor();
    const pxPerMm = PX_PER_MM * zoom;
    const paperRect = paper.getBoundingClientRect();
    const sheetRect = sheet.getBoundingClientRect();
    const sheetStyle = getComputedStyle(sheet);
    const padL = (parseFloat(sheetStyle.paddingLeft) || 0) * zoom;
    const padR = (parseFloat(sheetStyle.paddingRight) || 0) * zoom;

    const xPaper0 = paperRect.left - wrapRect.left;
    const xPaper1 = paperRect.right - wrapRect.left;
    const xText0 = sheetRect.left + padL - wrapRect.left;
    const xText1 = sheetRect.right - padR - wrapRect.left;

    ctx.fillStyle = colors.marginBg;
    ctx.fillRect(xPaper0, 0, Math.max(0, xText0 - xPaper0), h);
    ctx.fillRect(xText1, 0, Math.max(0, xPaper1 - xText1), h);

    ctx.fillStyle = colors.trackBg;
    ctx.fillRect(xText0, 2, Math.max(0, xText1 - xText0), h - 4);

    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(xPaper0) + 0.5, 0);
    ctx.lineTo(Math.round(xPaper0) + 0.5, h);
    ctx.moveTo(Math.round(xPaper1) - 0.5, 0);
    ctx.lineTo(Math.round(xPaper1) - 0.5, h);
    ctx.stroke();

    const subdiv = getRenderSubdivisions(settings);
    const stepPx = (pxPerMm * 10) / subdiv;
    const minStep = Math.ceil((xPaper0 - xText0) / stepPx);
    const maxStep = Math.floor((xPaper1 - xText0) / stepPx);

    ctx.fillStyle = colors.text;
    ctx.font = "9.5px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let step = minStep; step <= maxStep; step++) {
      const x = xText0 + step * stepPx;
      if (x < -12 || x > w + 12) continue;
      const absStep = Math.abs(step);
      const px = Math.round(x) + 0.5;

      if (absStep % subdiv === 0) {
        const cm = absStep / subdiv;
        if (cm > 0) {
          const label = settings.unit === "mm" ? String(cm * 10) : String(cm);
          ctx.fillText(label, x, 9);
        }
        ctx.strokeStyle = colors.tick;
        ctx.beginPath();
        ctx.moveTo(px, h - 10);
        ctx.lineTo(px, h);
        ctx.stroke();
      } else if (absStep % (subdiv / 2) === 0) {
        ctx.strokeStyle = colors.tick;
        ctx.beginPath();
        ctx.moveTo(px, h - 8);
        ctx.lineTo(px, h);
        ctx.stroke();
      } else if (subdiv === 20 && absStep % 2 === 0) {
        // 1 мм (0.10 см)
        ctx.strokeStyle = colors.tick;
        ctx.beginPath();
        ctx.moveTo(px, h - 5);
        ctx.lineTo(px, h);
        ctx.stroke();
      } else {
        // тонкие микро-деления (0.05 см / сотая шкала)
        ctx.strokeStyle = colors.fineTick;
        ctx.beginPath();
        ctx.moveTo(px, h - 3);
        ctx.lineTo(px, h);
        ctx.stroke();
      }
    }

    positionHandle(document.getElementById("ruler-h-left"), "h", xText0, 2, w - 2);
    positionHandle(document.getElementById("ruler-h-right"), "h", xText1, 2, w - 2);

    // Позиционируем 3 маркера отступов абзаца (красная строка, левый выступ, правый отступ)
    const activePara = getActiveParagraphForIndent();
    let indentFirstPx = 0;
    let indentLeftPx = 0;
    let indentRightPx = 0;
    if (activePara) {
      const pcs = getComputedStyle(activePara);
      indentFirstPx = (parseFloat(pcs.textIndent) || 0) * zoom;
      indentLeftPx = (parseFloat(pcs.marginLeft) || 0) * zoom;
      indentRightPx = (parseFloat(pcs.marginRight) || 0) * zoom;
    }
    positionHandle(document.getElementById("ruler-indent-first"), "h", xText0 + indentLeftPx + indentFirstPx, 2, w - 2);
    positionHandle(document.getElementById("ruler-indent-left"), "h", xText0 + indentLeftPx, 2, w - 2);
    positionHandle(document.getElementById("ruler-indent-right"), "h", xText1 - indentRightPx, 2, w - 2);
  }

  function getActiveParagraphForIndent() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    let n = sel.anchorNode;
    if (n && n.nodeType === 3) n = n.parentElement;
    const sheet = n?.closest?.(".word-sheet");
    if (!sheet) return null;
    const blk = n.closest("p, div, h1, h2, h3, h4, blockquote, li");
    return (blk && blk !== sheet) ? blk : null;
  }

  function drawVerticalRuler(trackedPaper, colors, settings) {
    const wrap = document.getElementById("ruler-v-wrap");
    const canvas = document.getElementById("ruler-v-canvas");
    if (!wrap || !canvas) return;

    const wrapRect = wrap.getBoundingClientRect();
    if (wrapRect.width <= 0 || wrapRect.height <= 0) return;

    const { ctx, w, h } = setupHiDpiCanvas(canvas, wrapRect.width, wrapRect.height);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);

    const papers = getAllPapers();
    if (!papers.length) return;

    const zoom = getZoomFactor();
    const pxPerMm = PX_PER_MM * zoom;
    const subdiv = getRenderSubdivisions(settings);
    const stepPx = (pxPerMm * 10) / subdiv;

    let handleTopY = NaN;
    let handleBottomY = NaN;

    for (const paper of papers) {
      const sheet = paper.querySelector(".word-sheet");
      if (!sheet) continue;

      const paperRect = paper.getBoundingClientRect();
      const yPaper0 = paperRect.top - wrapRect.top;
      const yPaper1 = paperRect.bottom - wrapRect.top;
      if (yPaper1 < -20 || yPaper0 > h + 20) continue;

      const sheetRect = sheet.getBoundingClientRect();
      const sheetStyle = getComputedStyle(sheet);
      const padT = (parseFloat(sheetStyle.paddingTop) || 0) * zoom;
      const padB = (parseFloat(sheetStyle.paddingBottom) || 0) * zoom;

      const yText0 = sheetRect.top + padT - wrapRect.top;
      const yText1 = sheetRect.bottom - padB - wrapRect.top;

      if (paper === trackedPaper) {
        handleTopY = yText0;
        handleBottomY = yText1;
      }

      ctx.fillStyle = colors.marginBg;
      ctx.fillRect(0, yPaper0, w, Math.max(0, yText0 - yPaper0));
      ctx.fillRect(0, yText1, w, Math.max(0, yPaper1 - yText1));

      ctx.fillStyle = colors.trackBg;
      ctx.fillRect(2, yText0, w - 4, Math.max(0, yText1 - yText0));

      ctx.strokeStyle = colors.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(yPaper0) + 0.5);
      ctx.lineTo(w, Math.round(yPaper0) + 0.5);
      ctx.moveTo(0, Math.round(yPaper1) - 0.5);
      ctx.lineTo(w, Math.round(yPaper1) - 0.5);
      ctx.stroke();

      const minStep = Math.ceil((yPaper0 - yText0) / stepPx);
      const maxStep = Math.floor((yPaper1 - yText0) / stepPx);

      ctx.fillStyle = colors.text;
      ctx.font = "9.5px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let step = minStep; step <= maxStep; step++) {
        const y = yText0 + step * stepPx;
        if (y < -12 || y > h + 12) continue;
        const absStep = Math.abs(step);
        const py = Math.round(y) + 0.5;

        if (absStep % subdiv === 0) {
          const cm = absStep / subdiv;
          if (cm > 0) {
            const label = settings.unit === "mm" ? String(cm * 10) : String(cm);
            ctx.save();
            ctx.translate(9, y);
            ctx.rotate(-Math.PI / 2);
            ctx.fillText(label, 0, 0);
            ctx.restore();
          }
          ctx.strokeStyle = colors.tick;
          ctx.beginPath();
          ctx.moveTo(w - 10, py);
          ctx.lineTo(w, py);
          ctx.stroke();
        } else if (absStep % (subdiv / 2) === 0) {
          ctx.strokeStyle = colors.tick;
          ctx.beginPath();
          ctx.moveTo(w - 8, py);
          ctx.lineTo(w, py);
          ctx.stroke();
        } else if (subdiv === 20 && absStep % 2 === 0) {
          ctx.strokeStyle = colors.tick;
          ctx.beginPath();
          ctx.moveTo(w - 5, py);
          ctx.lineTo(w, py);
          ctx.stroke();
        } else {
          ctx.strokeStyle = colors.fineTick;
          ctx.beginPath();
          ctx.moveTo(w - 3, py);
          ctx.lineTo(w, py);
          ctx.stroke();
        }
      }
    }

    positionHandle(document.getElementById("ruler-v-top"), "v", handleTopY, 2, h - 2);
    positionHandle(document.getElementById("ruler-v-bottom"), "v", handleBottomY, 2, h - 2);
  }

  function drawRulersNow() {
    rafId = null;
    const ws = document.getElementById("rulers-workspace");
    if (!ws) return;

    const settings = loadRulerSettings();
    const paper = getTrackedPaper();
    const sheet = paper ? paper.querySelector(".word-sheet") : null;
    const colors = getThemeColors();
    drawHorizontalRuler(paper, sheet, colors, settings);
    drawVerticalRuler(paper, colors, settings);
  }

  function scheduleRulerDraw() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(drawRulersNow);
  }

  function ensureDragOverlays() {
    const ws = document.getElementById("rulers-workspace");
    if (!ws) return {};
    let guide = document.getElementById("ruler-guide-line");
    if (!guide) {
      guide = document.createElement("div");
      guide.id = "ruler-guide-line";
      guide.className = "ruler-guide-line hidden";
      ws.appendChild(guide);
    }
    let tip = document.getElementById("ruler-drag-tip");
    if (!tip) {
      tip = document.createElement("div");
      tip.id = "ruler-drag-tip";
      tip.className = "ruler-drag-tip hidden";
      ws.appendChild(tip);
    }
    return { ws, guide, tip };
  }

  function formatReadout(valueMm, settings) {
    const cmStr = (valueMm / 10).toFixed(2);
    const mmStr = valueMm.toFixed(1);
    return settings?.unit === "mm" ? `${mmStr} мм (${cmStr} см)` : `${cmStr} см (${mmStr} мм)`;
  }

  function updateDragOverlay(edge, valueMm, clientX, clientY, settings) {
    const { ws, guide, tip } = ensureDragOverlays();
    if (!ws || !guide || !tip) return;
    const wsRect = ws.getBoundingClientRect();
    const labels = { left: "Левое поле", right: "Правое поле", top: "Верхнее поле", bottom: "Нижнее поле" };

    guide.classList.remove("hidden");
    tip.classList.remove("hidden");
    tip.textContent = `${labels[edge]}: ${formatReadout(valueMm, settings)}`;

    if (edge === "left" || edge === "right") {
      const x = Math.max(26, Math.min(wsRect.width - 1, clientX - wsRect.left));
      guide.className = "ruler-guide-line vertical";
      guide.style.left = `${Math.round(x)}px`;
      guide.style.top = "26px";
      guide.style.width = "1px";
      guide.style.height = "calc(100% - 26px)";
      tip.style.left = `${Math.max(30, Math.min(wsRect.width - 190, Math.round(x) + 8))}px`;
      tip.style.top = "32px";
    } else {
      const y = Math.max(26, Math.min(wsRect.height - 1, clientY - wsRect.top));
      guide.className = "ruler-guide-line horizontal";
      guide.style.top = `${Math.round(y)}px`;
      guide.style.left = "26px";
      guide.style.height = "1px";
      guide.style.width = "calc(100% - 26px)";
      tip.style.left = "34px";
      tip.style.top = `${Math.max(30, Math.min(wsRect.height - 34, Math.round(y) + 8))}px`;
    }
  }

  function hideDragOverlay() {
    document.getElementById("ruler-guide-line")?.classList.add("hidden");
    document.getElementById("ruler-drag-tip")?.classList.add("hidden");
  }

  function bindHandleEvents() {
    const handles = document.querySelectorAll(".ruler-handle");
    handles.forEach((handle) => {
      handle.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const paper = getTrackedPaper();
        if (!paper) return;
        const sheet = paper.querySelector(".word-sheet");
        if (!sheet) return;

        const edge = handle.dataset.edge;
        const sheetRect = sheet.getBoundingClientRect();
        const margins = loadPageMargins();
        const settings = loadRulerSettings();
        const pxPerMm = getZoomedPxPerMm();

        dragState = {
          handle,
          pointerId: e.pointerId,
          edge,
          sheetRect,
          pxPerMm,
          sheetWidthMm: sheetRect.width / pxPerMm,
          sheetHeightMm: sheetRect.height / pxPerMm,
          margins,
          settings
        };
        handle.classList.add("dragging");
        try { handle.setPointerCapture(e.pointerId); } catch {}
        updateDragOverlay(edge, margins[edge], e.clientX, e.clientY, settings);
      });

      handle.addEventListener("pointermove", (e) => {
        if (!dragState || dragState.handle !== handle) return;
        const { edge, sheetRect, pxPerMm, sheetWidthMm, sheetHeightMm, margins, settings } = dragState;
        let nextMm;

        if (edge === "left") {
          const maxMm = Math.max(10, sheetWidthMm - margins.right - 50);
          nextMm = clampFloat(snapMm((e.clientX - sheetRect.left) / pxPerMm, settings), 5, maxMm, margins.left);
        } else if (edge === "right") {
          const maxMm = Math.max(10, sheetWidthMm - margins.left - 50);
          nextMm = clampFloat(snapMm((sheetRect.right - e.clientX) / pxPerMm, settings), 5, maxMm, margins.right);
        } else if (edge === "top") {
          const maxMm = Math.max(10, sheetHeightMm - margins.bottom - 60);
          nextMm = clampFloat(snapMm((e.clientY - sheetRect.top) / pxPerMm, settings), 3, maxMm, margins.top);
        } else {
          const maxMm = Math.max(10, sheetHeightMm - margins.top - 60);
          nextMm = clampFloat(snapMm((sheetRect.bottom - e.clientY) / pxPerMm, settings), 3, maxMm, margins.bottom);
        }

        margins[edge] = nextMm;
        applyPageMargins(margins, false);
        updateDragOverlay(edge, nextMm, e.clientX, e.clientY, settings);
      });

      const finishDrag = () => {
        if (!dragState || dragState.handle !== handle) return;
        const { margins, pointerId } = dragState;
        handle.classList.remove("dragging");
        try { handle.releasePointerCapture(pointerId); } catch {}
        dragState = null;
        hideDragOverlay();
        applyPageMargins(margins, true);
        if (typeof window.reflowAllPagesForCurrentSize === "function") {
          window.reflowAllPagesForCurrentSize();
        }
      };

      handle.addEventListener("pointerup", finishDrag);
      handle.addEventListener("pointercancel", finishDrag);
    });

    const corner = document.getElementById("ruler-corner");
    if (corner) {
      corner.addEventListener("dblclick", () => {
        window.openRulerSettingsModal();
      });
    }

    // 3 маркера отступов абзаца (красная строка, левый отступ, правый отступ)
    document.querySelectorAll(".ruler-indent-handle").forEach((ih) => {
      let indDrag = null;
      ih.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const paper = getTrackedPaper();
        const sheet = paper?.querySelector(".word-sheet");
        if (!sheet) return;
        let para = getActiveParagraphForIndent();
        if (!para) {
          // Если курсор в сыром тексте — берём первый абзац или оборачиваем активный текст
          para = sheet.querySelector("p, div:not(.doc-table-wrap):not(.resizable-media)");
        }
        if (!para) {
          if (typeof showToast === "function") showToast("Поставьте курсор в абзац для настройки отступа");
          return;
        }
        const cs = getComputedStyle(sheet);
        const sr = sheet.getBoundingClientRect();
        const zoom = getZoomFactor();
        const pxPerMm = PX_PER_MM * zoom;
        indDrag = {
          kind: ih.dataset.indent,
          para,
          pointerId: e.pointerId,
          pxPerMm,
          textX0: sr.left + (parseFloat(cs.paddingLeft) || 0) * zoom,
          textX1: sr.right - (parseFloat(cs.paddingRight) || 0) * zoom,
          settings: loadRulerSettings()
        };
        ih.classList.add("dragging");
        try { ih.setPointerCapture(e.pointerId); } catch {}
      });

      ih.addEventListener("pointermove", (e) => {
        if (!indDrag) return;
        const { kind, para, pxPerMm, textX0, textX1, settings } = indDrag;
        const maxMm = Math.max(20, (textX1 - textX0) / pxPerMm - 30);
        if (kind === "first") {
          const leftMm = (parseFloat(getComputedStyle(para).marginLeft) || 0) / PX_PER_MM;
          const rawMm = (e.clientX - textX0) / pxPerMm - leftMm;
          const valMm = clampFloat(snapMm(rawMm, settings), -leftMm, maxMm, 0);
          para.style.textIndent = `${valMm}mm`;
          updateDragOverlay("left", Math.abs(valMm), e.clientX, e.clientY, settings);
          const tip = document.getElementById("ruler-drag-tip");
          if (tip) tip.textContent = `Красная строка: ${(valMm / 10).toFixed(2)} см`;
        } else if (kind === "left") {
          const rawMm = (e.clientX - textX0) / pxPerMm;
          const valMm = clampFloat(snapMm(rawMm, settings), 0, maxMm, 0);
          para.style.marginLeft = `${valMm}mm`;
          updateDragOverlay("left", valMm, e.clientX, e.clientY, settings);
          const tip = document.getElementById("ruler-drag-tip");
          if (tip) tip.textContent = `Левый отступ абзаца: ${(valMm / 10).toFixed(2)} см`;
        } else if (kind === "right") {
          const rawMm = (textX1 - e.clientX) / pxPerMm;
          const valMm = clampFloat(snapMm(rawMm, settings), 0, maxMm, 0);
          para.style.marginRight = `${valMm}mm`;
          updateDragOverlay("right", valMm, e.clientX, e.clientY, settings);
          const tip = document.getElementById("ruler-drag-tip");
          if (tip) tip.textContent = `Правый отступ абзаца: ${(valMm / 10).toFixed(2)} см`;
        }
        scheduleRulerDraw();
      });

      const endInd = () => {
        if (!indDrag) return;
        ih.classList.remove("dragging");
        try { ih.releasePointerCapture(indDrag.pointerId); } catch {}
        indDrag = null;
        hideDragOverlay();
        if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
      };
      ih.addEventListener("pointerup", endInd);
      ih.addEventListener("pointercancel", endInd);
    });

    document.addEventListener("selectionchange", scheduleRulerDraw);
  }

  /* === Модалка 1: Тонкая настройка линеек === */
  function ensureRulerSettingsModal() {
    let modal = document.getElementById("ruler-settings-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "ruler-settings-modal";
    modal.className = "modal-backdrop hidden";
    modal.setAttribute("onclick", "closeModalOnBackdrop(event, 'ruler-settings-modal')");
    modal.innerHTML = `
      <div class="modal-card" style="max-width:540px;">
        <div class="modal-header">
          <h2>Тонкая настройка линеек и полей</h2>
          <button type="button" class="icon-close" onclick="closeModal('ruler-settings-modal')" aria-label="Закрыть">&times;</button>
        </div>
        <div class="ruler-settings-form">
          <div class="rs-grid-2">
            <label class="rs-field">
              <span>Единицы измерения</span>
              <select id="rs-unit" class="font-select">
                <option value="cm">Сантиметры (см)</option>
                <option value="mm">Миллиметры (мм)</option>
              </select>
            </label>
            <label class="rs-field">
              <span>Деления линейки</span>
              <select id="rs-subdivisions" class="font-select">
                <option value="100">Сотые (0.01 см · микрошкала)</option>
                <option value="20">Полумиллиметры (0.05 см)</option>
                <option value="10">Десятые / мм (0.10 см)</option>
                <option value="4">Четверти (0.25 см)</option>
              </select>
            </label>
          </div>
          <label class="rs-field">
            <span>Шаг привязки ползунков</span>
            <select id="rs-snap" class="font-select">
              <option value="0.01">0.01 см (сотые — максимальная точность)</option>
              <option value="0.05">0.05 см (0.5 мм)</option>
              <option value="0.1">0.10 см (1 мм)</option>
              <option value="0.25">0.25 см (2.5 мм)</option>
              <option value="0.5">0.50 см (5 мм)</option>
            </select>
          </label>
          <fieldset class="rs-fieldset">
            <legend>Точные поля листа (см, шаг 0.01)</legend>
            <div class="rs-grid-2">
              <label class="rs-field"><span>Левое (см)</span><input type="number" id="rs-m-left" class="axis-dark-input" min="0.5" max="10" step="0.01" /></label>
              <label class="rs-field"><span>Правое (см)</span><input type="number" id="rs-m-right" class="axis-dark-input" min="0.5" max="10" step="0.01" /></label>
              <label class="rs-field"><span>Верхнее (см)</span><input type="number" id="rs-m-top" class="axis-dark-input" min="0.3" max="10" step="0.01" /></label>
              <label class="rs-field"><span>Нижнее (см)</span><input type="number" id="rs-m-bottom" class="axis-dark-input" min="0.3" max="10" step="0.01" /></label>
            </div>
          </fieldset>
          <fieldset class="rs-fieldset">
            <legend>Отступы колонтитулов от края листа (см, шаг 0.01)</legend>
            <div class="rs-grid-2">
              <label class="rs-field"><span>Верхний колонтитул (см)</span><input type="number" id="rs-hf-top" class="axis-dark-input" min="0" max="6" step="0.01" /></label>
              <label class="rs-field"><span>Нижний колонтитул (см)</span><input type="number" id="rs-hf-bottom" class="axis-dark-input" min="0" max="6" step="0.01" /></label>
            </div>
          </fieldset>
        </div>
        <div class="modal-footer">
          <button type="button" class="flat-btn" onclick="resetRulerSettingsModal()">Сбросить</button>
          <button type="button" class="flat-btn" onclick="applyGostFromRulerModal()">Поля ГОСТ</button>
          <button type="button" class="flat-btn" onclick="closeModal('ruler-settings-modal')">Отмена</button>
          <button type="button" class="flat-btn primary" onclick="saveRulerSettingsFromModal()">Применить</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  window.openRulerSettingsModal = function () {
    const modal = ensureRulerSettingsModal();
    const s = loadRulerSettings();
    const m = loadPageMargins();
    const hf = loadHfOffsets();
    document.getElementById("rs-unit").value = s.unit;
    document.getElementById("rs-subdivisions").value = String(s.subdivisions);
    document.getElementById("rs-snap").value = String(s.snapCm);
    document.getElementById("rs-m-left").value = (m.left / 10).toFixed(2);
    document.getElementById("rs-m-right").value = (m.right / 10).toFixed(2);
    document.getElementById("rs-m-top").value = (m.top / 10).toFixed(2);
    document.getElementById("rs-m-bottom").value = (m.bottom / 10).toFixed(2);
    document.getElementById("rs-hf-top").value = (hf.topMm / 10).toFixed(2);
    document.getElementById("rs-hf-bottom").value = (hf.bottomMm / 10).toFixed(2);
    modal.classList.remove("hidden");
  };

  window.applyGostFromRulerModal = function () {
    document.getElementById("rs-m-left").value = "3.00";
    document.getElementById("rs-m-right").value = "1.50";
    document.getElementById("rs-m-top").value = "2.00";
    document.getElementById("rs-m-bottom").value = "2.00";
  };

  window.resetRulerSettingsModal = function () {
    document.getElementById("rs-unit").value = DEFAULT_RULER_SETTINGS.unit;
    document.getElementById("rs-subdivisions").value = String(DEFAULT_RULER_SETTINGS.subdivisions);
    document.getElementById("rs-snap").value = String(DEFAULT_RULER_SETTINGS.snapCm);
    document.getElementById("rs-m-left").value = (DEFAULT_MARGINS.left / 10).toFixed(2);
    document.getElementById("rs-m-right").value = (DEFAULT_MARGINS.right / 10).toFixed(2);
    document.getElementById("rs-m-top").value = (DEFAULT_MARGINS.top / 10).toFixed(2);
    document.getElementById("rs-m-bottom").value = (DEFAULT_MARGINS.bottom / 10).toFixed(2);
    document.getElementById("rs-hf-top").value = (DEFAULT_HF_OFFSETS.topMm / 10).toFixed(2);
    document.getElementById("rs-hf-bottom").value = (DEFAULT_HF_OFFSETS.bottomMm / 10).toFixed(2);
  };

  window.saveRulerSettingsFromModal = function () {
    saveRulerSettings({
      unit: document.getElementById("rs-unit").value,
      subdivisions: Number(document.getElementById("rs-subdivisions").value),
      snapCm: Number(document.getElementById("rs-snap").value)
    });
    applyPageMargins({
      left: (parseFloat(document.getElementById("rs-m-left").value) || 1.5) * 10,
      right: (parseFloat(document.getElementById("rs-m-right").value) || 1.5) * 10,
      top: (parseFloat(document.getElementById("rs-m-top").value) || 1.2) * 10,
      bottom: (parseFloat(document.getElementById("rs-m-bottom").value) || 1.2) * 10
    }, true);
    applyHfOffsets({
      topMm: (parseFloat(document.getElementById("rs-hf-top").value) || 0.4) * 10,
      bottomMm: (parseFloat(document.getElementById("rs-hf-bottom").value) || 0.4) * 10
    }, true);
    if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
    closeModal("ruler-settings-modal");
    if (typeof showToast === "function") showToast("Настройки линеек и полей применены");
  };

  /* === Модалка 2: Режим изменения листа (макет листа + линейка для перемещения колонтитулов) === */
  let mockupDrag = null;
  const MOCKUP_PAGE_H_MM = 297;

  function drawMockupRuler() {
    const canvas = document.getElementById("sheet-mockup-ruler");
    const stage = document.getElementById("sheet-mockup-page");
    if (!canvas || !stage) return;
    const h = stage.clientHeight || 460;
    const w = 34;
    const { ctx } = setupHiDpiCanvas(canvas, w, h);
    const colors = getThemeColors();
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);

    const pxPerCm = (h / MOCKUP_PAGE_H_MM) * 10;
    const totalCm = Math.floor(MOCKUP_PAGE_H_MM / 10);
    ctx.fillStyle = colors.text;
    ctx.font = "9px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let mm = 0; mm <= MOCKUP_PAGE_H_MM; mm += 2.5) {
      const y = (mm / MOCKUP_PAGE_H_MM) * h;
      const py = Math.round(y) + 0.5;
      if (mm % 10 === 0) {
        const cm = mm / 10;
        if (cm > 0 && cm < totalCm) ctx.fillText(String(cm), w - 11, y);
        ctx.strokeStyle = colors.tick;
        ctx.beginPath(); ctx.moveTo(w - 9, py); ctx.lineTo(w, py); ctx.stroke();
      } else if (mm % 5 === 0) {
        ctx.strokeStyle = colors.tick;
        ctx.beginPath(); ctx.moveTo(w - 6, py); ctx.lineTo(w, py); ctx.stroke();
      } else {
        ctx.strokeStyle = colors.fineTick;
        ctx.beginPath(); ctx.moveTo(w - 3, py); ctx.lineTo(w, py); ctx.stroke();
      }
    }
  }

  function updateMockupPositions(topMm, bottomMm) {
    const stage = document.getElementById("sheet-mockup-page");
    if (!stage) return;
    const h = stage.clientHeight || 460;
    const topPx = (topMm / MOCKUP_PAGE_H_MM) * h;
    const botPx = (bottomMm / MOCKUP_PAGE_H_MM) * h;

    const topHandle = document.getElementById("mockup-hf-top-handle");
    const botHandle = document.getElementById("mockup-hf-bot-handle");
    const topBar = document.getElementById("mockup-hf-top-bar");
    const botBar = document.getElementById("mockup-hf-bot-bar");
    const topGuide = document.getElementById("mockup-hf-top-guide");
    const botGuide = document.getElementById("mockup-hf-bot-guide");

    if (topHandle) topHandle.style.top = `${Math.round(topPx)}px`;
    if (botHandle) botHandle.style.bottom = `${Math.round(botPx)}px`;
    if (topBar) topBar.style.top = `${Math.round(topPx)}px`;
    if (botBar) botBar.style.bottom = `${Math.round(botPx)}px`;
    if (topGuide) topGuide.style.top = `${Math.round(topPx)}px`;
    if (botGuide) botGuide.style.bottom = `${Math.round(botPx)}px`;

    const topInp = document.getElementById("mockup-top-cm");
    const botInp = document.getElementById("mockup-bot-cm");
    if (topInp && document.activeElement !== topInp) topInp.value = (topMm / 10).toFixed(2);
    if (botInp && document.activeElement !== botInp) botInp.value = (bottomMm / 10).toFixed(2);

    const lblTop = document.getElementById("mockup-top-readout");
    const lblBot = document.getElementById("mockup-bot-readout");
    if (lblTop) lblTop.textContent = `${(topMm / 10).toFixed(2)} см (${topMm.toFixed(1)} мм)`;
    if (lblBot) lblBot.textContent = `${(bottomMm / 10).toFixed(2)} см (${bottomMm.toFixed(1)} мм)`;
  }

  function ensureSheetLayoutModal() {
    let modal = document.getElementById("sheet-layout-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "sheet-layout-modal";
    modal.className = "modal-backdrop hidden";
    modal.setAttribute("onclick", "closeModalOnBackdrop(event, 'sheet-layout-modal')");
    modal.innerHTML = `
      <div class="modal-card modal-sheet-layout">
        <div class="modal-header">
          <h2>Режим изменения листа — макет колонтитулов</h2>
          <button type="button" class="icon-close" onclick="closeModal('sheet-layout-modal')" aria-label="Закрыть">&times;</button>
        </div>
        <div class="sheet-layout-body">
          <div class="sheet-mockup-stage">
            <div class="sheet-mockup-ruler-col">
              <canvas id="sheet-mockup-ruler" class="sheet-mockup-ruler-canvas"></canvas>
              <div id="mockup-hf-top-handle" class="mockup-hf-handle top" data-hf="top" title="Тяните вверх/вниз — верхний колонтитул">▲</div>
              <div id="mockup-hf-bot-handle" class="mockup-hf-handle bottom" data-hf="bottom" title="Тяните вверх/вниз — нижний колонтитул">▼</div>
            </div>
            <div id="sheet-mockup-page" class="sheet-mockup-page">
              <div id="mockup-hf-top-guide" class="mockup-guide top"></div>
              <div id="mockup-hf-top-bar" class="mockup-hf-bar top">Верхний колонтитул</div>
              <div class="mockup-body-lines">
                <span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>
              </div>
              <div id="mockup-hf-bot-bar" class="mockup-hf-bar bottom">Нижний колонтитул</div>
              <div id="mockup-hf-bot-guide" class="mockup-guide bottom"></div>
            </div>
          </div>

          <div class="sheet-layout-controls">
            <div class="ribbon-hint" style="line-height:1.45;">
              Перетаскивайте маркеры на линейке слева от макета листа или введите точный отступ в сантиметрах (до сотых):
            </div>
            <label class="rs-field">
              <span>Верхний колонтитул (от верха, см): <b id="mockup-top-readout">0.40 см</b></span>
              <input type="number" id="mockup-top-cm" class="axis-dark-input" min="0" max="6" step="0.01" oninput="onMockupInputChange()" />
            </label>
            <label class="rs-field">
              <span>Нижний колонтитул (от низа, см): <b id="mockup-bot-readout">0.40 см</b></span>
              <input type="number" id="mockup-bot-cm" class="axis-dark-input" min="0" max="6" step="0.01" oninput="onMockupInputChange()" />
            </label>
            <button type="button" class="flat-btn" onclick="resetSheetLayoutMockup()">Сбросить (0.40 см)</button>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="flat-btn" onclick="closeModal('sheet-layout-modal')">Закрыть</button>
          <button type="button" class="flat-btn primary" onclick="confirmSheetLayoutMockup()">Применить к листам</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // Привязываем перетаскивание маркеров колонтитулов на линейке макета
    modal.querySelectorAll(".mockup-hf-handle").forEach(hEl => {
      hEl.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const stage = document.getElementById("sheet-mockup-page");
        if (!stage) return;
        mockupDrag = {
          handle: hEl,
          which: hEl.dataset.hf,
          pointerId: e.pointerId,
          stageRect: stage.getBoundingClientRect(),
          offsets: loadHfOffsets(),
          settings: loadRulerSettings()
        };
        hEl.classList.add("dragging");
        try { hEl.setPointerCapture(e.pointerId); } catch {}
      });

      hEl.addEventListener("pointermove", (e) => {
        if (!mockupDrag || mockupDrag.handle !== hEl) return;
        const { which, stageRect, offsets, settings } = mockupDrag;
        const h = stageRect.height || 460;
        let mm;
        if (which === "top") {
          mm = ((e.clientY - stageRect.top) / h) * MOCKUP_PAGE_H_MM;
          offsets.topMm = clampFloat(snapMm(mm, settings), 0, 60, offsets.topMm);
        } else {
          mm = ((stageRect.bottom - e.clientY) / h) * MOCKUP_PAGE_H_MM;
          offsets.bottomMm = clampFloat(snapMm(mm, settings), 0, 60, offsets.bottomMm);
        }
        applyHfOffsets(offsets, false);
        updateMockupPositions(offsets.topMm, offsets.bottomMm);
      });

      const endMockupDrag = () => {
        if (!mockupDrag || mockupDrag.handle !== hEl) return;
        const { offsets, pointerId } = mockupDrag;
        hEl.classList.remove("dragging");
        try { hEl.releasePointerCapture(pointerId); } catch {}
        mockupDrag = null;
        applyHfOffsets(offsets, true);
      };
      hEl.addEventListener("pointerup", endMockupDrag);
      hEl.addEventListener("pointercancel", endMockupDrag);
    });

    return modal;
  }

  window.openSheetLayoutModal = function () {
    const modal = ensureSheetLayoutModal();
    modal.classList.remove("hidden");
    const offsets = loadHfOffsets();
    requestAnimationFrame(() => {
      drawMockupRuler();
      updateMockupPositions(offsets.topMm, offsets.bottomMm);
    });
  };

  window.onMockupInputChange = function () {
    const topMm = clampFloat((parseFloat(document.getElementById("mockup-top-cm")?.value) || 0) * 10, 0, 60, 4);
    const bottomMm = clampFloat((parseFloat(document.getElementById("mockup-bot-cm")?.value) || 0) * 10, 0, 60, 4);
    applyHfOffsets({ topMm, bottomMm }, true);
    updateMockupPositions(topMm, bottomMm);
  };

  window.resetSheetLayoutMockup = function () {
    applyHfOffsets(DEFAULT_HF_OFFSETS, true);
    updateMockupPositions(DEFAULT_HF_OFFSETS.topMm, DEFAULT_HF_OFFSETS.bottomMm);
  };

  window.confirmSheetLayoutMockup = function () {
    window.onMockupInputChange();
    if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
    closeModal("sheet-layout-modal");
    if (typeof showToast === "function") showToast("Положение колонтитулов применено ко всем листам");
  };

  function initRulers() {
    const ws = document.getElementById("rulers-workspace");
    const viewport = document.getElementById("pages-viewport");
    const stack = document.getElementById("pages-stack");
    if (!ws || !viewport || !stack) return;

    const settings = loadRulerSettings();
    const corner = document.getElementById("ruler-corner");
    if (corner) corner.textContent = settings.unit === "mm" ? "мм" : "см";

    applyPageMargins(loadPageMargins(), false);
    applyHfOffsets(loadHfOffsets(), false);
    bindHandleEvents();

    viewport.addEventListener("scroll", scheduleRulerDraw, { passive: true });
    window.addEventListener("scroll", scheduleRulerDraw, { passive: true });
    window.addEventListener("resize", scheduleRulerDraw, { passive: true });

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(scheduleRulerDraw);
      ro.observe(ws);
      ro.observe(stack);
    }

    const bodyObs = new MutationObserver(scheduleRulerDraw);
    bodyObs.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    const stackObs = new MutationObserver(scheduleRulerDraw);
    stackObs.observe(stack, { childList: true, subtree: false });

    scheduleRulerDraw();
  }

  global.isWordRulersVisible = isRulerVisible;
  global.refreshRulers = scheduleRulerDraw;
  global.applyPageMargins = applyPageMargins;
  global.applyHfOffsets = applyHfOffsets;
  global.clampMarginsToCurrentSheet = function () {
    const paper = getTrackedPaper();
    if (!paper) return;
    const sheet = paper.querySelector(".word-sheet");
    if (!sheet) return;
    const r = sheet.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const pxPerMm = getZoomedPxPerMm();
    const wMm = r.width / pxPerMm;
    const hMm = r.height / pxPerMm;
    const m = loadPageMargins();
    let changed = false;
    if (m.left + m.right > wMm - 40) {
      const half = Math.max(5, Math.floor((wMm - 40) / 2));
      m.left = Math.min(m.left, half);
      m.right = Math.min(m.right, half);
      changed = true;
    }
    if (m.top + m.bottom > hMm - 50) {
      const half = Math.max(3, Math.floor((hMm - 50) / 2));
      m.top = Math.min(m.top, half);
      m.bottom = Math.min(m.bottom, half);
      changed = true;
    }
    if (changed) applyPageMargins(m, true);
    else scheduleRulerDraw();
  };

  global.applyGostMargins = function () {
    applyPageMargins(GOST_MARGINS, true);
    if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
    if (typeof showToast === "function") showToast("Установлены поля ГОСТ: левое 30 мм, правое 15 мм, верх/низ 20 мм");
  };
  global.resetPageMargins = function () {
    applyPageMargins(DEFAULT_MARGINS, true);
    if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
    if (typeof showToast === "function") showToast("Поля листа сброшены");
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRulers);
  } else {
    initRulers();
  }
})(window);
