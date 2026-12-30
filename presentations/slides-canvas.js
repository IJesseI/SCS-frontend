/* SCS Presentations — Рендерер холста 960×540, Drag-and-Drop, ресайз, поворот, направляющие, инспектор и модалки */
(function (global) {
  const T = global.SCSSlidesThemes;
  const Core = global.SCSSlidesCore;
  const API_URL = (global.SCS_CONFIG && global.SCS_CONFIG.API_URL) || "http://aeagbohztksdqiqzuzrpsp3a.147.45.75.150.sslip.io";

  let inspectorTab = "props"; // props | layouts | themes | layers
  let zoomMode = "fit";       // "fit" | number (0.35..2.0)
  let currentScale = 1;
  let snapEnabled = true;
  let editingElementId = null;
  let editingFormulaId = null;
  let editingGraphId = null;
  let editingTableId = null;
  let activeFormulaSymCat = 0;
  let dragSlideIndex = null;
  let aiHistory = [];
  let toastTimer = null;

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2700);
  }

  /* === Форматированный текст с инлайн-LaTeX ($...$), жирным/курсивом и списками === */
  function renderRichSlideText(raw) {
    const lines = String(raw || "").split("\n");
    return lines.map(line => {
      const bulletMatch = line.match(/^\s*[-•*]\s+(.*)$/);
      const content = bulletMatch ? bulletMatch[1] : line;
      const html = renderInlineTokens(content);
      if (bulletMatch) {
        return `<div class="el-text-bullet"><span class="el-text-bullet-dot">•</span><span>${html}</span></div>`;
      }
      return html === "" ? "<br>" : `<div>${html}</div>`;
    }).join("");
  }

  function renderInlineTokens(raw) {
    let text = String(raw || "");
    const blocks = [];
    const pushLatex = (expr, display) => {
      const html = global.SCSLatex
        ? global.SCSLatex.renderToString(expr, display, false)
        : `<code>${esc(expr)}</code>`;
      blocks.push(html);
      return `\u0000M${blocks.length - 1}\u0000`;
    };

    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, e) => pushLatex(e, true));
    text = text.replace(/\$([^$\n]+?)\$/g, (_, e) => pushLatex(e, false));
    text = esc(text)
      .replace(/`([^`]+)`/g, `<code style="font-family:'JetBrains Mono',monospace;font-size:0.88em;padding:1px 4px;background:rgba(148,163,184,0.18);">$1</code>`)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

    return text.replace(/\u0000M(\d+)\u0000/g, (_, idx) => blocks[Number(idx)]);
  }

  /* === Единый HiDPI-рендерер графиков на Canvas (использует ../math-eval.js) === */
  function formatTickVal(v) {
    if (Math.abs(v) < 1e-9) return "0";
    return Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
  }

  function renderGraphToCanvas(canvas, data, theme, dprOverride) {
    if (!canvas) return;
    const dpr = dprOverride || Math.min(2, global.devicePixelRatio || 1);
    const cssW = Math.max(80, Math.round(canvas.clientWidth || Number(canvas.getAttribute("width")) || 420));
    const cssH = Math.max(60, Math.round(canvas.clientHeight || Number(canvas.getAttribute("height")) || 260));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = cssW;
    const h = cssH;
    const bg = theme?.graphBg || "#0b1220";
    const gridColor = theme?.graphGrid || "#1e293b";
    const axisColor = theme?.graphAxis || "#64748b";
    const tickColor = theme?.graphTick || "#94a3b8";
    const lineColor = (data && data.lineColor) || theme?.graphLine || "#6366f1";
    const textColor = theme?.text || "#f1f5f9";

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const rawExpr = String(data?.expr || "").trim();
    const jsExpr = T.latexToJsExpr(rawExpr);
    const xmin = Number.isFinite(Number(data?.xmin)) ? Number(data.xmin) : -8;
    const xmax = Number.isFinite(Number(data?.xmax)) ? Number(data.xmax) : 8;
    const stepX = Math.max(0.05, Number(data?.stepX) || 2);
    const stepY = Math.max(0.05, Number(data?.stepY) || 1);
    const xLabel = String(data?.xLabel || "x").trim();
    const yLabel = String(data?.yLabel || "y").trim();
    const showTicks = data?.showTicks !== false;

    if (!jsExpr || xmax <= xmin || typeof global.compileSafeMath !== "function") {
      ctx.fillStyle = tickColor;
      ctx.font = "12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Введите корректную функцию y = f(x)", w / 2, h / 2);
      return;
    }

    let fn;
    try {
      fn = global.compileSafeMath(jsExpr);
    } catch (err) {
      ctx.fillStyle = "#f87171";
      ctx.font = "12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`Ошибка выражения: ${err.message}`, w / 2, h / 2);
      return;
    }

    const samples = [];
    let ymin = Infinity;
    let ymax = -Infinity;
    const steps = Math.max(160, Math.round(w));
    for (let i = 0; i <= steps; i++) {
      const x = xmin + (i / steps) * (xmax - xmin);
      let y;
      try { y = Number(fn(x)); } catch { y = NaN; }
      if (Number.isFinite(y) && Math.abs(y) > 1e6) y = NaN;
      samples.push({ x, y });
      if (Number.isFinite(y)) {
        if (y < ymin) ymin = y;
        if (y > ymax) ymax = y;
      }
    }

    if (!Number.isFinite(ymin) || !Number.isFinite(ymax)) {
      ctx.fillStyle = tickColor;
      ctx.font = "12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Нет конечных значений на заданном интервале", w / 2, h / 2);
      return;
    }
    if (Math.abs(ymax - ymin) < 1e-6) { ymin -= 1; ymax += 1; }
    const pad = (ymax - ymin) * 0.14;
    ymin -= pad;
    ymax += pad;

    const toX = (x) => ((x - xmin) / (xmax - xmin)) * w;
    const toY = (y) => h - ((y - ymin) / (ymax - ymin)) * h;
    const ox = xmin <= 0 && xmax >= 0 ? toX(0) : 28;
    const oy = ymin <= 0 && ymax >= 0 ? toY(0) : h - 22;

    // Сетка
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    const maxLines = 120;
    const effStepX = (xmax - xmin) / stepX > maxLines ? (xmax - xmin) / 20 : stepX;
    const effStepY = (ymax - ymin) / stepY > maxLines ? (ymax - ymin) / 14 : stepY;

    const startX = Math.ceil(xmin / effStepX) * effStepX;
    for (let x = startX; x <= xmax + 1e-9; x += effStepX) {
      const px = toX(x);
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    }
    const startY = Math.ceil(ymin / effStepY) * effStepY;
    for (let y = startY; y <= ymax + 1e-9; y += effStepY) {
      const py = toY(y);
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
    }

    // Оси
    ctx.strokeStyle = axisColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w, oy); ctx.stroke();

    // Деления
    if (showTicks) {
      ctx.strokeStyle = tickColor;
      ctx.fillStyle = tickColor;
      ctx.font = "10px Inter, system-ui, sans-serif";
      ctx.lineWidth = 1;
      ctx.textAlign = "center";
      for (let x = startX; x <= xmax + 1e-9; x += effStepX) {
        if (Math.abs(x) < 1e-6 && xmin <= 0 && xmax >= 0) continue;
        const px = toX(x);
        ctx.beginPath(); ctx.moveTo(px, oy - 3.5); ctx.lineTo(px, oy + 3.5); ctx.stroke();
        ctx.fillText(formatTickVal(x), px, Math.min(h - 4, oy + 13));
      }
      ctx.textAlign = "right";
      for (let y = startY; y <= ymax + 1e-9; y += effStepY) {
        if (Math.abs(y) < 1e-6 && ymin <= 0 && ymax >= 0) continue;
        const py = toY(y);
        ctx.beginPath(); ctx.moveTo(ox - 3.5, py); ctx.lineTo(ox + 3.5, py); ctx.stroke();
        ctx.fillText(formatTickVal(y), Math.max(24, ox - 6), py + 3);
      }
    }

    // Кривая графика (с защитой от вертикальных асимптот)
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let started = false;
    let prevPy = null;
    for (const pt of samples) {
      if (!Number.isFinite(pt.y)) {
        started = false;
        prevPy = null;
        continue;
      }
      const px = toX(pt.x);
      const py = toY(pt.y);
      if (prevPy !== null && Math.abs(py - prevPy) > h * 0.85) {
        started = false;
      }
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevPy = py;
    }
    ctx.stroke();

    // Подписи осей
    ctx.fillStyle = textColor;
    ctx.font = 'italic 13px "Cambria Math", Georgia, serif';
    ctx.textAlign = "right";
    ctx.fillText(xLabel, w - 8, Math.min(h - 8, Math.max(16, oy - 7)));
    ctx.textAlign = "left";
    ctx.fillText(yLabel, Math.min(w - 36, Math.max(8, ox + 7)), 15);
  }

  /* === Единый DOM-рендерер слайда 960×540 (холст, миниатюры, PDF, показ) === */
  function buildShapeSvg(el, theme) {
    const kind = el.data?.shapeKind || "rect";
    const fill = T.resolveThemeColor(el.style.fillColor, theme, theme.accentSoft);
    const stroke = T.resolveThemeColor(el.style.strokeColor, theme, theme.accent);
    const sw = Number(el.style.strokeWidth ?? 2);
    const w = Math.max(4, el.w);
    const h = Math.max(4, el.h);
    const half = sw / 2;

    if (kind === "ellipse") {
      return `<svg class="el-shape-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <ellipse cx="${w / 2}" cy="${h / 2}" rx="${Math.max(1, w / 2 - half)}" ry="${Math.max(1, h / 2 - half)}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${sw}" />
      </svg>`;
    }
    if (kind === "rounded") {
      const r = Math.min(18, w / 4, h / 4);
      return `<svg class="el-shape-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <rect x="${half}" y="${half}" width="${Math.max(1, w - sw)}" height="${Math.max(1, h - sw)}" rx="${r}" ry="${r}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${sw}" />
      </svg>`;
    }
    if (kind === "line") {
      const cy = h / 2;
      return `<svg class="el-shape-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <line x1="2" y1="${cy}" x2="${w - 2}" y2="${cy}" stroke="${esc(stroke)}" stroke-width="${Math.max(2, sw)}" stroke-linecap="round" />
      </svg>`;
    }
    if (kind === "arrow") {
      const cy = h / 2;
      const head = Math.min(22, w * 0.28, Math.max(10, h * 0.45));
      const strokeW = Math.max(2, sw);
      return `<svg class="el-shape-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <line x1="2" y1="${cy}" x2="${Math.max(4, w - head)}" y2="${cy}" stroke="${esc(stroke)}" stroke-width="${strokeW}" />
        <polygon points="${w - 2},${cy} ${Math.max(4, w - head)},${cy - head * 0.52} ${Math.max(4, w - head)},${cy + head * 0.52}" fill="${esc(stroke)}" />
      </svg>`;
    }
    if (kind === "callout") {
      const tail = Math.min(18, h * 0.25);
      const bh = Math.max(10, h - tail);
      return `<svg class="el-shape-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <path d="M ${half},${half} H ${w - half} V ${bh} H ${Math.min(w - 20, 48)} L 22,${h - half} L 28,${bh} H ${half} Z" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${sw}" />
      </svg>`;
    }
    // rect
    return `<svg class="el-shape-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <rect x="${half}" y="${half}" width="${Math.max(1, w - sw)}" height="${Math.max(1, h - sw)}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${sw}" />
    </svg>`;
  }

  function renderSlideToDom(slide, theme, opts = {}) {
    const interactive = Boolean(opts.interactive);
    const selectedSet = new Set(opts.selectedIds || []);
    const editingId = opts.editingId || null;

    const surface = document.createElement("div");
    surface.className = "slide-surface" + (interactive ? " is-interactive" : "");
    surface.style.setProperty("--slide-accent", theme.accent);
    surface.style.background = slide.background || theme.bgGradient || theme.bg;
    surface.style.color = theme.text;
    surface.style.fontFamily = theme.bodyFont;

    const sorted = [...(slide.elements || [])].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

    for (const el of sorted) {
      const node = document.createElement("div");
      const isSelected = interactive && selectedSet.has(el.id);
      const isEditing = interactive && editingId === el.id;

      node.className = "slide-el"
        + (isSelected ? " is-selected" : "")
        + (el.locked ? " is-locked" : "")
        + (isEditing ? " is-editing" : "");
      node.dataset.elId = el.id;
      node.dataset.elType = el.type;

      node.style.left = `${el.x}px`;
      node.style.top = `${el.y}px`;
      node.style.width = `${el.w}px`;
      node.style.height = `${el.h}px`;
      node.style.zIndex = String(el.zIndex || 1);
      node.style.opacity = String(el.opacity ?? 1);
      if (el.rotation) node.style.transform = `rotate(${el.rotation}deg)`;

      const st = el.style || {};

      if (el.type === "text") {
        const bg = T.resolveThemeColor(st.bgColor, theme, "transparent");
        const bd = T.resolveThemeColor(st.borderColor, theme, "transparent");
        const col = T.resolveThemeColor(st.color, theme, theme.text);
        node.style.background = bg;
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";
        node.style.padding = `${Number(st.padding ?? 8)}px`;
        node.style.color = col;
        node.style.fontFamily = st.fontFamily || theme.bodyFont;
        node.style.fontSize = `${Number(st.fontSize || 20)}px`;
        node.style.fontWeight = String(st.fontWeight || 400);
        node.style.fontStyle = st.fontStyle || "normal";
        node.style.textDecoration = st.textDecoration || "none";
        node.style.textAlign = st.textAlign || "left";
        node.style.lineHeight = String(st.lineHeight || 1.4);

        if (isEditing) {
          const ta = document.createElement("textarea");
          ta.className = "el-inline-textarea";
          ta.value = el.data?.text || "";
          ta.addEventListener("pointerdown", e => e.stopPropagation());
          ta.addEventListener("input", () => {
            Core.updateElement(el.id, { data: { text: ta.value } }, { coalesceKey: `text-${el.id}`, silent: true });
          });
          ta.addEventListener("keydown", e => {
            if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
              e.preventDefault();
              finishInlineEdit();
            }
          });
          ta.addEventListener("blur", () => finishInlineEdit());
          node.appendChild(ta);
          setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 0);
        } else {
          const content = document.createElement("div");
          content.className = "el-text-content";
          content.innerHTML = renderRichSlideText(el.data?.text || "");
          node.appendChild(content);
        }
      } else if (el.type === "formula") {
        const bg = T.resolveThemeColor(st.bgColor, theme, theme.surface);
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.accent);
        const col = T.resolveThemeColor(st.color, theme, theme.text);
        node.style.background = bg;
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";
        node.style.padding = `${Number(st.padding ?? 14)}px`;
        node.style.color = col;

        const box = document.createElement("div");
        box.className = "el-formula-box";
        const renderWrap = document.createElement("div");
        renderWrap.className = "el-formula-render";
        renderWrap.style.fontSize = `${Number(st.fontSize || 30)}px`;
        renderWrap.innerHTML = global.SCSLatex
          ? global.SCSLatex.renderToString(el.data?.latex || "", true, false)
          : esc(el.data?.latex || "");
        box.appendChild(renderWrap);

        if (el.data?.caption) {
          const cap = document.createElement("div");
          cap.className = "el-formula-caption";
          cap.textContent = el.data.caption;
          box.appendChild(cap);
        }
        node.appendChild(box);
      } else if (el.type === "graph") {
        const bg = T.resolveThemeColor(st.bgColor, theme, theme.graphBg);
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.border);
        node.style.background = bg;
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";

        const box = document.createElement("div");
        box.className = "el-graph-box";
        let headerH = 0;
        if (el.data?.title) {
          const hd = document.createElement("div");
          hd.className = "el-graph-header";
          hd.textContent = el.data.title;
          box.appendChild(hd);
          headerH = 26;
        }
        const canvas = document.createElement("canvas");
        canvas.className = "el-graph-canvas";
        canvas.setAttribute("width", String(Math.max(80, Math.round(el.w))));
        canvas.setAttribute("height", String(Math.max(60, Math.round(el.h - headerH))));
        renderGraphToCanvas(canvas, el.data, theme, opts.graphDpr || 2);
        box.appendChild(canvas);
        node.appendChild(box);
      } else if (el.type === "image") {
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.border);
        node.style.background = T.resolveThemeColor(st.bgColor, theme, "transparent");
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";

        const box = document.createElement("div");
        box.className = "el-image-box";
        if (el.data?.src) {
          const img = document.createElement("img");
          img.src = el.data.src;
          img.alt = el.data.alt || "";
          img.style.objectFit = st.objectFit || "contain";
          box.appendChild(img);
          if (el.data.caption) {
            const cap = document.createElement("div");
            cap.className = "el-image-caption";
            cap.textContent = el.data.caption;
            box.appendChild(cap);
          }
        } else {
          const ph = document.createElement("div");
          ph.className = "el-image-placeholder";
          ph.textContent = "Двойной клик — выбрать изображение";
          box.appendChild(ph);
        }
        node.appendChild(box);
      } else if (el.type === "shape") {
        const col = T.resolveThemeColor(st.color, theme, theme.text);
        node.style.color = col;
        node.style.fontSize = `${Number(st.fontSize || 18)}px`;
        node.style.fontWeight = String(st.fontWeight || 600);
        const box = document.createElement("div");
        box.className = "el-shape-box";
        box.innerHTML = buildShapeSvg(el, theme);

        if (isEditing) {
          const ta = document.createElement("textarea");
          ta.className = "el-inline-textarea";
          ta.style.position = "relative";
          ta.style.zIndex = "2";
          ta.style.textAlign = "center";
          ta.style.padding = "8px";
          ta.value = el.data?.label || "";
          ta.addEventListener("pointerdown", e => e.stopPropagation());
          ta.addEventListener("input", () => {
            Core.updateElement(el.id, { data: { label: ta.value } }, { coalesceKey: `shape-${el.id}`, silent: true });
          });
          ta.addEventListener("keydown", e => {
            if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
              e.preventDefault();
              finishInlineEdit();
            }
          });
          ta.addEventListener("blur", () => finishInlineEdit());
          box.appendChild(ta);
          setTimeout(() => ta.focus(), 0);
        } else if (el.data?.label) {
          const lbl = document.createElement("div");
          lbl.className = "el-shape-label";
          lbl.innerHTML = renderRichSlideText(el.data.label);
          box.appendChild(lbl);
        }
        node.appendChild(box);
      } else if (el.type === "table") {
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.border);
        const headBg = T.resolveThemeColor(st.headerBg, theme, theme.accentSoft);
        const col = T.resolveThemeColor(st.color, theme, theme.text);
        node.style.setProperty("--tbl-border", bd);
        node.style.setProperty("--tbl-head-bg", headBg);
        node.style.color = col;
        node.style.fontSize = `${Number(st.fontSize || 15)}px`;

        const box = document.createElement("div");
        box.className = "el-table-box";
        const table = document.createElement("table");
        table.className = "el-table";
        const cells = Array.isArray(el.data?.cells) ? el.data.cells : [[""]];
        const hasHeader = el.data?.headerRow !== false;

        cells.forEach((row, rIdx) => {
          const tr = document.createElement("tr");
          row.forEach((cellVal, cIdx) => {
            const cellEl = document.createElement(hasHeader && rIdx === 0 ? "th" : "td");
            cellEl.textContent = String(cellVal ?? "");
            if (isEditing) {
              cellEl.contentEditable = "true";
              cellEl.addEventListener("pointerdown", e => e.stopPropagation());
              cellEl.addEventListener("input", () => {
                const nextCells = cells.map(r => [...r]);
                nextCells[rIdx][cIdx] = cellEl.textContent || "";
                el.data.cells = nextCells;
                Core.updateElement(el.id, { data: { cells: nextCells } }, { coalesceKey: `tbl-${el.id}`, silent: true });
              });
            }
            tr.appendChild(cellEl);
          });
          table.appendChild(tr);
        });

        box.appendChild(table);
        node.appendChild(box);
      } else if (el.type === "code") {
        const bg = T.resolveThemeColor(st.bgColor, theme, theme.codeBg);
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.border);
        node.style.background = bg;
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";
        node.style.padding = `${Number(st.padding ?? 14)}px`;
        node.style.color = st.color || "#e2e8f0";
        node.style.fontSize = `${Number(st.fontSize || 14)}px`;

        const box = document.createElement("div");
        box.className = "el-code-box";
        if (el.data?.language) {
          const lang = document.createElement("div");
          lang.className = "el-code-lang";
          lang.textContent = el.data.language;
          box.appendChild(lang);
        }
        if (isEditing) {
          const ta = document.createElement("textarea");
          ta.className = "el-inline-textarea";
          ta.style.fontFamily = '"JetBrains Mono", "Fira Code", monospace';
          ta.value = el.data?.code || "";
          ta.addEventListener("pointerdown", e => e.stopPropagation());
          ta.addEventListener("input", () => {
            Core.updateElement(el.id, { data: { code: ta.value } }, { coalesceKey: `code-${el.id}`, silent: true });
          });
          ta.addEventListener("blur", () => finishInlineEdit());
          box.appendChild(ta);
          setTimeout(() => ta.focus(), 0);
        } else {
          const pre = document.createElement("pre");
          pre.className = "el-code-pre";
          pre.textContent = el.data?.code || "";
          box.appendChild(pre);
        }
        node.appendChild(box);
      }

      // Ручки ресайза и поворота на выделенном разблокированном элементе
      if (isSelected && !el.locked && !isEditing && selectedSet.size === 1) {
        ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach(dir => {
          const h = document.createElement("div");
          h.className = "resize-handle";
          h.dataset.dir = dir;
          h.dataset.elId = el.id;
          node.appendChild(h);
        });
        const stem = document.createElement("div");
        stem.className = "rotate-handle-stem";
        const rot = document.createElement("div");
        rot.className = "rotate-handle";
        rot.dataset.rotate = "1";
        rot.dataset.elId = el.id;
        rot.title = "Повернуть (удерживайте Shift для шага 15°)";
        node.appendChild(stem);
        node.appendChild(rot);
      }

      surface.appendChild(node);
    }

    if (interactive) {
      const guides = document.createElement("div");
      guides.className = "snap-guides-layer";
      guides.id = "snap-guides-layer";
      surface.appendChild(guides);
    }

    return surface;
  }

  /* === Масштабирование холста === */
  function computeScale() {
    const vp = document.getElementById("stage-viewport");
    if (!vp) return 1;
    if (typeof zoomMode === "number") return zoomMode;
    const availW = Math.max(280, vp.clientWidth - 56);
    const availH = Math.max(180, vp.clientHeight - 56);
    return Math.max(0.25, Math.min(1.35, Math.min(availW / T.SLIDE_WIDTH, availH / T.SLIDE_HEIGHT)));
  }

  function applyStageScale() {
    currentScale = computeScale();
    const box = document.getElementById("stage-scale-box");
    const surface = box?.querySelector(".slide-surface");
    if (box && surface) {
      box.style.width = `${Math.round(T.SLIDE_WIDTH * currentScale)}px`;
      box.style.height = `${Math.round(T.SLIDE_HEIGHT * currentScale)}px`;
      surface.style.transform = `scale(${currentScale})`;
    }
    const lbl = document.getElementById("zoom-label");
    if (lbl) lbl.textContent = `${Math.round(currentScale * 100)}%`;
  }

  /* === Рендер всех панелей редактора === */
  function renderStage() {
    const { activeSlide, theme, selectedIds } = Core.getState();
    const box = document.getElementById("stage-scale-box");
    if (!box || !activeSlide) return;

    box.innerHTML = "";
    const surface = renderSlideToDom(activeSlide, theme, {
      interactive: true,
      selectedIds,
      editingId: editingElementId,
      graphDpr: 2
    });
    box.appendChild(surface);
    bindStageInteractions(surface);
    applyStageScale();
    updateStatusBar();
    updateToolbarButtons();
  }

  function renderFilmstrip() {
    const { deck, theme } = Core.getState();
    const listEl = document.getElementById("slides-list");
    const countEl = document.getElementById("slides-count-title");
    if (!listEl || !deck) return;

    if (countEl) countEl.textContent = `Слайды (${deck.slides.length})`;
    listEl.innerHTML = "";

    deck.slides.forEach((slide, idx) => {
      const card = document.createElement("div");
      card.className = "slide-thumb-card" + (slide.id === deck.activeSlideId ? " active" : "");
      card.draggable = true;
      card.dataset.slideId = slide.id;
      card.dataset.slideIdx = String(idx);

      card.innerHTML = `
        <div class="slide-thumb-top">
          <span class="slide-thumb-num">${idx + 1}</span>
          <div class="slide-thumb-actions">
            <button type="button" class="thumb-mini-btn" data-thumb-act="dup" title="Дублировать слайд">⧉</button>
            <button type="button" class="thumb-mini-btn danger" data-thumb-act="del" title="Удалить слайд">×</button>
          </div>
        </div>
        <div class="slide-thumb-frame">
          <div class="slide-thumb-scaler"></div>
        </div>
      `;

      const scaler = card.querySelector(".slide-thumb-scaler");
      scaler.appendChild(renderSlideToDom(slide, theme, { interactive: false, graphDpr: 1 }));

      card.addEventListener("click", (e) => {
        const actBtn = e.target.closest("[data-thumb-act]");
        if (actBtn) {
          e.stopPropagation();
          if (actBtn.dataset.thumbAct === "dup") {
            Core.duplicateSlide(slide.id);
            showToast("Слайд продублирован");
          } else if (actBtn.dataset.thumbAct === "del") {
            if (!Core.deleteSlide(slide.id)) showToast("В презентации должен остаться хотя бы 1 слайд");
          }
          return;
        }
        editingElementId = null;
        Core.selectSlide(slide.id);
      });

      // Drag-and-drop перестановка слайдов
      card.addEventListener("dragstart", (e) => {
        dragSlideIndex = idx;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(idx));
      });
      card.addEventListener("dragover", (e) => {
        if (dragSlideIndex === null || dragSlideIndex === idx) return;
        e.preventDefault();
        const rect = card.getBoundingClientRect();
        const isTop = e.clientY < rect.top + rect.height / 2;
        card.classList.toggle("drag-over-top", isTop);
        card.classList.toggle("drag-over-bottom", !isTop);
      });
      card.addEventListener("dragleave", () => {
        card.classList.remove("drag-over-top", "drag-over-bottom");
      });
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        card.classList.remove("drag-over-top", "drag-over-bottom");
        if (dragSlideIndex !== null && dragSlideIndex !== idx) {
          Core.moveSlide(dragSlideIndex, idx);
        }
        dragSlideIndex = null;
      });
      card.addEventListener("dragend", () => { dragSlideIndex = null; });

      listEl.appendChild(card);
    });
  }

  function renderNotesBar() {
    const slide = Core.getActiveSlide();
    const idx = Core.getActiveSlideIndex();
    const ta = document.getElementById("slide-notes-input");
    const badge = document.getElementById("notes-slide-badge");
    if (badge) badge.textContent = `Слайд ${idx + 1}`;
    if (ta && slide && document.activeElement !== ta) {
      ta.value = slide.notes || "";
    }
  }

  function renderHeaderMeta() {
    const { deck, activeWorkPrivate } = Core.getState();
    const titleInp = document.getElementById("deck-title-input");
    const tagInp = document.getElementById("deck-tag-input");
    if (titleInp && document.activeElement !== titleInp) titleInp.value = deck.title || "";
    if (tagInp && document.activeElement !== tagInp) tagInp.value = deck.tag || "";

    const privBtn = document.getElementById("deck-privacy-btn");
    if (privBtn) {
      privBtn.textContent = activeWorkPrivate ? "Приватная" : "Публичная";
      privBtn.classList.toggle("is-active", activeWorkPrivate);
    }
  }

  function updateStatusBar() {
    const { deck } = Core.getState();
    const idx = Core.getActiveSlideIndex();
    const slideInfo = document.getElementById("status-slide-info");
    if (slideInfo && deck) slideInfo.textContent = `Слайд ${idx + 1} / ${deck.slides.length}`;

    const selInfo = document.getElementById("status-selection-info");
    const sel = Core.getSelectedElements();
    if (selInfo) {
      if (!sel.length) {
        selInfo.textContent = "Холст 960×540 (16:9) · Двойной клик по блоку — редактировать";
      } else if (sel.length === 1) {
        const el = sel[0];
        selInfo.textContent = `${elementTypeLabel(el.type)} · X:${Math.round(el.x)} Y:${Math.round(el.y)} · ${Math.round(el.w)}×${Math.round(el.h)}px`;
      } else {
        selInfo.textContent = `Выделено элементов: ${sel.length}`;
      }
    }
  }

  function updateToolbarButtons() {
    const undoBtn = document.getElementById("btn-undo");
    const redoBtn = document.getElementById("btn-redo");
    const dupBtn = document.getElementById("btn-dup-el");
    const delBtn = document.getElementById("btn-del-el");
    const hasSel = Core.getSelectedElements().length > 0;
    if (undoBtn) undoBtn.disabled = !Core.canUndo();
    if (redoBtn) redoBtn.disabled = !Core.canRedo();
    if (dupBtn) dupBtn.disabled = !hasSel;
    if (delBtn) delBtn.disabled = !hasSel;
  }

  function elementTypeLabel(type) {
    const map = {
      text: "Текст",
      formula: "Формула",
      graph: "График",
      image: "Изображение",
      shape: "Фигура",
      table: "Таблица",
      code: "Код"
    };
    return map[type] || type;
  }

  function elementPreviewTitle(el) {
    if (el.type === "text") return (el.data?.text || "Пустой текст").replace(/\s+/g, " ").slice(0, 32);
    if (el.type === "formula") return (el.data?.latex || "Формула").slice(0, 32);
    if (el.type === "graph") return (el.data?.title || el.data?.expr || "График").slice(0, 32);
    if (el.type === "shape") return el.data?.label || `Фигура (${el.data?.shapeKind || "rect"})`;
    if (el.type === "table") return `Таблица ${(el.data?.cells || []).length}×${(el.data?.cells?.[0] || []).length}`;
    if (el.type === "image") return el.data?.caption || el.data?.alt || "Изображение";
    if (el.type === "code") return `Код (${el.data?.language || "text"})`;
    return el.type;
  }

  /* === Правая панель инспектора (Свойства / Макет / Темы / Слои) === */
  function renderInspector() {
    const body = document.getElementById("inspector-body");
    if (!body) return;

    document.querySelectorAll("#inspector-tabs .inspector-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === inspectorTab);
    });

    const { deck, theme, activeSlide } = Core.getState();

    if (inspectorTab === "themes") {
      body.innerHTML = T.THEMES.map(th => `
        <button type="button" class="theme-card ${th.id === deck.themeId ? "active" : ""}" data-select-theme="${th.id}">
          <div class="theme-preview-bar" style="background:${th.bgGradient || th.bg};color:${th.text};font-family:${esc(th.headingFont)};">
            <span style="font-size:12px;font-weight:700;">Aa Заголовок</span>
            <span class="theme-preview-line" style="background:${th.accent};"></span>
          </div>
          <div class="theme-card-meta">
            <span>${esc(th.name)}</span>
            <span class="theme-card-badge">${esc(th.badge)}</span>
          </div>
        </button>
      `).join("");

      body.querySelectorAll("[data-select-theme]").forEach(btn => {
        btn.addEventListener("click", () => {
          Core.setTheme(btn.dataset.selectTheme);
          showToast(`Применена тема «${T.getTheme(btn.dataset.selectTheme).name}»`);
        });
      });
      return;
    }

    if (inspectorTab === "layouts") {
      body.innerHTML = T.LAYOUTS.map(lay => `
        <div class="layout-card">
          <div class="layout-card-title">${esc(lay.name)}</div>
          <div class="layout-card-desc">${esc(lay.desc)}</div>
          <div class="layout-card-actions">
            <button type="button" class="flat-btn sm" data-layout-apply="${lay.id}">Применить</button>
            <button type="button" class="flat-btn sm accent-outline" data-layout-add="${lay.id}">+ Новый слайд</button>
          </div>
        </div>
      `).join("");

      body.querySelectorAll("[data-layout-apply]").forEach(btn => {
        btn.addEventListener("click", () => {
          if (activeSlide.elements.length > 0 && !confirm("Заменить содержимое текущего слайда этим макетом?")) return;
          Core.applyLayoutToActiveSlide(btn.dataset.layoutApply);
          showToast("Макет применён");
        });
      });
      body.querySelectorAll("[data-layout-add]").forEach(btn => {
        btn.addEventListener("click", () => {
          Core.addSlide(btn.dataset.layoutAdd);
          showToast("Добавлен новый слайд");
        });
      });
      return;
    }

    if (inspectorTab === "layers") {
      const sortedDesc = [...(activeSlide?.elements || [])].sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0));
      const selIds = new Set(Core.getState().selectedIds);
      if (!sortedDesc.length) {
        body.innerHTML = `<div style="font-size:12.5px;color:var(--text-muted);text-align:center;padding:24px 8px;">На этом слайде пока нет элементов. Добавьте текст, формулу или график сверху.</div>`;
        return;
      }
      body.innerHTML = sortedDesc.map(el => `
        <div class="layer-item ${selIds.has(el.id) ? "active" : ""}" data-layer-id="${el.id}">
          <div class="layer-info">
            <span class="layer-type">${esc(elementTypeLabel(el.type))} · z:${el.zIndex || 1}</span>
            <span class="layer-name">${esc(elementPreviewTitle(el))}</span>
          </div>
          <div class="layer-btns">
            <button type="button" class="thumb-mini-btn" data-layer-act="up" title="Выше">↑</button>
            <button type="button" class="thumb-mini-btn" data-layer-act="down" title="Ниже">↓</button>
            <button type="button" class="thumb-mini-btn" data-layer-act="lock" title="${el.locked ? "Разблокировать" : "Заблокировать"}">${el.locked ? "🔒" : "🔓"}</button>
            <button type="button" class="thumb-mini-btn danger" data-layer-act="del" title="Удалить">×</button>
          </div>
        </div>
      `).join("");

      body.querySelectorAll(".layer-item").forEach(row => {
        const id = row.dataset.layerId;
        row.addEventListener("click", (e) => {
          const btn = e.target.closest("[data-layer-act]");
          if (btn) {
            e.stopPropagation();
            const act = btn.dataset.layerAct;
            if (act === "up") Core.stepForward(id);
            else if (act === "down") Core.stepBackward(id);
            else if (act === "lock") {
              const target = Core.getElementById(id);
              if (target) Core.updateElement(id, { locked: !target.locked });
            } else if (act === "del") {
              Core.selectElements([id]);
              Core.deleteSelectedElements();
            }
            return;
          }
          editingElementId = null;
          Core.selectElements([id]);
        });
      });
      return;
    }

    // Вкладка «Свойства»
    const el = Core.getPrimarySelected();
    if (!el) {
      renderSlideInspector(body, activeSlide, theme);
    } else {
      renderElementInspector(body, el, theme);
    }
  }

  function renderSlideInspector(body, slide, theme) {
    const customBg = slide.background || theme.bg;
    body.innerHTML = `
      <div class="insp-section">
        <div class="insp-sec-title">Параметры слайда</div>
        <label class="insp-field">
          <span>Переход при показе</span>
          <select class="insp-select" id="insp-slide-transition">
            <option value="fade" ${slide.transition === "fade" ? "selected" : ""}>Плавное появление (Fade)</option>
            <option value="slide" ${slide.transition === "slide" ? "selected" : ""}>Сдвиг (Slide)</option>
            <option value="zoom" ${slide.transition === "zoom" ? "selected" : ""}>Масштаб (Zoom)</option>
            <option value="none" ${slide.transition === "none" ? "selected" : ""}>Без перехода</option>
          </select>
        </label>
        <div class="insp-grid-2">
          <label class="insp-field">
            <span>Свой фон слайда</span>
            <input type="color" class="insp-color" id="insp-slide-bg" value="${esc(customBg.startsWith("#") ? customBg : theme.bg)}" />
          </label>
          <div class="insp-field" style="justify-content:flex-end;">
            <button type="button" class="flat-btn sm" id="insp-slide-bg-reset">Фон темы</button>
          </div>
        </div>
      </div>

      <div class="insp-section">
        <div class="insp-sec-title">Действия со слайдом</div>
        <div class="insp-grid-2">
          <button type="button" class="flat-btn sm" id="insp-slide-dup">Дублировать</button>
          <button type="button" class="flat-btn sm danger" id="insp-slide-del">Удалить</button>
        </div>
      </div>

      <div class="insp-section">
        <div class="insp-sec-title">Быстрая вставка</div>
        <div class="insp-grid-2">
          <button type="button" class="flat-btn sm" data-quick-add="text">+ Текст</button>
          <button type="button" class="flat-btn sm" data-quick-add="formula">+ Формула</button>
          <button type="button" class="flat-btn sm" data-quick-add="graph">+ График</button>
          <button type="button" class="flat-btn sm" data-quick-add="table">+ Таблица</button>
        </div>
      </div>
    `;

    body.querySelector("#insp-slide-transition")?.addEventListener("change", (e) => {
      Core.updateSlideProps(slide.id, { transition: e.target.value });
    });
    body.querySelector("#insp-slide-bg")?.addEventListener("input", (e) => {
      Core.updateSlideProps(slide.id, { background: e.target.value }, "slide-bg");
    });
    body.querySelector("#insp-slide-bg-reset")?.addEventListener("click", () => {
      Core.updateSlideProps(slide.id, { background: null });
    });
    body.querySelector("#insp-slide-dup")?.addEventListener("click", () => Core.duplicateSlide(slide.id));
    body.querySelector("#insp-slide-del")?.addEventListener("click", () => {
      if (!Core.deleteSlide(slide.id)) showToast("Нельзя удалить единственный слайд");
    });
    body.querySelectorAll("[data-quick-add]").forEach(b => {
      b.addEventListener("click", () => handleInsertAction(b.dataset.quickAdd));
    });
  }

  function toColorHex(token, theme, fallbackHex) {
    const resolved = T.resolveThemeColor(token, theme, fallbackHex);
    return /^#[0-9a-fA-F]{6}$/.test(resolved) ? resolved : fallbackHex;
  }

  function renderElementInspector(body, el, theme) {
    const st = el.style || {};
    let specificHtml = "";

    if (el.type === "text") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Типографика</div>
          <label class="insp-field">
            <span>Шрифт</span>
            <select class="insp-select" id="insp-font-family">
              ${T.FONT_FAMILIES.map(f => `<option value="${esc(f.value)}" ${st.fontFamily === f.value ? "selected" : ""}>${esc(f.label)}</option>`).join("")}
            </select>
          </label>
          <div class="insp-grid-2">
            <label class="insp-field"><span>Размер (px)</span><input type="number" class="insp-input" id="insp-font-size" value="${Number(st.fontSize || 20)}" min="10" max="120" /></label>
            <label class="insp-field"><span>Межстрочный</span><input type="number" class="insp-input" id="insp-line-height" value="${Number(st.lineHeight || 1.4)}" min="0.9" max="2.5" step="0.05" /></label>
          </div>
          <div class="insp-grid-3">
            <button type="button" class="flat-btn sm ${Number(st.fontWeight) >= 600 ? "accent-outline" : ""}" id="insp-bold"><b>Ж</b></button>
            <button type="button" class="flat-btn sm ${st.fontStyle === "italic" ? "accent-outline" : ""}" id="insp-italic"><i>К</i></button>
            <button type="button" class="flat-btn sm ${st.textDecoration === "underline" ? "accent-outline" : ""}" id="insp-underline"><u>Ч</u></button>
          </div>
          <div class="insp-grid-3">
            <button type="button" class="flat-btn sm ${(st.textAlign || "left") === "left" ? "accent-outline" : ""}" data-text-align="left">Слева</button>
            <button type="button" class="flat-btn sm ${st.textAlign === "center" ? "accent-outline" : ""}" data-text-align="center">Центр</button>
            <button type="button" class="flat-btn sm ${st.textAlign === "right" ? "accent-outline" : ""}" data-text-align="right">Справа</button>
          </div>
          <div class="insp-grid-3">
            <label class="insp-field"><span>Текст</span><input type="color" class="insp-color" id="insp-text-color" value="${toColorHex(st.color, theme, "#f1f5f9")}" /></label>
            <label class="insp-field"><span>Фон</span><input type="color" class="insp-color" id="insp-bg-color" value="${toColorHex(st.bgColor, theme, "#172033")}" /></label>
            <div class="insp-field" style="justify-content:flex-end;"><button type="button" class="flat-btn sm" id="insp-bg-clear">Без фона</button></div>
          </div>
        </div>
      `;
    } else if (el.type === "formula") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Формула LaTeX</div>
          <button type="button" class="flat-btn sm primary" id="insp-open-formula">Открыть редактор LaTeX</button>
          <label class="insp-field">
            <span>Быстрый ввод LaTeX</span>
            <textarea class="insp-textarea" id="insp-formula-latex" style="font-family:'JetBrains Mono',monospace;">${esc(el.data?.latex || "")}</textarea>
          </label>
          <div class="insp-grid-2">
            <label class="insp-field"><span>Размер (px)</span><input type="number" class="insp-input" id="insp-font-size" value="${Number(st.fontSize || 30)}" min="14" max="72" /></label>
            <label class="insp-field"><span>Цвет</span><input type="color" class="insp-color" id="insp-text-color" value="${toColorHex(st.color, theme, "#f1f5f9")}" /></label>
          </div>
        </div>
      `;
    } else if (el.type === "graph") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">График функции</div>
          <button type="button" class="flat-btn sm primary" id="insp-open-graph">Настроить график</button>
          <label class="insp-field">
            <span>Функция y = f(x)</span>
            <input type="text" class="insp-input" id="insp-graph-expr" style="font-family:'JetBrains Mono',monospace;" value="${esc(el.data?.expr || "")}" />
          </label>
          <div class="insp-grid-2">
            <label class="insp-field"><span>x от</span><input type="number" class="insp-input" id="insp-graph-xmin" value="${Number(el.data?.xmin ?? -8)}" /></label>
            <label class="insp-field"><span>x до</span><input type="number" class="insp-input" id="insp-graph-xmax" value="${Number(el.data?.xmax ?? 8)}" /></label>
          </div>
          <label class="insp-field"><span>Цвет кривой</span><input type="color" class="insp-color" id="insp-graph-color" value="${toColorHex(el.data?.lineColor || theme.graphLine, theme, "#818cf8")}" /></label>
        </div>
      `;
    } else if (el.type === "shape") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Фигура</div>
          <label class="insp-field">
            <span>Тип фигуры</span>
            <select class="insp-select" id="insp-shape-kind">
              <option value="rect" ${el.data?.shapeKind === "rect" ? "selected" : ""}>Прямоугольник</option>
              <option value="rounded" ${el.data?.shapeKind === "rounded" ? "selected" : ""}>Скруглённый блок</option>
              <option value="ellipse" ${el.data?.shapeKind === "ellipse" ? "selected" : ""}>Эллипс / Круг</option>
              <option value="arrow" ${el.data?.shapeKind === "arrow" ? "selected" : ""}>Стрелка →</option>
              <option value="line" ${el.data?.shapeKind === "line" ? "selected" : ""}>Линия</option>
              <option value="callout" ${el.data?.shapeKind === "callout" ? "selected" : ""}>Выноска</option>
            </select>
          </label>
          <label class="insp-field">
            <span>Текст внутри фигуры</span>
            <input type="text" class="insp-input" id="insp-shape-label" value="${esc(el.data?.label || "")}" placeholder="Подпись..." />
          </label>
          <div class="insp-grid-3">
            <label class="insp-field"><span>Заливка</span><input type="color" class="insp-color" id="insp-shape-fill" value="${toColorHex(st.fillColor, theme, "#6366f1")}" /></label>
            <label class="insp-field"><span>Контур</span><input type="color" class="insp-color" id="insp-shape-stroke" value="${toColorHex(st.strokeColor, theme, "#6366f1")}" /></label>
            <label class="insp-field"><span>Толщина</span><input type="number" class="insp-input" id="insp-shape-sw" value="${Number(st.strokeWidth ?? 2)}" min="0" max="14" /></label>
          </div>
        </div>
      `;
    } else if (el.type === "table") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Таблица</div>
          <button type="button" class="flat-btn sm primary" id="insp-open-table">Редактор таблицы</button>
          <div class="insp-grid-2">
            <button type="button" class="flat-btn sm" id="insp-tbl-add-row">+ Строка</button>
            <button type="button" class="flat-btn sm" id="insp-tbl-add-col">+ Столбец</button>
            <button type="button" class="flat-btn sm" id="insp-tbl-del-row">− Строка</button>
            <button type="button" class="flat-btn sm" id="insp-tbl-del-col">− Столбец</button>
          </div>
          <label class="insp-field"><span>Размер шрифта (px)</span><input type="number" class="insp-input" id="insp-font-size" value="${Number(st.fontSize || 15)}" min="10" max="32" /></label>
        </div>
      `;
    } else if (el.type === "image") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Изображение</div>
          <button type="button" class="flat-btn sm" id="insp-img-replace">Заменить фото...</button>
          <label class="insp-field">
            <span>Масштабирование</span>
            <select class="insp-select" id="insp-img-fit">
              <option value="contain" ${(st.objectFit || "contain") === "contain" ? "selected" : ""}>Вписать целиком</option>
              <option value="cover" ${st.objectFit === "cover" ? "selected" : ""}>Заполнить рамку</option>
            </select>
          </label>
          <label class="insp-field">
            <span>Подпись</span>
            <input type="text" class="insp-input" id="insp-img-caption" value="${esc(el.data?.caption || "")}" placeholder="Рис. 1..." />
          </label>
        </div>
      `;
    } else if (el.type === "code") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Блок кода</div>
          <div class="insp-grid-2">
            <label class="insp-field"><span>Язык</span><input type="text" class="insp-input" id="insp-code-lang" value="${esc(el.data?.language || "python")}" /></label>
            <label class="insp-field"><span>Размер (px)</span><input type="number" class="insp-input" id="insp-font-size" value="${Number(st.fontSize || 15)}" min="10" max="30" /></label>
          </div>
          <label class="insp-field">
            <span>Код</span>
            <textarea class="insp-textarea" id="insp-code-body" style="font-family:'JetBrains Mono',monospace;min-height:110px;">${esc(el.data?.code || "")}</textarea>
          </label>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="insp-section">
        <div class="insp-sec-title">${esc(elementTypeLabel(el.type))} · Геометрия</div>
        <div class="insp-grid-2">
          <label class="insp-field"><span>X (px)</span><input type="number" class="insp-input" id="insp-x" value="${Math.round(el.x)}" /></label>
          <label class="insp-field"><span>Y (px)</span><input type="number" class="insp-input" id="insp-y" value="${Math.round(el.y)}" /></label>
          <label class="insp-field"><span>Ширина</span><input type="number" class="insp-input" id="insp-w" value="${Math.round(el.w)}" min="24" /></label>
          <label class="insp-field"><span>Высота</span><input type="number" class="insp-input" id="insp-h" value="${Math.round(el.h)}" min="4" /></label>
          <label class="insp-field"><span>Поворот (°)</span><input type="number" class="insp-input" id="insp-rot" value="${Math.round(el.rotation || 0)}" min="-360" max="360" /></label>
          <label class="insp-field"><span>Прозрачность</span><input type="number" class="insp-input" id="insp-opacity" value="${Math.round((el.opacity ?? 1) * 100)}" min="10" max="100" /></label>
        </div>
      </div>

      ${specificHtml}

      <div class="insp-section">
        <div class="insp-sec-title">Выравнивание на слайде</div>
        <div class="insp-grid-3">
          <button type="button" class="flat-btn sm" data-align="left">← Лево</button>
          <button type="button" class="flat-btn sm" data-align="center">↔ Центр</button>
          <button type="button" class="flat-btn sm" data-align="right">Право →</button>
          <button type="button" class="flat-btn sm" data-align="top">↑ Верх</button>
          <button type="button" class="flat-btn sm" data-align="middle">↕ Сред.</button>
          <button type="button" class="flat-btn sm" data-align="bottom">Низ ↓</button>
        </div>
      </div>

      <div class="insp-section">
        <div class="insp-sec-title">Порядок слоёв и блокировка</div>
        <div class="insp-grid-2">
          <button type="button" class="flat-btn sm" id="insp-z-front">На передний</button>
          <button type="button" class="flat-btn sm" id="insp-z-back">На задний</button>
          <button type="button" class="flat-btn sm" id="insp-lock">${el.locked ? "🔓 Разблокир." : "🔒 Закрепить"}</button>
          <button type="button" class="flat-btn sm danger" id="insp-delete">Удалить</button>
        </div>
      </div>
    `;

    // Привязка обработчиков геометрии
    const bindNum = (id, key, transform) => {
      body.querySelector(id)?.addEventListener("change", (e) => {
        const val = Number(e.target.value);
        if (Number.isFinite(val)) Core.updateElement(el.id, { [key]: transform ? transform(val) : val }, { coalesceKey: `geom-${el.id}-${key}` });
      });
    };
    bindNum("#insp-x", "x");
    bindNum("#insp-y", "y");
    bindNum("#insp-w", "w", v => Math.max(24, v));
    bindNum("#insp-h", "h", v => Math.max(4, v));
    bindNum("#insp-rot", "rotation");
    bindNum("#insp-opacity", "opacity", v => Math.min(1, Math.max(0.1, v / 100)));

    body.querySelectorAll("[data-align]").forEach(btn => {
      btn.addEventListener("click", () => Core.alignSelected(btn.dataset.align));
    });
    body.querySelector("#insp-z-front")?.addEventListener("click", () => Core.bringToFront(el.id));
    body.querySelector("#insp-z-back")?.addEventListener("click", () => Core.sendToBack(el.id));
    body.querySelector("#insp-lock")?.addEventListener("click", () => Core.updateElement(el.id, { locked: !el.locked }));
    body.querySelector("#insp-delete")?.addEventListener("click", () => Core.deleteSelectedElements());

    // Общие контролы стиля (шрифт, цвет)
    body.querySelector("#insp-font-family")?.addEventListener("change", e => Core.updateElement(el.id, { style: { fontFamily: e.target.value } }));
    body.querySelector("#insp-font-size")?.addEventListener("change", e => Core.updateElement(el.id, { style: { fontSize: Math.max(10, Number(e.target.value) || 18) } }));
    body.querySelector("#insp-line-height")?.addEventListener("change", e => Core.updateElement(el.id, { style: { lineHeight: Number(e.target.value) || 1.4 } }));
    body.querySelector("#insp-bold")?.addEventListener("click", () => Core.updateElement(el.id, { style: { fontWeight: Number(st.fontWeight) >= 600 ? 400 : 700 } }));
    body.querySelector("#insp-italic")?.addEventListener("click", () => Core.updateElement(el.id, { style: { fontStyle: st.fontStyle === "italic" ? "normal" : "italic" } }));
    body.querySelector("#insp-underline")?.addEventListener("click", () => Core.updateElement(el.id, { style: { textDecoration: st.textDecoration === "underline" ? "none" : "underline" } }));
    body.querySelectorAll("[data-text-align]").forEach(b => b.addEventListener("click", () => Core.updateElement(el.id, { style: { textAlign: b.dataset.textAlign } })));
    body.querySelector("#insp-text-color")?.addEventListener("input", e => Core.updateElement(el.id, { style: { color: e.target.value } }, { coalesceKey: `col-${el.id}` }));
    body.querySelector("#insp-bg-color")?.addEventListener("input", e => Core.updateElement(el.id, { style: { bgColor: e.target.value } }, { coalesceKey: `bg-${el.id}` }));
    body.querySelector("#insp-bg-clear")?.addEventListener("click", () => Core.updateElement(el.id, { style: { bgColor: "transparent", borderWidth: 0 } }));

    // Специфические контролы
    body.querySelector("#insp-open-formula")?.addEventListener("click", () => openFormulaModal(el.id));
    body.querySelector("#insp-formula-latex")?.addEventListener("input", e => Core.updateElement(el.id, { data: { latex: e.target.value } }, { coalesceKey: `fml-${el.id}` }));

    body.querySelector("#insp-open-graph")?.addEventListener("click", () => openGraphModal(el.id));
    body.querySelector("#insp-graph-expr")?.addEventListener("change", e => Core.updateElement(el.id, { data: { expr: e.target.value } }));
    body.querySelector("#insp-graph-xmin")?.addEventListener("change", e => Core.updateElement(el.id, { data: { xmin: Number(e.target.value) } }));
    body.querySelector("#insp-graph-xmax")?.addEventListener("change", e => Core.updateElement(el.id, { data: { xmax: Number(e.target.value) } }));
    body.querySelector("#insp-graph-color")?.addEventListener("input", e => Core.updateElement(el.id, { data: { lineColor: e.target.value } }, { coalesceKey: `gcol-${el.id}` }));

    body.querySelector("#insp-shape-kind")?.addEventListener("change", e => Core.updateElement(el.id, { data: { shapeKind: e.target.value } }));
    body.querySelector("#insp-shape-label")?.addEventListener("input", e => Core.updateElement(el.id, { data: { label: e.target.value } }, { coalesceKey: `slbl-${el.id}` }));
    body.querySelector("#insp-shape-fill")?.addEventListener("input", e => Core.updateElement(el.id, { style: { fillColor: e.target.value } }, { coalesceKey: `sfill-${el.id}` }));
    body.querySelector("#insp-shape-stroke")?.addEventListener("input", e => Core.updateElement(el.id, { style: { strokeColor: e.target.value } }, { coalesceKey: `sstr-${el.id}` }));
    body.querySelector("#insp-shape-sw")?.addEventListener("change", e => Core.updateElement(el.id, { style: { strokeWidth: Math.max(0, Number(e.target.value) || 0) } }));

    body.querySelector("#insp-open-table")?.addEventListener("click", () => openTableModal(el.id));
    body.querySelector("#insp-tbl-add-row")?.addEventListener("click", () => mutateTableSize(el, 1, 0));
    body.querySelector("#insp-tbl-del-row")?.addEventListener("click", () => mutateTableSize(el, -1, 0));
    body.querySelector("#insp-tbl-add-col")?.addEventListener("click", () => mutateTableSize(el, 0, 1));
    body.querySelector("#insp-tbl-del-col")?.addEventListener("click", () => mutateTableSize(el, 0, -1));

    body.querySelector("#insp-img-replace")?.addEventListener("click", () => triggerImageUpload(el.id));
    body.querySelector("#insp-img-fit")?.addEventListener("change", e => Core.updateElement(el.id, { style: { objectFit: e.target.value } }));
    body.querySelector("#insp-img-caption")?.addEventListener("input", e => Core.updateElement(el.id, { data: { caption: e.target.value } }, { coalesceKey: `icap-${el.id}` }));

    body.querySelector("#insp-code-lang")?.addEventListener("input", e => Core.updateElement(el.id, { data: { language: e.target.value } }, { coalesceKey: `clang-${el.id}` }));
    body.querySelector("#insp-code-body")?.addEventListener("input", e => Core.updateElement(el.id, { data: { code: e.target.value } }, { coalesceKey: `cbody-${el.id}` }));
  }

  function mutateTableSize(el, dRows, dCols) {
    const cells = (el.data?.cells || [[""]]).map(r => [...r]);
    const cols = Math.max(1, cells[0]?.length || 1);
    if (dRows > 0 && cells.length < 15) cells.push(new Array(cols).fill(""));
    if (dRows < 0 && cells.length > 1) cells.pop();
    if (dCols > 0 && cols < 10) cells.forEach(r => r.push(""));
    if (dCols < 0 && cols > 1) cells.forEach(r => r.pop());
    Core.updateElement(el.id, { data: { cells } });
  }

  /* === Drag-and-Drop, ресайз, поворот и магнитные направляющие на холсте === */
  function computeSnap(movingRect, otherEls) {
    const SNAP_THRESHOLD = 6;
    const guidesX = [];
    const guidesY = [];
    if (!snapEnabled) return { dx: 0, dy: 0, guidesX, guidesY };

    const targetsX = [0, 48, T.SLIDE_WIDTH / 2, T.SLIDE_WIDTH - 48, T.SLIDE_WIDTH];
    const targetsY = [0, 36, T.SLIDE_HEIGHT / 2, T.SLIDE_HEIGHT - 36, T.SLIDE_HEIGHT];

    for (const o of otherEls) {
      targetsX.push(o.x, o.x + o.w / 2, o.x + o.w);
      targetsY.push(o.y, o.y + o.h / 2, o.y + o.h);
    }

    const edgesX = [movingRect.x, movingRect.x + movingRect.w / 2, movingRect.x + movingRect.w];
    const edgesY = [movingRect.y, movingRect.y + movingRect.h / 2, movingRect.y + movingRect.h];

    let bestDx = null;
    let bestDistX = SNAP_THRESHOLD + 1;
    let snappedX = null;
    for (const ex of edgesX) {
      for (const tx of targetsX) {
        const d = Math.abs(tx - ex);
        if (d < bestDistX) {
          bestDistX = d;
          bestDx = tx - ex;
          snappedX = tx;
        }
      }
    }
    if (bestDx !== null) guidesX.push(snappedX);

    let bestDy = null;
    let bestDistY = SNAP_THRESHOLD + 1;
    let snappedY = null;
    for (const ey of edgesY) {
      for (const ty of targetsY) {
        const d = Math.abs(ty - ey);
        if (d < bestDistY) {
          bestDistY = d;
          bestDy = ty - ey;
          snappedY = ty;
        }
      }
    }
    if (bestDy !== null) guidesY.push(snappedY);

    return { dx: bestDx || 0, dy: bestDy || 0, guidesX, guidesY };
  }

  function drawSnapGuides(surface, guidesX, guidesY) {
    const layer = surface.querySelector("#snap-guides-layer");
    if (!layer) return;
    layer.innerHTML = "";
    for (const x of guidesX) {
      const line = document.createElement("div");
      line.className = "snap-guide-v";
      line.style.left = `${x}px`;
      layer.appendChild(line);
    }
    for (const y of guidesY) {
      const line = document.createElement("div");
      line.className = "snap-guide-h";
      line.style.top = `${y}px`;
      layer.appendChild(line);
    }
  }

  function finishInlineEdit() {
    if (!editingElementId) return;
    editingElementId = null;
    renderStage();
    renderFilmstrip();
    renderInspector();
  }

  function bindStageInteractions(surface) {
    surface.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;

      // 1. Поворот
      const rotHandle = e.target.closest("[data-rotate]");
      if (rotHandle) {
        e.preventDefault();
        e.stopPropagation();
        startRotateInteraction(rotHandle.dataset.elId, surface, e);
        return;
      }

      // 2. Ресайз за ручку
      const resizeHandle = e.target.closest(".resize-handle");
      if (resizeHandle) {
        e.preventDefault();
        e.stopPropagation();
        startResizeInteraction(resizeHandle.dataset.elId, resizeHandle.dataset.dir, surface, e);
        return;
      }

      // 3. Клик по элементу
      const elNode = e.target.closest(".slide-el");
      if (!elNode) {
        if (editingElementId) finishInlineEdit();
        Core.clearSelection();
        return;
      }

      const id = elNode.dataset.elId;
      if (editingElementId && editingElementId !== id) {
        finishInlineEdit();
      }
      if (editingElementId === id) return;

      if (e.shiftKey) {
        Core.toggleSelectElement(id);
      } else if (!Core.getState().selectedIds.includes(id)) {
        Core.selectElements([id]);
      }

      const el = Core.getElementById(id);
      if (!el || el.locked) return;
      startMoveInteraction(surface, e);
    });

    surface.addEventListener("dblclick", (e) => {
      const elNode = e.target.closest(".slide-el");
      if (!elNode) return;
      const el = Core.getElementById(elNode.dataset.elId);
      if (!el || el.locked) return;

      if (el.type === "formula") {
        openFormulaModal(el.id);
      } else if (el.type === "graph") {
        openGraphModal(el.id);
      } else if (el.type === "image") {
        triggerImageUpload(el.id);
      } else if (el.type === "text" || el.type === "shape" || el.type === "table" || el.type === "code") {
        editingElementId = el.id;
        Core.selectElements([el.id]);
        renderStage();
      }
    });
  }

  function startMoveInteraction(surface, startEvent) {
    const slide = Core.getActiveSlide();
    const sel = Core.getSelectedElements().filter(e => !e.locked);
    if (!slide || !sel.length) return;

    const startClientX = startEvent.clientX;
    const startClientY = startEvent.clientY;
    const startPos = sel.map(el => ({ id: el.id, x: el.x, y: el.y, w: el.w, h: el.h }));
    const selSet = new Set(sel.map(e => e.id));
    const others = slide.elements.filter(e => !selSet.has(e.id));
    let moved = false;

    const onMove = (ev) => {
      let dx = (ev.clientX - startClientX) / currentScale;
      let dy = (ev.clientY - startClientY) / currentScale;
      if (!moved && Math.hypot(dx, dy) < 2) return;
      if (!moved) {
        Core.pushHistory();
        moved = true;
      }
      if (ev.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }

      // Привязка (Snap) по первому выделенному элементу
      const primary = startPos[0];
      const snap = computeSnap({ x: primary.x + dx, y: primary.y + dy, w: primary.w, h: primary.h }, others);
      dx += snap.dx;
      dy += snap.dy;
      drawSnapGuides(surface, snap.guidesX, snap.guidesY);

      for (const item of startPos) {
        const nx = Math.round(item.x + dx);
        const ny = Math.round(item.y + dy);
        const node = surface.querySelector(`.slide-el[data-el-id="${item.id}"]`);
        if (node) {
          node.style.left = `${nx}px`;
          node.style.top = `${ny}px`;
        }
        const model = Core.getElementById(item.id, slide);
        if (model) { model.x = nx; model.y = ny; }
      }
      updateStatusBar();
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      drawSnapGuides(surface, [], []);
      if (moved) {
        Core.saveDraft(true);
        Core.emit("change", { reason: "el-move" });
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function startResizeInteraction(elId, dir, surface, startEvent) {
    const slide = Core.getActiveSlide();
    const el = Core.getElementById(elId, slide);
    if (!el || el.locked) return;

    const startClientX = startEvent.clientX;
    const startClientY = startEvent.clientY;
    const orig = { x: el.x, y: el.y, w: el.w, h: el.h };
    const ratio = orig.w / Math.max(1, orig.h);
    let resized = false;

    const onMove = (ev) => {
      const dx = (ev.clientX - startClientX) / currentScale;
      const dy = (ev.clientY - startClientY) / currentScale;
      if (!resized && Math.hypot(dx, dy) < 2) return;
      if (!resized) {
        Core.pushHistory();
        resized = true;
      }

      let { x, y, w, h } = orig;
      const minW = 36;
      const minH = el.type === "shape" && (el.data?.shapeKind === "line" || el.data?.shapeKind === "arrow") ? 8 : 24;

      if (dir.includes("e")) w = Math.max(minW, orig.w + dx);
      if (dir.includes("s")) h = Math.max(minH, orig.h + dy);
      if (dir.includes("w")) {
        const nextW = Math.max(minW, orig.w - dx);
        x = orig.x + (orig.w - nextW);
        w = nextW;
      }
      if (dir.includes("n")) {
        const nextH = Math.max(minH, orig.h - dy);
        y = orig.y + (orig.h - nextH);
        h = nextH;
      }

      if ((ev.shiftKey || el.type === "image") && dir.length === 2) {
        h = Math.max(minH, w / ratio);
        if (dir.includes("n")) y = orig.y + (orig.h - h);
      }

      el.x = Math.round(x);
      el.y = Math.round(y);
      el.w = Math.round(w);
      el.h = Math.round(h);

      const node = surface.querySelector(`.slide-el[data-el-id="${elId}"]`);
      if (node) {
        node.style.left = `${el.x}px`;
        node.style.top = `${el.y}px`;
        node.style.width = `${el.w}px`;
        node.style.height = `${el.h}px`;
      }
      updateStatusBar();
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (resized) {
        Core.saveDraft(true);
        Core.emit("change", { reason: "el-resize" });
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function startRotateInteraction(elId, surface, startEvent) {
    const el = Core.getElementById(elId);
    const node = surface.querySelector(`.slide-el[data-el-id="${elId}"]`);
    if (!el || !node || el.locked) return;

    const rect = node.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let rotated = false;

    const onMove = (ev) => {
      if (!rotated) {
        Core.pushHistory();
        rotated = true;
      }
      let deg = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      else deg = Math.round(deg);
      if (deg > 180) deg -= 360;
      el.rotation = deg;
      node.style.transform = `rotate(${deg}deg)`;
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (rotated) {
        Core.saveDraft(true);
        Core.emit("change", { reason: "el-rotate" });
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  /* === Модалка формулы LaTeX (с палитрой и пресетами из текстового редактора) === */
  function openFormulaModal(elId = null) {
    editingFormulaId = elId;
    const el = elId ? Core.getElementById(elId) : null;
    const titleEl = document.getElementById("formula-modal-title");
    const latexInp = document.getElementById("formula-latex-input");
    const capInp = document.getElementById("formula-caption-input");
    const sizeInp = document.getElementById("formula-size-input");

    if (titleEl) titleEl.textContent = el ? "Редактировать формулу (LaTeX)" : "Вставить формулу (LaTeX)";
    if (latexInp) latexInp.value = el ? (el.data?.latex || "") : "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}";
    if (capInp) capInp.value = el ? (el.data?.caption || "") : "";
    if (sizeInp) sizeInp.value = el ? String(el.style?.fontSize || 30) : "30";

    renderFormulaSymbolPalette();
    renderSharedPresetsInModal();
    updateFormulaModalPreview();
    document.getElementById("formula-modal")?.classList.remove("hidden");
    setTimeout(() => latexInp?.focus(), 20);
  }

  function updateFormulaModalPreview() {
    const val = document.getElementById("formula-latex-input")?.value || "";
    const box = document.getElementById("formula-preview-box");
    if (!box) return;
    box.innerHTML = val.trim()
      ? (global.SCSLatex ? global.SCSLatex.renderToString(val, true, false) : esc(val))
      : `<span style="font-size:13px;color:var(--text-muted);">Введите выражение LaTeX выше</span>`;
  }

  function renderFormulaSymbolPalette() {
    const tabsEl = document.getElementById("formula-symbol-tabs");
    const gridEl = document.getElementById("formula-symbol-grid");
    if (!tabsEl || !gridEl) return;

    tabsEl.innerHTML = T.SYMBOL_CATEGORIES.map((c, idx) =>
      `<button type="button" class="symbol-tab ${idx === activeFormulaSymCat ? "active" : ""}" data-sym-cat="${idx}">${esc(c.name)}</button>`
    ).join("");
    tabsEl.querySelectorAll("[data-sym-cat]").forEach(btn => {
      btn.addEventListener("click", () => {
        activeFormulaSymCat = Number(btn.dataset.symCat);
        renderFormulaSymbolPalette();
      });
    });

    const items = T.SYMBOL_CATEGORIES[activeFormulaSymCat]?.items || [];
    gridEl.innerHTML = items.map(([label, code]) =>
      `<button type="button" class="symbol-btn" data-code="${esc(code)}" title="${esc(code)}">${esc(label)}</button>`
    ).join("");
    gridEl.querySelectorAll(".symbol-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const inp = document.getElementById("formula-latex-input");
        if (!inp) return;
        const s = inp.selectionStart ?? inp.value.length;
        const e = inp.selectionEnd ?? inp.value.length;
        inp.setRangeText(btn.dataset.code, s, e, "end");
        inp.focus();
        updateFormulaModalPreview();
      });
    });
  }

  function renderSharedPresetsInModal() {
    const wrap = document.getElementById("formula-shared-presets");
    if (!wrap) return;
    const presets = Core.loadSharedPresets();
    const rows = [];
    for (const p of presets) {
      for (const f of p.formulas || []) {
        if (f && f.latex && f.latex.trim()) rows.push({ name: p.name || "Пресет", latex: f.latex.trim() });
      }
    }
    if (!rows.length) {
      wrap.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:6px;">Пресеты из текстового редактора появятся здесь автоматически, когда вы создадите их в «Документе».</div>`;
      return;
    }
    wrap.innerHTML = rows.map((r, i) => `
      <button type="button" class="shared-preset-item" data-preset-idx="${i}">
        <span style="font-size:11px;color:var(--text-muted);">${esc(r.name)}</span>
        <span>${global.SCSLatex ? global.SCSLatex.renderToString(r.latex, false, false) : esc(r.latex)}</span>
      </button>
    `).join("");
    wrap.querySelectorAll("[data-preset-idx]").forEach(btn => {
      btn.addEventListener("click", () => {
        const row = rows[Number(btn.dataset.presetIdx)];
        const inp = document.getElementById("formula-latex-input");
        if (inp && row) {
          inp.value = row.latex;
          updateFormulaModalPreview();
        }
      });
    });
  }

  function applyFormulaModal() {
    const latex = (document.getElementById("formula-latex-input")?.value || "").trim();
    const caption = (document.getElementById("formula-caption-input")?.value || "").trim();
    const fontSize = Math.max(14, Math.min(72, Number(document.getElementById("formula-size-input")?.value) || 30));
    if (!latex) {
      showToast("Введите код LaTeX");
      return;
    }
    if (editingFormulaId) {
      Core.updateElement(editingFormulaId, { data: { latex, caption }, style: { fontSize } });
      showToast("Формула обновлена");
    } else {
      Core.addElement("formula", { data: { latex, caption }, style: { fontSize } });
      showToast("Формула добавлена на слайд");
    }
    closeModal("formula-modal");
  }

  /* === Модалка конструктора графика === */
  function openGraphModal(elId = null) {
    editingGraphId = elId;
    const el = elId ? Core.getElementById(elId) : null;
    const { theme } = Core.getState();
    const d = el?.data || {
      expr: "\\sin(x) + 0.3*x",
      title: "y = sin(x) + 0.3x",
      xmin: -8, xmax: 8, stepX: 2, stepY: 1,
      xLabel: "x", yLabel: "y", showTicks: true, lineColor: theme.graphLine
    };

    document.getElementById("graph-modal-title").textContent = el ? "Редактировать график" : "Вставить график y = f(x)";
    document.getElementById("graph-expr-input").value = d.expr || "";
    document.getElementById("graph-title-input").value = d.title || "";
    document.getElementById("graph-xmin-input").value = String(d.xmin ?? -8);
    document.getElementById("graph-xmax-input").value = String(d.xmax ?? 8);
    document.getElementById("graph-stepx-input").value = String(d.stepX ?? 2);
    document.getElementById("graph-stepy-input").value = String(d.stepY ?? 1);
    document.getElementById("graph-xlabel-input").value = d.xLabel || "x";
    document.getElementById("graph-ylabel-input").value = d.yLabel || "y";
    document.getElementById("graph-color-input").value = toColorHex(d.lineColor || theme.graphLine, theme, "#818cf8");
    document.getElementById("graph-ticks-input").checked = d.showTicks !== false;

    document.getElementById("graph-modal")?.classList.remove("hidden");
    updateGraphModalPreview();
  }

  function readGraphModalData() {
    return {
      expr: (document.getElementById("graph-expr-input")?.value || "").trim(),
      title: (document.getElementById("graph-title-input")?.value || "").trim(),
      xmin: Number(document.getElementById("graph-xmin-input")?.value ?? -8),
      xmax: Number(document.getElementById("graph-xmax-input")?.value ?? 8),
      stepX: Math.max(0.05, Number(document.getElementById("graph-stepx-input")?.value) || 2),
      stepY: Math.max(0.05, Number(document.getElementById("graph-stepy-input")?.value) || 1),
      xLabel: (document.getElementById("graph-xlabel-input")?.value || "x").trim(),
      yLabel: (document.getElementById("graph-ylabel-input")?.value || "y").trim(),
      lineColor: document.getElementById("graph-color-input")?.value || "",
      showTicks: Boolean(document.getElementById("graph-ticks-input")?.checked)
    };
  }

  function updateGraphModalPreview() {
    const canvas = document.getElementById("graph-modal-canvas");
    const { theme } = Core.getState();
    renderGraphToCanvas(canvas, readGraphModalData(), theme, 2);
  }

  function applyGraphModal() {
    const data = readGraphModalData();
    if (!data.expr) return showToast("Введите выражение функции");
    if (editingGraphId) {
      Core.updateElement(editingGraphId, { data });
      showToast("График обновлён");
    } else {
      Core.addElement("graph", { data });
      showToast("График добавлен на слайд");
    }
    closeModal("graph-modal");
  }

  /* === Модалка конструктора таблицы === */
  let modalTableCells = [];

  function openTableModal(elId = null) {
    editingTableId = elId;
    const el = elId ? Core.getElementById(elId) : null;
    modalTableCells = el && Array.isArray(el.data?.cells)
      ? el.data.cells.map(r => [...r])
      : [
          ["Параметр", "Опыт 1", "Опыт 2", "Среднее"],
          ["Время, с", "1.20", "1.24", "1.22"],
          ["Длина, м", "4.50", "4.52", "4.51"],
          ["Погрешность", "±0.02", "±0.02", "±0.02"]
        ];
    document.getElementById("table-modal-title").textContent = el ? "Редактировать таблицу" : "Вставить таблицу";
    document.getElementById("table-rows-input").value = String(modalTableCells.length);
    document.getElementById("table-cols-input").value = String(modalTableCells[0]?.length || 3);
    document.getElementById("table-header-input").checked = el ? el.data?.headerRow !== false : true;
    renderTableModalGrid();
    document.getElementById("table-modal")?.classList.remove("hidden");
  }

  function renderTableModalGrid() {
    const rows = Math.max(1, Math.min(15, Number(document.getElementById("table-rows-input")?.value) || 3));
    const cols = Math.max(1, Math.min(10, Number(document.getElementById("table-cols-input")?.value) || 3));
    while (modalTableCells.length < rows) modalTableCells.push(new Array(cols).fill(""));
    modalTableCells.length = rows;
    modalTableCells.forEach(r => {
      while (r.length < cols) r.push("");
      r.length = cols;
    });

    const wrap = document.getElementById("table-editor-grid");
    if (!wrap) return;
    wrap.innerHTML = `<table><tbody>${modalTableCells.map((r, ri) =>
      `<tr>${r.map((val, ci) =>
        `<td><input type="text" data-r="${ri}" data-c="${ci}" value="${esc(val)}" /></td>`
      ).join("")}</tr>`
    ).join("")}</tbody></table>`;

    wrap.querySelectorAll("input").forEach(inp => {
      inp.addEventListener("input", () => {
        modalTableCells[Number(inp.dataset.r)][Number(inp.dataset.c)] = inp.value;
      });
    });
  }

  function applyTableModal() {
    const headerRow = Boolean(document.getElementById("table-header-input")?.checked);
    const cells = modalTableCells.map(r => [...r]);
    if (editingTableId) {
      Core.updateElement(editingTableId, { data: { cells, headerRow } });
      showToast("Таблица обновлена");
    } else {
      Core.addElement("table", { data: { cells, headerRow } });
      showToast("Таблица добавлена");
    }
    closeModal("table-modal");
  }

  /* === Изображения (загрузка, перетаскивание, вставка Ctrl+V) === */
  let pendingImageTargetId = null;

  function triggerImageUpload(replaceElementId = null) {
    pendingImageTargetId = replaceElementId;
    document.getElementById("slide-image-input")?.click();
  }

  function handleImageFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      showToast("Поддерживаются только изображения (PNG, JPEG, WebP, GIF)");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onload = () => {
        const maxW = 540;
        const maxH = 380;
        const ratio = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
        const w = Math.max(120, Math.round(img.width * ratio));
        const h = Math.max(80, Math.round(img.height * ratio));
        if (pendingImageTargetId) {
          Core.updateElement(pendingImageTargetId, { data: { src: dataUrl, alt: file.name || "Изображение" } });
          pendingImageTargetId = null;
          showToast("Изображение заменено");
        } else {
          Core.addElement("image", {
            x: Math.round((T.SLIDE_WIDTH - w) / 2),
            y: Math.round((T.SLIDE_HEIGHT - h) / 2),
            w, h,
            data: { src: dataUrl, alt: file.name || "Изображение", caption: "" }
          });
          showToast("Изображение добавлено на слайд");
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add("hidden");
  }

  function closeAllDropdowns() {
    document.querySelectorAll(".dropdown-menu").forEach(m => m.classList.add("hidden"));
  }

  function handleInsertAction(type) {
    if (type === "formula") openFormulaModal(null);
    else if (type === "graph") openGraphModal(null);
    else if (type === "table") openTableModal(null);
    else if (type === "image") triggerImageUpload(null);
    else {
      Core.addElement(type);
      showToast(`Добавлен элемент: ${elementTypeLabel(type)}`);
    }
  }

  /* === AI-ассистент для презентаций (использует ../config.js -> API_URL/ai/chat) === */
  async function handleAiSubmit(e) {
    e.preventDefault();
    const input = document.getElementById("ai-input");
    const sendBtn = document.getElementById("ai-send-btn");
    const list = document.getElementById("ai-messages");
    const text = (input?.value || "").trim();
    if (!text || !list) return;

    const userMsg = document.createElement("div");
    userMsg.className = "ai-msg user";
    userMsg.textContent = text;
    list.appendChild(userMsg);

    input.value = "";
    input.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    const replyEl = document.createElement("div");
    replyEl.className = "ai-msg assistant";
    replyEl.textContent = "Думаю...";
    list.appendChild(replyEl);
    list.scrollTop = list.scrollHeight;

    const { deck } = Core.getState();
    const context = `Презентация «${deck.title}» (${deck.slides.length} сл.).\n${Core.getDeckPlainText()}`.slice(0, 12000);

    try {
      const res = await fetch(`${API_URL}/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, context, history: aiHistory })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Ошибка сервера (${res.status})`);
      const replyText = data.reply || "Пустой ответ от модели.";
      replyEl.innerHTML = global.SCSLatex ? global.SCSLatex.renderRichText(replyText) : esc(replyText).replace(/\n/g, "<br>");

      // Кнопки вставки ответа AI прямо на слайд
      const acts = document.createElement("div");
      acts.className = "ai-msg-actions";
      const btnText = document.createElement("button");
      btnText.type = "button";
      btnText.className = "flat-btn sm accent-outline";
      btnText.textContent = "+ На слайд";
      btnText.addEventListener("click", () => {
        Core.addElement("text", { x: 80, y: 120, w: 800, h: 280, data: { text: replyText.slice(0, 900) } });
        showToast("Текст AI вставлен на слайд");
      });
      const btnSlide = document.createElement("button");
      btnSlide.type = "button";
      btnSlide.className = "flat-btn sm";
      btnSlide.textContent = "+ Новый слайд";
      btnSlide.addEventListener("click", () => {
        Core.addSlide("title-body");
        const s = Core.getActiveSlide();
        const bodyEl = s?.elements.find(el => el.data?.role === "body");
        if (bodyEl) Core.updateElement(bodyEl.id, { data: { text: replyText.slice(0, 900) } });
        showToast("Создан слайд из ответа AI");
      });
      acts.appendChild(btnText);
      acts.appendChild(btnSlide);
      replyEl.appendChild(acts);

      aiHistory.push({ role: "user", text });
      aiHistory.push({ role: "model", text: replyText });
    } catch (err) {
      replyEl.textContent = `Ошибка AI: ${err.message}`;
    } finally {
      input.disabled = false;
      if (sendBtn) sendBtn.disabled = false;
      input.focus();
      list.scrollTop = list.scrollHeight;
    }
  }

  /* === Горячие клавиши === */
  function bindKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
      // Если открыт режим показа — им управляет slides-present.js
      if (!document.getElementById("present-overlay")?.classList.contains("hidden")) return;

      const tag = (document.activeElement?.tagName || "").toLowerCase();
      const isTyping = tag === "input" || tag === "textarea" || tag === "select" || document.activeElement?.isContentEditable;

      if (e.key === "F5") {
        e.preventDefault();
        if (global.SCSSlidesPresent) {
          global.SCSSlidesPresent.start(e.shiftKey ? Core.getActiveSlideIndex() : 0);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        Core.saveDraft(false);
        return;
      }

      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) Core.redo();
        else Core.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        Core.redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        Core.duplicateSelectedElements();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
        if (Core.copySelected() > 0) showToast("Скопировано");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
        Core.pasteClipboard();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        Core.selectAllOnSlide();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (Core.getSelectedElements().length) {
          e.preventDefault();
          Core.deleteSelectedElements();
        }
      } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        const sel = Core.getSelectedElements().filter(el => !el.locked);
        if (!sel.length) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : (e.key === "ArrowRight" ? step : 0);
        const dy = e.key === "ArrowUp" ? -step : (e.key === "ArrowDown" ? step : 0);
        Core.updateElementsBatch(
          sel.map(el => ({ id: el.id, patch: { x: el.x + dx, y: el.y + dy } })),
          { coalesceKey: `nudge-${e.key}` }
        );
      } else if (e.key === "Escape") {
        closeAllDropdowns();
        Core.clearSelection();
      }
    });

    // Вставка изображения из буфера обмена Ctrl+V
    document.addEventListener("paste", (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleImageFile(file);
            return;
          }
        }
      }
    });
  }

  /* === Инициализация UI и подписок === */
  function initUI() {
    // Синхронизация светлой/тёмной темы интерфейса с index.html и editor.html
    document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light");

    // Заполнение выпадающего списка макетов в «+ Слайд»
    const addSlideMenu = document.getElementById("add-slide-dropdown");
    if (addSlideMenu) {
      addSlideMenu.innerHTML = T.LAYOUTS.map(l =>
        `<button type="button" data-add-layout="${l.id}"><span>${esc(l.name)}</span></button>`
      ).join("");
      addSlideMenu.querySelectorAll("[data-add-layout]").forEach(btn => {
        btn.addEventListener("click", () => {
          Core.addSlide(btn.dataset.addLayout);
          closeAllDropdowns();
        });
      });
    }

    // Шапка: название и тег
    document.getElementById("deck-title-input")?.addEventListener("input", e => Core.setTitle(e.target.value));
    document.getElementById("deck-tag-input")?.addEventListener("input", e => Core.setTag(e.target.value));

    // Приватность
    document.getElementById("deck-privacy-btn")?.addEventListener("click", () => {
      const isPriv = Core.togglePrivacy();
      showToast(isPriv ? "Презентация приватная (видна только в профиле)" : "Презентация публичная (видна в недавних и архиве)");
    });

    // Переключение AI и Заметок
    document.getElementById("toggle-ai-btn")?.addEventListener("click", () => {
      const ai = document.getElementById("ai-sidebar");
      const btn = document.getElementById("toggle-ai-btn");
      const nextHidden = !ai.classList.contains("hidden");
      ai.classList.toggle("hidden", nextHidden);
      btn.classList.toggle("is-active", !nextHidden);
      applyStageScale();
    });
    document.getElementById("close-ai-btn")?.addEventListener("click", () => {
      document.getElementById("ai-sidebar")?.classList.add("hidden");
      document.getElementById("toggle-ai-btn")?.classList.remove("is-active");
      applyStageScale();
    });
    document.getElementById("toggle-notes-btn")?.addEventListener("click", () => {
      const bar = document.getElementById("notes-bar");
      const btn = document.getElementById("toggle-notes-btn");
      const nextHidden = !bar.classList.contains("hidden");
      bar.classList.toggle("hidden", nextHidden);
      btn.classList.toggle("is-active", !nextHidden);
      applyStageScale();
    });

    // Заметки докладчика
    document.getElementById("slide-notes-input")?.addEventListener("input", (e) => {
      const slide = Core.getActiveSlide();
      if (slide) Core.updateSlideProps(slide.id, { notes: e.target.value }, `notes-${slide.id}`);
    });

    // Кнопки выпадающих меню
    const bindDropdown = (btnId, menuId) => {
      document.getElementById(btnId)?.addEventListener("click", (e) => {
        e.stopPropagation();
        const menu = document.getElementById(menuId);
        const wasHidden = menu.classList.contains("hidden");
        closeAllDropdowns();
        if (wasHidden) menu.classList.remove("hidden");
      });
    };
    bindDropdown("export-menu-btn", "export-dropdown");
    bindDropdown("save-menu-btn", "save-dropdown");
    bindDropdown("btn-add-slide-menu", "add-slide-dropdown");

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".dropdown-wrap")) closeAllDropdowns();
    });

    // Кнопка Сохранить
    document.getElementById("save-main-btn")?.addEventListener("click", () => {
      const rec = Core.saveToProfile(null, false, false);
      if (!rec) Core.saveDraft(false);
    });

    // Действия выпадающих меню сохранения и экспорта
    document.querySelectorAll("[data-action]").forEach(btn => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.action;
        closeAllDropdowns();
        if (act === "save-draft") Core.saveDraft(false);
        else if (act === "save-profile-public") Core.saveToProfile(false, false, false);
        else if (act === "save-profile-private") Core.saveToProfile(true, false, false);
        else if (act === "save-profile-new") Core.saveToProfile(null, true, false);
        else if (act === "new-deck") {
          if (confirm("Создать новую пустую презентацию? Несохранённые в профиль изменения будут заменены.")) {
            Core.createNewDeck();
            showToast("Создана новая презентация");
          }
        } else if (act === "export-json") global.SCSSlidesIO?.exportJSON();
        else if (act === "import-json") document.getElementById("slide-json-input")?.click();
        else if (act === "export-pdf") global.SCSSlidesIO?.exportPDF();
        else if (act === "export-pptx") global.SCSSlidesIO?.exportPPTX();
        else if (act === "export-png") global.SCSSlidesIO?.exportCurrentSlidePNG();
      });
    });

    // Показ презентации
    document.getElementById("start-present-btn")?.addEventListener("click", (e) => {
      global.SCSSlidesPresent?.start(e.shiftKey ? Core.getActiveSlideIndex() : 0);
    });

    // Лента инструментов
    document.getElementById("btn-undo")?.addEventListener("click", () => Core.undo());
    document.getElementById("btn-redo")?.addEventListener("click", () => Core.redo());
    document.getElementById("btn-quick-add-slide")?.addEventListener("click", () => Core.addSlide("title-body"));
    document.getElementById("btn-dup-el")?.addEventListener("click", () => Core.duplicateSelectedElements());
    document.getElementById("btn-del-el")?.addEventListener("click", () => Core.deleteSelectedElements());
    document.getElementById("btn-snap-toggle")?.addEventListener("click", (e) => {
      snapEnabled = !snapEnabled;
      e.currentTarget.classList.toggle("active", snapEnabled);
      showToast(snapEnabled ? "Магнитные направляющие включены" : "Магнитные направляющие выключены");
    });

    document.getElementById("btn-zoom-in")?.addEventListener("click", () => {
      zoomMode = Math.min(2, Number((currentScale + 0.15).toFixed(2)));
      applyStageScale();
    });
    document.getElementById("btn-zoom-out")?.addEventListener("click", () => {
      zoomMode = Math.max(0.3, Number((currentScale - 0.15).toFixed(2)));
      applyStageScale();
    });
    document.getElementById("btn-zoom-fit")?.addEventListener("click", () => {
      zoomMode = "fit";
      applyStageScale();
    });

    document.querySelectorAll("[data-insert]").forEach(btn => {
      btn.addEventListener("click", () => handleInsertAction(btn.dataset.insert));
    });

    // Вкладки инспектора
    document.querySelectorAll("#inspector-tabs .inspector-tab").forEach(btn => {
      btn.addEventListener("click", () => {
        inspectorTab = btn.dataset.tab;
        renderInspector();
      });
    });

    // Файлы изображений и JSON
    document.getElementById("slide-image-input")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) handleImageFile(f);
      e.target.value = "";
    });
    document.getElementById("slide-json-input")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) global.SCSSlidesIO?.importJSONFile(f);
      e.target.value = "";
    });

    // Drag-and-drop файла изображения прямо на область холста
    const vp = document.getElementById("stage-viewport");
    if (vp) {
      vp.addEventListener("dragover", (e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          vp.classList.add("drop-active");
        }
      });
      vp.addEventListener("dragleave", () => vp.classList.remove("drop-active"));
      vp.addEventListener("drop", (e) => {
        vp.classList.remove("drop-active");
        const file = e.dataTransfer?.files?.[0];
        if (file && file.type.startsWith("image/")) {
          e.preventDefault();
          handleImageFile(file);
        }
      });
      if (typeof ResizeObserver === "function") {
        new ResizeObserver(() => applyStageScale()).observe(vp);
      }
      window.addEventListener("resize", applyStageScale);
    }

    // Модалки: закрытие
    document.querySelectorAll("[data-close-modal]").forEach(btn => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach(bd => {
      bd.addEventListener("click", (e) => { if (e.target === bd) bd.classList.add("hidden"); });
    });

    // Модалка формулы
    document.getElementById("formula-latex-input")?.addEventListener("input", updateFormulaModalPreview);
    document.getElementById("formula-modal-apply")?.addEventListener("click", applyFormulaModal);

    // Модалка графика
    ["graph-expr-input", "graph-title-input", "graph-xmin-input", "graph-xmax-input", "graph-stepx-input", "graph-stepy-input", "graph-xlabel-input", "graph-ylabel-input", "graph-color-input", "graph-ticks-input"]
      .forEach(id => document.getElementById(id)?.addEventListener("input", updateGraphModalPreview));
    document.querySelectorAll("#graph-quick-chips [data-expr]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.getElementById("graph-expr-input").value = btn.dataset.expr;
        document.getElementById("graph-title-input").value = `y = ${btn.textContent}`;
        updateGraphModalPreview();
      });
    });
    document.getElementById("graph-modal-apply")?.addEventListener("click", applyGraphModal);

    // Модалка таблицы
    document.getElementById("table-rows-input")?.addEventListener("input", renderTableModalGrid);
    document.getElementById("table-cols-input")?.addEventListener("input", renderTableModalGrid);
    document.getElementById("table-modal-apply")?.addEventListener("click", applyTableModal);

    // AI форма
    document.getElementById("ai-form")?.addEventListener("submit", handleAiSubmit);

    // Подписки на Core
    Core.on("change", (payload) => {
      if (payload?.slideOnly) {
        renderNotesBar();
        return;
      }
      renderHeaderMeta();
      renderStage();
      renderFilmstrip();
      renderNotesBar();
      renderInspector();
    });
    Core.on("selection", () => {
      renderStage();
      renderInspector();
    });
    Core.on("meta", () => renderHeaderMeta());
    Core.on("history", () => updateToolbarButtons());
    Core.on("privacy", () => renderHeaderMeta());
    Core.on("saved", (info) => {
      const saveEl = document.getElementById("status-save-info");
      const timeStr = new Date(info.at || Date.now()).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      if (saveEl) saveEl.textContent = info.mode === "profile" ? `Сохранено в профиль (${timeStr})` : `Сохранено (${timeStr})`;
      if (info.mode === "draft") showToast("Черновик сохранён");
      if (info.mode === "profile") {
        showToast(info.record?.isPrivate
          ? `Сохранено в профиль приватно («${info.record.title}»)`
          : `Опубликовано в профиле («${info.record?.title || "Презентация"}»)`);
      }
    });
    Core.on("error", (err) => showToast(err.message || "Ошибка"));

    bindKeyboardShortcuts();

    // Старт загрузки данных
    Core.initFromStorageOrUrl();
  }

  document.addEventListener("DOMContentLoaded", initUI);

  global.SCSSlidesCanvas = {
    renderSlideToDom,
    renderGraphToCanvas,
    renderRichSlideText,
    showToast
  };
})(window);
