/* SCS Presentations — Экспорт и импорт (JSON, PDF, PPTX с произвольными размерами/40 фигурами/осями/GeoGebra, PNG) */
(function (global) {
  const T = global.SCSSlidesThemes;
  const Core = global.SCSSlidesCore;
  const Canvas = global.SCSSlidesCanvas;

  const PPTX_CDN_URLS = [
    "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js",
    "https://unpkg.com/pptxgenjs@3.12.0/dist/pptxgen.bundle.js"
  ];

  let pptxLoaderPromise = null;

  function toast(msg) { Canvas?.showToast?.(msg); }

  function escXml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeFilename(title, ext) {
    const clean = String(title || "presentation").trim().replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, "_").slice(0, 80) || "presentation";
    return `${clean}.${ext}`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 300);
  }

  /* === 1. JSON === */
  function exportJSON() {
    const deck = Core.exportDeckJSON();
    const blob = new Blob([JSON.stringify(deck, null, 2)], { type: "application/json;charset=utf-8" });
    downloadBlob(blob, safeFilename(deck.title, "scs-slides.json"));
    toast("Презентация сохранена в JSON");
  }

  function importJSONFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const rawDeck = parsed && Array.isArray(parsed.slides)
          ? parsed
          : (parsed && parsed.deck && Array.isArray(parsed.deck.slides) ? parsed.deck : null);
        if (!rawDeck) return toast("Файл не содержит корректную презентацию SCS");
        Core.loadDeck(rawDeck, { resetHistory: false });
        toast(`Импортировано слайдов: ${rawDeck.slides.length}`);
      } catch (err) {
        toast(`Ошибка чтения JSON: ${err.message}`);
      }
    };
    reader.readAsText(file, "utf-8");
  }

  /* === 2. PDF (с учётом реального размера слайдов) === */
  function exportPDF() {
    const { deck, theme } = Core.getState();
    const root = document.getElementById("slides-print-root");
    if (!root || !deck) return;

    const firstSz = Core.getSlideSize(deck.slides[0], deck);
    let dynStyle = document.getElementById("scs-dynamic-print-page");
    if (!dynStyle) {
      dynStyle = document.createElement("style");
      dynStyle.id = "scs-dynamic-print-page";
      document.head.appendChild(dynStyle);
    }
    dynStyle.textContent = `@media print { @page { size: ${(firstSz.width / 96).toFixed(3)}in ${(firstSz.height / 96).toFixed(3)}in; margin: 0; } }`;

    root.innerHTML = "";
    for (const slide of deck.slides) {
      const sz = Core.getSlideSize(slide, deck);
      const page = document.createElement("div");
      page.className = "print-slide-page";
      page.style.width = `${sz.width}px`;
      page.style.height = `${sz.height}px`;
      page.appendChild(Canvas.renderSlideToDom(slide, theme, { interactive: false, size: sz, graphDpr: 2, thumb: true }));
      root.appendChild(page);
    }

    const cleanup = () => { root.innerHTML = ""; window.removeEventListener("afterprint", cleanup); };
    window.addEventListener("afterprint", cleanup);
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  }

  /* === 3. Растеризация SVG / формул / графиков / осей / фигур === */
  const MATH_INLINE_CSS = `
    .scs-math { font-family: "Cambria Math", "STIX Two Math", Georgia, "Times New Roman", serif; display: inline; line-height: 1.4; }
    .scs-math-display { display: block; text-align: center; }
    .scs-m-var { font-style: italic; padding-right: 1px; }
    .scs-m-op { padding: 0 3px; }
    .scs-m-sym { padding: 0 1px; }
    .scs-m-bold { font-weight: 700; font-style: normal; }
    .scs-m-text, .scs-m-rm { font-style: normal; font-family: system-ui, sans-serif; font-size: 0.92em; padding: 0 2px; }
    .scs-m-bb { font-weight: 600; font-style: normal; }
    .scs-m-overline { border-top: 1px solid currentColor; padding-top: 1px; display: inline-block; }
    .scs-m-underline { border-bottom: 1px solid currentColor; padding-bottom: 1px; display: inline-block; }
    .scs-m-accent { display: inline-flex; flex-direction: column; align-items: center; vertical-align: baseline; line-height: 1; }
    .scs-m-accent-mark { font-size: 0.65em; line-height: 0.35; margin-bottom: -0.22em; }
    .scs-m-frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; margin: 0 3px; font-size: 0.88em; }
    .scs-m-num { padding: 0 4px 1px; border-bottom: 1px solid currentColor; width: 100%; text-align: center; }
    .scs-m-den { padding: 1px 4px 0; text-align: center; }
    .scs-m-sqrt { display: inline-flex; align-items: stretch; vertical-align: middle; margin: 0 2px; }
    .scs-m-root-deg { font-size: 0.65em; margin-right: -2px; }
    .scs-m-rad { font-size: 1.15em; line-height: 1; }
    .scs-m-radicand { border-top: 1px solid currentColor; padding: 1px 3px 0; }
    .scs-m-base-wrap { display: inline-flex; align-items: baseline; white-space: nowrap; }
    .scs-m-sub { font-size: 0.72em; transform: translateY(0.28em); display: inline-block; }
    .scs-m-sup { font-size: 0.72em; transform: translateY(-0.42em); display: inline-block; }
    .scs-m-subsup { display: inline-flex; flex-direction: column; font-size: 0.68em; line-height: 1.05; vertical-align: middle; }
    .scs-m-bigop { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; margin: 0 3px; line-height: 1; }
    .scs-m-bigsym { font-size: 1.35em; }
    .scs-m-lim-sup, .scs-m-lim-sub { font-size: 0.68em; }
    .scs-m-matrix, .scs-m-cases { display: inline-flex; align-items: stretch; vertical-align: middle; margin: 4px 6px; }
    .scs-m-delim-svg { display: flex; width: 10px; }
    .scs-m-cases-brace { display: flex; width: 14px; margin-right: 4px; }
    .scs-m-table, .scs-m-cases-table { border-collapse: separate; border-spacing: 10px 4px; }
  `;

  function svgStringToPng(svgStr, w, h, scale = 2) {
    return new Promise((resolve, reject) => {
      const dataUri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgStr);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(h * scale);
          const ctx = canvas.getContext("2d");
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/png"));
        } catch (err) { reject(err); }
      };
      img.onerror = () => reject(new Error("SVG rasterization failed"));
      img.src = dataUri;
    });
  }

  function svgForeignObjectToPng(htmlContent, w, h, scale = 2) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <foreignObject width="100%" height="100%">
        <div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px;margin:0;padding:0;overflow:hidden;font-family:Inter,system-ui,sans-serif;">
          <style>${MATH_INLINE_CSS}</style>
          ${htmlContent}
        </div>
      </foreignObject>
    </svg>`;
    return svgStringToPng(svg, w, h, scale);
  }

  function renderGraphElementToPng(el, theme) {
    const scale = 2;
    const w = Math.max(120, Math.round(el.w));
    const h = Math.max(80, Math.round(el.h));
    const headerH = el.data?.title ? 28 : 0;

    const fullCanvas = document.createElement("canvas");
    fullCanvas.width = w * scale;
    fullCanvas.height = h * scale;
    const ctx = fullCanvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = theme.graphBg || "#0b1220";
    ctx.fillRect(0, 0, w, h);

    if (headerH) {
      ctx.fillStyle = theme.text || "#f1f5f9";
      ctx.font = "600 13px Inter, system-ui, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(el.data.title, 10, headerH / 2 + 1);
    }

    const plotCanvas = document.createElement("canvas");
    plotCanvas.setAttribute("width", String(w));
    plotCanvas.setAttribute("height", String(Math.max(40, h - headerH)));
    Canvas.renderGraphToCanvas(plotCanvas, el.data, theme, scale);
    ctx.drawImage(plotCanvas, 0, headerH, w, Math.max(40, h - headerH));

    return fullCanvas.toDataURL("image/png");
  }

  async function renderFormulaElementToPng(el, theme) {
    const st = el.style || {};
    const bg = T.resolveThemeColor(st.bgColor, theme, theme.surface);
    const bd = T.resolveThemeColor(st.borderColor, theme, theme.accent);
    const col = T.resolveThemeColor(st.color, theme, theme.text);
    const latexHtml = global.SCSLatex
      ? global.SCSLatex.renderToString(el.data?.latex || "", true, false)
      : escXml(el.data?.latex || "");
    const capHtml = el.data?.caption
      ? `<div style="font-size:14px;opacity:0.75;margin-top:6px;text-align:center;">${escXml(el.data.caption)}</div>`
      : "";
    const html = `<div style="box-sizing:border-box;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:${bg};color:${col};border:${st.borderWidth ? `${st.borderWidth}px solid ${bd}` : "none"};padding:${Number(st.padding ?? 18)}px;font-size:${Number(st.fontSize || 38)}px;">
      ${latexHtml}
      ${capHtml}
    </div>`;
    return svgForeignObjectToPng(html, Math.max(60, Math.round(el.w)), Math.max(40, Math.round(el.h)), 2);
  }

  async function exportCurrentSlidePNG() {
    const { activeSlide, theme, deck, slideSize } = Core.getState();
    if (!activeSlide) return;
    toast(`Рендерим слайд в PNG (${slideSize.width * 2}×${slideSize.height * 2})...`);
    try {
      const dom = Canvas.renderSlideToDom(activeSlide, theme, { interactive: false, size: slideSize, graphDpr: 2, thumb: true });
      dom.querySelectorAll("canvas").forEach(cv => {
        const img = document.createElement("img");
        img.src = cv.toDataURL("image/png");
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.display = "block";
        cv.replaceWith(img);
      });

      const wrapper = document.createElement("div");
      wrapper.appendChild(dom);
      const slideCss = `
        * { box-sizing: border-box; margin: 0; padding: 0; }
        .slide-surface { position: relative; overflow: hidden; }
        .slide-el { position: absolute; transform-origin: center center; }
        .el-text-content { width:100%;height:100%;overflow:hidden;white-space:pre-wrap;word-break:break-word; }
        .el-text-bullet { display:flex;align-items:flex-start;gap:8px; }
        .el-text-bullet-dot { color:${theme.accent};font-weight:700; }
        .el-formula-box { width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px; }
        .el-formula-caption { font-size:14px;opacity:0.72;text-align:center; }
        .el-graph-box, .el-embed-box, .el-axis-box { width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden; }
        .el-graph-header { padding:6px 10px 4px;font-size:14px;font-weight:600; }
        .el-embed-bar { padding:5px 10px;background:#0f172a;color:#e2e8f0;font-size:12px;font-weight:600; }
        .el-image-box { width:100%;height:100%;display:flex;flex-direction:column; }
        .el-image-box img { width:100%;flex:1;min-height:0; }
        .el-shape-box { width:100%;height:100%;position:relative;display:flex;align-items:center;justify-content:center; }
        .el-shape-svg { position:absolute;inset:0;width:100%;height:100%; }
        .el-shape-label { position:relative;z-index:1;padding:6px 12px;width:100%;text-align:center; }
        .el-table-box { width:100%;height:100%; }
        .el-table { width:100%;height:100%;border-collapse:collapse;table-layout:fixed; }
        .el-table th, .el-table td { padding:7px 10px;border:1px solid ${theme.border};text-align:left; }
        .el-table th { font-weight:700;background:${theme.accentSoft}; }
        .el-code-box { width:100%;height:100%;display:flex;flex-direction:column;font-family:Consolas,monospace; }
        .el-code-lang { font-size:11px;text-transform:uppercase;opacity:0.65;padding-bottom:6px;margin-bottom:8px;border-bottom:1px solid rgba(148,163,184,0.2); }
        .el-code-pre { white-space:pre-wrap;line-height:1.48; }
      `;
      const pngDataUrl = await svgForeignObjectToPng(`<style>${slideCss}</style>${wrapper.innerHTML}`, slideSize.width, slideSize.height, 2);
      const res = await fetch(pngDataUrl);
      const blob = await res.blob();
      const slideIdx = Core.getActiveSlideIndex() + 1;
      downloadBlob(blob, safeFilename(`${deck.title || "slide"}_s${slideIdx}`, "png"));
      toast(`Слайд #${slideIdx} экспортирован в PNG`);
    } catch {
      toast("Не удалось экспортировать PNG (используйте экспорт в PDF или PPTX)");
    }
  }

  /* === 4. Экспорт в PowerPoint (.pptx) === */
  function loadPptxGenJS() {
    if (typeof global.PptxGenJS === "function") return Promise.resolve(global.PptxGenJS);
    if (pptxLoaderPromise) return pptxLoaderPromise;
    pptxLoaderPromise = new Promise((resolve, reject) => {
      let idx = 0;
      const tryNext = () => {
        if (idx >= PPTX_CDN_URLS.length) {
          pptxLoaderPromise = null;
          reject(new Error("Не удалось загрузить PptxGenJS (проверьте доступ к интернету)"));
          return;
        }
        const script = document.createElement("script");
        script.src = PPTX_CDN_URLS[idx++];
        script.async = true;
        script.onload = () => { if (typeof global.PptxGenJS === "function") resolve(global.PptxGenJS); else tryNext(); };
        script.onerror = tryNext;
        document.head.appendChild(script);
      };
      tryNext();
    });
    return pptxLoaderPromise;
  }

  function parsePptxColor(colorStr, fallback = "0F172A") {
    const s = String(colorStr || "").trim();
    const hex6 = s.match(/^#([0-9a-fA-F]{6})$/);
    if (hex6) return { color: hex6[1].toUpperCase(), transparency: 0 };
    const hex8 = s.match(/^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})$/);
    if (hex8) {
      const alpha = parseInt(hex8[2], 16) / 255;
      return { color: hex8[1].toUpperCase(), transparency: Math.max(0, Math.min(100, Math.round((1 - alpha) * 100))) };
    }
    const rgbaMatch = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)/i);
    if (rgbaMatch) {
      const hex = [rgbaMatch[1], rgbaMatch[2], rgbaMatch[3]]
        .map(v => Math.max(0, Math.min(255, Number(v))).toString(16).padStart(2, "0"))
        .join("").toUpperCase();
      const alpha = rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, parseFloat(rgbaMatch[4]))) : 1;
      return { color: hex, transparency: Math.max(0, Math.min(100, Math.round((1 - alpha) * 100))) };
    }
    return { color: fallback, transparency: 0 };
  }

  function toPptxFill(colorStr, fallback = "172033") {
    const parsed = parsePptxColor(colorStr, fallback);
    return parsed.transparency > 0 ? { color: parsed.color, transparency: parsed.transparency } : { color: parsed.color };
  }

  function hexClean(colorStr, fallback = "0F172A") {
    return parsePptxColor(colorStr, fallback).color;
  }

  function cleanFontFace(fontFamily) {
    return String(fontFamily || "Inter").split(",")[0].replace(/["']/g, "").trim() || "Inter";
  }

  function formulaToPlainUnicode(latex) {
    if (!global.SCSLatex) return String(latex || "");
    const tmp = document.createElement("div");
    tmp.innerHTML = global.SCSLatex.renderToString(latex, false, false);
    return (tmp.textContent || latex || "").trim();
  }

  function pxToIn(px) {
    return Number((Number(px || 0) / 96).toFixed(3));
  }

  async function exportPPTX() {
    const { deck, theme } = Core.getState();
    if (!deck) return;
    toast("Подготовка PowerPoint (.pptx)...");

    let PptxGenJS;
    try { PptxGenJS = await loadPptxGenJS(); }
    catch (err) { toast(err.message); return; }

    try {
      const pptx = new PptxGenJS();
      const deckW = Number(deck.width) || T.SLIDE_WIDTH;
      const deckH = Number(deck.height) || T.SLIDE_HEIGHT;
      if (deckW === 1280 && deckH === 720) {
        pptx.layout = "LAYOUT_WIDE";
      } else {
        pptx.defineLayout({ name: "SCS_CUSTOM", width: pxToIn(deckW), height: pxToIn(deckH) });
        pptx.layout = "SCS_CUSTOM";
      }
      pptx.title = deck.title || "SCS Presentation";
      pptx.author = "SCS Platform";

      const nativeShapeMap = {
        rect: pptx.ShapeType.rect,
        "flow-process": pptx.ShapeType.rect,
        rounded: pptx.ShapeType.roundRect,
        pill: pptx.ShapeType.roundRect,
        ellipse: pptx.ShapeType.ellipse,
        triangle: pptx.ShapeType.triangle,
        "right-triangle": pptx.ShapeType.rtTriangle,
        diamond: pptx.ShapeType.diamond,
        "flow-decision": pptx.ShapeType.diamond,
        parallelogram: pptx.ShapeType.parallelogram,
        "flow-data": pptx.ShapeType.parallelogram,
        trapezoid: pptx.ShapeType.trapezoid,
        pentagon: pptx.ShapeType.pentagon,
        hexagon: pptx.ShapeType.hexagon,
        octagon: pptx.ShapeType.octagon,
        line: pptx.ShapeType.line,
        arrow: pptx.ShapeType.rightArrow,
        "arrow-left": pptx.ShapeType.leftArrow,
        "arrow-up": pptx.ShapeType.upArrow,
        "arrow-down": pptx.ShapeType.downArrow,
        "double-arrow": pptx.ShapeType.leftRightArrow,
        "block-arrow": pptx.ShapeType.rightArrow,
        chevron: pptx.ShapeType.chevron,
        callout: pptx.ShapeType.wedgeRectCallout,
        "callout-round": pptx.ShapeType.wedgeRoundRectCallout,
        cloud: pptx.ShapeType.cloud,
        heart: pptx.ShapeType.heart,
        "star-4": pptx.ShapeType.star4,
        "star-5": pptx.ShapeType.star5,
        "star-6": pptx.ShapeType.star6,
        "star-8": pptx.ShapeType.star8
      };

      for (const slide of deck.slides) {
        const pSlide = pptx.addSlide();
        pSlide.background = { color: hexClean(slide.background || theme.bg, "0F172A") };

        const sorted = [...(slide.elements || [])].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

        for (const el of sorted) {
          const x = pxToIn(el.x), y = pxToIn(el.y);
          const w = Math.max(0.2, pxToIn(el.w)), h = Math.max(0.08, pxToIn(el.h));
          const rotate = Number(el.rotation || 0);
          const st = el.style || {};

          if (el.type === "text") {
            const colorHex = hexClean(T.resolveThemeColor(st.color, theme, theme.text), "F1F5F9");
            const bgToken = T.resolveThemeColor(st.bgColor, theme, "transparent");
            const rawLines = String(el.data?.text || "").split("\n").map(line =>
              line
                .replace(/\$([^$\n]+?)\$/g, (_, expr) => formulaToPlainUnicode(expr))
                .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1 ($2)")
                .replace(/\*\*([^*]+)\*\*/g, "$1")
                .replace(/\*([^*\n]+)\*/g, "$1")
                .replace(/^\s*[-*]\s+/, "• ")
            );
            const opts = {
              x, y, w, h, rotate,
              fontFace: cleanFontFace(st.fontFamily || theme.bodyFont),
              fontSize: Math.max(8, Math.round(Number(st.fontSize || 28) * 0.72)),
              bold: Number(st.fontWeight || 400) >= 600,
              italic: st.fontStyle === "italic",
              underline: st.textDecoration === "underline",
              strike: st.textDecoration === "line-through",
              align: st.textAlign || "left",
              valign: "top",
              color: colorHex,
              margin: Number(st.padding ?? 8) * 0.75
            };
            if (bgToken && bgToken !== "transparent") opts.fill = toPptxFill(bgToken, "172033");
            if (st.borderWidth) opts.line = { color: hexClean(T.resolveThemeColor(st.borderColor, theme, theme.border), "64748B"), pt: Number(st.borderWidth) };
            pSlide.addText(rawLines.join("\n"), opts);
          } else if (el.type === "shape") {
            const kind = el.data?.shapeKind || "rect";
            const fillTok = T.resolveThemeColor(st.fillColor, theme, theme.accentSoft);
            const strokeTok = T.resolveThemeColor(st.strokeColor, theme, theme.accent);
            const nativeShape = nativeShapeMap[kind];

            if (nativeShape) {
              const shapeOpts = {
                x, y, w, h, rotate,
                fill: fillTok !== "transparent" ? toPptxFill(fillTok, "6366F1") : undefined,
                line: Number(st.strokeWidth ?? 2) > 0 && strokeTok !== "transparent"
                  ? { color: hexClean(strokeTok, "6366F1"), pt: Number(st.strokeWidth ?? 2) }
                  : undefined
              };
              if (el.data?.label) {
                pSlide.addText(el.data.label, {
                  ...shapeOpts, shape: nativeShape,
                  color: hexClean(T.resolveThemeColor(st.color, theme, theme.text), "F1F5F9"),
                  fontSize: Math.round(Number(st.fontSize || 22) * 0.72),
                  bold: Number(st.fontWeight || 600) >= 600,
                  align: "center", valign: "middle"
                });
              } else {
                pSlide.addShape(nativeShape, shapeOpts);
              }
            } else {
              // Сложные векторные фигуры (щит, цилиндр, рамка, кольцо, облачко мысли и т.д.) -> чёткий 2× PNG
              try {
                const svg = T.buildShapeSvg(kind, el.w, el.h, fillTok, strokeTok, Number(st.strokeWidth ?? 2));
                const png = await svgStringToPng(svg, Math.max(40, Math.round(el.w)), Math.max(24, Math.round(el.h)), 2);
                pSlide.addImage({ data: png, x, y, w, h, rotate });
              } catch {}
            }
          } else if (el.type === "table") {
            const cells = Array.isArray(el.data?.cells) ? el.data.cells : [[""]];
            const hasHeader = el.data?.headerRow !== false;
            const headFillObj = toPptxFill(T.resolveThemeColor(st.headerBg, theme, theme.accentSoft), "312E81");
            const borderHex = hexClean(T.resolveThemeColor(st.borderColor, theme, theme.border), "64748B");
            const textHex = hexClean(T.resolveThemeColor(st.color, theme, theme.text), "F1F5F9");

            const pptxRows = cells.map((row, rIdx) =>
              row.map(val => ({
                text: String(val ?? ""),
                options: {
                  bold: hasHeader && rIdx === 0,
                  fill: hasHeader && rIdx === 0 ? headFillObj : undefined,
                  color: textHex,
                  fontSize: Math.max(9, Math.round(Number(st.fontSize || 20) * 0.72))
                }
              }))
            );
            pSlide.addTable(pptxRows, { x, y, w, h, border: { type: "solid", pt: 1, color: borderHex }, valign: "middle" });
          } else if (el.type === "graph") {
            pSlide.addImage({ data: renderGraphElementToPng(el, theme), x, y, w, h, rotate });
          } else if (el.type === "chart") {
            try {
              const cv = document.createElement("canvas");
              cv.setAttribute("width", String(Math.max(240, Math.round(el.w))));
              cv.setAttribute("height", String(Math.max(180, Math.round(el.h))));
              global.SCSSlidesCharts?.renderChartToCanvas?.(cv, el.data, theme, 2);
              pSlide.addImage({ data: cv.toDataURL("image/png"), x, y, w, h, rotate });
            } catch {}
          } else if (el.type === "axis") {
            try {
              const svg = global.SCSSlidesTools?.buildAxisSvgString?.(el.data, theme) || "";
              if (svg) {
                const png = await svgStringToPng(svg, Math.max(120, Math.round(el.w)), Math.max(60, Math.round(el.h)), 2);
                pSlide.addImage({ data: png, x, y, w, h, rotate });
              }
            } catch {}
          } else if (el.type === "embed") {
            pSlide.addText(`${el.data?.title || "GeoGebra"}\n${el.data?.url || ""}`, {
              x, y, w, h, rotate,
              fontFace: "Inter", fontSize: 14,
              color: hexClean(theme.accentText, "A5B4FC"),
              fill: toPptxFill(theme.surface, "172033"),
              line: { color: hexClean(theme.accent, "6366F1"), pt: 1.5 },
              align: "center", valign: "middle"
            });
          } else if (el.type === "formula") {
            try {
              const png = await renderFormulaElementToPng(el, theme);
              pSlide.addImage({ data: png, x, y, w, h, rotate });
            } catch {
              pSlide.addText(formulaToPlainUnicode(el.data?.latex || ""), {
                x, y, w, h, rotate, fontFace: "Cambria Math",
                fontSize: Math.max(12, Math.round(Number(st.fontSize || 34) * 0.72)),
                color: hexClean(T.resolveThemeColor(st.color, theme, theme.text), "F1F5F9"),
                fill: toPptxFill(T.resolveThemeColor(st.bgColor, theme, theme.surface), "172033"),
                align: "center", valign: "middle"
              });
            }
          } else if (el.type === "image" && el.data?.src) {
            if (el.data.src.startsWith("data:image/")) pSlide.addImage({ data: el.data.src, x, y, w, h, rotate });
            else pSlide.addImage({ path: el.data.src, x, y, w, h, rotate });
          } else if (el.type === "code") {
            pSlide.addText(String(el.data?.code || ""), {
              x, y, w, h, rotate, fontFace: "Consolas",
              fontSize: Math.max(9, Math.round(Number(st.fontSize || 20) * 0.72)),
              color: hexClean(st.color || "#e2e8f0", "E2E8F0"),
              fill: toPptxFill(T.resolveThemeColor(st.bgColor, theme, theme.codeBg), "090E1A"),
              line: { color: hexClean(T.resolveThemeColor(st.borderColor, theme, theme.border), "475569"), pt: 1 },
              valign: "top", margin: 10
            });
          }
        }
      }

      await pptx.writeFile({ fileName: safeFilename(deck.title, "pptx") });
      toast("PowerPoint (.pptx) успешно экспортирован");
    } catch (err) {
      console.error("[SCSSlidesIO] PPTX error:", err);
      toast(`Ошибка экспорта PPTX: ${err.message}`);
    }
  }

  global.SCSSlidesIO = {
    exportJSON,
    importJSONFile,
    exportPDF,
    exportPPTX,
    exportCurrentSlidePNG
  };
})(window);
