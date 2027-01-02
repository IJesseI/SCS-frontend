/* SCS Presentations — Холст (произвольный размер слайда), лента с вкладками как в editor.html, инспектор, Drag/Resize/Snap, GeoGebra, AI */
(function (global) {
  const T = global.SCSSlidesThemes;
  const Core = global.SCSSlidesCore;

  let activeRibbonTab = "text"; // text | styles | tables | insert | calc | slide
  let inspectorTab = "props";   // props | layouts | themes | layers
  let zoomMode = "fit";         // "fit" | number
  let currentScale = 1;
  let snapEnabled = true;
  let editingElementId = null;
  let editingFormulaId = null;
  let editingGraphId = null;
  let editingTableId = null;
  let activeFormulaSymCat = 0;
  let dragSlideIndex = null;
  let formatPainterStyle = null;
  let aiHistory = [];
  let toastTimer = null;
  let activeThumbTimer = null;

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2700);
  }

  /* === Форматированный текст с инлайн-LaTeX ($...$), ссылками, жирным/курсивом и списками === */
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
    const pushHtml = (html) => {
      blocks.push(html);
      return `\u0000M${blocks.length - 1}\u0000`;
    };

    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, e) =>
      pushHtml(global.SCSLatex ? global.SCSLatex.renderToString(e, true, false) : `<code>${esc(e)}</code>`)
    );
    text = text.replace(/\$([^$\n]+?)\$/g, (_, e) =>
      pushHtml(global.SCSLatex ? global.SCSLatex.renderToString(e, false, false) : `<code>${esc(e)}</code>`)
    );
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, lbl, url) =>
      pushHtml(`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="color:var(--slide-accent,#6366f1);text-decoration:underline;">${esc(lbl)}</a>`)
    );
    text = esc(text)
      .replace(/`([^`]+)`/g, `<code style="font-family:'JetBrains Mono',monospace;font-size:0.88em;padding:1px 4px;background:rgba(148,163,184,0.18);">$1</code>`)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

    return text.replace(/\u0000M(\d+)\u0000/g, (_, idx) => blocks[Number(idx)]);
  }

  function renderGraphToCanvas(canvas, data, theme, dprOverride) {
    if (global.SCSGraph && typeof global.SCSGraph.renderToCanvas === "function") {
      return global.SCSGraph.renderToCanvas(canvas, data, theme, dprOverride);
    }
  }

  function hexToRgba(colorStr, alpha = 1) {
    const a = Math.max(0, Math.min(1, Number(alpha ?? 1)));
    const s = String(colorStr || "#000000").trim();
    const m6 = s.match(/^#([0-9a-fA-F]{6})$/);
    if (m6) {
      const r = parseInt(m6[1].slice(0, 2), 16);
      const g = parseInt(m6[1].slice(2, 4), 16);
      const b = parseInt(m6[1].slice(4, 6), 16);
      return `rgba(${r},${g},${b},${a.toFixed(2)})`;
    }
    const m3 = s.match(/^#([0-9a-fA-F]{3})$/);
    if (m3) {
      const r = parseInt(m3[1][0] + m3[1][0], 16);
      const g = parseInt(m3[1][1] + m3[1][1], 16);
      const b = parseInt(m3[1][2] + m3[1][2], 16);
      return `rgba(${r},${g},${b},${a.toFixed(2)})`;
    }
    return s;
  }

  function applyElementVisualEffects(node, el, theme, resolvedBg) {
    const st = el.style || {};
    const filters = [];
    const blurPx = Math.max(0, Math.min(24, Number(st.blurPx || 0)));
    if (blurPx > 0) filters.push(`blur(${blurPx}px)`);

    if (st.shadowEnabled) {
      const sx = Number(st.shadowX ?? 0);
      const sy = Number(st.shadowY ?? 8);
      const sb = Math.max(0, Number(st.shadowBlur ?? 18));
      const rgba = hexToRgba(st.shadowColor || "#000000", st.shadowOpacity ?? 0.45);
      const isClippedImage = el.type === "image" && st.clipShape && st.clipShape !== "none" && st.clipShape !== "frame";
      if (el.type === "shape" || isClippedImage) {
        filters.push(`drop-shadow(${sx}px ${sy}px ${sb}px ${rgba})`);
      } else if (el.type === "text" && (!resolvedBg || resolvedBg === "transparent") && !st.gradEnabled) {
        node.style.textShadow = `${sx}px ${sy}px ${sb}px ${rgba}`;
      } else {
        node.style.boxShadow = `${sx}px ${sy}px ${sb}px ${rgba}`;
      }
    }

    if (filters.length) node.style.filter = filters.join(" ");

    const backdropBlur = Math.max(0, Math.min(28, Number(st.backdropBlurPx || 0)));
    if (backdropBlur > 0) {
      node.style.backdropFilter = `blur(${backdropBlur}px)`;
      node.style.webkitBackdropFilter = `blur(${backdropBlur}px)`;
    }
  }

  async function pickColorWithEyedropper(onPicked, fallbackColorInput = null) {
    if (typeof global.EyeDropper === "function") {
      try {
        const dropper = new global.EyeDropper();
        const result = await dropper.open();
        if (result && result.sRGBHex) {
          const hex = result.sRGBHex.toLowerCase();
          if (typeof onPicked === "function") onPicked(hex);
          try { await navigator.clipboard?.writeText?.(hex); } catch {}
          showToast(`Пипетка: выбран цвет ${hex}`);
          return hex;
        }
      } catch (err) {
        if (err && err.name === "AbortError") return null;
      }
    } else {
      showToast("Пипетка поддерживается в Chrome / Edge — открыта палитра цвета");
      if (fallbackColorInput && typeof fallbackColorInput.click === "function") {
        fallbackColorInput.click();
      }
    }
    return null;
  }

  /* === Единый DOM-рендерер слайда с поддержкой индивидуальных размеров W×H, Мастера слайдов и эффектов === */
  function renderSlideToDom(slide, themeIn, opts = {}) {
    const interactive = Boolean(opts.interactive);
    const selectedSet = new Set(opts.selectedIds || []);
    const editingId = opts.editingId || null;
    const size = opts.size || Core.getSlideSize(slide);
    const { deck } = Core.getState();
    const master = !opts.skipMaster && deck?.master?.enabled ? deck.master : null;
    const theme = master && Core.getEffectiveTheme ? Core.getEffectiveTheme(deck) : themeIn;
    const sIdx = deck ? deck.slides.findIndex(s => s.id === slide.id) : -1;
    const hideMasterDecor = Boolean(master && master.hideOnFirst && sIdx === 0);

    const surface = document.createElement("div");
    surface.className = "slide-surface" + (interactive ? " is-interactive" : "");
    surface.style.width = `${size.width}px`;
    surface.style.height = `${size.height}px`;
    surface.style.setProperty("--slide-accent", theme.accent);
    surface.style.background = slide.background || theme.bgGradient || theme.bg;
    surface.style.color = theme.text;
    surface.style.fontFamily = theme.bodyFont;

    // Декоративные полосы и логотип Мастера слайдов
    if (master && !hideMasterDecor) {
      if (master.topBarHeight > 0) {
        const bar = document.createElement("div");
        bar.className = "slide-master-bar-top";
        bar.style.height = `${master.topBarHeight}px`;
        bar.style.background = theme.accent;
        surface.appendChild(bar);
      }
      if (master.bottomBarHeight > 0) {
        const bar = document.createElement("div");
        bar.className = "slide-master-bar-bottom";
        bar.style.height = `${master.bottomBarHeight}px`;
        bar.style.background = theme.accent;
        surface.appendChild(bar);
      }
      if (master.logoSrc) {
        const logo = document.createElement("img");
        logo.className = "slide-master-logo";
        logo.src = master.logoSrc;
        logo.alt = "Логотип";
        logo.style.width = `${master.logoWidth || 110}px`;
        logo.style.opacity = String(master.logoOpacity ?? 0.9);
        const padX = 28;
        const padTop = Math.max(20, (master.topBarHeight || 0) + 14);
        const padBot = Math.max(20, (master.bottomBarHeight || 0) + 14);
        if (master.logoPos === "top-left") { logo.style.top = `${padTop}px`; logo.style.left = `${padX}px`; }
        else if (master.logoPos === "bottom-left") { logo.style.bottom = `${padBot}px`; logo.style.left = `${padX}px`; }
        else if (master.logoPos === "bottom-right") { logo.style.bottom = `${padBot}px`; logo.style.right = `${padX}px`; }
        else { logo.style.top = `${padTop}px`; logo.style.right = `${padX}px`; }
        surface.appendChild(logo);
      }
    }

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
      if (el.groupId) node.dataset.groupId = el.groupId;

      node.style.left = `${el.x}px`;
      node.style.top = `${el.y}px`;
      node.style.width = `${el.w}px`;
      node.style.height = `${el.h}px`;
      node.style.zIndex = String(el.zIndex || 1);
      node.style.opacity = String(el.opacity ?? 1);
      node.style.setProperty("--el-op", String(el.opacity ?? 1));
      node.style.setProperty("--el-rot", `${el.rotation || 0}deg`);
      if (el.rotation) node.style.transform = `rotate(${el.rotation}deg)`;

      // Номер шага анимации на холсте (только в режиме редактора)
      if (interactive && el.animation && el.animation.type && el.animation.type !== "none") {
        const meta = T.getElementAnimationMeta?.(el.animation.type);
        const badge = document.createElement("div");
        badge.className = `el-anim-badge kind-${meta?.kind || "entrance"}`;
        badge.textContent = String(el.animation.order || 1);
        badge.title = `Анимация #${el.animation.order || 1}: ${meta?.label || el.animation.type}`;
        node.appendChild(badge);
      }

      const st = el.style || {};
      let resolvedBgForEffects = "transparent";

      if (el.type === "text") {
        const bg = T.resolveThemeColor(st.bgColor, theme, "transparent");
        const bd = T.resolveThemeColor(st.borderColor, theme, "transparent");
        const col = T.resolveThemeColor(st.color, theme, theme.text);
        resolvedBgForEffects = bg;
        if (st.gradEnabled) {
          const c1 = bg && bg !== "transparent" ? bg : theme.surface;
          const c2 = st.gradColor2 || theme.accent;
          node.style.background = `linear-gradient(${Number(st.gradAngle ?? 135)}deg, ${c1}, ${c2})`;
        } else {
          node.style.background = bg;
        }
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";
        if (st.paddingTop !== undefined || st.paddingLeft !== undefined || st.paddingRight !== undefined || st.paddingBottom !== undefined) {
          const basePad = Number(st.padding ?? 0);
          node.style.padding = `${Number(st.paddingTop ?? basePad)}px ${Number(st.paddingRight ?? basePad)}px ${Number(st.paddingBottom ?? basePad)}px ${Number(st.paddingLeft ?? basePad)}px`;
        } else {
          node.style.padding = `${Number(st.padding ?? 10)}px`;
        }
        node.style.color = col;
        let ff = st.fontFamily || theme.bodyFont;
        if (master && master.headingFont && el.data?.role === "title") ff = master.headingFont;
        else if (master && master.bodyFont && (el.data?.role === "body" || el.data?.role === "subtitle")) ff = master.bodyFont;
        node.style.fontFamily = ff;
        node.style.fontSize = `${Number(st.fontSize || 28)}px`;
        node.style.fontWeight = String(st.fontWeight || 400);
        node.style.fontStyle = st.fontStyle || "normal";
        node.style.textDecoration = st.textDecoration || "none";
        node.style.textAlign = st.textAlign || "left";
        node.style.lineHeight = String(st.lineHeight || 1.35);
        if (st.letterSpacing) node.style.letterSpacing = `${Number(st.letterSpacing)}px`;
        const vAlignCss = st.verticalAlign === "middle" ? "center" : (st.verticalAlign === "bottom" ? "flex-end" : "flex-start");
        node.style.setProperty("--txt-valign", vAlignCss);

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
          if (el.data?.plainText) {
            const rawLines = String(el.data?.text || "").split("\n");
            content.innerHTML = rawLines.map(line => (line === "" ? "<br>" : `<div>${esc(line)}</div>`)).join("");
          } else {
            content.innerHTML = renderRichSlideText(el.data?.text || "");
          }
          node.appendChild(content);
        }
      } else if (el.type === "formula") {
        const bg = T.resolveThemeColor(st.bgColor, theme, "transparent");
        const bd = T.resolveThemeColor(st.borderColor, theme, "transparent");
        const col = T.resolveThemeColor(st.color, theme, theme.text);
        const effBg = bg === "surface" ? "transparent" : bg;
        resolvedBgForEffects = effBg;
        if (st.gradEnabled) {
          node.style.background = `linear-gradient(${Number(st.gradAngle ?? 135)}deg, ${effBg !== "transparent" ? effBg : theme.surface}, ${st.gradColor2 || theme.accent})`;
        } else {
          node.style.background = effBg;
        }
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";
        node.style.padding = `${Number(st.padding ?? 8)}px`;
        node.style.color = col;

        const box = document.createElement("div");
        box.className = "el-formula-box";
        const renderWrap = document.createElement("div");
        renderWrap.className = "el-formula-render";
        renderWrap.style.fontSize = `${Number(st.fontSize || 38)}px`;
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
        resolvedBgForEffects = bg;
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
          headerH = 28;
        }
        const canvas = document.createElement("canvas");
        canvas.className = "el-graph-canvas";
        canvas.setAttribute("width", String(Math.max(80, Math.round(el.w))));
        canvas.setAttribute("height", String(Math.max(60, Math.round(el.h - headerH))));
        renderGraphToCanvas(canvas, el.data, theme, opts.graphDpr || 2);
        box.appendChild(canvas);
        node.appendChild(box);
      } else if (el.type === "chart") {
        const bg = T.resolveThemeColor(st.bgColor, theme, theme.graphBg);
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.border);
        resolvedBgForEffects = bg;
        node.style.background = bg;
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";

        const box = document.createElement("div");
        box.className = "el-graph-box";
        const canvas = document.createElement("canvas");
        canvas.className = "el-graph-canvas";
        canvas.setAttribute("width", String(Math.max(180, Math.round(el.w))));
        canvas.setAttribute("height", String(Math.max(140, Math.round(el.h))));
        global.SCSSlidesCharts?.renderChartToCanvas?.(canvas, el.data, theme, opts.graphDpr || 2);
        box.appendChild(canvas);
        node.appendChild(box);
      } else if (el.type === "embed") {
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.accent);
        const bg = T.resolveThemeColor(st.bgColor, theme, theme.surface);
        resolvedBgForEffects = bg;
        node.style.background = bg;
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";
        node.dataset.embedUrl = el.data?.url || "https://www.geogebra.org/classic";

        const box = document.createElement("div");
        box.className = "el-embed-box";
        const bar = document.createElement("div");
        bar.className = "el-embed-bar";
        const hint = interactive
          ? (isEditing ? "Интерактивный режим · Esc — выйти" : "Тяните за эту полосу · 2× клик — интерактив")
          : "";
        bar.innerHTML = `<span>${esc(el.data?.title || "GeoGebra")}</span><span style="font-size:10.5px;opacity:0.75;">${hint}</span>`;
        box.appendChild(bar);

        if (opts.thumb || opts.externalEmbeds) {
          const ph = document.createElement("div");
          ph.className = "el-embed-placeholder";
          ph.textContent = el.data?.title || "GeoGebra";
          box.appendChild(ph);
        } else {
          const iframe = document.createElement("iframe");
          iframe.className = "el-embed-iframe";
          iframe.src = el.data?.url || "https://www.geogebra.org/classic";
          iframe.loading = "lazy";
          iframe.setAttribute("allowfullscreen", "true");
          if (interactive && !isEditing) {
            iframe.style.pointerEvents = "none";
          }
          box.appendChild(iframe);
        }
        node.appendChild(box);
      } else if (el.type === "axis") {
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.border);
        const bg = T.resolveThemeColor(st.bgColor, theme, theme.graphBg);
        resolvedBgForEffects = bg;
        node.style.background = bg;
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";
        const box = document.createElement("div");
        box.className = "el-axis-box";
        box.innerHTML = global.SCSSlidesTools?.buildAxisSvgString?.(el.data, theme) || "";
        node.appendChild(box);
      } else if (el.type === "image") {
        const bd = T.resolveThemeColor(st.borderColor, theme, theme.border);
        const clipMeta = T.getImageClipMeta ? T.getImageClipMeta(st.clipShape || "none") : { id: "none" };
        node.style.background = T.resolveThemeColor(st.bgColor, theme, "transparent");
        node.style.border = (!clipMeta.clipPath && !clipMeta.isFrame && st.borderWidth) ? `${st.borderWidth}px solid ${bd}` : "none";

        const box = document.createElement("div");
        box.className = "el-image-box";
        if (el.data?.src) {
          const clipWrap = document.createElement("div");
          clipWrap.className = "el-image-clip-wrap" + (clipMeta.isFrame ? " el-image-frame-polaroid" : "");
          if (clipMeta.clipPath) {
            clipWrap.style.clipPath = clipMeta.clipPath;
            clipWrap.style.webkitClipPath = clipMeta.clipPath;
          }
          if (clipMeta.borderRadius) {
            clipWrap.style.borderRadius = clipMeta.borderRadius;
          }

          const img = document.createElement("img");
          img.src = el.data.src;
          img.alt = el.data.alt || "";
          img.style.objectFit = clipMeta.id !== "none" ? "cover" : (st.objectFit || "contain");
          const posX = Number(st.cropPosX ?? 50);
          const posY = Number(st.cropPosY ?? 50);
          const zoom = Math.max(100, Math.min(250, Number(st.cropZoom ?? 100)));
          img.style.objectPosition = `${posX}% ${posY}%`;
          if (zoom > 100) {
            img.style.transform = `scale(${(zoom / 100).toFixed(2)})`;
            img.style.transformOrigin = `${posX}% ${posY}%`;
          }
          clipWrap.appendChild(img);
          box.appendChild(clipWrap);

          if (el.data.caption) {
            const cap = document.createElement("div");
            cap.className = "el-image-caption";
            cap.textContent = el.data.caption;
            box.appendChild(cap);
          }
        } else {
          const ph = document.createElement("div");
          ph.className = "el-image-placeholder";
          ph.textContent = "Двойной клик — вставить изображение";
          box.appendChild(ph);
        }
        node.appendChild(box);
      } else if (el.type === "shape") {
        const col = T.resolveThemeColor(st.color, theme, theme.text);
        const fill = T.resolveThemeColor(st.fillColor, theme, theme.accentSoft);
        const stroke = T.resolveThemeColor(st.strokeColor, theme, theme.accent);
        const sw = Number(st.strokeWidth ?? 2);
        const gradOpts = st.gradEnabled
          ? { enabled: true, id: el.id, color1: fill === "transparent" ? theme.accent : fill, color2: st.gradColor2 || theme.accent, angle: Number(st.gradAngle ?? 135) }
          : null;
        node.style.color = col;
        node.style.fontSize = `${Number(st.fontSize || 22)}px`;
        node.style.fontWeight = String(st.fontWeight || 600);
        const box = document.createElement("div");
        box.className = "el-shape-box";
        const shapeOpts = { borderRadius: st.borderRadius, lineMeta: el.data?.lineMeta };
        box.innerHTML = T.buildShapeSvg(el.data?.shapeKind || "rect", el.w, el.h, fill, stroke, sw, gradOpts, shapeOpts);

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
        node.style.fontSize = `${Number(st.fontSize || 20)}px`;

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
                const nextCells = (el.data.cells || []).map(r => [...r]);
                if (!nextCells[rIdx]) return;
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
        resolvedBgForEffects = bg;
        if (st.gradEnabled) {
          node.style.background = `linear-gradient(${Number(st.gradAngle ?? 135)}deg, ${bg}, ${st.gradColor2 || theme.surface})`;
        } else {
          node.style.background = bg;
        }
        node.style.border = st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none";
        node.style.padding = `${Number(st.padding ?? 18)}px`;
        node.style.color = st.color || "#e2e8f0";
        node.style.fontSize = `${Number(st.fontSize || 20)}px`;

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

      applyElementVisualEffects(node, el, theme, resolvedBgForEffects);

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
        rot.title = "Повернуть (Shift — шаг 15°)";
        node.appendChild(stem);
        node.appendChild(rot);
      }

      surface.appendChild(node);
    }

    // Визуальная пунктирная рамка вокруг выделенных групп объектов
    if (interactive && selectedSet.size >= 2) {
      const groupedBuckets = new Map();
      for (const el of sorted) {
        if (selectedSet.has(el.id) && el.groupId) {
          if (!groupedBuckets.has(el.groupId)) groupedBuckets.set(el.groupId, []);
          groupedBuckets.get(el.groupId).push(el);
        }
      }
      for (const [, members] of groupedBuckets.entries()) {
        if (members.length < 2) continue;
        const minX = Math.min(...members.map(m => m.x));
        const minY = Math.min(...members.map(m => m.y));
        const maxX = Math.max(...members.map(m => m.x + m.w));
        const maxY = Math.max(...members.map(m => m.y + m.h));
        const gBox = document.createElement("div");
        gBox.className = "group-selection-box";
        gBox.style.left = `${minX - 6}px`;
        gBox.style.top = `${minY - 6}px`;
        gBox.style.width = `${(maxX - minX) + 12}px`;
        gBox.style.height = `${(maxY - minY) + 12}px`;
        const badge = document.createElement("span");
        badge.className = "group-selection-badge";
        badge.textContent = `Группа (${members.length})`;
        gBox.appendChild(badge);
        surface.appendChild(gBox);
      }
    }

      if (deck) {
        const sIdx = deck.slides.findIndex(s => s.id === slide.id);
        const total = deck.slides.length;
        const hf = deck.hfConfig || {
          headerEnabled: Boolean(deck.headerText),
          headerLine: false,
          headerLeft: deck.headerText || "",
          headerCenter: "",
          headerRight: "",
          footerEnabled: Boolean(deck.footerText),
          footerLine: false,
          footerLeft: deck.footerText || "",
          footerCenter: "",
          footerRight: "",
          hideOnFirst: false
        };
        const hiddenOnThisSlide = Boolean(hf.hideOnFirst && sIdx === 0);
        const mutedCol = theme.muted || theme.text;
        const lineCol = theme.border || "rgba(148,163,184,0.3)";

        if (!hiddenOnThisSlide && hf.headerEnabled && (hf.headerLeft || hf.headerCenter || hf.headerRight)) {
          const hdr = document.createElement("div");
          hdr.style.cssText = `position:absolute;top:12px;left:36px;right:36px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;align-items:center;font-size:13px;opacity:0.72;color:${mutedCol};pointer-events:none;z-index:2;${hf.headerLine ? `padding-bottom:6px;border-bottom:1px solid ${lineCol};` : ""}`;
          hdr.innerHTML = `<span style="text-align:left;">${esc(hf.headerLeft || "")}</span><span style="text-align:center;">${esc(hf.headerCenter || "")}</span><span style="text-align:right;">${esc(hf.headerRight || "")}</span>`;
          surface.appendChild(hdr);
        }

        if (!hiddenOnThisSlide && hf.footerEnabled && (hf.footerLeft || hf.footerCenter || hf.footerRight)) {
          const ftr = document.createElement("div");
          ftr.style.cssText = `position:absolute;bottom:12px;left:36px;right:36px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;align-items:center;font-size:13px;opacity:0.72;color:${mutedCol};pointer-events:none;z-index:2;${hf.footerLine ? `padding-top:6px;border-top:1px solid ${lineCol};` : ""}`;
          ftr.innerHTML = `<span style="text-align:left;">${esc(hf.footerLeft || "")}</span><span style="text-align:center;">${esc(hf.footerCenter || "")}</span><span style="text-align:right;">${esc(hf.footerRight || "")}</span>`;
          surface.appendChild(ftr);
        }

        if (!hiddenOnThisSlide && deck.showSlideNumbers && sIdx >= 0) {
          const n = sIdx + 1;
          const fmt = deck.slideNumberFormat || "n-of-total";
          const txt = fmt === "n" ? `${n}`
            : fmt === "slide-n" ? `Слайд ${n}`
            : fmt === "slide-n-of-total" ? `Слайд ${n} из ${total}`
            : fmt === "page-n" ? `Стр. ${n}`
            : `${n} / ${total}`;
          const pos = deck.slideNumberPos || "bottom-right";
          const posCss = pos === "bottom-left" ? "bottom:12px;left:36px;"
            : pos === "bottom-center" ? "bottom:12px;left:50%;transform:translateX(-50%);"
            : pos === "top-right" ? "top:12px;right:36px;"
            : "bottom:12px;right:36px;";
          const num = document.createElement("div");
          num.style.cssText = `position:absolute;${posCss}font-size:13px;font-weight:600;opacity:0.78;color:${mutedCol};pointer-events:none;z-index:3;`;
          num.textContent = txt;
          surface.appendChild(num);
        }
      }

      if (interactive) {
      const guides = document.createElement("div");
      guides.className = "snap-guides-layer";
      guides.id = "snap-guides-layer";
      surface.appendChild(guides);
    }

    return surface;
  }

  /* === Масштабирование холста под текущий размер слайда === */
  function computeScale() {
    const vp = document.getElementById("stage-viewport");
    const { slideSize } = Core.getState();
    if (!vp || !slideSize) return 1;
    if (typeof zoomMode === "number") return zoomMode;
    const availW = Math.max(260, vp.clientWidth - 40);
    const availH = Math.max(180, vp.clientHeight - 40);
    return Math.max(0.2, Math.min(1.5, Math.min(availW / slideSize.width, availH / slideSize.height)));
  }

  /* Нетрансформируемый overlay-слой для GeoGebra/embed iframe (устраняет баг WebGL OOPIF внутри CSS scale) */
  function syncEmbedOverlays(hostBox, slide, scale, opts = {}) {
    if (!hostBox) return;
    const embeds = (slide?.elements || [])
      .filter(e => e.type === "embed")
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

    let layer = hostBox.querySelector(".stage-embed-layer");
    if (!embeds.length) {
      if (layer) layer.remove();
      return;
    }
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "stage-embed-layer";
      hostBox.appendChild(layer);
    }

    const slideKey = slide.id || "";
    const keepIds = new Set(embeds.map(e => e.id));
    layer.querySelectorAll("iframe[data-embed-id]").forEach(fr => {
      if (fr.dataset.slideId !== slideKey || !keepIds.has(fr.dataset.embedId)) {
        fr.remove();
      }
    });

    const BAR_H = 28;
    for (const el of embeds) {
      const url = el.data?.url || "https://www.geogebra.org/classic";
      let iframe = layer.querySelector(`iframe[data-embed-id="${el.id}"]`);
      if (!iframe || iframe.dataset.embedUrl !== url) {
        if (iframe) iframe.remove();
        iframe = document.createElement("iframe");
        iframe.className = "stage-embed-iframe";
        iframe.dataset.embedId = el.id;
        iframe.dataset.slideId = slideKey;
        iframe.dataset.embedUrl = url;
        iframe.src = url;
        iframe.setAttribute("allowfullscreen", "true");
        layer.appendChild(iframe);
      }

      const bd = Number(el.style?.borderWidth || 0);
      const left = Math.round((el.x + bd) * scale);
      const top = Math.round((el.y + bd + BAR_H) * scale);
      const width = Math.max(40, Math.round((el.w - bd * 2) * scale));
      const height = Math.max(40, Math.round((el.h - bd * 2 - BAR_H) * scale));

      iframe.style.left = `${left}px`;
      iframe.style.top = `${top}px`;
      iframe.style.width = `${width}px`;
      iframe.style.height = `${height}px`;
      iframe.style.opacity = String(el.opacity ?? 1);
      iframe.style.zIndex = String(el.zIndex || 1);
      iframe.style.pointerEvents = (opts.alwaysInteractive || opts.editingId === el.id) ? "auto" : "none";
      iframe.style.transform = el.rotation ? `rotate(${el.rotation}deg)` : "none";
    }
  }

  function applyStageScale() {
    const { activeSlide, slideSize } = Core.getState();
    if (!slideSize) return;
    currentScale = computeScale();
    const box = document.getElementById("stage-scale-box");
    const surface = box?.querySelector(".slide-surface");
    if (box && surface) {
      box.style.width = `${Math.round(slideSize.width * currentScale)}px`;
      box.style.height = `${Math.round(slideSize.height * currentScale)}px`;
      surface.style.transform = `scale(${currentScale})`;
      if (activeSlide) {
        syncEmbedOverlays(box, activeSlide, currentScale, { editingId: editingElementId });
      }
    }
    const lbl = document.getElementById("zoom-label");
    if (lbl) lbl.textContent = `${Math.round(currentScale * 100)}%`;
  }

  /* =====================================================================
     ЛЕНТА С ВКЛАДКАМИ (Текст | Стили | Таблицы | Вставка | Калькулятор | Слайд и размер)
     ===================================================================== */
  function renderRibbon() {
    const content = document.getElementById("slides-ribbon-content");
    if (!content) return;

    document.querySelectorAll("#slides-ribbon-tabs .ribbon-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.ribbon === activeRibbonTab);
    });

    const { deck, theme, slideSize } = Core.getState();
    const sel = Core.getPrimarySelected();
    const st = sel?.style || {};

    if (activeRibbonTab === "text") {
      const curFont = st.fontFamily || theme.bodyFont;
      const curSize = Number(st.fontSize || 28);
      const curLh = Number(st.lineHeight || 1.35).toFixed(2);
      const textCol = toColorHex(st.color, theme, "#f1f5f9");
      const bgCol = toColorHex(st.bgColor, theme, "#172033");

      content.innerHTML = `
        <button type="button" class="tool-btn accent-tool" id="rib-add-text">+ Текст</button>
        <span class="toolbar-sep"></span>
        <select id="rib-font" class="ribbon-select" style="max-width:132px;" title="Шрифт">
          ${T.FONT_FAMILIES.map(f => `<option value="${esc(f.value)}" ${curFont === f.value ? "selected" : ""}>${esc(f.label)}</option>`).join("")}
        </select>
        <input type="number" id="rib-size" class="ribbon-num" style="width:50px;" value="${curSize}" min="10" max="160" title="Размер шрифта (px)" />
        <button type="button" class="tool-btn ${Number(st.fontWeight) >= 600 ? "active" : ""}" id="rib-bold" title="Жирный"><b>Ж</b></button>
        <button type="button" class="tool-btn ${st.fontStyle === "italic" ? "active" : ""}" id="rib-italic" title="Курсив"><i>К</i></button>
        <button type="button" class="tool-btn ${st.textDecoration === "underline" ? "active" : ""}" id="rib-underline" title="Подчёркнутый"><u>Ч</u></button>
        <button type="button" class="tool-btn ${st.textDecoration === "line-through" ? "active" : ""}" id="rib-strike" title="Зачёркнутый"><s>S</s></button>
        <span class="toolbar-sep"></span>
        <label class="ribbon-color-wrap" title="Цвет текста"><span>A</span><input type="color" id="rib-color" value="${textCol}" /></label>
        <label class="ribbon-color-wrap" title="Фон блока"><span>Фон</span><input type="color" id="rib-bg" value="${bgCol}" /></label>
        <button type="button" class="tool-btn" id="rib-bg-clear" title="Убрать фон блока">×Фон</button>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn ${(st.textAlign || "left") === "left" ? "active" : ""}" data-rib-align="left" title="По левому краю">Лево</button>
        <button type="button" class="tool-btn ${st.textAlign === "center" ? "active" : ""}" data-rib-align="center" title="По центру">Центр</button>
        <button type="button" class="tool-btn ${st.textAlign === "right" ? "active" : ""}" data-rib-align="right" title="По правому краю">Право</button>
        <button type="button" class="tool-btn ${st.textAlign === "justify" ? "active" : ""}" data-rib-align="justify" title="По ширине">Шир.</button>
        <span class="toolbar-sep"></span>
        <span class="ribbon-field" title="Межстрочный интервал с шагом 0.01">
          <span>Инт.:</span>
          <button type="button" class="tool-btn" id="rib-lh-dec" title="Уменьшить на 0.01">−0.01</button>
          <input type="number" id="rib-lh" class="ribbon-num" style="width:58px;" min="0.50" max="4.00" step="0.01" value="${curLh}" list="slides-lh-presets" />
          <datalist id="slides-lh-presets"><option value="1.00"><option value="1.15"><option value="1.25"><option value="1.35"><option value="1.50"><option value="1.75"><option value="2.00"></datalist>
          <button type="button" class="tool-btn" id="rib-lh-inc" title="Увеличить на 0.01">+0.01</button>
        </span>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn" id="rib-list-ul" title="Маркированный список">• Спис.</button>
        <button type="button" class="tool-btn" id="rib-list-ol" title="Нумерованный список">1. Спис.</button>
        <button type="button" class="tool-btn ${formatPainterStyle ? "active" : ""}" id="rib-fmt-painter" title="Формат по образцу">Образец</button>
        <button type="button" class="tool-btn" id="rib-clear-fmt" title="Сбросить стиль текстового блока">Сброс</button>
      `;

      const applyTextStyle = (patch) => {
        const cur = Core.getPrimarySelected();
        if (!cur) return showToast("Выделите текстовый блок на слайде");
        Core.updateElement(cur.id, { style: patch }, { coalesceKey: `rib-st-${cur.id}` });
      };

      content.querySelector("#rib-add-text")?.addEventListener("click", () => Core.addElement("text"));
      content.querySelector("#rib-font")?.addEventListener("change", e => applyTextStyle({ fontFamily: e.target.value }));
      content.querySelector("#rib-size")?.addEventListener("change", e => applyTextStyle({ fontSize: Math.max(10, Number(e.target.value) || 24) }));
      content.querySelector("#rib-bold")?.addEventListener("click", () => applyTextStyle({ fontWeight: Number(st.fontWeight) >= 600 ? 400 : 700 }));
      content.querySelector("#rib-italic")?.addEventListener("click", () => applyTextStyle({ fontStyle: st.fontStyle === "italic" ? "normal" : "italic" }));
      content.querySelector("#rib-underline")?.addEventListener("click", () => applyTextStyle({ textDecoration: st.textDecoration === "underline" ? "none" : "underline" }));
      content.querySelector("#rib-strike")?.addEventListener("click", () => applyTextStyle({ textDecoration: st.textDecoration === "line-through" ? "none" : "line-through" }));
      content.querySelector("#rib-color")?.addEventListener("input", e => applyTextStyle({ color: e.target.value }));
      content.querySelector("#rib-bg")?.addEventListener("input", e => applyTextStyle({ bgColor: e.target.value }));
      content.querySelector("#rib-bg-clear")?.addEventListener("click", () => applyTextStyle({ bgColor: "transparent", borderWidth: 0 }));
      content.querySelectorAll("[data-rib-align]").forEach(b => b.addEventListener("click", () => applyTextStyle({ textAlign: b.dataset.ribAlign })));

      const stepLh = (delta) => {
        const inp = content.querySelector("#rib-lh");
        const cur = Core.getPrimarySelected();
        if (!cur) return showToast("Выделите текстовый блок на слайде");
        const val = Math.max(0.5, Math.min(4, Math.round(((parseFloat(inp?.value) || 1.35) + delta) * 100) / 100));
        if (inp) inp.value = val.toFixed(2);
        Core.updateElement(cur.id, { style: { lineHeight: val } }, { coalesceKey: `lh-${cur.id}` });
      };
      content.querySelector("#rib-lh")?.addEventListener("input", (e) => {
        const cur = Core.getPrimarySelected();
        const val = parseFloat(e.target.value);
        if (cur && Number.isFinite(val) && val >= 0.5 && val <= 4) {
          Core.updateElement(cur.id, { style: { lineHeight: Math.round(val * 100) / 100 } }, { coalesceKey: `lh-${cur.id}` });
        }
      });
      content.querySelector("#rib-lh-dec")?.addEventListener("click", () => stepLh(-0.01));
      content.querySelector("#rib-lh-inc")?.addEventListener("click", () => stepLh(0.01));

      content.querySelector("#rib-list-ul")?.addEventListener("click", () => toggleTextBlockList("ul"));
      content.querySelector("#rib-list-ol")?.addEventListener("click", () => toggleTextBlockList("ol"));
      content.querySelector("#rib-fmt-painter")?.addEventListener("click", toggleFormatPainter);
      content.querySelector("#rib-clear-fmt")?.addEventListener("click", () => {
        const cur = Core.getPrimarySelected();
        if (!cur || cur.type !== "text") return showToast("Выделите текстовый блок");
        Core.updateElement(cur.id, {
          style: { fontFamily: theme.bodyFont, fontSize: 28, fontWeight: 400, fontStyle: "normal", textDecoration: "none", lineHeight: 1.35, color: null, bgColor: "transparent", borderWidth: 0 }
        });
        showToast("Форматирование сброшено");
      });
      return;
    }

    if (activeRibbonTab === "styles") {
      const selList = Core.getSelectedElements();
      const canGroup = selList.filter(e => !e.locked).length >= 2;
      const canUngroup = selList.some(e => Boolean(e.groupId));
      const canDist = selList.filter(e => !e.locked).length >= 3;
      const masterActive = Boolean(deck?.master?.enabled);

      content.innerHTML =
        T.TEXT_STYLE_PRESETS.map(p =>
          `<button type="button" class="tool-btn" data-text-style="${p.id}">${esc(p.name)}</button>`
        ).join("") +
        `<span class="toolbar-sep"></span>
         <label class="ribbon-field"><span>Тема:</span>
           <select id="rib-theme-sel" class="ribbon-select">
             ${T.THEMES.map(th => `<option value="${th.id}" ${th.id === deck.themeId ? "selected" : ""}>${esc(th.name)}</option>`).join("")}
           </select>
         </label>
         <button type="button" class="tool-btn ${masterActive ? "active" : "accent-tool"}" id="rib-slide-master" title="Единый логотип, шрифты и фон для всех слайдов">Мастер слайдов</button>
         <span class="toolbar-sep"></span>
         <button type="button" class="tool-btn" id="rib-group" title="Сгруппировать выделенные объекты (Ctrl+G)" ${canGroup ? "" : "disabled"}>Группировать</button>
         <button type="button" class="tool-btn" id="rib-ungroup" title="Разгруппировать (Ctrl+Shift+G)" ${canUngroup ? "" : "disabled"}>Разгруппировать</button>
         <button type="button" class="tool-btn" id="rib-dist-h" title="Равномерно распределить интервалы по горизонтали (3+ объекта)" ${canDist ? "" : "disabled"}>↔ Интервалы</button>
         <button type="button" class="tool-btn" id="rib-dist-v" title="Равномерно распределить интервалы по вертикали (3+ объекта)" ${canDist ? "" : "disabled"}>↕ Интервалы</button>
         <span class="toolbar-sep"></span>
         <button type="button" class="tool-btn" id="rib-eyedropper" title="Пипетка цвета: взять любой цвет с экрана и применить к объекту">💧 Пипетка</button>`;

      content.querySelectorAll("[data-text-style]").forEach(btn => {
        btn.addEventListener("click", () => {
          const preset = T.TEXT_STYLE_PRESETS.find(x => x.id === btn.dataset.textStyle);
          if (!preset) return;
          const cur = Core.getPrimarySelected();
          if (cur && cur.type === "text") {
            Core.updateElement(cur.id, { style: { ...preset.style } });
          } else {
            Core.addElement("text", { style: { ...preset.style }, data: { text: preset.name } });
          }
          showToast(`Применён стиль «${preset.name}»`);
        });
      });
      content.querySelector("#rib-theme-sel")?.addEventListener("change", (e) => {
        Core.setTheme(e.target.value);
        showToast(`Применена тема «${T.getTheme(e.target.value).name}»`);
      });
      content.querySelector("#rib-slide-master")?.addEventListener("click", () => openSlideMasterModal());
      content.querySelector("#rib-group")?.addEventListener("click", () => {
        if (Core.groupSelectedElements()) showToast("Объекты объединены в группу (Ctrl+G)");
        else showToast("Выделите минимум 2 объекта (Shift+клик или рамкой)");
      });
      content.querySelector("#rib-ungroup")?.addEventListener("click", () => {
        if (Core.ungroupSelectedElements()) showToast("Группа расформирована");
      });
      content.querySelector("#rib-dist-h")?.addEventListener("click", () => {
        if (Core.distributeSelected("h")) showToast("Интервалы распределены по горизонтали");
        else showToast("Выделите минимум 3 объекта");
      });
      content.querySelector("#rib-dist-v")?.addEventListener("click", () => {
        if (Core.distributeSelected("v")) showToast("Интервалы распределены по вертикали");
        else showToast("Выделите минимум 3 объекта");
      });
      content.querySelector("#rib-eyedropper")?.addEventListener("click", () => {
        pickColorWithEyedropper((hex) => {
          const cur = Core.getPrimarySelected();
          if (!cur || cur.locked) return;
          if (cur.type === "shape") Core.updateElement(cur.id, { style: { fillColor: hex } });
          else if (cur.type === "text" || cur.type === "formula") Core.updateElement(cur.id, { style: { color: hex } });
        });
      });
      return;
    }

    if (activeRibbonTab === "tables") {
      const isTbl = sel?.type === "table";
      content.innerHTML = `
        <button type="button" class="tool-btn accent-tool" id="rib-tbl-new">Конструктор таблицы / Excel</button>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn" id="rib-tbl-add-row" ${isTbl ? "" : "disabled"}>+ Строка</button>
        <button type="button" class="tool-btn" id="rib-tbl-del-row" ${isTbl ? "" : "disabled"}>− Строка</button>
        <button type="button" class="tool-btn" id="rib-tbl-add-col" ${isTbl ? "" : "disabled"}>+ Столбец</button>
        <button type="button" class="tool-btn" id="rib-tbl-del-col" ${isTbl ? "" : "disabled"}>− Столбец</button>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn" id="rib-tbl-edit" ${isTbl ? "" : "disabled"}>Редактировать ячейки</button>
        <button type="button" class="tool-btn accent-tool" id="rib-tbl-to-chart" ${isTbl ? "" : "disabled"}>📊 Диаграмма по таблице</button>
      `;
      content.querySelector("#rib-tbl-new")?.addEventListener("click", () => openTableModal(null));
      content.querySelector("#rib-tbl-add-row")?.addEventListener("click", () => isTbl && mutateTableSize(sel, 1, 0));
      content.querySelector("#rib-tbl-del-row")?.addEventListener("click", () => isTbl && mutateTableSize(sel, -1, 0));
      content.querySelector("#rib-tbl-add-col")?.addEventListener("click", () => isTbl && mutateTableSize(sel, 0, 1));
      content.querySelector("#rib-tbl-del-col")?.addEventListener("click", () => isTbl && mutateTableSize(sel, 0, -1));
      content.querySelector("#rib-tbl-edit")?.addEventListener("click", () => isTbl && openTableModal(sel.id));
      content.querySelector("#rib-tbl-to-chart")?.addEventListener("click", () => isTbl && global.SCSSlidesCharts?.openChartSourceModal?.());
      return;
    }

    if (activeRibbonTab === "insert") {
      const hfActive = Boolean(deck?.showSlideNumbers || deck?.hfConfig?.headerEnabled || deck?.hfConfig?.footerEnabled);
      content.innerHTML = `
        <button type="button" class="tool-btn" data-ins="text">T Текст</button>
        <button type="button" class="tool-btn accent-tool" data-ins="shapes">◇ Фигуры (40+)</button>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn accent-tool" data-ins="formula">∑ Формула</button>
        <button type="button" class="tool-btn" data-ins="symbol">Ω Символ</button>
        <button type="button" class="tool-btn" data-ins="constructs">{ [ Матрица / Система</button>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn accent-tool" data-ins="chart">📊 Диаграмма</button>
        <button type="button" class="tool-btn accent-tool" data-ins="graph">📈 График / GeoGebra</button>
        <button type="button" class="tool-btn" data-ins="ggb-classic">GeoGebra</button>
        <button type="button" class="tool-btn" data-ins="ggb-3d">GeoGebra 3D</button>
        <button type="button" class="tool-btn" data-ins="axis">Числовая ось</button>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn" data-ins="table">▦ Таблица</button>
        <button type="button" class="tool-btn" data-ins="image">🖼 Фото</button>
        <button type="button" class="tool-btn" data-ins="code">&lt;/&gt; Код</button>
        <button type="button" class="tool-btn" data-ins="link">🔗 Ссылка</button>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn ${hfActive ? "active" : ""}" data-ins="hf" title="Настройка верхнего/нижнего колонтитула и нумерации слайдов">Колонтитул и нумерация</button>
      `;
      content.querySelectorAll("[data-ins]").forEach(btn => {
        btn.addEventListener("click", () => handleInsertAction(btn.dataset.ins));
      });
      return;
    }

    if (activeRibbonTab === "calc") {
      content.innerHTML = `
        <button type="button" class="tool-btn accent-tool" id="rib-calc-open">Открыть калькулятор</button>
        <button type="button" class="tool-btn" id="rib-calc-close">Скрыть окно</button>
        <span class="toolbar-sep"></span>
        <button type="button" class="tool-btn" id="rib-calc-slide">Вставить на слайд</button>
        <button type="button" class="tool-btn" id="rib-calc-preset">Сохранить в пресет</button>
      `;
      content.querySelector("#rib-calc-open")?.addEventListener("click", () => global.SCSSlidesTools?.toggleCalc(true));
      content.querySelector("#rib-calc-close")?.addEventListener("click", () => global.SCSSlidesTools?.toggleCalc(false));
      content.querySelector("#rib-calc-slide")?.addEventListener("click", () => global.SCSSlidesTools?.calcInsertToSlide());
      content.querySelector("#rib-calc-preset")?.addEventListener("click", () => global.SCSSlidesTools?.calcAddToPreset());
      return;
    }

    if (activeRibbonTab === "anim") {
      const { activeSlide } = Core.getState();
      const anim = sel?.animation || { type: "none", trigger: "click", order: 1, duration: 0.45, delay: 0 };
      const curTr = T.normalizeSlideTransition ? T.normalizeSlideTransition(activeSlide?.transition) : (activeSlide?.transition || "fade");
      const curTrDur = Number(activeSlide?.transitionDuration ?? 0.45).toFixed(2);
      const dis = sel ? "" : "disabled";

      content.innerHTML = `
        <label class="ribbon-field" title="${sel ? "Эффект анимации выделенного объекта" : "Выделите объект на слайде"}">
          <span>Эффект:</span>
          <select id="rib-anim-type" class="ribbon-select" style="max-width:168px;" ${dis}>
            ${(T.ELEMENT_ANIMATIONS || []).map(a => `<option value="${esc(a.id)}" ${anim.type === a.id ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
          </select>
        </label>
        <select id="rib-anim-trigger" class="ribbon-select" style="max-width:146px;" title="Способ запуска анимации" ${dis}>
          <option value="click" ${anim.trigger === "click" ? "selected" : ""}>По щелчку</option>
          <option value="with-prev" ${anim.trigger === "with-prev" ? "selected" : ""}>С предыдущей</option>
          <option value="after-prev" ${anim.trigger === "after-prev" ? "selected" : ""}>После предыдущей</option>
        </select>
        <label class="ribbon-field" title="Порядок шага"><span>№:</span><input type="number" id="rib-anim-order" class="ribbon-num" style="width:48px;" min="1" max="99" value="${anim.order || 1}" ${dis} /></label>
        <label class="ribbon-field" title="Длительность (сек)"><span>Сек:</span><input type="number" id="rib-anim-dur" class="ribbon-num" style="width:54px;" min="0.1" max="3" step="0.05" value="${Number(anim.duration ?? 0.45).toFixed(2)}" ${dis} /></label>
        <label class="ribbon-field" title="Задержка (сек)"><span>Зад.:</span><input type="number" id="rib-anim-delay" class="ribbon-num" style="width:52px;" min="0" max="5" step="0.1" value="${Number(anim.delay ?? 0).toFixed(1)}" ${dis} /></label>
        <button type="button" class="tool-btn accent-tool" id="rib-anim-preview-one" title="Проиграть анимацию выделенного объекта" ${dis}>▶ Тест</button>
        <button type="button" class="tool-btn" id="rib-anim-preview-all" title="Проиграть все анимации на текущем слайде">▶ Слайд</button>
        <span class="toolbar-sep"></span>
        <label class="ribbon-field"><span>Переход:</span>
          <select id="rib-tr-type" class="ribbon-select" style="max-width:155px;">
            ${(T.SLIDE_TRANSITIONS || []).map(tr => `<option value="${esc(tr.id)}" ${curTr === tr.id ? "selected" : ""}>${esc(tr.label)}</option>`).join("")}
          </select>
        </label>
        <input type="number" id="rib-tr-dur" class="ribbon-num" style="width:52px;" min="0.15" max="2" step="0.05" value="${curTrDur}" title="Длительность перехода (сек)" />
        <button type="button" class="tool-btn" id="rib-tr-preview" title="Проверить переход слайда">▶</button>
        <button type="button" class="tool-btn" id="rib-tr-all" title="Применить этот переход ко всем слайдам">Ко всем</button>
      `;

      const updateAnim = (patch) => {
        const cur = Core.getPrimarySelected();
        if (!cur) return showToast("Сначала выделите объект на слайде");
        const prevType = cur.animation?.type || "none";
        if (patch.type && patch.type !== "none" && prevType === "none" && patch.order === undefined) {
          patch.order = Core.getNextAnimationOrder();
        }
        Core.updateElement(cur.id, { animation: patch }, { coalesceKey: `anim-${cur.id}` });
        if (patch.type && patch.type !== "none") {
          setTimeout(() => previewElementAnimation(cur.id), 30);
        }
      };

      content.querySelector("#rib-anim-type")?.addEventListener("change", (e) => updateAnim({ type: e.target.value }));
      content.querySelector("#rib-anim-trigger")?.addEventListener("change", (e) => updateAnim({ trigger: e.target.value }));
      content.querySelector("#rib-anim-order")?.addEventListener("change", (e) => updateAnim({ order: Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)) }));
      content.querySelector("#rib-anim-dur")?.addEventListener("change", (e) => updateAnim({ duration: Math.max(0.1, Math.min(3, parseFloat(e.target.value) || 0.45)) }));
      content.querySelector("#rib-anim-delay")?.addEventListener("change", (e) => updateAnim({ delay: Math.max(0, Math.min(5, parseFloat(e.target.value) || 0)) }));
      content.querySelector("#rib-anim-preview-one")?.addEventListener("click", () => {
        const cur = Core.getPrimarySelected();
        if (cur) previewElementAnimation(cur.id);
      });
      content.querySelector("#rib-anim-preview-all")?.addEventListener("click", () => previewAllSlideAnimations());

      content.querySelector("#rib-tr-type")?.addEventListener("change", (e) => {
        Core.updateSlideProps(activeSlide?.id, { transition: e.target.value });
        setTimeout(() => previewSlideTransition(e.target.value, parseFloat(content.querySelector("#rib-tr-dur")?.value) || 0.45), 20);
      });
      content.querySelector("#rib-tr-dur")?.addEventListener("change", (e) => {
        Core.updateSlideProps(activeSlide?.id, { transitionDuration: Math.max(0.15, Math.min(2, parseFloat(e.target.value) || 0.45)) });
      });
      content.querySelector("#rib-tr-preview")?.addEventListener("click", () => {
        const tr = content.querySelector("#rib-tr-type")?.value || "fade";
        const dur = parseFloat(content.querySelector("#rib-tr-dur")?.value) || 0.45;
        previewSlideTransition(tr, dur);
      });
      content.querySelector("#rib-tr-all")?.addEventListener("click", () => {
        const tr = content.querySelector("#rib-tr-type")?.value || "fade";
        const dur = parseFloat(content.querySelector("#rib-tr-dur")?.value) || 0.45;
        Core.applyTransitionToAllSlides(tr, dur);
        showToast("Переход применён ко всем слайдам");
      });
      return;
    }

    // Вкладка «Слайд и размер»
    const matchingPreset = T.SLIDE_SIZE_PRESETS.find(p => p.width === slideSize.width && p.height === slideSize.height);
    content.innerHTML = `
      <label class="ribbon-field"><span>Размер:</span>
        <select id="rib-size-preset" class="ribbon-select">
          <option value="">Произвольный</option>
          ${T.SLIDE_SIZE_PRESETS.map(p => `<option value="${p.id}" ${matchingPreset?.id === p.id ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
        </select>
      </label>
      <label class="ribbon-field"><span>Ш:</span><input type="number" id="rib-size-w" class="ribbon-num" min="320" max="3840" value="${slideSize.width}" /></label>
      <label class="ribbon-field"><span>В:</span><input type="number" id="rib-size-h" class="ribbon-num" min="240" max="2160" value="${slideSize.height}" /></label>
      <button type="button" class="tool-btn accent-tool" id="rib-apply-one" title="Задать этот размер только текущему слайду">К этому слайду</button>
      <button type="button" class="tool-btn" id="rib-apply-all" title="Задать этот размер всем слайдам">Ко всем слайдам</button>
      ${slideSize.isCustom ? `<button type="button" class="tool-btn" id="rib-reset-one" title="Вернуть общий размер презентации">Сбросить</button>` : ""}
      <span class="toolbar-sep"></span>
      <button type="button" class="tool-btn ${deck?.master?.enabled ? "active" : "accent-tool"}" id="rib-slide-master-2" title="Единый логотип, шрифты и фон для всех слайдов">Мастер слайдов</button>
      <button type="button" class="tool-btn" id="rib-find-btn" title="Поиск и замена (Ctrl+H)">Поиск / Замена</button>
      <button type="button" class="tool-btn accent-tool" id="rib-import-pptx-btn" title="Открыть готовый файл PowerPoint (.pptx)">Импорт .pptx</button>
      <button type="button" class="tool-btn" id="rib-pdf-btn">Печать / PDF</button>
      <button type="button" class="tool-btn" id="rib-pptx-btn">Экспорт .pptx</button>
    `;

    content.querySelector("#rib-size-preset")?.addEventListener("change", (e) => {
      const pr = T.SLIDE_SIZE_PRESETS.find(p => p.id === e.target.value);
      if (!pr) return;
      const wEl = content.querySelector("#rib-size-w");
      const hEl = content.querySelector("#rib-size-h");
      if (wEl) wEl.value = String(pr.width);
      if (hEl) hEl.value = String(pr.height);
    });
    content.querySelector("#rib-apply-one")?.addEventListener("click", () => {
      const w = Number(content.querySelector("#rib-size-w")?.value) || slideSize.width;
      const h = Number(content.querySelector("#rib-size-h")?.value) || slideSize.height;
      Core.setSlideSize(null, w, h);
      showToast(`Размер текущего слайда: ${Math.round(w)} × ${Math.round(h)} px`);
    });
    content.querySelector("#rib-apply-all")?.addEventListener("click", () => {
      const w = Number(content.querySelector("#rib-size-w")?.value) || slideSize.width;
      const h = Number(content.querySelector("#rib-size-h")?.value) || slideSize.height;
      Core.setAllSlidesSize(w, h);
      showToast(`Размер всех слайдов: ${Math.round(w)} × ${Math.round(h)} px`);
    });
    content.querySelector("#rib-reset-one")?.addEventListener("click", () => {
      Core.setSlideSize(null, null, null);
      showToast("Возвращён общий размер презентации");
    });
    content.querySelector("#rib-slide-master-2")?.addEventListener("click", () => openSlideMasterModal());
    content.querySelector("#rib-find-btn")?.addEventListener("click", () => global.SCSSlidesTools?.openFindBar(true));
    content.querySelector("#rib-import-pptx-btn")?.addEventListener("click", () => document.getElementById("slide-pptx-input")?.click());
    content.querySelector("#rib-pdf-btn")?.addEventListener("click", () => global.SCSSlidesIO?.exportPDF());
    content.querySelector("#rib-pptx-btn")?.addEventListener("click", () => global.SCSSlidesIO?.exportPPTX());
  }

  function toggleTextBlockList(kind) {
    const cur = Core.getPrimarySelected();
    if (!cur || cur.type !== "text") return showToast("Выделите текстовый блок");
    const lines = String(cur.data?.text || "").split("\n");
    const next = lines.map((line, i) => {
      const stripped = line.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, "");
      if (!stripped.trim()) return "";
      if (kind === "ul") return `- ${stripped}`;
      return `${i + 1}. ${stripped}`;
    }).join("\n");
    Core.updateElement(cur.id, { data: { text: next } });
  }

  function toggleFormatPainter() {
    if (formatPainterStyle) {
      formatPainterStyle = null;
      renderRibbon();
      return;
    }
    const cur = Core.getPrimarySelected();
    if (!cur || cur.type !== "text") return showToast("Сначала выделите текстовый блок-образец");
    formatPainterStyle = JSON.parse(JSON.stringify(cur.style || {}));
    renderRibbon();
    showToast("Формат скопирован — кликните по другому текстовому блоку");
  }

  /* === Рендер сцены, ленты слайдов и статус-бара === */
  function renderStage() {
    const { activeSlide, theme, selectedIds, slideSize } = Core.getState();
    const box = document.getElementById("stage-scale-box");
    if (!box || !activeSlide) return;

    const oldSurface = box.querySelector(".slide-surface");
    if (oldSurface) oldSurface.remove();

    const surface = renderSlideToDom(activeSlide, theme, {
      interactive: true,
      selectedIds,
      editingId: editingElementId,
      size: slideSize,
      graphDpr: 2,
      externalEmbeds: true
    });
    const embedLayer = box.querySelector(".stage-embed-layer");
    if (embedLayer) box.insertBefore(surface, embedLayer);
    else box.appendChild(surface);

    bindStageInteractions(surface);
    applyStageScale();
    updateStatusBar();
    updateToolbarButtons();
  }

  function renderSlideThumbContent(card, slide, theme, deck) {
    const frame = card.querySelector(".slide-thumb-frame");
    const scaler = card.querySelector(".slide-thumb-scaler");
    if (!frame || !scaler) return;
    const sz = Core.getSlideSize(slide, deck);
    const frameW = frame.clientWidth || 192;
    const scale = frameW / sz.width;
    const frameH = Math.max(60, Math.min(240, Math.round(sz.height * scale)));
    frame.style.height = `${frameH}px`;
    scaler.style.width = `${sz.width}px`;
    scaler.style.height = `${sz.height}px`;
    scaler.style.transform = `scale(${scale})`;
    scaler.innerHTML = "";
    scaler.appendChild(renderSlideToDom(slide, theme, { interactive: false, size: sz, graphDpr: 1, thumb: true }));
  }

  function renderFilmstrip() {
    const { deck, theme } = Core.getState();
    const listEl = document.getElementById("slides-list");
    const countEl = document.getElementById("slides-count-title");
    if (!listEl || !deck) return;

    if (countEl) countEl.textContent = `Слайды (${deck.slides.length})`;
    listEl.innerHTML = "";

    deck.slides.forEach((slide, idx) => {
      const sz = Core.getSlideSize(slide, deck);
      const card = document.createElement("div");
      card.className = "slide-thumb-card" + (slide.id === deck.activeSlideId ? " active" : "");
      card.draggable = true;
      card.dataset.slideId = slide.id;
      card.dataset.slideIdx = String(idx);

      card.innerHTML = `
        <div class="slide-thumb-top">
          <span class="slide-thumb-num">${idx + 1} ${sz.isCustom ? `<span class="slide-thumb-size-tag">${sz.width}×${sz.height}</span>` : ""}</span>
          <div class="slide-thumb-actions">
            <button type="button" class="thumb-mini-btn" data-thumb-act="dup" title="Дублировать">⧉</button>
            <button type="button" class="thumb-mini-btn danger" data-thumb-act="del" title="Удалить">×</button>
          </div>
        </div>
        <div class="slide-thumb-frame">
          <div class="slide-thumb-scaler"></div>
        </div>
      `;

      listEl.appendChild(card);
      renderSlideThumbContent(card, slide, theme, deck);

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
      card.addEventListener("dragleave", () => card.classList.remove("drag-over-top", "drag-over-bottom"));
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        card.classList.remove("drag-over-top", "drag-over-bottom");
        if (dragSlideIndex !== null && dragSlideIndex !== idx) Core.moveSlide(dragSlideIndex, idx);
        dragSlideIndex = null;
      });
      card.addEventListener("dragend", () => { dragSlideIndex = null; });
    });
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
    const { deck, slideSize } = Core.getState();
    const idx = Core.getActiveSlideIndex();
    const slideInfo = document.getElementById("status-slide-info");
    if (slideInfo && deck) slideInfo.textContent = `Слайд ${idx + 1} / ${deck.slides.length}`;

    const selInfo = document.getElementById("status-selection-info");
    const sel = Core.getSelectedElements();
    if (selInfo && slideSize) {
      if (!sel.length) {
        selInfo.textContent = `Размер: ${slideSize.width}×${slideSize.height} px${slideSize.isCustom ? " (свой)" : ""} · Двойной клик по блоку — редактировать`;
      } else if (sel.length === 1) {
        const el = sel[0];
        selInfo.textContent = `${elementTypeLabel(el.type)} · X:${Math.round(el.x)} Y:${Math.round(el.y)} · ${Math.round(el.w)}×${Math.round(el.h)} px`;
      } else {
        selInfo.textContent = `Выделено элементов: ${sel.length}`;
      }
    }
  }

  function updateToolbarButtons() {
    const hasSel = Core.getSelectedElements().length > 0;
    const undoBtn = document.getElementById("btn-undo");
    const redoBtn = document.getElementById("btn-redo");
    const dupBtn = document.getElementById("btn-dup-el");
    const delBtn = document.getElementById("btn-del-el");
    if (undoBtn) undoBtn.disabled = !Core.canUndo();
    if (redoBtn) redoBtn.disabled = !Core.canRedo();
    if (dupBtn) dupBtn.disabled = !hasSel;
    if (delBtn) delBtn.disabled = !hasSel;
  }

  function elementTypeLabel(type) {
    return {
      text: "Текст", formula: "Формула", graph: "График", chart: "Диаграмма", embed: "GeoGebra",
      axis: "Числовая ось", image: "Изображение", shape: "Фигура", table: "Таблица", code: "Код"
    }[type] || type;
  }

  function elementPreviewTitle(el) {
    if (el.type === "text") return (el.data?.text || "Текст").replace(/\s+/g, " ").slice(0, 32);
    if (el.type === "formula") return (el.data?.latex || "Формула").slice(0, 32);
    if (el.type === "graph") return (el.data?.title || el.data?.expr || "График").slice(0, 32);
    if (el.type === "chart") return (el.data?.title || "Диаграмма").slice(0, 32);
    if (el.type === "embed") return el.data?.title || "GeoGebra";
    if (el.type === "axis") return `Ось ${el.data?.label || "x"}`;
    if (el.type === "shape") return el.data?.label || T.getShapeLabel(el.data?.shapeKind);
    if (el.type === "table") return `Таблица ${(el.data?.cells || []).length}×${(el.data?.cells?.[0] || []).length}`;
    if (el.type === "image") return el.data?.caption || el.data?.alt || "Изображение";
    if (el.type === "code") return `Код (${el.data?.language || "text"})`;
    return el.type;
  }

  /* === Правая панель инспектора === */
  function renderInspector() {
    const body = document.getElementById("inspector-body");
    if (!body) return;

    document.querySelectorAll("#inspector-tabs .inspector-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === inspectorTab);
    });

    const { deck, theme, activeSlide, slideSize } = Core.getState();

    if (inspectorTab === "themes") {
      body.innerHTML = T.THEMES.map(th => `
        <button type="button" class="theme-card ${th.id === deck.themeId ? "active" : ""}" data-select-theme="${th.id}">
          <div class="theme-preview-bar" style="background:${th.bgGradient || th.bg};color:${th.text};font-family:${esc(th.headingFont)};">
            <span style="font-size:12px;font-weight:700;">Aa Заголовок</span>
            <span class="theme-preview-line" style="background:${th.accent};"></span>
          </div>
          <div class="theme-card-meta"><span>${esc(th.name)}</span><span class="theme-card-badge">${esc(th.badge)}</span></div>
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
          <div class="layout-card-head">
            <div class="layout-card-thumb">${T.getLayoutPreviewSvg(lay.id)}</div>
            <div>
              <div class="layout-card-title">${esc(lay.name)}</div>
              <div class="layout-card-desc">${esc(lay.desc)}</div>
            </div>
          </div>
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
        body.innerHTML = `<div class="presets-empty">На этом слайде пока нет элементов.</div>`;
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

    const selEls = Core.getSelectedElements();
    if (!selEls.length) renderSlideInspector(body, activeSlide, theme, slideSize);
    else if (selEls.length >= 2) renderMultiSelectionInspector(body, selEls, theme);
    else renderElementInspector(body, selEls[0], theme);
  }

  function renderMultiSelectionInspector(body, selEls, theme) {
    const unlockedCount = selEls.filter(e => !e.locked).length;
    const hasGroups = selEls.some(e => Boolean(e.groupId));
    const singleGroupId = selEls.every(e => e.groupId && e.groupId === selEls[0].groupId) ? selEls[0].groupId : null;

    body.innerHTML = `
      <div class="insp-section">
        <div class="insp-sec-title">${singleGroupId ? `Группа объектов (${selEls.length})` : `Выделено объектов: ${selEls.length}`}</div>
        <div class="insp-grid-2">
          <button type="button" class="flat-btn sm primary" id="insp-multi-group" ${unlockedCount >= 2 ? "" : "disabled"}>Группировать</button>
          <button type="button" class="flat-btn sm" id="insp-multi-ungroup" ${hasGroups ? "" : "disabled"}>Разгруппировать</button>
        </div>
        <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">Ctrl+G — сгруппировать · Ctrl+Shift+G — разгруппировать · Alt+клик — выбрать элемент внутри группы.</div>
      </div>

      <div class="insp-section">
        <div class="insp-sec-title">Распределение интервалов</div>
        <div class="insp-grid-2">
          <button type="button" class="flat-btn sm accent-outline" id="insp-dist-h" ${unlockedCount >= 3 ? "" : "disabled"}>↔ По горизонтали</button>
          <button type="button" class="flat-btn sm accent-outline" id="insp-dist-v" ${unlockedCount >= 3 ? "" : "disabled"}>↕ По вертикали</button>
        </div>
        ${unlockedCount < 3 ? `<div style="font-size:11px;color:var(--text-muted);margin-top:3px;">Для выравнивания интервалов выделите 3 или более объектов.</div>` : ""}
      </div>

      <div class="insp-section">
        <div class="insp-sec-title">Выравнивание выделенных</div>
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
        <div class="insp-sec-title">Действия</div>
        <div class="insp-grid-2">
          <button type="button" class="flat-btn sm" id="insp-multi-dup">Дублировать</button>
          <button type="button" class="flat-btn sm danger" id="insp-multi-del">Удалить</button>
        </div>
      </div>
    `;

    body.querySelector("#insp-multi-group")?.addEventListener("click", () => {
      if (Core.groupSelectedElements()) showToast("Объекты объединены в группу");
    });
    body.querySelector("#insp-multi-ungroup")?.addEventListener("click", () => {
      if (Core.ungroupSelectedElements()) showToast("Группа расформирована");
    });
    body.querySelector("#insp-dist-h")?.addEventListener("click", () => {
      if (Core.distributeSelected("h")) showToast("Интервалы выровнены по горизонтали");
    });
    body.querySelector("#insp-dist-v")?.addEventListener("click", () => {
      if (Core.distributeSelected("v")) showToast("Интервалы выровнены по вертикали");
    });
    body.querySelectorAll("[data-align]").forEach(btn => btn.addEventListener("click", () => Core.alignSelected(btn.dataset.align)));
    body.querySelector("#insp-multi-dup")?.addEventListener("click", () => Core.duplicateSelectedElements());
    body.querySelector("#insp-multi-del")?.addEventListener("click", () => Core.deleteSelectedElements());
  }

  /* === Переход «Трансформация» (PowerPoint Morph): сопоставление и плавная интерполяция объектов === */
  function matchMorphElements(prevSlide, nextSlide) {
    const prevEls = prevSlide?.elements || [];
    const nextEls = nextSlide?.elements || [];
    const usedPrev = new Set();
    const matched = new Map(); // nextEl.id -> prevEl

    // 1. Точное совпадение по morphKey / id (автоматически работает после «Дублировать слайд»!)
    for (const ne of nextEls) {
      const nKey = ne.morphKey || ne.id;
      const hit = prevEls.find(pe => !usedPrev.has(pe.id) && (pe.morphKey === nKey || pe.id === nKey || pe.morphKey === ne.id));
      if (hit) {
        usedPrev.add(hit.id);
        matched.set(ne.id, hit);
      }
    }

    // 2. Сопоставление по типу и роли/содержимому (если слайды созданы отдельно)
    const contentSig = (e) => {
      if (e.type === "text") return e.data?.role ? `role:${e.data.role}` : `txt:${(e.data?.text || "").trim().slice(0, 60)}`;
      if (e.type === "formula") return `fml:${(e.data?.latex || "").trim()}`;
      if (e.type === "shape") return `shp:${e.data?.shapeKind || "rect"}:${(e.data?.label || "").trim()}`;
      if (e.type === "image") return `img:${(e.data?.src || "").slice(0, 80)}`;
      if (e.type === "graph") return `grp:${e.data?.expr || ""}`;
      if (e.type === "chart") return `cht:${e.data?.title || ""}`;
      return "";
    };

    for (const ne of nextEls) {
      if (matched.has(ne.id)) continue;
      const sig = contentSig(ne);
      if (!sig) continue;
      const hit = prevEls.find(pe => !usedPrev.has(pe.id) && pe.type === ne.type && contentSig(pe) === sig);
      if (hit) {
        usedPrev.add(hit.id);
        matched.set(ne.id, hit);
      }
    }

    const unmatchedPrev = prevEls.filter(pe => !usedPrev.has(pe.id));
    return { matched, unmatchedPrev };
  }

  function runMorphTransition(surface, prevSlide, nextSlide, theme, durationSec = 0.75) {
    if (!surface || !prevSlide || !nextSlide) return false;
    const dur = Math.max(0.25, Math.min(2.5, Number(durationSec) || 0.75));
    const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
    const { matched, unmatchedPrev } = matchMorphElements(prevSlide, nextSlide);

    // 1. Плавный кроссфейд фона предыдущего слайда
    const prevBg = prevSlide.background || theme.bgGradient || theme.bg;
    const nextBg = nextSlide.background || theme.bgGradient || theme.bg;
    const ghostLayer = document.createElement("div");
    ghostLayer.className = "morph-ghost-layer";

    if (prevBg !== nextBg) {
      const bgGhost = document.createElement("div");
      bgGhost.className = "morph-bg-ghost";
      bgGhost.style.background = prevBg;
      bgGhost.style.transition = `opacity ${dur}s ease`;
      surface.insertBefore(bgGhost, surface.firstChild);
      ghostLayer._bgGhost = bgGhost;
    }

    // 2. Уходящие элементы (которые были только на предыдущем слайде) плавно исчезают
    if (unmatchedPrev.length) {
      const tempSlide = { ...prevSlide, background: "transparent", elements: unmatchedPrev };
      const tempDom = renderSlideToDom(tempSlide, theme, { interactive: false, size: Core.getSlideSize(prevSlide), graphDpr: 1, thumb: true });
      Array.from(tempDom.querySelectorAll(".slide-el")).forEach(gNode => {
        gNode.style.transition = `opacity ${(dur * 0.65).toFixed(2)}s ease`;
        ghostLayer.appendChild(gNode);
      });
      surface.appendChild(ghostLayer);
    }

    // 3. Совпавшие и новые элементы — ставим начальный кадр (предыдущее состояние)
    const animTargets = [];
    for (const ne of nextSlide.elements || []) {
      const node = surface.querySelector(`.slide-el[data-el-id="${ne.id}"]`);
      if (!node || node.classList.contains("el-anim-waiting")) continue;

      const pe = matched.get(ne.id);
      if (pe) {
        const targetState = {
          left: `${ne.x}px`,
          top: `${ne.y}px`,
          width: `${ne.w}px`,
          height: `${ne.h}px`,
          opacity: String(ne.opacity ?? 1),
          transform: `rotate(${ne.rotation || 0}deg)`,
          fontSize: ne.type === "text" ? `${Number(ne.style?.fontSize || 28)}px` : null,
          color: ne.type === "text" ? T.resolveThemeColor(ne.style?.color, theme, theme.text) : null,
          bg: ne.type === "text" ? T.resolveThemeColor(ne.style?.bgColor, theme, "transparent") : null
        };

        node.style.transition = "none";
        node.style.left = `${pe.x}px`;
        node.style.top = `${pe.y}px`;
        node.style.width = `${pe.w}px`;
        node.style.height = `${pe.h}px`;
        node.style.opacity = String(pe.opacity ?? 1);
        node.style.transform = `rotate(${pe.rotation || 0}deg)`;
        if (pe.type === "text" && ne.type === "text") {
          node.style.fontSize = `${Number(pe.style?.fontSize || 28)}px`;
          node.style.color = T.resolveThemeColor(pe.style?.color, theme, theme.text);
          node.style.background = T.resolveThemeColor(pe.style?.bgColor, theme, "transparent");
        }
        animTargets.push({ node, targetState, isNew: false });
      } else {
        const targetOp = String(ne.opacity ?? 1);
        node.style.transition = "none";
        node.style.opacity = "0";
        animTargets.push({ node, targetState: { opacity: targetOp }, isNew: true });
      }
    }

    // 4. Форсируем layout и запускаем плавную трансформацию к новому кадру
    void surface.offsetWidth;

    const transStr = `left ${dur}s ${ease}, top ${dur}s ${ease}, width ${dur}s ${ease}, height ${dur}s ${ease}, transform ${dur}s ${ease}, opacity ${dur}s ease, font-size ${dur}s ${ease}, color ${dur}s ease, background-color ${dur}s ease`;
    for (const item of animTargets) {
      if (item.isNew) {
        item.node.style.transition = `opacity ${(dur * 0.78).toFixed(2)}s ease ${(dur * 0.14).toFixed(2)}s`;
        item.node.style.opacity = item.targetState.opacity;
      } else {
        item.node.style.transition = transStr;
        item.node.style.left = item.targetState.left;
        item.node.style.top = item.targetState.top;
        item.node.style.width = item.targetState.width;
        item.node.style.height = item.targetState.height;
        item.node.style.opacity = item.targetState.opacity;
        item.node.style.transform = item.targetState.transform;
        if (item.targetState.fontSize) item.node.style.fontSize = item.targetState.fontSize;
        if (item.targetState.color) item.node.style.color = item.targetState.color;
        if (item.targetState.bg !== null && item.targetState.bg !== undefined) item.node.style.background = item.targetState.bg;
      }
    }

    if (ghostLayer._bgGhost) ghostLayer._bgGhost.style.opacity = "0";
    ghostLayer.querySelectorAll(".slide-el").forEach(g => { g.style.opacity = "0"; });

    setTimeout(() => {
      ghostLayer.remove();
      ghostLayer._bgGhost?.remove();
      for (const item of animTargets) {
        item.node.style.transition = "";
        if (!item.isNew && item.targetState.transform === "rotate(0deg)") {
          item.node.style.transform = "";
        }
      }
    }, Math.round(dur * 1000) + 120);

    return true;
  }

  function previewSlideTransition(transitionId, durationSec = 0.45) {
    const box = document.getElementById("stage-scale-box");
    if (!box) return;
    const tr = T.normalizeSlideTransition ? T.normalizeSlideTransition(transitionId) : (transitionId || "fade");
    const trClasses = ["anim-fade", "anim-slide", "anim-slide-left", "anim-slide-right", "anim-slide-up", "anim-push-left", "anim-zoom", "anim-zoom-out", "anim-wipe", "anim-flip"];
    box.classList.remove(...trClasses);
    if (tr === "none") return;

    if (tr === "morph") {
      const { deck, activeSlide, theme } = Core.getState();
      const idx = Core.getActiveSlideIndex();
      const surface = box.querySelector(".slide-surface");
      if (idx > 0 && deck?.slides?.[idx - 1] && surface) {
        runMorphTransition(surface, deck.slides[idx - 1], activeSlide, theme, Math.max(0.55, durationSec));
      } else {
        showToast("Для «Трансформации» продублируйте слайд и сдвиньте/измените объекты на 2-м слайде");
      }
      return;
    }

    box.style.setProperty("--tr-dur", `${durationSec}s`);
    void box.offsetWidth;
    box.classList.add(`anim-${tr}`);
    setTimeout(() => box.classList.remove(`anim-${tr}`), Math.round(durationSec * 1000) + 150);
  }

  function previewElementAnimation(elId) {
    const el = Core.getElementById(elId);
    const node = document.querySelector(`#stage-scale-box .slide-el[data-el-id="${elId}"]`);
    if (!el || !node) return;
    const type = el.animation?.type || "none";
    if (type === "none") return showToast("Выберите эффект анимации для объекта");
    const allAnimClasses = (T.ELEMENT_ANIMATIONS || []).map(a => `el-anim-${a.id}`);
    node.classList.remove(...allAnimClasses);
    const dur = Number(el.animation?.duration ?? 0.45);
    const delay = Number(el.animation?.delay ?? 0);
    node.style.setProperty("--anim-dur", `${dur}s`);
    node.style.setProperty("--anim-delay", `${delay}s`);
    void node.offsetWidth;
    node.classList.add(`el-anim-${type}`);
    setTimeout(() => node.classList.remove(`el-anim-${type}`), Math.round((dur + delay) * 1000) + 250);
  }

  function previewAllSlideAnimations() {
    const slide = Core.getActiveSlide();
    if (!slide) return;
    const animated = (slide.elements || [])
      .filter(e => e.animation && e.animation.type && e.animation.type !== "none")
      .sort((a, b) => (a.animation.order || 1) - (b.animation.order || 1) || (a.zIndex || 0) - (b.zIndex || 0));
    if (!animated.length) return showToast("На этом слайде пока нет анимаций объектов");

    let offsetMs = 0;
    animated.forEach((el, idx) => {
      const trig = el.animation.trigger || "click";
      const durMs = Math.round((Number(el.animation.duration ?? 0.45)) * 1000);
      const delMs = Math.round((Number(el.animation.delay ?? 0)) * 1000);
      if (idx > 0 && trig !== "with-prev") {
        offsetMs += 160;
      }
      const startAt = offsetMs;
      setTimeout(() => previewElementAnimation(el.id), startAt);
      if (trig !== "with-prev") offsetMs = startAt + durMs + delMs;
    });
  }

  function renderSlideInspector(body, slide, theme, slideSize) {
    const customBg = slide.background || theme.bg;
    const matchPreset = T.SLIDE_SIZE_PRESETS.find(p => p.width === slideSize.width && p.height === slideSize.height);
    const cmW = ((slideSize.width / 96) * 2.54).toFixed(1);
    const cmH = ((slideSize.height / 96) * 2.54).toFixed(1);
    const curTr = T.normalizeSlideTransition ? T.normalizeSlideTransition(slide.transition) : (slide.transition || "fade");
    const curTrDur = Number(slide.transitionDuration ?? 0.45).toFixed(2);
    const animatedEls = (slide.elements || [])
      .filter(e => e.animation && e.animation.type && e.animation.type !== "none")
      .sort((a, b) => (a.animation.order || 1) - (b.animation.order || 1) || (a.zIndex || 0) - (b.zIndex || 0));

    body.innerHTML = `
      <div class="insp-section">
        <div class="insp-sec-title">Размер слайда (${cmW} × ${cmH} см)</div>
        <label class="insp-field">
          <span>Готовый формат</span>
          <select class="insp-select" id="insp-size-preset">
            <option value="">Произвольный</option>
            ${T.SLIDE_SIZE_PRESETS.map(p => `<option value="${p.id}" ${matchPreset?.id === p.id ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
          </select>
        </label>
        <div class="insp-grid-2">
          <label class="insp-field"><span>Ширина (px)</span><input type="number" class="insp-input" id="insp-slide-w" min="320" max="3840" value="${slideSize.width}" /></label>
          <label class="insp-field"><span>Высота (px)</span><input type="number" class="insp-input" id="insp-slide-h" min="240" max="2160" value="${slideSize.height}" /></label>
        </div>
        <div class="insp-grid-2">
          <button type="button" class="flat-btn sm accent-outline" id="insp-size-this">К этому слайду</button>
          <button type="button" class="flat-btn sm primary" id="insp-size-all">Ко всем слайдам</button>
        </div>
        ${slideSize.isCustom ? `<button type="button" class="flat-btn sm" id="insp-size-reset">Вернуть общий размер</button>` : ""}
      </div>

      <div class="insp-section">
        <div class="insp-sec-title">Переход и фон слайда</div>
        <label class="insp-field">
          <span>Переход при показе</span>
          <select class="insp-select" id="insp-slide-transition">
            ${(T.SLIDE_TRANSITIONS || []).map(tr => `<option value="${esc(tr.id)}" ${curTr === tr.id ? "selected" : ""}>${esc(tr.label)}</option>`).join("")}
          </select>
        </label>
        <div class="insp-grid-3">
          <label class="insp-field"><span>Сек</span><input type="number" class="insp-input" id="insp-slide-tr-dur" min="0.15" max="2" step="0.05" value="${curTrDur}" /></label>
          <div class="insp-field" style="justify-content:flex-end;"><button type="button" class="flat-btn sm" id="insp-tr-test">▶ Тест</button></div>
          <div class="insp-field" style="justify-content:flex-end;"><button type="button" class="flat-btn sm" id="insp-tr-all">Ко всем</button></div>
        </div>
        <div class="insp-grid-2">
          <label class="insp-field">
            <span>Фон слайда</span>
            <input type="color" class="insp-color" id="insp-slide-bg" value="${esc(customBg.startsWith("#") ? customBg : theme.bg)}" />
          </label>
          <div class="insp-field" style="justify-content:flex-end;">
            <button type="button" class="flat-btn sm" id="insp-slide-bg-reset">Фон темы</button>
          </div>
        </div>
        <button type="button" class="flat-btn sm accent-outline" id="insp-open-master" style="margin-top:4px;">Мастер слайдов (логотип, шрифты, фон)...</button>
      </div>

      <div class="insp-section">
        <div class="insp-row" style="justify-content:space-between;">
          <div class="insp-sec-title">Анимации на слайде (${animatedEls.length})</div>
          ${animatedEls.length ? `<button type="button" class="flat-btn sm accent-outline" id="insp-anim-play-all">▶ Слайд</button>` : ""}
        </div>
        ${animatedEls.length ? animatedEls.map(e => {
          const meta = T.getElementAnimationMeta?.(e.animation.type);
          const trigLbl = e.animation.trigger === "with-prev" ? "с предыдущей" : (e.animation.trigger === "after-prev" ? "после предыдущей" : "по щелчку");
          return `
            <div class="anim-order-row" data-anim-el="${esc(e.id)}">
              <span class="anim-order-num kind-${meta?.kind || "entrance"}">${e.animation.order || 1}</span>
              <div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;">${esc(elementPreviewTitle(e))}</div>
                <div style="font-size:10px;color:var(--text-muted);">${esc(meta?.label || e.animation.type)} · ${trigLbl}</div>
              </div>
              <button type="button" class="thumb-mini-btn danger" data-anim-clear="${esc(e.id)}" title="Убрать анимацию">×</button>
            </div>
          `;
        }).join("") : `<div style="font-size:11.5px;color:var(--text-muted);">Выделите любой объект на слайде и задайте анимацию во вкладке «Анимации» или в инспекторе.</div>`}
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
          <button type="button" class="flat-btn sm" data-quick-add="shapes">+ Фигуры (40+)</button>
          <button type="button" class="flat-btn sm" data-quick-add="chart">+ Диаграмма</button>
          <button type="button" class="flat-btn sm" data-quick-add="formula">+ Формула</button>
        </div>
      </div>
    `;

    body.querySelector("#insp-size-preset")?.addEventListener("change", (e) => {
      const pr = T.SLIDE_SIZE_PRESETS.find(p => p.id === e.target.value);
      if (!pr) return;
      body.querySelector("#insp-slide-w").value = String(pr.width);
      body.querySelector("#insp-slide-h").value = String(pr.height);
    });
    body.querySelector("#insp-size-this")?.addEventListener("click", () => {
      const w = Number(body.querySelector("#insp-slide-w")?.value) || slideSize.width;
      const h = Number(body.querySelector("#insp-slide-h")?.value) || slideSize.height;
      Core.setSlideSize(slide.id, w, h);
      showToast(`Размер текущего слайда: ${Math.round(w)}×${Math.round(h)} px`);
    });
    body.querySelector("#insp-size-all")?.addEventListener("click", () => {
      const w = Number(body.querySelector("#insp-slide-w")?.value) || slideSize.width;
      const h = Number(body.querySelector("#insp-slide-h")?.value) || slideSize.height;
      Core.setAllSlidesSize(w, h);
      showToast(`Размер всех слайдов: ${Math.round(w)}×${Math.round(h)} px`);
    });
    body.querySelector("#insp-size-reset")?.addEventListener("click", () => {
      Core.setSlideSize(slide.id, null, null);
      showToast("Возвращён общий размер презентации");
    });

    body.querySelector("#insp-slide-transition")?.addEventListener("change", (e) => {
      Core.updateSlideProps(slide.id, { transition: e.target.value });
      setTimeout(() => previewSlideTransition(e.target.value, Number(slide.transitionDuration ?? 0.45)), 20);
    });
    body.querySelector("#insp-slide-tr-dur")?.addEventListener("change", (e) => {
      Core.updateSlideProps(slide.id, { transitionDuration: Math.max(0.15, Math.min(2, parseFloat(e.target.value) || 0.45)) });
    });
    body.querySelector("#insp-tr-test")?.addEventListener("click", () => {
      previewSlideTransition(body.querySelector("#insp-slide-transition")?.value || "fade", parseFloat(body.querySelector("#insp-slide-tr-dur")?.value) || 0.45);
    });
    body.querySelector("#insp-tr-all")?.addEventListener("click", () => {
      const tr = body.querySelector("#insp-slide-transition")?.value || "fade";
      const dur = parseFloat(body.querySelector("#insp-slide-tr-dur")?.value) || 0.45;
      Core.applyTransitionToAllSlides(tr, dur);
      showToast("Переход применён ко всем слайдам");
    });
    body.querySelector("#insp-anim-play-all")?.addEventListener("click", () => previewAllSlideAnimations());
    body.querySelectorAll("[data-anim-el]").forEach(row => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("[data-anim-clear]")) return;
        Core.selectElements([row.dataset.animEl]);
      });
    });
    body.querySelectorAll("[data-anim-clear]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        Core.updateElement(btn.dataset.animClear, { animation: { type: "none" } });
      });
    });
    body.querySelector("#insp-slide-bg")?.addEventListener("input", (e) => {
      Core.updateSlideProps(slide.id, { background: e.target.value }, "slide-bg");
    });
    body.querySelector("#insp-slide-bg-reset")?.addEventListener("click", () => {
      Core.updateSlideProps(slide.id, { background: null });
    });
    body.querySelector("#insp-open-master")?.addEventListener("click", () => openSlideMasterModal());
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
      const lhStr = Number(st.lineHeight || 1.35).toFixed(2);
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
            <label class="insp-field"><span>Размер (px)</span><input type="number" class="insp-input" id="insp-font-size" value="${Number(st.fontSize || 28)}" min="10" max="160" /></label>
            <label class="insp-field"><span>Интервал (шаг 0.01)</span><input type="number" class="insp-input" id="insp-line-height" value="${lhStr}" min="0.50" max="4.00" step="0.01" /></label>
          </div>
          <div class="insp-grid-3">
            <button type="button" class="flat-btn sm ${Number(st.fontWeight) >= 600 ? "accent-outline" : ""}" id="insp-bold"><b>Ж</b></button>
            <button type="button" class="flat-btn sm ${st.fontStyle === "italic" ? "accent-outline" : ""}" id="insp-italic"><i>К</i></button>
            <button type="button" class="flat-btn sm ${st.textDecoration === "underline" ? "accent-outline" : ""}" id="insp-underline"><u>Ч</u></button>
          </div>
          <div class="insp-grid-4">
            <button type="button" class="flat-btn sm ${(st.textAlign || "left") === "left" ? "accent-outline" : ""}" data-text-align="left">Л</button>
            <button type="button" class="flat-btn sm ${st.textAlign === "center" ? "accent-outline" : ""}" data-text-align="center">Ц</button>
            <button type="button" class="flat-btn sm ${st.textAlign === "right" ? "accent-outline" : ""}" data-text-align="right">П</button>
            <button type="button" class="flat-btn sm ${st.textAlign === "justify" ? "accent-outline" : ""}" data-text-align="justify">Ш</button>
          </div>
          <div class="insp-grid-2">
            <div class="insp-field"><span>Текст</span><div class="color-picker-row"><input type="color" class="insp-color" id="insp-text-color" value="${toColorHex(st.color, theme, "#f1f5f9")}" /><button type="button" class="flat-btn sm eyedropper-btn" data-dropper-for="insp-text-color" title="Пипетка">💧</button></div></div>
            <div class="insp-field"><span>Фон</span><div class="color-picker-row"><input type="color" class="insp-color" id="insp-bg-color" value="${toColorHex(st.bgColor, theme, "#172033")}" /><button type="button" class="flat-btn sm eyedropper-btn" data-dropper-for="insp-bg-color" title="Пипетка">💧</button></div></div>
          </div>
          <button type="button" class="flat-btn sm" id="insp-bg-clear">Убрать фон блока</button>
        </div>
      `;
    } else if (el.type === "formula") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Формула LaTeX</div>
          <div class="insp-grid-2">
            <button type="button" class="flat-btn sm primary" id="insp-open-formula">Редактор</button>
            <button type="button" class="flat-btn sm" id="insp-save-preset">В пресет</button>
          </div>
          <label class="insp-field">
            <span>Быстрый ввод LaTeX</span>
            <textarea class="insp-textarea" id="insp-formula-latex" style="font-family:'JetBrains Mono',monospace;">${esc(el.data?.latex || "")}</textarea>
          </label>
          <div class="insp-grid-2">
            <label class="insp-field"><span>Размер (px)</span><input type="number" class="insp-input" id="insp-font-size" value="${Number(st.fontSize || 38)}" min="14" max="96" /></label>
            <label class="insp-field"><span>Цвет</span><input type="color" class="insp-color" id="insp-text-color" value="${toColorHex(st.color, theme, "#f1f5f9")}" /></label>
          </div>
        </div>
      `;
    } else if (el.type === "graph") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">График функции</div>
          <button type="button" class="flat-btn sm primary" id="insp-open-graph">Настроить график</button>
          <label class="insp-field"><span>Функция y = f(x)</span><input type="text" class="insp-input" id="insp-graph-expr" style="font-family:'JetBrains Mono',monospace;" value="${esc(el.data?.expr || "")}" /></label>
          <div class="insp-grid-2">
            <label class="insp-field"><span>x от</span><input type="number" class="insp-input" id="insp-graph-xmin" value="${Number(el.data?.xmin ?? -8)}" /></label>
            <label class="insp-field"><span>x до</span><input type="number" class="insp-input" id="insp-graph-xmax" value="${Number(el.data?.xmax ?? 8)}" /></label>
          </div>
          <label class="insp-field"><span>Цвет кривой</span><input type="color" class="insp-color" id="insp-graph-color" value="${toColorHex(el.data?.lineColor || theme.graphLine, theme, "#818cf8")}" /></label>
        </div>
      `;
    } else if (el.type === "embed") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">GeoGebra / Встраиваемый объект</div>
          <label class="insp-field"><span>Заголовок</span><input type="text" class="insp-input" id="insp-embed-title" value="${esc(el.data?.title || "GeoGebra")}" /></label>
          <label class="insp-field"><span>Ссылка</span><input type="url" class="insp-input" id="insp-embed-url" value="${esc(el.data?.url || "")}" /></label>
          <div class="insp-grid-2">
            <button type="button" class="flat-btn sm" id="insp-embed-classic">Classic</button>
            <button type="button" class="flat-btn sm" id="insp-embed-3d">3D</button>
          </div>
          <div style="font-size:11px;color:var(--text-muted);">Двойной клик по блоку включает интерактивное управление внутри GeoGebra.</div>
        </div>
      `;
    } else if (el.type === "axis") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Числовая ось</div>
          <button type="button" class="flat-btn sm primary" id="insp-open-axis">Настроить ось и точки</button>
        </div>
      `;
    } else if (el.type === "shape") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Фигура</div>
          <button type="button" class="flat-btn sm accent-outline" id="insp-open-shapes">Выбрать из 40 фигур...</button>
          <label class="insp-field">
            <span>Тип фигуры</span>
            <select class="insp-select" id="insp-shape-kind">
              ${T.SHAPE_CATEGORIES.map(cat =>
                `<optgroup label="${esc(cat.name)}">${cat.items.map(s => `<option value="${s.kind}" ${el.data?.shapeKind === s.kind ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</optgroup>`
              ).join("")}
            </select>
          </label>
          <label class="insp-field"><span>Текст внутри фигуры</span><input type="text" class="insp-input" id="insp-shape-label" value="${esc(el.data?.label || "")}" placeholder="Подпись..." /></label>
          <div class="insp-grid-2">
            <div class="insp-field"><span>Заливка</span><div class="color-picker-row"><input type="color" class="insp-color" id="insp-shape-fill" value="${toColorHex(st.fillColor, theme, "#6366f1")}" /><button type="button" class="flat-btn sm eyedropper-btn" data-dropper-for="insp-shape-fill" title="Пипетка">💧</button></div></div>
            <div class="insp-field"><span>Контур</span><div class="color-picker-row"><input type="color" class="insp-color" id="insp-shape-stroke" value="${toColorHex(st.strokeColor, theme, "#6366f1")}" /><button type="button" class="flat-btn sm eyedropper-btn" data-dropper-for="insp-shape-stroke" title="Пипетка">💧</button></div></div>
          </div>
          <label class="insp-field"><span>Толщина контура (px)</span><input type="number" class="insp-input" id="insp-shape-sw" value="${Number(st.strokeWidth ?? 2)}" min="0" max="16" /></label>
        </div>
      `;
    } else if (el.type === "table") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Таблица</div>
          <button type="button" class="flat-btn sm primary" id="insp-open-table">Редактор таблицы / Excel</button>
          <div class="insp-grid-2">
            <button type="button" class="flat-btn sm" id="insp-tbl-add-row">+ Строка</button>
            <button type="button" class="flat-btn sm" id="insp-tbl-add-col">+ Столбец</button>
            <button type="button" class="flat-btn sm" id="insp-tbl-del-row">− Строка</button>
            <button type="button" class="flat-btn sm" id="insp-tbl-del-col">− Столбец</button>
          </div>
          <label class="insp-field"><span>Размер шрифта (px)</span><input type="number" class="insp-input" id="insp-font-size" value="${Number(st.fontSize || 20)}" min="10" max="42" /></label>
        </div>
      `;
    } else if (el.type === "image") {
      const clipShapes = T.IMAGE_CLIP_SHAPES || [];
      const curClip = st.clipShape || "none";
      const curZoom = Number(st.cropZoom ?? 100);
      const curPosX = Number(st.cropPosX ?? 50);
      const curPosY = Number(st.cropPosY ?? 50);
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
          <label class="insp-field"><span>Подпись</span><input type="text" class="insp-input" id="insp-img-caption" value="${esc(el.data?.caption || "")}" placeholder="Подпись..." /></label>
        </div>

        <div class="insp-section">
          <div class="insp-sec-title">Обрезка по форме / рамке</div>
          <div class="img-clip-grid" id="insp-img-clip-grid">
            ${clipShapes.map(cs => `<button type="button" class="img-clip-chip ${curClip === cs.id ? "active" : ""}" data-img-clip="${esc(cs.id)}">${esc(cs.label)}</button>`).join("")}
          </div>
          <div class="insp-grid-3" style="margin-top:4px;">
            <label class="insp-field"><span>Зум %</span><input type="number" class="insp-input" id="insp-img-zoom" min="100" max="250" step="5" value="${curZoom}" /></label>
            <label class="insp-field"><span>Сдвиг X%</span><input type="number" class="insp-input" id="insp-img-posx" min="0" max="100" step="5" value="${curPosX}" /></label>
            <label class="insp-field"><span>Сдвиг Y%</span><input type="number" class="insp-input" id="insp-img-posy" min="0" max="100" step="5" value="${curPosY}" /></label>
          </div>
          ${curClip !== "none" || curZoom > 100 ? `<button type="button" class="flat-btn sm" id="insp-img-crop-reset">Сбросить обрезку</button>` : ""}
        </div>
      `;
    } else if (el.type === "chart") {
      const types = global.SCSSlidesCharts?.CHART_TYPES || [];
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Диаграмма</div>
          <button type="button" class="flat-btn sm primary" id="insp-open-chart">Открыть таблицу диаграммы</button>
          <label class="insp-field">
            <span>Тип диаграммы</span>
            <select class="insp-select" id="insp-chart-type">
              ${types.map(t => `<option value="${esc(t.id)}" ${el.data?.chartType === t.id ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
            </select>
          </label>
          <label class="insp-field"><span>Заголовок</span><input type="text" class="insp-input" id="insp-chart-title" value="${esc(el.data?.title || "")}" /></label>
          <div class="insp-grid-2">
            <label style="display:flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer;"><input type="checkbox" id="insp-chart-legend" ${el.data?.showLegend !== false ? "checked" : ""} /> Легенда</label>
            <label style="display:flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer;"><input type="checkbox" id="insp-chart-values" ${el.data?.showValues !== false ? "checked" : ""} /> Подписи</label>
          </div>
        </div>
      `;
    } else if (el.type === "code") {
      specificHtml = `
        <div class="insp-section">
          <div class="insp-sec-title">Блок кода</div>
          <div class="insp-grid-2">
            <label class="insp-field"><span>Язык</span><input type="text" class="insp-input" id="insp-code-lang" value="${esc(el.data?.language || "text")}" /></label>
            <label class="insp-field"><span>Размер (px)</span><input type="number" class="insp-input" id="insp-font-size" value="${Number(st.fontSize || 20)}" min="10" max="38" /></label>
          </div>
          <label class="insp-field"><span>Код</span><textarea class="insp-textarea" id="insp-code-body" style="font-family:'JetBrains Mono',monospace;min-height:110px;">${esc(el.data?.code || "")}</textarea></label>
        </div>
      `;
    }

    const supportsGradient = ["shape", "text", "formula", "code"].includes(el.type);
    const effectsHtml = `
      <div class="insp-section">
        <div class="insp-sec-title">Оформление и эффекты</div>
        ${supportsGradient ? `
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">
            <input type="checkbox" id="insp-fx-grad" ${st.gradEnabled ? "checked" : ""} /> Градиентная заливка
          </label>
          <div class="insp-grid-2">
            <div class="insp-field"><span>Цвет 2</span><div class="color-picker-row"><input type="color" class="insp-color" id="insp-fx-grad2" value="${toColorHex(st.gradColor2, theme, "#a855f7")}" /><button type="button" class="flat-btn sm eyedropper-btn" data-dropper-for="insp-fx-grad2" title="Пипетка">💧</button></div></div>
            <label class="insp-field"><span>Угол (°)</span><input type="number" class="insp-input" id="insp-fx-grad-ang" min="0" max="360" step="15" value="${Number(st.gradAngle ?? 135)}" /></label>
          </div>
        ` : ""}
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;margin-top:2px;">
          <input type="checkbox" id="insp-fx-shadow" ${st.shadowEnabled ? "checked" : ""} /> Тень объекта
        </label>
        <div class="insp-grid-2">
          <div class="insp-field"><span>Цвет тени</span><div class="color-picker-row"><input type="color" class="insp-color" id="insp-fx-sh-col" value="${toColorHex(st.shadowColor, theme, "#000000")}" /><button type="button" class="flat-btn sm eyedropper-btn" data-dropper-for="insp-fx-sh-col" title="Пипетка">💧</button></div></div>
          <label class="insp-field"><span>Размытие (px)</span><input type="number" class="insp-input" id="insp-fx-sh-blur" min="0" max="60" value="${Number(st.shadowBlur ?? 18)}" /></label>
        </div>
        <div class="insp-grid-3">
          <label class="insp-field"><span>Сдвиг X</span><input type="number" class="insp-input" id="insp-fx-sh-x" min="-40" max="40" value="${Number(st.shadowX ?? 0)}" /></label>
          <label class="insp-field"><span>Сдвиг Y</span><input type="number" class="insp-input" id="insp-fx-sh-y" min="-40" max="40" value="${Number(st.shadowY ?? 8)}" /></label>
          <label class="insp-field"><span>Сила %</span><input type="number" class="insp-input" id="insp-fx-sh-op" min="5" max="100" value="${Math.round(Number(st.shadowOpacity ?? 0.45) * 100)}" /></label>
        </div>
        <div class="insp-grid-2" style="margin-top:2px;">
          <label class="insp-field"><span>Размытие (px)</span><input type="number" class="insp-input" id="insp-fx-blur" min="0" max="24" value="${Number(st.blurPx ?? 0)}" /></label>
          <label class="insp-field"><span>Стекло / Фон</span><input type="number" class="insp-input" id="insp-fx-backdrop" min="0" max="28" value="${Number(st.backdropBlurPx ?? 0)}" title="Размытие фона позади блока (backdrop-filter)" /></label>
        </div>
      </div>
    `;

    body.innerHTML = `
      ${el.groupId ? `
        <div class="insp-section">
          <div class="insp-row" style="justify-content:space-between;">
            <span style="font-size:11.5px;color:#38bdf8;font-weight:600;">Элемент внутри группы</span>
            <button type="button" class="flat-btn sm" id="insp-ungroup-one">Разгруппировать</button>
          </div>
        </div>
      ` : ""}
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

      ${effectsHtml}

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
        <div class="insp-row" style="justify-content:space-between;">
          <div class="insp-sec-title">Анимация объекта</div>
          <button type="button" class="flat-btn sm accent-outline" id="insp-anim-test">▶ Тест</button>
        </div>
        <label class="insp-field">
          <span>Эффект</span>
          <select class="insp-select" id="insp-anim-type">
            ${(T.ELEMENT_ANIMATIONS || []).map(a => `<option value="${esc(a.id)}" ${(el.animation?.type || "none") === a.id ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
          </select>
        </label>
        <div class="insp-grid-2">
          <label class="insp-field">
            <span>Запуск</span>
            <select class="insp-select" id="insp-anim-trigger">
              <option value="click" ${(el.animation?.trigger || "click") === "click" ? "selected" : ""}>По щелчку</option>
              <option value="with-prev" ${el.animation?.trigger === "with-prev" ? "selected" : ""}>С предыдущей</option>
              <option value="after-prev" ${el.animation?.trigger === "after-prev" ? "selected" : ""}>После предыдущей</option>
            </select>
          </label>
          <label class="insp-field"><span>Порядок №</span><input type="number" class="insp-input" id="insp-anim-order" min="1" max="99" value="${el.animation?.order || 1}" /></label>
        </div>
        <div class="insp-grid-2">
          <label class="insp-field"><span>Длит. (с)</span><input type="number" class="insp-input" id="insp-anim-dur" min="0.1" max="3" step="0.05" value="${Number(el.animation?.duration ?? 0.45).toFixed(2)}" /></label>
          <label class="insp-field"><span>Задержка (с)</span><input type="number" class="insp-input" id="insp-anim-delay" min="0" max="5" step="0.1" value="${Number(el.animation?.delay ?? 0).toFixed(1)}" /></label>
        </div>
      </div>

      <div class="insp-section">
        <div class="insp-sec-title">Слои и блокировка</div>
        <div class="insp-grid-2">
          <button type="button" class="flat-btn sm" id="insp-z-front">На передний</button>
          <button type="button" class="flat-btn sm" id="insp-z-back">На задний</button>
          <button type="button" class="flat-btn sm" id="insp-lock">${el.locked ? "🔓 Разблокир." : "🔒 Закрепить"}</button>
          <button type="button" class="flat-btn sm danger" id="insp-delete">Удалить</button>
        </div>
      </div>
    `;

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

    body.querySelectorAll("[data-align]").forEach(btn => btn.addEventListener("click", () => Core.alignSelected(btn.dataset.align)));
    body.querySelector("#insp-z-front")?.addEventListener("click", () => Core.bringToFront(el.id));
    body.querySelector("#insp-anim-type")?.addEventListener("change", (e) => {
      const prevType = el.animation?.type || "none";
      const patch = { type: e.target.value };
      if (e.target.value !== "none" && prevType === "none") patch.order = Core.getNextAnimationOrder();
      Core.updateElement(el.id, { animation: patch });
      if (e.target.value !== "none") setTimeout(() => previewElementAnimation(el.id), 30);
    });
    body.querySelector("#insp-anim-trigger")?.addEventListener("change", (e) => Core.updateElement(el.id, { animation: { trigger: e.target.value } }));
    body.querySelector("#insp-anim-order")?.addEventListener("change", (e) => Core.updateElement(el.id, { animation: { order: Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)) } }));
    body.querySelector("#insp-anim-dur")?.addEventListener("change", (e) => Core.updateElement(el.id, { animation: { duration: Math.max(0.1, Math.min(3, parseFloat(e.target.value) || 0.45)) } }));
    body.querySelector("#insp-anim-delay")?.addEventListener("change", (e) => Core.updateElement(el.id, { animation: { delay: Math.max(0, Math.min(5, parseFloat(e.target.value) || 0)) } }));
    body.querySelector("#insp-anim-test")?.addEventListener("click", () => previewElementAnimation(el.id));
    body.querySelector("#insp-z-back")?.addEventListener("click", () => Core.sendToBack(el.id));
    body.querySelector("#insp-lock")?.addEventListener("click", () => Core.updateElement(el.id, { locked: !el.locked }));
    body.querySelector("#insp-delete")?.addEventListener("click", () => Core.deleteSelectedElements());

    body.querySelector("#insp-font-family")?.addEventListener("change", e => Core.updateElement(el.id, { style: { fontFamily: e.target.value } }));
    body.querySelector("#insp-font-size")?.addEventListener("change", e => Core.updateElement(el.id, { style: { fontSize: Math.max(10, Number(e.target.value) || 24) } }));
    body.querySelector("#insp-line-height")?.addEventListener("input", e => {
      const val = parseFloat(e.target.value);
      if (Number.isFinite(val) && val >= 0.5 && val <= 4) {
        Core.updateElement(el.id, { style: { lineHeight: Math.round(val * 100) / 100 } }, { coalesceKey: `lh-${el.id}` });
      }
    });
    body.querySelector("#insp-bold")?.addEventListener("click", () => Core.updateElement(el.id, { style: { fontWeight: Number(st.fontWeight) >= 600 ? 400 : 700 } }));
    body.querySelector("#insp-italic")?.addEventListener("click", () => Core.updateElement(el.id, { style: { fontStyle: st.fontStyle === "italic" ? "normal" : "italic" } }));
    body.querySelector("#insp-underline")?.addEventListener("click", () => Core.updateElement(el.id, { style: { textDecoration: st.textDecoration === "underline" ? "none" : "underline" } }));
    body.querySelectorAll("[data-text-align]").forEach(b => b.addEventListener("click", () => Core.updateElement(el.id, { style: { textAlign: b.dataset.textAlign } })));
    body.querySelector("#insp-text-color")?.addEventListener("input", e => Core.updateElement(el.id, { style: { color: e.target.value } }, { coalesceKey: `col-${el.id}` }));
    body.querySelector("#insp-bg-color")?.addEventListener("input", e => Core.updateElement(el.id, { style: { bgColor: e.target.value } }, { coalesceKey: `bg-${el.id}` }));
    body.querySelector("#insp-bg-clear")?.addEventListener("click", () => Core.updateElement(el.id, { style: { bgColor: "transparent", borderWidth: 0 } }));

    body.querySelector("#insp-open-formula")?.addEventListener("click", () => openFormulaModal(el.id));
    body.querySelector("#insp-save-preset")?.addEventListener("click", () => global.SCSSlidesTools?.promptAddFormulaToPreset(null, el.data?.latex || ""));
    body.querySelector("#insp-formula-latex")?.addEventListener("input", e => Core.updateElement(el.id, { data: { latex: e.target.value } }, { coalesceKey: `fml-${el.id}` }));

    body.querySelector("#insp-open-graph")?.addEventListener("click", () => openGraphModal(el.id));
    body.querySelector("#insp-open-chart")?.addEventListener("click", () => global.SCSSlidesCharts?.openChartForElement?.(el.id));
    body.querySelector("#insp-chart-type")?.addEventListener("change", e => Core.updateElement(el.id, { data: { chartType: e.target.value } }));
    body.querySelector("#insp-chart-title")?.addEventListener("input", e => Core.updateElement(el.id, { data: { title: e.target.value } }, { coalesceKey: `ch-t-${el.id}` }));
    body.querySelector("#insp-chart-legend")?.addEventListener("change", e => Core.updateElement(el.id, { data: { showLegend: Boolean(e.target.checked) } }));
    body.querySelector("#insp-chart-values")?.addEventListener("change", e => Core.updateElement(el.id, { data: { showValues: Boolean(e.target.checked) } }));
    body.querySelector("#insp-graph-expr")?.addEventListener("change", e => Core.updateElement(el.id, { data: { expr: e.target.value } }));
    body.querySelector("#insp-graph-xmin")?.addEventListener("change", e => Core.updateElement(el.id, { data: { xmin: Number(e.target.value) } }));
    body.querySelector("#insp-graph-xmax")?.addEventListener("change", e => Core.updateElement(el.id, { data: { xmax: Number(e.target.value) } }));
    body.querySelector("#insp-graph-color")?.addEventListener("input", e => Core.updateElement(el.id, { data: { lineColor: e.target.value } }, { coalesceKey: `gcol-${el.id}` }));

    body.querySelector("#insp-embed-title")?.addEventListener("input", e => Core.updateElement(el.id, { data: { title: e.target.value } }, { coalesceKey: `emb-t-${el.id}` }));
    body.querySelector("#insp-embed-url")?.addEventListener("change", e => {
      const clean = Core.sanitizeEmbedUrl(e.target.value);
      if (clean) Core.updateElement(el.id, { data: { url: clean } });
      else showToast("Некорректный URL");
    });
    body.querySelector("#insp-embed-classic")?.addEventListener("click", () => Core.updateElement(el.id, { data: { url: "https://www.geogebra.org/classic", title: "GeoGebra Classic", kind: "geogebra-classic" } }));
    body.querySelector("#insp-embed-3d")?.addEventListener("click", () => Core.updateElement(el.id, { data: { url: "https://www.geogebra.org/3d", title: "GeoGebra 3D", kind: "geogebra-3d" } }));

    body.querySelector("#insp-open-axis")?.addEventListener("click", () => global.SCSSlidesTools?.openAxisModal(el.id));

    body.querySelector("#insp-open-shapes")?.addEventListener("click", () => global.SCSSlidesTools?.openShapesModal());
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
    body.querySelectorAll("[data-img-clip]").forEach(btn => {
      btn.addEventListener("click", () => {
        Core.updateElement(el.id, { style: { clipShape: btn.dataset.imgClip } });
        renderInspector();
      });
    });
    body.querySelector("#insp-img-zoom")?.addEventListener("input", e => Core.updateElement(el.id, { style: { cropZoom: Math.max(100, Math.min(250, Number(e.target.value) || 100)) } }, { coalesceKey: `iz-${el.id}` }));
    body.querySelector("#insp-img-posx")?.addEventListener("input", e => Core.updateElement(el.id, { style: { cropPosX: Math.max(0, Math.min(100, Number(e.target.value) || 50)) } }, { coalesceKey: `ix-${el.id}` }));
    body.querySelector("#insp-img-posy")?.addEventListener("input", e => Core.updateElement(el.id, { style: { cropPosY: Math.max(0, Math.min(100, Number(e.target.value) || 50)) } }, { coalesceKey: `iy-${el.id}` }));
    body.querySelector("#insp-img-crop-reset")?.addEventListener("click", () => {
      Core.updateElement(el.id, { style: { clipShape: "none", cropZoom: 100, cropPosX: 50, cropPosY: 50 } });
      renderInspector();
    });

    body.querySelector("#insp-ungroup-one")?.addEventListener("click", () => {
      if (Core.ungroupSelectedElements()) showToast("Группа расформирована");
    });

    // Эффекты: градиент, тень, размытие, пипетки
    body.querySelector("#insp-fx-grad")?.addEventListener("change", e => {
      const checked = Boolean(e.target.checked);
      const patch = { gradEnabled: checked };
      if (checked && !st.gradColor2) patch.gradColor2 = "#a855f7";
      if (checked && el.type === "text" && (!st.bgColor || st.bgColor === "transparent")) patch.bgColor = theme.surface;
      Core.updateElement(el.id, { style: patch });
    });
    body.querySelector("#insp-fx-grad2")?.addEventListener("input", e => Core.updateElement(el.id, { style: { gradEnabled: true, gradColor2: e.target.value } }, { coalesceKey: `fg2-${el.id}` }));
    body.querySelector("#insp-fx-grad-ang")?.addEventListener("input", e => Core.updateElement(el.id, { style: { gradAngle: Number(e.target.value) || 0 } }, { coalesceKey: `fga-${el.id}` }));

    body.querySelector("#insp-fx-shadow")?.addEventListener("change", e => Core.updateElement(el.id, { style: { shadowEnabled: Boolean(e.target.checked) } }));
    body.querySelector("#insp-fx-sh-col")?.addEventListener("input", e => Core.updateElement(el.id, { style: { shadowEnabled: true, shadowColor: e.target.value } }, { coalesceKey: `fsc-${el.id}` }));
    body.querySelector("#insp-fx-sh-blur")?.addEventListener("input", e => Core.updateElement(el.id, { style: { shadowEnabled: true, shadowBlur: Math.max(0, Number(e.target.value) || 0) } }, { coalesceKey: `fsb-${el.id}` }));
    body.querySelector("#insp-fx-sh-x")?.addEventListener("input", e => Core.updateElement(el.id, { style: { shadowEnabled: true, shadowX: Number(e.target.value) || 0 } }, { coalesceKey: `fsx-${el.id}` }));
    body.querySelector("#insp-fx-sh-y")?.addEventListener("input", e => Core.updateElement(el.id, { style: { shadowEnabled: true, shadowY: Number(e.target.value) || 0 } }, { coalesceKey: `fsy-${el.id}` }));
    body.querySelector("#insp-fx-sh-op")?.addEventListener("input", e => Core.updateElement(el.id, { style: { shadowEnabled: true, shadowOpacity: Math.max(0.05, Math.min(1, (Number(e.target.value) || 45) / 100)) } }, { coalesceKey: `fso-${el.id}` }));

    body.querySelector("#insp-fx-blur")?.addEventListener("input", e => Core.updateElement(el.id, { style: { blurPx: Math.max(0, Math.min(24, Number(e.target.value) || 0)) } }, { coalesceKey: `fbl-${el.id}` }));
    body.querySelector("#insp-fx-backdrop")?.addEventListener("input", e => Core.updateElement(el.id, { style: { backdropBlurPx: Math.max(0, Math.min(28, Number(e.target.value) || 0)) } }, { coalesceKey: `fbd-${el.id}` }));

    body.querySelectorAll("[data-dropper-for]").forEach(btn => {
      btn.addEventListener("click", () => {
        const targetInput = body.querySelector(`#${btn.dataset.dropperFor}`);
        pickColorWithEyedropper((hex) => {
          if (!targetInput) return;
          targetInput.value = hex;
          targetInput.dispatchEvent(new Event("input", { bubbles: true }));
        }, targetInput);
      });
    });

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

  /* === Drag-and-Drop, ресайз, поворот и магнитные направляющие === */
  function computeSnap(movingRect, otherEls) {
    const SNAP_THRESHOLD = 7;
    const guidesX = [];
    const guidesY = [];
    if (!snapEnabled) return { dx: 0, dy: 0, guidesX, guidesY };

    const { slideSize } = Core.getState();
    const W = slideSize.width;
    const H = slideSize.height;
    const targetsX = [0, 60, W / 2, W - 60, W];
    const targetsY = [0, 48, H / 2, H - 48, H];

    for (const o of otherEls) {
      targetsX.push(o.x, o.x + o.w / 2, o.x + o.w);
      targetsY.push(o.y, o.y + o.h / 2, o.y + o.h);
    }

    const edgesX = [movingRect.x, movingRect.x + movingRect.w / 2, movingRect.x + movingRect.w];
    const edgesY = [movingRect.y, movingRect.y + movingRect.h / 2, movingRect.y + movingRect.h];

    let bestDx = null, bestDistX = SNAP_THRESHOLD + 1, snappedX = null;
    for (const ex of edgesX) {
      for (const tx of targetsX) {
        const d = Math.abs(tx - ex);
        if (d < bestDistX) { bestDistX = d; bestDx = tx - ex; snappedX = tx; }
      }
    }
    if (bestDx !== null) guidesX.push(snappedX);

    let bestDy = null, bestDistY = SNAP_THRESHOLD + 1, snappedY = null;
    for (const ey of edgesY) {
      for (const ty of targetsY) {
        const d = Math.abs(ty - ey);
        if (d < bestDistY) { bestDistY = d; bestDy = ty - ey; snappedY = ty; }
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
    scheduleActiveThumbRefresh();
    renderInspector();
  }

  function bindStageInteractions(surface) {
    surface.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;

      const rotHandle = e.target.closest("[data-rotate]");
      if (rotHandle) { e.preventDefault(); e.stopPropagation(); startRotateInteraction(rotHandle.dataset.elId, surface, e); return; }

      const resizeHandle = e.target.closest(".resize-handle");
      if (resizeHandle) { e.preventDefault(); e.stopPropagation(); startResizeInteraction(resizeHandle.dataset.elId, resizeHandle.dataset.dir, surface, e); return; }

      const elNode = e.target.closest(".slide-el");
      if (!elNode) {
        if (editingElementId) finishInlineEdit();
        startMarqueeSelection(surface, e);
        return;
      }

      const id = elNode.dataset.elId;
      if (editingElementId && editingElementId !== id) finishInlineEdit();
      if (editingElementId === id) return;

      const el = Core.getElementById(id);

      // Формат по образцу
      if (formatPainterStyle && el && el.type === "text" && !el.locked) {
        Core.updateElement(el.id, { style: { ...formatPainterStyle } });
        formatPainterStyle = null;
        Core.selectElements([el.id]);
        showToast("Формат применён");
        return;
      }

      const bypassGroup = Boolean(e.altKey);
      if (e.shiftKey) Core.toggleSelectElement(id, { bypassGroup });
      else if (bypassGroup || !Core.getState().selectedIds.includes(id)) Core.selectElements([id], { bypassGroup });

      if (!el || el.locked) return;
      startMoveInteraction(surface, e);
    });

    surface.addEventListener("dblclick", (e) => {
      const elNode = e.target.closest(".slide-el");
      if (!elNode) return;
      const el = Core.getElementById(elNode.dataset.elId);
      if (!el || el.locked) return;

      if (el.type === "formula") openFormulaModal(el.id);
      else if (el.type === "graph") openGraphModal(el.id);
      else if (el.type === "chart") global.SCSSlidesCharts?.openChartForElement?.(el.id);
      else if (el.type === "axis") global.SCSSlidesTools?.openAxisModal(el.id);
      else if (el.type === "image") triggerImageUpload(el.id);
      else if (["text", "shape", "table", "code", "embed"].includes(el.type)) {
        editingElementId = el.id;
        Core.selectElements([el.id]);
        renderStage();
      }
    });
  }

  function startMarqueeSelection(surface, startEvent) {
    const slide = Core.getActiveSlide();
    if (!slide) return;
    const rect = surface.getBoundingClientRect();
    const startX = (startEvent.clientX - rect.left) / currentScale;
    const startY = (startEvent.clientY - rect.top) / currentScale;
    const additive = Boolean(startEvent.shiftKey);
    let boxEl = null;
    let dragging = false;
    let curX = startX, curY = startY;

    const onMove = (ev) => {
      curX = (ev.clientX - rect.left) / currentScale;
      curY = (ev.clientY - rect.top) / currentScale;
      if (!dragging && Math.hypot(curX - startX, curY - startY) < 5) return;
      if (!dragging) {
        dragging = true;
        boxEl = document.createElement("div");
        boxEl.className = "marquee-select-box";
        surface.appendChild(boxEl);
      }
      const x = Math.min(startX, curX);
      const y = Math.min(startY, curY);
      const w = Math.abs(curX - startX);
      const h = Math.abs(curY - startY);
      boxEl.style.left = `${x}px`;
      boxEl.style.top = `${y}px`;
      boxEl.style.width = `${w}px`;
      boxEl.style.height = `${h}px`;
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (boxEl) boxEl.remove();
      if (!dragging) {
        if (!additive) Core.clearSelection();
        return;
      }
      const x1 = Math.min(startX, curX);
      const y1 = Math.min(startY, curY);
      const x2 = Math.max(startX, curX);
      const y2 = Math.max(startY, curY);
      const hitIds = slide.elements
        .filter(el => !el.locked && el.x < x2 && (el.x + el.w) > x1 && el.y < y2 && (el.y + el.h) > y1)
        .map(el => el.id);
      if (additive) Core.selectElements([...Core.getState().selectedIds, ...hitIds]);
      else Core.selectElements(hitIds);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function startMoveInteraction(surface, startEvent) {
    const slide = Core.getActiveSlide();
    const sel = Core.getSelectedElements().filter(e => !e.locked);
    if (!slide || !sel.length) return;

    const startClientX = startEvent.clientX;
    const startClientY = startEvent.clientY;
    const startPos = sel.map(el => ({ id: el.id, x: el.x, y: el.y, w: el.w, h: el.h }));
    const groupBoxes = Array.from(surface.querySelectorAll(".group-selection-box")).map(box => ({
      box,
      left: parseFloat(box.style.left) || 0,
      top: parseFloat(box.style.top) || 0
    }));
    const selSet = new Set(sel.map(e => e.id));
    const others = slide.elements.filter(e => !selSet.has(e.id));
    let moved = false;

    const onMove = (ev) => {
      let dx = (ev.clientX - startClientX) / currentScale;
      let dy = (ev.clientY - startClientY) / currentScale;
      if (!moved && Math.hypot(dx, dy) < 2) return;
      if (!moved) { Core.pushHistory(); moved = true; }
      if (ev.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }

      const primary = startPos[0];
      const snap = computeSnap({ x: primary.x + dx, y: primary.y + dy, w: primary.w, h: primary.h }, others);
      dx += snap.dx;
      dy += snap.dy;
      drawSnapGuides(surface, snap.guidesX, snap.guidesY);

      for (const item of startPos) {
        const nx = Math.round(item.x + dx);
        const ny = Math.round(item.y + dy);
        const node = surface.querySelector(`.slide-el[data-el-id="${item.id}"]`);
        if (node) { node.style.left = `${nx}px`; node.style.top = `${ny}px`; }
        const model = Core.getElementById(item.id, slide);
        if (model) { model.x = nx; model.y = ny; }
      }
      for (const gb of groupBoxes) {
        gb.box.style.left = `${Math.round(gb.left + dx)}px`;
        gb.box.style.top = `${Math.round(gb.top + dy)}px`;
      }
      syncEmbedOverlays(document.getElementById("stage-scale-box"), slide, currentScale, { editingId: editingElementId });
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
      if (!resized) { Core.pushHistory(); resized = true; }

      let { x, y, w, h } = orig;
      const minW = 36;
      const minH = el.type === "shape" && ["line", "dashed-line", "arrow", "arrow-left", "double-arrow"].includes(el.data?.shapeKind) ? 8 : 24;

      if (dir.includes("e")) w = Math.max(minW, orig.w + dx);
      if (dir.includes("s")) h = Math.max(minH, orig.h + dy);
      if (dir.includes("w")) { const nw = Math.max(minW, orig.w - dx); x = orig.x + (orig.w - nw); w = nw; }
      if (dir.includes("n")) { const nh = Math.max(minH, orig.h - dy); y = orig.y + (orig.h - nh); h = nh; }

      if ((ev.shiftKey || el.type === "image") && dir.length === 2) {
        h = Math.max(minH, w / ratio);
        if (dir.includes("n")) y = orig.y + (orig.h - h);
      }

      el.x = Math.round(x); el.y = Math.round(y); el.w = Math.round(w); el.h = Math.round(h);
      const node = surface.querySelector(`.slide-el[data-el-id="${elId}"]`);
      if (node) { node.style.left = `${el.x}px`; node.style.top = `${el.y}px`; node.style.width = `${el.w}px`; node.style.height = `${el.h}px`; }
      if (el.type === "embed") {
        syncEmbedOverlays(document.getElementById("stage-scale-box"), slide, currentScale, { editingId: editingElementId });
      }
      updateStatusBar();
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (resized) { Core.saveDraft(true); Core.emit("change", { reason: "el-resize" }); }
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
      if (!rotated) { Core.pushHistory(); rotated = true; }
      let deg = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      deg = ev.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg);
      if (deg > 180) deg -= 360;
      el.rotation = deg;
      node.style.transform = `rotate(${deg}deg)`;
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (rotated) { Core.saveDraft(true); Core.emit("change", { reason: "el-rotate" }); }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  /* === Модалка формулы LaTeX === */
  function openFormulaModal(elId = null) {
    editingFormulaId = elId;
    const el = elId ? Core.getElementById(elId) : null;
    document.getElementById("formula-modal-title").textContent = el ? "Редактировать формулу (LaTeX)" : "Вставить формулу (LaTeX)";
    document.getElementById("formula-latex-input").value = el ? (el.data?.latex || "") : "a^2 + b^2 = c^2";
    document.getElementById("formula-caption-input").value = el ? (el.data?.caption || "") : "";
    document.getElementById("formula-size-input").value = el ? String(el.style?.fontSize || 38) : "38";

    renderFormulaSymbolPalette();
    renderSharedPresetsInModal();
    updateFormulaModalPreview();
    document.getElementById("formula-modal")?.classList.remove("hidden");
    setTimeout(() => document.getElementById("formula-latex-input")?.focus(), 20);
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
    const cats = (global.SCSSymbols && global.SCSSymbols.categories) || T.SYMBOL_CATEGORIES || [];
    if (!tabsEl || !gridEl || !cats.length) return;

    tabsEl.innerHTML = cats.map((c, idx) =>
      `<button type="button" class="symbol-tab ${idx === activeFormulaSymCat ? "active" : ""}" data-sym-cat="${idx}">${esc(c.name)}</button>`
    ).join("");
    tabsEl.querySelectorAll("[data-sym-cat]").forEach(btn => {
      btn.addEventListener("click", () => { activeFormulaSymCat = Number(btn.dataset.symCat); renderFormulaSymbolPalette(); });
    });

    const items = cats[activeFormulaSymCat]?.items || [];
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
      wrap.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:6px;">Создайте пресеты в правой панели «Пресеты» или в Документе — они появятся здесь автоматически.</div>`;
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
        if (inp && row) { inp.value = row.latex; updateFormulaModalPreview(); }
      });
    });
  }

  function applyFormulaModal() {
    const latex = (document.getElementById("formula-latex-input")?.value || "").trim();
    const caption = (document.getElementById("formula-caption-input")?.value || "").trim();
    const fontSize = Math.max(14, Math.min(96, Number(document.getElementById("formula-size-input")?.value) || 38));
    if (!latex) return showToast("Введите код LaTeX");
    if (editingFormulaId) {
      Core.updateElement(editingFormulaId, { data: { latex, caption }, style: { fontSize } });
      showToast("Формула обновлена");
    } else {
      Core.addElement("formula", { data: { latex, caption }, style: { fontSize } });
      showToast("Формула добавлена на слайд");
    }
    closeModal("formula-modal");
  }

  /* === Модалка графика + GeoGebra === */
  function openGraphModal(elId = null) {
    editingGraphId = elId;
    const el = elId ? Core.getElementById(elId) : null;
    const { theme } = Core.getState();
    const d = el?.data || {
      expr: "\\sin(x)", title: "y = sin(x)",
      xmin: -8, xmax: 8, stepX: 2, stepY: 1,
      xLabel: "x", yLabel: "y", showTicks: true, lineColor: theme.graphLine
    };

    document.getElementById("graph-modal-title").textContent = el ? "Редактировать график" : "График функции / GeoGebra";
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
    if (editingGraphId) { Core.updateElement(editingGraphId, { data }); showToast("График обновлён"); }
    else { Core.addElement("graph", { data }); showToast("График добавлен на слайд"); }
    closeModal("graph-modal");
  }

  /* === Модалка таблицы (включая вставку TSV из Excel и импорт CSV) === */
  let modalTableCells = [];

  function openTableModal(elId = null) {
    editingTableId = elId;
    const el = elId ? Core.getElementById(elId) : null;
    modalTableCells = el && Array.isArray(el.data?.cells)
      ? el.data.cells.map(r => [...r])
      : [
          ["Заголовок 1", "Заголовок 2", "Заголовок 3"],
          ["Ячейка 1", "Ячейка 2", "Ячейка 3"],
          ["Ячейка 4", "Ячейка 5", "Ячейка 6"]
        ];
    document.getElementById("table-modal-title").textContent = el ? "Редактировать таблицу" : "Конструктор таблицы / Импорт Excel";
    document.getElementById("table-rows-input").value = String(modalTableCells.length);
    document.getElementById("table-cols-input").value = String(modalTableCells[0]?.length || 3);
    document.getElementById("table-header-input").checked = el ? el.data?.headerRow !== false : true;
    renderTableModalGrid();
    document.getElementById("table-modal")?.classList.remove("hidden");
  }

  function parseDelimitedGrid(text) {
    const lines = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim().split("\n").filter(Boolean);
    if (!lines.length) return [];
    const delim = lines[0].includes("\t") ? "\t" : (lines[0].includes(";") ? ";" : ",");
    const rows = lines.slice(0, 15).map(l => l.split(delim).slice(0, 10).map(c => c.replace(/^"|"$/g, "").trim()));
    const maxCols = Math.max(1, ...rows.map(r => r.length));
    return rows.map(r => { while (r.length < maxCols) r.push(""); return r; });
  }

  function renderTableModalGrid() {
    const rows = Math.max(1, Math.min(15, Number(document.getElementById("table-rows-input")?.value) || 3));
    const cols = Math.max(1, Math.min(10, Number(document.getElementById("table-cols-input")?.value) || 3));
    while (modalTableCells.length < rows) modalTableCells.push(new Array(cols).fill(""));
    modalTableCells.length = rows;
    modalTableCells.forEach(r => { while (r.length < cols) r.push(""); r.length = cols; });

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
      inp.addEventListener("paste", (e) => {
        const plain = e.clipboardData?.getData("text/plain") || "";
        if (!plain.includes("\t") && !plain.includes("\n")) return;
        e.preventDefault();
        const grid = parseDelimitedGrid(plain);
        if (!grid.length) return;
        modalTableCells = grid;
        document.getElementById("table-rows-input").value = String(grid.length);
        document.getElementById("table-cols-input").value = String(grid[0].length);
        renderTableModalGrid();
        showToast(`Вставлена таблица ${grid.length}×${grid[0].length}`);
      });
    });
  }

  function applyTableModal() {
    const headerRow = Boolean(document.getElementById("table-header-input")?.checked);
    const cells = modalTableCells.map(r => [...r]);
    if (editingTableId) { Core.updateElement(editingTableId, { data: { cells, headerRow } }); showToast("Таблица обновлена"); }
    else { Core.addElement("table", { data: { cells, headerRow } }); showToast("Таблица добавлена"); }
    closeModal("table-modal");
  }

  /* === Изображения (сжатие через ../shared/image.js) === */
  let pendingImageTargetId = null;

  function triggerImageUpload(replaceElementId = null) {
    pendingImageTargetId = replaceElementId;
    document.getElementById("slide-image-input")?.click();
  }

  function handleImageFile(file) {
    if (!file || !file.type.startsWith("image/")) return showToast("Поддерживаются только изображения (PNG, JPEG, WebP, GIF)");
    const compressFn = (global.SCSImage && global.SCSImage.convertImageFileToJpegDataUrl) || global.convertImageFileToJpegDataUrl;
    const loadDataUrl = compressFn
      ? compressFn(file, 0.86, 1600)
      : new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onerror = () => reject(new Error("Ошибка чтения изображения"));
          r.onload = () => resolve(String(r.result || ""));
          r.readAsDataURL(file);
        });

    loadDataUrl
      .then((dataUrl) => {
        const img = new Image();
        img.onload = () => {
          const { slideSize } = Core.getState();
          const maxW = Math.round(slideSize.width * 0.56);
          const maxH = Math.round(slideSize.height * 0.68);
          const ratio = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
          const w = Math.max(120, Math.round(img.width * ratio));
          const h = Math.max(80, Math.round(img.height * ratio));
          if (pendingImageTargetId) {
            Core.updateElement(pendingImageTargetId, { data: { src: dataUrl, alt: file.name || "Изображение" } });
            pendingImageTargetId = null;
            showToast("Изображение заменено");
          } else {
            Core.addElement("image", { w, h, data: { src: dataUrl, alt: file.name || "Изображение", caption: "" } });
            showToast("Изображение сжато и добавлено на слайд");
          }
        };
        img.src = dataUrl;
      })
      .catch((err) => {
        pendingImageTargetId = null;
        showToast(err?.message || "Ошибка загрузки изображения");
      });
  }

  function closeModal(id) { document.getElementById(id)?.classList.add("hidden"); }
  function closeAllDropdowns() { document.querySelectorAll(".dropdown-menu").forEach(m => m.classList.add("hidden")); }

  /* === Модалка Мастера слайдов (Slide Master) === */
  let draftMasterLogoSrc = "";
  let draftMasterAccentCustom = false;
  let draftMasterBgCustom = false;

  function renderMasterLogoPreview(src) {
    const box = document.getElementById("sm-logo-preview");
    if (!box) return;
    if (src) box.innerHTML = `<img src="${esc(src)}" alt="Логотип" />`;
    else box.textContent = "Нет логотипа";
  }

  function openSlideMasterModal() {
    const { deck } = Core.getState();
    if (!deck) return;
    const baseTheme = T.getTheme(deck.themeId);
    const m = deck.master || {};

    const fillFontSelect = (id, curVal) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = `<option value="">По умолчанию темы</option>` +
        T.FONT_FAMILIES.map(f => `<option value="${esc(f.value)}" ${curVal === f.value ? "selected" : ""}>${esc(f.label)}</option>`).join("");
    };
    fillFontSelect("sm-heading-font", m.headingFont || "");
    fillFontSelect("sm-body-font", m.bodyFont || "");

    draftMasterAccentCustom = Boolean(m.accentColor);
    draftMasterBgCustom = Boolean(m.bgColor);
    draftMasterLogoSrc = m.logoSrc || "";

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

    setVal("sm-accent-color", toColorHex(m.accentColor || baseTheme.accent, baseTheme, "#6366f1"));
    setVal("sm-bg-color", toColorHex(m.bgColor || baseTheme.bg, baseTheme, "#0f172a"));
    setChk("sm-bg-grad-enabled", Boolean(m.bgGradientEnabled));
    setVal("sm-bg-color2", toColorHex(m.bgColor2 || "#1e1b4b", baseTheme, "#1e1b4b"));
    setVal("sm-bg-angle", Number(m.bgAngle ?? 135));
    setVal("sm-logo-pos", m.logoPos || "top-right");
    setVal("sm-logo-width", Number(m.logoWidth ?? 110));
    setVal("sm-logo-opacity", Math.round(Number(m.logoOpacity ?? 0.9) * 100));
    setVal("sm-top-bar", Number(m.topBarHeight ?? 0));
    setVal("sm-bottom-bar", Number(m.bottomBarHeight ?? 0));
    setChk("sm-hide-first", Boolean(m.hideOnFirst));
    renderMasterLogoPreview(draftMasterLogoSrc);

    document.getElementById("slide-master-modal")?.classList.remove("hidden");
  }

  function handleMasterLogoFile(file) {
    if (!file || !file.type.startsWith("image/")) return showToast("Выберите изображение для логотипа (PNG, SVG, WebP, JPEG)");
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      // Для SVG и небольших PNG сохраняем прозрачность; крупные растры уменьшаем до 600px PNG
      if (file.type === "image/svg+xml" || file.size <= 180 * 1024) {
        draftMasterLogoSrc = rawUrl;
        renderMasterLogoPreview(draftMasterLogoSrc);
        showToast("Логотип загружен в Мастер слайдов");
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxSide = 600;
        const scale = Math.min(1, maxSide / Math.max(1, img.width, img.height));
        const cv = document.createElement("canvas");
        cv.width = Math.max(32, Math.round(img.width * scale));
        cv.height = Math.max(32, Math.round(img.height * scale));
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        draftMasterLogoSrc = cv.toDataURL("image/png");
        renderMasterLogoPreview(draftMasterLogoSrc);
        showToast("Логотип оптимизирован и загружен");
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }

  function openSlidesHfModal() {
    const { deck } = Core.getState();
    if (!deck) return;
    const hf = deck.hfConfig || {
      headerEnabled: Boolean(deck.headerText),
      headerLine: false,
      headerLeft: deck.headerText || "",
      headerCenter: "",
      headerRight: "",
      footerEnabled: Boolean(deck.footerText),
      footerLine: false,
      footerLeft: deck.footerText || "",
      footerCenter: "",
      footerRight: "",
      hideOnFirst: false
    };
    const set = (id, v, chk = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (chk) el.checked = Boolean(v);
      else el.value = v || "";
    };
    set("shf-hdr-enabled", hf.headerEnabled, true);
    set("shf-hdr-line", hf.headerLine, true);
    set("shf-hdr-left", hf.headerLeft);
    set("shf-hdr-center", hf.headerCenter);
    set("shf-hdr-right", hf.headerRight);
    set("shf-ftr-enabled", hf.footerEnabled, true);
    set("shf-ftr-line", hf.footerLine, true);
    set("shf-ftr-left", hf.footerLeft);
    set("shf-ftr-center", hf.footerCenter);
    set("shf-ftr-right", hf.footerRight);
    set("shf-num-enabled", deck.showSlideNumbers, true);
    set("shf-num-format", deck.slideNumberFormat || "n-of-total");
    set("shf-num-pos", deck.slideNumberPos || "bottom-right");
    set("shf-hide-first", hf.hideOnFirst, true);

    const modal = document.getElementById("slides-hf-modal");
    modal?.classList.remove("hidden");

    const applyBtn = document.getElementById("shf-apply-btn");
    if (applyBtn) {
      applyBtn.onclick = () => {
        Core.pushHistory();
        deck.hfConfig = {
          headerEnabled: Boolean(document.getElementById("shf-hdr-enabled")?.checked),
          headerLine: Boolean(document.getElementById("shf-hdr-line")?.checked),
          headerLeft: (document.getElementById("shf-hdr-left")?.value || "").trim(),
          headerCenter: (document.getElementById("shf-hdr-center")?.value || "").trim(),
          headerRight: (document.getElementById("shf-hdr-right")?.value || "").trim(),
          footerEnabled: Boolean(document.getElementById("shf-ftr-enabled")?.checked),
          footerLine: Boolean(document.getElementById("shf-ftr-line")?.checked),
          footerLeft: (document.getElementById("shf-ftr-left")?.value || "").trim(),
          footerCenter: (document.getElementById("shf-ftr-center")?.value || "").trim(),
          footerRight: (document.getElementById("shf-ftr-right")?.value || "").trim(),
          hideOnFirst: Boolean(document.getElementById("shf-hide-first")?.checked)
        };
        deck.showSlideNumbers = Boolean(document.getElementById("shf-num-enabled")?.checked);
        deck.slideNumberFormat = document.getElementById("shf-num-format")?.value || "n-of-total";
        deck.slideNumberPos = document.getElementById("shf-num-pos")?.value || "bottom-right";
        Core.saveDraft(true);
        Core.emit("change", { reason: "hf-update" });
        modal?.classList.add("hidden");
        showToast("Колонтитулы и нумерация сохранены");
      };
    }
  }

  function handleInsertAction(type) {
    if (type === "formula") openFormulaModal(null);
    else if (type === "chart") global.SCSSlidesCharts?.openChartSourceModal?.();
    else if (type === "graph") openGraphModal(null);
    else if (type === "ggb-classic") global.SCSSlidesTools?.insertGeoGebraEmbed("https://www.geogebra.org/classic", "GeoGebra Classic", "geogebra-classic");
    else if (type === "ggb-3d") global.SCSSlidesTools?.insertGeoGebraEmbed("https://www.geogebra.org/3d", "GeoGebra 3D", "geogebra-3d");
    else if (type === "axis") global.SCSSlidesTools?.openAxisModal(null);
    else if (type === "shapes") global.SCSSlidesTools?.openShapesModal();
    else if (type === "symbol") global.SCSSlidesTools?.openSymbolsModal();
    else if (type === "constructs") global.SCSSlidesTools?.openConstructsModal();
    else if (type === "table") openTableModal(null);
    else if (type === "image") triggerImageUpload(null);
    else if (type === "hf" || type === "numbering") {
      openSlidesHfModal();
    }
    else if (type === "link") {
      const url = prompt("Введите URL ссылки (https://...):", "https://");
      if (!url || !/^https?:\/\//i.test(url.trim())) return;
      const label = prompt("Текст ссылки:", url.trim()) || url.trim();
      const sel = Core.getPrimarySelected();
      if (sel && sel.type === "text" && !sel.locked) {
        Core.updateElement(sel.id, { data: { text: `${sel.data?.text || ""}\n[${label}](${url.trim()})`.trim() } });
      } else {
        Core.addElement("text", { w: 480, h: 90, data: { text: `[${label}](${url.trim()})` } });
      }
      showToast("Ссылка добавлена");
    } else {
      Core.addElement(type);
      showToast(`Добавлен элемент: ${elementTypeLabel(type)}`);
    }
  }

  /* === AI-ассистент === */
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
      const { reply: replyText } = await global.SCSAiChat.ask({ message: text, context, history: aiHistory, contextLimit: 12000 });
      replyEl.innerHTML = global.SCSLatex ? global.SCSLatex.renderRichText(replyText) : esc(replyText).replace(/\n/g, "<br>");

      const acts = document.createElement("div");
      acts.className = "ai-msg-actions";
      const btnText = document.createElement("button");
      btnText.type = "button";
      btnText.className = "flat-btn sm accent-outline";
      btnText.textContent = "+ На слайд";
      btnText.addEventListener("click", () => {
        Core.addElement("text", { w: 960, h: 360, data: { text: replyText.slice(0, 900) } });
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
      if (!document.getElementById("present-overlay")?.classList.contains("hidden")) return;

      const tag = (document.activeElement?.tagName || "").toLowerCase();
      const isTyping = tag === "input" || tag === "textarea" || tag === "select" || document.activeElement?.isContentEditable;

      if (e.key === "F5") {
        e.preventDefault();
        global.SCSSlidesPresent?.start(e.shiftKey ? Core.getActiveSlideIndex() : 0);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); Core.saveDraft(false); return; }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "h")) {
        e.preventDefault();
        global.SCSSlidesTools?.openFindBar(e.key.toLowerCase() === "h");
        return;
      }

      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); if (e.shiftKey) Core.redo(); else Core.undo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.code === "KeyR" || e.code === "KeyY")) { e.preventDefault(); Core.redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === "KeyG") {
        e.preventDefault();
        if (e.shiftKey) {
          if (Core.ungroupSelectedElements()) showToast("Группа расформирована (Ctrl+Shift+G)");
        } else {
          if (Core.groupSelectedElements()) showToast("Объекты объединены в группу (Ctrl+G)");
          else showToast("Выделите минимум 2 объекта для группировки");
        }
      }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); Core.duplicateSelectedElements(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") { if (Core.copySelected() > 0) showToast("Скопировано"); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") { Core.pasteClipboard(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); Core.selectAllOnSlide(); }
      else if (e.key === "Delete" || e.key === "Backspace") { if (Core.getSelectedElements().length) { e.preventDefault(); Core.deleteSelectedElements(); } }
      else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        const sel = Core.getSelectedElements().filter(el => !el.locked);
        if (!sel.length) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : (e.key === "ArrowRight" ? step : 0);
        const dy = e.key === "ArrowUp" ? -step : (e.key === "ArrowDown" ? step : 0);
        Core.updateElementsBatch(sel.map(el => ({ id: el.id, patch: { x: el.x + dx, y: el.y + dy } })), { coalesceKey: `nudge-${e.key}` });
      } else if (e.key === "Escape") {
        closeAllDropdowns();
        formatPainterStyle = null;
        Core.clearSelection();
      }
    });

    document.addEventListener("paste", (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) { e.preventDefault(); handleImageFile(file); return; }
        }
      }
    });
  }

  function scheduleActiveThumbRefresh() {
    clearTimeout(activeThumbTimer);
    activeThumbTimer = setTimeout(() => {
      const { deck, activeSlide, theme } = Core.getState();
      if (!activeSlide) return;
      const card = document.querySelector(`.slide-thumb-card[data-slide-id="${activeSlide.id}"]`);
      if (!card) { renderFilmstrip(); return; }
      renderSlideThumbContent(card, activeSlide, theme, deck);
    }, 250);
  }

  /* === Инициализация UI === */
  function initUI() {
    if (!(global.SCSApi && global.SCSApi.isLoggedIn())) {
      const next = encodeURIComponent("presentations/slides.html" + (global.location.search || ""));
      global.location.replace("../index.html?next=" + next);
      return;
    }
    document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light");

    // Визуальное меню «+ Слайд ▾» с мини-картинкой для каждого макета
    const addSlideMenu = document.getElementById("add-slide-dropdown");
    if (addSlideMenu) {
      addSlideMenu.innerHTML = T.LAYOUTS.map(l => `
        <button type="button" class="layout-gallery-item" data-add-layout="${l.id}" title="${esc(l.desc)}">
          ${T.getLayoutPreviewSvg(l.id)}
          <span class="layout-gallery-name">${esc(l.name)}</span>
        </button>
      `).join("");
      addSlideMenu.querySelectorAll("[data-add-layout]").forEach(btn => {
        btn.addEventListener("click", () => { Core.addSlide(btn.dataset.addLayout); closeAllDropdowns(); });
      });
    }

    // Вкладки ленты
    document.querySelectorAll("#slides-ribbon-tabs .ribbon-tab").forEach(btn => {
      btn.addEventListener("click", () => {
        activeRibbonTab = btn.dataset.ribbon;
        renderRibbon();
      });
    });

    document.getElementById("deck-title-input")?.addEventListener("input", e => Core.setTitle(e.target.value));
    document.getElementById("deck-tag-input")?.addEventListener("input", e => Core.setTag(e.target.value));
    document.getElementById("deck-privacy-btn")?.addEventListener("click", () => {
      const isPriv = Core.togglePrivacy();
      showToast(isPriv ? "Презентация приватная (видна только в профиле)" : "Презентация публичная (видна в недавних и архиве)");
    });

    // Переключение AI и Пресетов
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
    document.getElementById("toggle-presets-btn")?.addEventListener("click", () => {
      const ps = document.getElementById("presets-sidebar");
      const btn = document.getElementById("toggle-presets-btn");
      const nextHidden = !ps.classList.contains("hidden");
      ps.classList.toggle("hidden", nextHidden);
      btn.classList.toggle("is-active", !nextHidden);
      if (!nextHidden) global.SCSSlidesTools?.renderPresetsSidebar();
      applyStageScale();
    });
    document.getElementById("close-presets-btn")?.addEventListener("click", () => {
      document.getElementById("presets-sidebar")?.classList.add("hidden");
      document.getElementById("toggle-presets-btn")?.classList.remove("is-active");
      applyStageScale();
    });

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
    document.addEventListener("click", (e) => { if (!e.target.closest(".dropdown-wrap")) closeAllDropdowns(); });

    document.getElementById("save-main-btn")?.addEventListener("click", () => {
      const rec = Core.saveToProfile(null, false, false);
      if (!rec) Core.saveDraft(false);
    });

    document.querySelectorAll("[data-action]").forEach(btn => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.action;
        closeAllDropdowns();
        if (act === "save-draft") Core.saveDraft(false);
        else if (act === "save-profile-public") Core.saveToProfile(false, false, false);
        else if (act === "save-profile-private") Core.saveToProfile(true, false, false);
        else if (act === "save-profile-new") Core.saveToProfile(null, true, false);
        else if (act === "new-deck") {
          if (confirm("Создать новую презентацию? Несохранённые в профиль изменения будут заменены.")) {
            Core.createNewDeck();
            showToast("Создана новая презентация");
          }
        } else if (act === "export-json") global.SCSSlidesIO?.exportJSON();
        else if (act === "import-json") document.getElementById("slide-json-input")?.click();
        else if (act === "import-pptx") document.getElementById("slide-pptx-input")?.click();
        else if (act === "export-pdf") global.SCSSlidesIO?.exportPDF();
        else if (act === "export-pptx") global.SCSSlidesIO?.exportPPTX();
        else if (act === "export-png") global.SCSSlidesIO?.exportCurrentSlidePNG();
      });
    });

    document.getElementById("start-present-btn")?.addEventListener("click", (e) => {
      global.SCSSlidesPresent?.start(e.shiftKey ? Core.getActiveSlideIndex() : 0);
    });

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

    document.getElementById("btn-zoom-in")?.addEventListener("click", () => { zoomMode = Math.min(2, Number((currentScale + 0.15).toFixed(2))); applyStageScale(); });
    document.getElementById("btn-zoom-out")?.addEventListener("click", () => { zoomMode = Math.max(0.25, Number((currentScale - 0.15).toFixed(2))); applyStageScale(); });
    document.getElementById("btn-zoom-fit")?.addEventListener("click", () => { zoomMode = "fit"; applyStageScale(); });

    document.querySelectorAll("#inspector-tabs .inspector-tab").forEach(btn => {
      btn.addEventListener("click", () => { inspectorTab = btn.dataset.tab; renderInspector(); });
    });

    document.getElementById("slide-image-input")?.addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) handleImageFile(f); e.target.value = ""; });
    document.getElementById("slide-json-input")?.addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) global.SCSSlidesIO?.importJSONFile(f); e.target.value = ""; });
    document.getElementById("slide-pptx-input")?.addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) global.SCSSlidesIO?.importPPTXFile?.(f); e.target.value = ""; });
    document.getElementById("master-logo-input")?.addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) handleMasterLogoFile(f); e.target.value = ""; });

    // События модалки Мастера слайдов
    document.getElementById("sm-accent-color")?.addEventListener("input", () => { draftMasterAccentCustom = true; });
    document.getElementById("sm-bg-color")?.addEventListener("input", () => { draftMasterBgCustom = true; });
    document.getElementById("sm-accent-dropper")?.addEventListener("click", () => {
      const inp = document.getElementById("sm-accent-color");
      pickColorWithEyedropper((hex) => { if (inp) inp.value = hex; draftMasterAccentCustom = true; }, inp);
    });
    document.getElementById("sm-bg-dropper")?.addEventListener("click", () => {
      const inp = document.getElementById("sm-bg-color");
      pickColorWithEyedropper((hex) => { if (inp) inp.value = hex; draftMasterBgCustom = true; }, inp);
    });
    document.getElementById("sm-accent-reset")?.addEventListener("click", () => {
      draftMasterAccentCustom = false;
      const base = T.getTheme(Core.getState().deck?.themeId);
      const inp = document.getElementById("sm-accent-color");
      if (inp) inp.value = toColorHex(base.accent, base, "#6366f1");
      showToast("Акцент сброшен к теме");
    });
    document.getElementById("sm-bg-reset")?.addEventListener("click", () => {
      draftMasterBgCustom = false;
      const base = T.getTheme(Core.getState().deck?.themeId);
      const inp = document.getElementById("sm-bg-color");
      if (inp) inp.value = toColorHex(base.bg, base, "#0f172a");
      const grad = document.getElementById("sm-bg-grad-enabled");
      if (grad) grad.checked = false;
      showToast("Фон сброшен к теме");
    });
    document.getElementById("sm-logo-upload-btn")?.addEventListener("click", () => document.getElementById("master-logo-input")?.click());
    document.getElementById("sm-logo-remove-btn")?.addEventListener("click", () => {
      draftMasterLogoSrc = "";
      renderMasterLogoPreview("");
    });
    document.getElementById("sm-reset-all-btn")?.addEventListener("click", () => {
      Core.resetMaster();
      closeModal("slide-master-modal");
      showToast("Мастер слайдов сброшен к стандартной теме");
    });
    document.getElementById("sm-apply-btn")?.addEventListener("click", () => {
      const gradOn = Boolean(document.getElementById("sm-bg-grad-enabled")?.checked);
      Core.updateMaster({
        enabled: true,
        headingFont: document.getElementById("sm-heading-font")?.value || "",
        bodyFont: document.getElementById("sm-body-font")?.value || "",
        accentColor: draftMasterAccentCustom ? (document.getElementById("sm-accent-color")?.value || "") : "",
        bgColor: (draftMasterBgCustom || gradOn) ? (document.getElementById("sm-bg-color")?.value || "") : "",
        bgGradientEnabled: gradOn,
        bgColor2: document.getElementById("sm-bg-color2")?.value || "#1e1b4b",
        bgAngle: Number(document.getElementById("sm-bg-angle")?.value ?? 135),
        logoSrc: draftMasterLogoSrc,
        logoPos: document.getElementById("sm-logo-pos")?.value || "top-right",
        logoWidth: Number(document.getElementById("sm-logo-width")?.value ?? 110),
        logoOpacity: Math.max(0.1, Math.min(1, (Number(document.getElementById("sm-logo-opacity")?.value ?? 90)) / 100)),
        topBarHeight: Number(document.getElementById("sm-top-bar")?.value ?? 0),
        bottomBarHeight: Number(document.getElementById("sm-bottom-bar")?.value ?? 0),
        hideOnFirst: Boolean(document.getElementById("sm-hide-first")?.checked)
      });
      closeModal("slide-master-modal");
      showToast("Мастер слайдов применён ко всем слайдам");
    });
    document.getElementById("table-import-csv-btn")?.addEventListener("click", () => document.getElementById("table-csv-input")?.click());
    document.getElementById("table-csv-input")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const grid = parseDelimitedGrid(String(r.result || ""));
        if (!grid.length) return showToast("Файл пуст");
        modalTableCells = grid;
        document.getElementById("table-rows-input").value = String(grid.length);
        document.getElementById("table-cols-input").value = String(grid[0].length);
        renderTableModalGrid();
        showToast(`Импортирована таблица ${grid.length}×${grid[0].length}`);
      };
      r.readAsText(f, "utf-8");
      e.target.value = "";
    });

    // Drag-and-drop изображений и формул из пресетов прямо на холст
    const vp = document.getElementById("stage-viewport");
    if (vp) {
      vp.addEventListener("dragover", (e) => {
        e.preventDefault();
        vp.classList.add("drop-active");
      });
      vp.addEventListener("dragleave", () => vp.classList.remove("drop-active"));
      vp.addEventListener("drop", (e) => {
        vp.classList.remove("drop-active");
        const file = e.dataTransfer?.files?.[0];
        if (file && file.type.startsWith("image/")) {
          e.preventDefault();
          handleImageFile(file);
          return;
        }
        try {
          const raw = e.dataTransfer?.getData("text/plain") || "";
          const data = JSON.parse(raw);
          if (data && data.type === "scs-formula" && data.latex) {
            e.preventDefault();
            Core.addElement("formula", { data: { latex: data.latex, caption: "" } });
            showToast("Формула из пресета добавлена на слайд");
          }
        } catch {}
      });
      if (typeof ResizeObserver === "function") new ResizeObserver(() => applyStageScale()).observe(vp);
      window.addEventListener("resize", applyStageScale);
    }

    document.querySelectorAll("[data-close-modal]").forEach(btn => btn.addEventListener("click", () => closeModal(btn.dataset.closeModal)));
    document.querySelectorAll(".modal-backdrop").forEach(bd => bd.addEventListener("click", (e) => { if (e.target === bd) bd.classList.add("hidden"); }));

    document.getElementById("formula-latex-input")?.addEventListener("input", updateFormulaModalPreview);
    document.getElementById("formula-modal-apply")?.addEventListener("click", applyFormulaModal);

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

    document.getElementById("table-rows-input")?.addEventListener("input", renderTableModalGrid);
    document.getElementById("table-cols-input")?.addEventListener("input", renderTableModalGrid);
    document.getElementById("table-modal-apply")?.addEventListener("click", applyTableModal);

    document.getElementById("ai-form")?.addEventListener("submit", handleAiSubmit);

    Core.on("change", (payload) => {
      renderHeaderMeta();
      renderStage();

      const fastThumbReasons = ["el-move", "el-resize", "el-rotate", "el-update"];
      if (fastThumbReasons.includes(payload?.reason)) {
        scheduleActiveThumbRefresh();
      } else {
        clearTimeout(activeThumbTimer);
        renderFilmstrip();
      }

      const focusInRibbon = Boolean(document.getElementById("slides-ribbon-content")?.contains(document.activeElement));
      if (!(payload?.reason === "el-update" && focusInRibbon)) {
        renderRibbon();
      }

      const focusInInspector = Boolean(document.getElementById("inspector-body")?.contains(document.activeElement));
      if (!(payload?.reason === "el-update" && focusInInspector)) {
        renderInspector();
      }
    });
    Core.on("selection", () => {
      renderStage();
      renderRibbon();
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

    // === Совместная работа в реальном времени ===
    Core.on("change", (payload) => {
      if (payload && payload.reason === "slide-select") return;
      if (global.SCSCollab && global.SCSCollab.isActive()) global.SCSCollab.notifyLocalChange();
    });
    Core.on("meta", () => {
      if (global.SCSCollab && global.SCSCollab.isActive()) global.SCSCollab.notifyLocalChange();
    });
    Core.on("work-saved", (info) => {
      if (info && info.id) startSlidesCollab(info.id);
    });

    window.addEventListener("message", onTtsMessage);
    bindKeyboardShortcuts();
    Promise.resolve(Core.initFromStorageOrUrl()).then(() => {
      const st = Core.getState();
      if (st && st.activeWorkId) startSlidesCollab(st.activeWorkId);
      else bindSlidesShareButton();
    });
  }

  function bindSlidesShareButton() {
    const btn = document.getElementById("collab-share-btn");
    if (!btn) return;
    btn.onclick = async () => {
      const st = Core.getState();
      if (st.activeWorkId && global.SCSCollab && global.SCSCollab.isConnected() && global.SCSCollab.getWorkId() === st.activeWorkId) {
        global.SCSCollab.openShareModal(st.activeWorkId);
        return;
      }
      const wasUnsaved = !st.activeWorkId;
      const id = await Core.ensureCloudSaved(wasUnsaved ? true : null);
      if (!id || !global.SCSCollab) {
        showToast("Не удалось сохранить черновик презентации в облако");
        return;
      }
      if (wasUnsaved) showToast("Презентация сохранена как черновик в облаке — теперь пригласите соавтора по email");
      startSlidesCollab(id);
      global.SCSCollab.openShareModal(id);
    };
  }

  function addTextBlockFromExternal(text) {
    const raw = String(text || "").trim();
    if (!raw) return false;
    let st = null;
    try {
      st = Core.getState();
      if (!st || !st.deck) {
        Core.createNewDeck();
        st = Core.getState();
      }
    } catch {
      try { Core.createNewDeck(); st = Core.getState(); } catch { return false; }
    }
    if (!st || !st.deck) return false;
    const slide = st.activeSlide || Core.getActiveSlide();
    if (!slide) return false;
    const size = st.slideSize || { width: st.deck.width || 1280, height: st.deck.height || 720 };
    const sw = Math.max(320, Number(size.width) || 1280);
    const sh = Math.max(240, Number(size.height) || 720);
    const elements = Array.isArray(slide.elements) ? slide.elements : [];

    const w = Math.max(240, Math.min(sw - 80, Math.round(sw * 0.62)));
    const approxCharsPerLine = Math.max(20, Math.floor(w / 12));
    const approxLines = Math.max(raw.split(/\r?\n/).length, Math.ceil(raw.length / approxCharsPerLine));
    const h = Math.max(90, Math.min(Math.max(120, sh - 80), Math.round(50 + approxLines * 24)));

    const maxBottom = elements.reduce((m, e) => {
      const bottom = (Number(e.y) || 0) + (Number(e.h) || 0);
      return Math.max(m, bottom);
    }, 0);
    let x = Math.round((sw - w) / 2) + ((elements.length % 3) - 1) * 18;
    let y = maxBottom + 18;
    if (y + h > sh - 24) y = Math.max(24, sh - h - 40);
    x = Math.max(24, Math.min(sw - w - 24, x));
    y = Math.max(24, Math.min(sh - h - 24, y));

    const fontSize = raw.length > 500 ? 18 : (raw.length > 260 ? 22 : (raw.length > 120 ? 26 : 30));
    const created = Core.addElement("text", {
      x, y, w, h,
      style: {
        fontSize,
        lineHeight: 1.4,
        padding: 14,
        bgColor: "surface",
        borderColor: "accent",
        borderWidth: 1
      },
      data: { text: raw, role: "body" }
    });
    return Boolean(created);
  }

  function addFormulaToActiveSlide(latex) {
    const raw = String(latex || "").trim();
    if (!raw) return false;
    let st = null;
    try {
      st = Core.getState();
      if (!st || !st.deck) {
        Core.createNewDeck();
        st = Core.getState();
      }
    } catch {
      try { Core.createNewDeck(); st = Core.getState(); } catch { return false; }
    }
    if (!st || !st.deck) return false;
    const slide = st.activeSlide || Core.getActiveSlide();
    if (!slide) return false;
    const size = st.slideSize || { width: st.deck.width || 1280, height: st.deck.height || 720 };
    const sw = Math.max(320, Number(size.width) || 1280);
    const sh = Math.max(240, Number(size.height) || 720);
    const elements = Array.isArray(slide.elements) ? slide.elements : [];

    const w = Math.max(220, Math.min(sw - 100, Math.round(sw * 0.5)));
    const h = 150;
    const maxBottom = elements.reduce((m, e) => Math.max(m, (Number(e.y) || 0) + (Number(e.h) || 0)), 0);
    let x = Math.round((sw - w) / 2) + ((elements.length % 3) - 1) * 18;
    let y = maxBottom + 18;
    if (y + h > sh - 24) y = Math.max(24, Math.round((sh - h) / 2) + ((elements.length % 3) - 1) * 14);
    x = Math.max(24, Math.min(sw - w - 24, x));
    y = Math.max(24, Math.min(sh - h - 24, y));

    const created = Core.addElement("formula", {
      x, y, w, h,
      data: { latex: raw }
    });
    return Boolean(created);
  }

  function onTtsMessage(event) {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data) return;
    if (data.type === "scs-tts-add-slide") {
      const ok = addTextBlockFromExternal(data.text);
      try {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({ type: "scs-tts-slide-added", ok }, event.origin);
        }
      } catch {}
      return;
    }
    if (data.type === "scs-tts-insert-latex") {
      const ok = addFormulaToActiveSlide(data.latex);
      try {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({ type: "scs-tts-latex-inserted", ok, target: "slides" }, event.origin);
        }
      } catch {}
    }
  }

  function startSlidesCollab(workId) {
    if (!workId || !global.SCSCollab || !global.SCSApi || !global.SCSApi.isLoggedIn()) return;
    if (global.SCSCollab.isActive() && global.SCSCollab.getWorkId() === workId) return;
    global.SCSCollab.setupShareButton(workId, "collab-share-btn", "collab-online");
    global.SCSCollab.connect({
      workId,
      getSnapshot: () => Core.buildCollabSnapshot(),
      applySnapshot: (snap) => Core.applyCollabSnapshot(snap),
      onForbidden: () => { Core.setAccessRole("editor"); },
      onDeleted: () => { bindSlidesShareButton(); },
      onRevoked: () => { bindSlidesShareButton(); },
      onError: (msg) => { if (msg && msg.message) showToast(msg.message); }
    });
  }

  document.addEventListener("DOMContentLoaded", initUI);

  global.SCSSlidesCanvas = {
    renderSlideToDom,
    syncEmbedOverlays,
    runMorphTransition,
    renderGraphToCanvas,
    renderRichSlideText,
    openSlideMasterModal,
    pickColorWithEyedropper,
    showToast
  };
})(window);
