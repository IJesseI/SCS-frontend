/* Линейки как в Microsoft Word (горизонтальная сверху и вертикальная слева) */
(function (global) {
  const STORAGE_MARGINS_KEY = "scs-page-margins-v1";
  const STORAGE_RULER_VISIBLE_KEY = "scs-ruler-visible-v1";

  const DEFAULT_MARGINS = Object.freeze({ left: 15, right: 15, top: 12, bottom: 12 });
  const GOST_MARGINS = Object.freeze({ left: 30, right: 15, top: 20, bottom: 20 });

  const PX_PER_MM = 96 / 25.4;
  const PX_PER_CM = PX_PER_MM * 10;

  let rafId = null;
  let dragState = null;

  function loadPageMargins() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_MARGINS_KEY) || "null");
      if (saved && typeof saved === "object") {
        return {
          left: clampNum(saved.left, 5, 80, DEFAULT_MARGINS.left),
          right: clampNum(saved.right, 5, 80, DEFAULT_MARGINS.right),
          top: clampNum(saved.top, 5, 80, DEFAULT_MARGINS.top),
          bottom: clampNum(saved.bottom, 5, 80, DEFAULT_MARGINS.bottom)
        };
      }
    } catch {}
    return { ...DEFAULT_MARGINS };
  }

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function applyPageMargins(margins, save = true) {
    const m = {
      left: clampNum(margins?.left, 5, 100, DEFAULT_MARGINS.left),
      right: clampNum(margins?.right, 5, 100, DEFAULT_MARGINS.right),
      top: clampNum(margins?.top, 5, 100, DEFAULT_MARGINS.top),
      bottom: clampNum(margins?.bottom, 5, 100, DEFAULT_MARGINS.bottom)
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

  function isRulerVisible() {
    return true;
  }

  function setRulerVisible() {
    const ws = document.getElementById("rulers-workspace");
    if (ws) ws.classList.remove("rulers-hidden");
    try { localStorage.removeItem(STORAGE_RULER_VISIBLE_KEY); } catch {}
    scheduleRulerDraw();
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
    if (axis === "h") {
      el.style.left = `${Math.round(coord)}px`;
    } else {
      el.style.top = `${Math.round(coord)}px`;
    }
  }

  function drawHorizontalRuler(paper, sheet, colors) {
    const wrap = document.getElementById("ruler-h-wrap");
    const canvas = document.getElementById("ruler-h-canvas");
    if (!wrap || !canvas) return;

    const wrapRect = wrap.getBoundingClientRect();
    if (wrapRect.width <= 0 || wrapRect.height <= 0) return;

    const { ctx, w, h } = setupHiDpiCanvas(canvas, wrapRect.width, wrapRect.height);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);

    if (!paper || !sheet) return;

    const paperRect = paper.getBoundingClientRect();
    const sheetRect = sheet.getBoundingClientRect();
    const sheetStyle = getComputedStyle(sheet);
    const padL = parseFloat(sheetStyle.paddingLeft) || 0;
    const padR = parseFloat(sheetStyle.paddingRight) || 0;

    const xPaper0 = paperRect.left - wrapRect.left;
    const xPaper1 = paperRect.right - wrapRect.left;
    const xText0 = sheetRect.left + padL - wrapRect.left;
    const xText1 = sheetRect.right - padR - wrapRect.left;

    // Поля (затемнённые зоны слева и справа)
    ctx.fillStyle = colors.marginBg;
    ctx.fillRect(xPaper0, 0, Math.max(0, xText0 - xPaper0), h);
    ctx.fillRect(xText1, 0, Math.max(0, xPaper1 - xText1), h);

    // Рабочая текстовая область (светлее)
    ctx.fillStyle = colors.trackBg;
    ctx.fillRect(xText0, 2, Math.max(0, xText1 - xText0), h - 4);

    // Границы листа на линейке
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(xPaper0) + 0.5, 0);
    ctx.lineTo(Math.round(xPaper0) + 0.5, h);
    ctx.moveTo(Math.round(xPaper1) - 0.5, 0);
    ctx.lineTo(Math.round(xPaper1) - 0.5, h);
    ctx.stroke();

    // Штрихи и числа в сантиметрах от нулевой отметки (левого поля), как в Word
    const minStep = Math.ceil((xPaper0 - xText0) / (PX_PER_MM * 2.5));
    const maxStep = Math.floor((xPaper1 - xText0) / (PX_PER_MM * 2.5));

    ctx.strokeStyle = colors.tick;
    ctx.fillStyle = colors.text;
    ctx.font = "10px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let step = minStep; step <= maxStep; step++) {
      const x = xText0 + step * PX_PER_MM * 2.5;
      if (x < -12 || x > w + 12) continue;
      const absStep = Math.abs(step);
      const px = Math.round(x) + 0.5;

      if (absStep % 4 === 0) {
        // Целый сантиметр
        const cm = absStep / 4;
        if (cm > 0) {
          ctx.fillText(String(cm), x, h / 2);
        }
        ctx.beginPath();
        ctx.moveTo(px, h - 5);
        ctx.lineTo(px, h);
        ctx.stroke();
      } else if (absStep % 2 === 0) {
        // Половина сантиметра (5 мм)
        ctx.beginPath();
        ctx.moveTo(px, h - 9);
        ctx.lineTo(px, h - 2);
        ctx.stroke();
      } else {
        // Четверть сантиметра (2.5 мм)
        ctx.beginPath();
        ctx.moveTo(px, h - 6);
        ctx.lineTo(px, h - 2);
        ctx.stroke();
      }
    }

    // Позиционируем ползунки левого и правого полей
    positionHandle(document.getElementById("ruler-h-left"), "h", xText0, 2, w - 2);
    positionHandle(document.getElementById("ruler-h-right"), "h", xText1, 2, w - 2);
  }

  function drawVerticalRuler(trackedPaper, colors) {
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

    let handleTopY = NaN;
    let handleBottomY = NaN;

    for (const paper of papers) {
      const sheet = paper.querySelector(".word-sheet");
      if (!sheet) continue;

      const paperRect = paper.getBoundingClientRect();
      const yPaper0 = paperRect.top - wrapRect.top;
      const yPaper1 = paperRect.bottom - wrapRect.top;

      // Пропускаем листы, полностью вышедшие за видимую область вертикальной линейки
      if (yPaper1 < -20 || yPaper0 > h + 20) continue;

      const sheetRect = sheet.getBoundingClientRect();
      const sheetStyle = getComputedStyle(sheet);
      const padT = parseFloat(sheetStyle.paddingTop) || 0;
      const padB = parseFloat(sheetStyle.paddingBottom) || 0;

      const yText0 = sheetRect.top + padT - wrapRect.top;
      const yText1 = sheetRect.bottom - padB - wrapRect.top;

      if (paper === trackedPaper) {
        handleTopY = yText0;
        handleBottomY = yText1;
      }

      // Поля (верхнее и нижнее)
      ctx.fillStyle = colors.marginBg;
      ctx.fillRect(0, yPaper0, w, Math.max(0, yText0 - yPaper0));
      ctx.fillRect(0, yText1, w, Math.max(0, yPaper1 - yText1));

      // Рабочая текстовая область
      ctx.fillStyle = colors.trackBg;
      ctx.fillRect(2, yText0, w - 4, Math.max(0, yText1 - yText0));

      // Границы листа
      ctx.strokeStyle = colors.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(yPaper0) + 0.5);
      ctx.lineTo(w, Math.round(yPaper0) + 0.5);
      ctx.moveTo(0, Math.round(yPaper1) - 0.5);
      ctx.lineTo(w, Math.round(yPaper1) - 0.5);
      ctx.stroke();

      // Штрихи и числа в сантиметрах от верхнего поля
      const minStep = Math.ceil((yPaper0 - yText0) / (PX_PER_MM * 2.5));
      const maxStep = Math.floor((yPaper1 - yText0) / (PX_PER_MM * 2.5));

      ctx.strokeStyle = colors.tick;
      ctx.fillStyle = colors.text;
      ctx.font = "10px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let step = minStep; step <= maxStep; step++) {
        const y = yText0 + step * PX_PER_MM * 2.5;
        if (y < -12 || y > h + 12) continue;
        const absStep = Math.abs(step);
        const py = Math.round(y) + 0.5;

        if (absStep % 4 === 0) {
          const cm = absStep / 4;
          if (cm > 0) {
            ctx.save();
            ctx.translate(w / 2, y);
            ctx.rotate(-Math.PI / 2);
            ctx.fillText(String(cm), 0, 0);
            ctx.restore();
          }
          ctx.beginPath();
          ctx.moveTo(w - 5, py);
          ctx.lineTo(w, py);
          ctx.stroke();
        } else if (absStep % 2 === 0) {
          ctx.beginPath();
          ctx.moveTo(w - 9, py);
          ctx.lineTo(w - 2, py);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(w - 6, py);
          ctx.lineTo(w - 2, py);
          ctx.stroke();
        }
      }
    }

    // Позиционируем ползунки верхнего и нижнего полей активного/видимого листа
    positionHandle(document.getElementById("ruler-v-top"), "v", handleTopY, 2, h - 2);
    positionHandle(document.getElementById("ruler-v-bottom"), "v", handleBottomY, 2, h - 2);
  }

  function drawRulersNow() {
    rafId = null;
    const ws = document.getElementById("rulers-workspace");
    if (!ws || ws.classList.contains("rulers-hidden")) return;

    const paper = getTrackedPaper();
    const sheet = paper ? paper.querySelector(".word-sheet") : null;
    const colors = getThemeColors();
    drawHorizontalRuler(paper, sheet, colors);
    drawVerticalRuler(paper, colors);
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

  function updateDragOverlay(edge, valueMm, clientX, clientY) {
    const { ws, guide, tip } = ensureDragOverlays();
    if (!ws || !guide || !tip) return;
    const wsRect = ws.getBoundingClientRect();
    const labels = { left: "Левое поле", right: "Правое поле", top: "Верхнее поле", bottom: "Нижнее поле" };

    guide.classList.remove("hidden");
    tip.classList.remove("hidden");
    tip.textContent = `${labels[edge]}: ${(valueMm / 10).toFixed(1)} см (${valueMm} мм)`;

    if (edge === "left" || edge === "right") {
      const x = Math.max(26, Math.min(wsRect.width - 1, clientX - wsRect.left));
      guide.className = "ruler-guide-line vertical";
      guide.style.left = `${Math.round(x)}px`;
      guide.style.top = "26px";
      guide.style.width = "1px";
      guide.style.height = `calc(100% - 26px)`;
      tip.style.left = `${Math.max(30, Math.min(wsRect.width - 170, Math.round(x) + 8))}px`;
      tip.style.top = "32px";
    } else {
      const y = Math.max(26, Math.min(wsRect.height - 1, clientY - wsRect.top));
      guide.className = "ruler-guide-line horizontal";
      guide.style.top = `${Math.round(y)}px`;
      guide.style.left = "26px";
      guide.style.height = "1px";
      guide.style.width = `calc(100% - 26px)`;
      tip.style.left = "34px";
      tip.style.top = `${Math.max(30, Math.min(wsRect.height - 34, Math.round(y) + 8))}px`;
    }
  }

  function hideDragOverlay() {
    const guide = document.getElementById("ruler-guide-line");
    const tip = document.getElementById("ruler-drag-tip");
    if (guide) guide.classList.add("hidden");
    if (tip) tip.classList.add("hidden");
  }

  function bindHandleEvents() {
    const handles = document.querySelectorAll(".ruler-handle");
    handles.forEach((handle) => {
      handle.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const paper = getTrackedPaper();
        if (!paper) return;

        const edge = handle.dataset.edge;
        const sheet = paper.querySelector(".word-sheet");
        if (!sheet) return;
        const sheetRect = sheet.getBoundingClientRect();
        const margins = loadPageMargins();

        dragState = {
          handle,
          pointerId: e.pointerId,
          edge,
          sheetRect,
          sheetWidthMm: sheetRect.width / PX_PER_MM,
          sheetHeightMm: sheetRect.height / PX_PER_MM,
          margins
        };
        handle.classList.add("dragging");
        try { handle.setPointerCapture(e.pointerId); } catch {}
        updateDragOverlay(edge, margins[edge], e.clientX, e.clientY);
      });

      handle.addEventListener("pointermove", (e) => {
        if (!dragState || dragState.handle !== handle) return;
        const { edge, sheetRect, sheetWidthMm, sheetHeightMm, margins } = dragState;
        let nextMm;

        if (edge === "left") {
          const maxMm = Math.max(10, Math.floor(sheetWidthMm - margins.right - 50));
          nextMm = clampNum((e.clientX - sheetRect.left) / PX_PER_MM, 5, maxMm, margins.left);
        } else if (edge === "right") {
          const maxMm = Math.max(10, Math.floor(sheetWidthMm - margins.left - 50));
          nextMm = clampNum((sheetRect.right - e.clientX) / PX_PER_MM, 5, maxMm, margins.right);
        } else if (edge === "top") {
          const maxMm = Math.max(10, Math.floor(sheetHeightMm - margins.bottom - 60));
          nextMm = clampNum((e.clientY - sheetRect.top) / PX_PER_MM, 3, maxMm, margins.top);
        } else {
          const maxMm = Math.max(10, Math.floor(sheetHeightMm - margins.top - 60));
          nextMm = clampNum((sheetRect.bottom - e.clientY) / PX_PER_MM, 3, maxMm, margins.bottom);
        }

        margins[edge] = nextMm;
        applyPageMargins(margins, false);
        updateDragOverlay(edge, nextMm, e.clientX, e.clientY);
      });

      const finishDrag = () => {
        if (!dragState || dragState.handle !== handle) return;
        const { margins, pointerId } = dragState;
        handle.classList.remove("dragging");
        try { handle.releasePointerCapture(pointerId); } catch {}
        dragState = null;
        hideDragOverlay();
        applyPageMargins(margins, true);

        // Переразбиваем листы после изменения полей
        if (typeof window.reflowAllPagesForCurrentSize === "function") {
          window.reflowAllPagesForCurrentSize();
        } else if (typeof getPages === "function" && typeof checkPageOverflowAndCreateNext === "function") {
          const pages = getPages();
          if (pages.length) checkPageOverflowAndCreateNext(pages[0]);
        }
      };

      handle.addEventListener("pointerup", finishDrag);
      handle.addEventListener("pointercancel", finishDrag);
    });

    const corner = document.getElementById("ruler-corner");
    if (corner) {
      corner.addEventListener("dblclick", () => {
        applyPageMargins(DEFAULT_MARGINS, true);
        if (typeof showToast === "function") showToast("Поля сброшены к значениям по умолчанию");
      });
    }
  }

  function initRulers() {
    const ws = document.getElementById("rulers-workspace");
    const viewport = document.getElementById("pages-viewport");
    const stack = document.getElementById("pages-stack");
    if (!ws || !viewport || !stack) return;

    applyPageMargins(loadPageMargins(), false);
    setRulerVisible(isRulerVisible());
    bindHandleEvents();

    viewport.addEventListener("scroll", scheduleRulerDraw, { passive: true });
    window.addEventListener("scroll", scheduleRulerDraw, { passive: true });
    window.addEventListener("resize", scheduleRulerDraw, { passive: true });

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(scheduleRulerDraw);
      ro.observe(ws);
      ro.observe(stack);
    }

    // Следим за сменой темы (body.light) и появлением/удалением листов или колонтитулов
    const bodyObs = new MutationObserver(scheduleRulerDraw);
    bodyObs.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    const stackObs = new MutationObserver(scheduleRulerDraw);
    stackObs.observe(stack, { childList: true, subtree: false });

    scheduleRulerDraw();
  }

  global.toggleWordRulers = function () {
    setRulerVisible(!isRulerVisible());
  };

  global.isWordRulersVisible = isRulerVisible;
  global.refreshRulers = scheduleRulerDraw;
  global.applyPageMargins = applyPageMargins;
  global.clampMarginsToCurrentSheet = function () {
    const paper = getTrackedPaper();
    if (!paper) return;
    const sheet = paper.querySelector(".word-sheet");
    if (!sheet) return;
    const r = sheet.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const wMm = r.width / PX_PER_MM;
    const hMm = r.height / PX_PER_MM;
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
