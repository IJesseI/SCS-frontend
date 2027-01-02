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

  function archiveExportBlob(blob, filename, contentType) {
    try {
      const st = Core.getState();
      const workId = st && st.activeWorkId;
      if (!workId || !global.SCSApi || !global.SCSApi.isLoggedIn()) return Promise.resolve(null);
      return global.SCSApi.uploadWorkExport(workId, filename, blob, contentType)
        .then((exp) => {
          toast(`Файл «${filename}» отправлен в архив`);
          return exp;
        })
        .catch((err) => {
          toast(`Файл скачан, но не отправлен в архив: ${(err && err.message) || "ошибка сети"}`);
          return null;
        });
    } catch {
      return Promise.resolve(null);
    }
  }

  /* === 1. JSON === */
  function exportJSON() {
    const deck = Core.exportDeckJSON();
    const blob = new Blob([JSON.stringify(deck, null, 2)], { type: "application/json;charset=utf-8" });
    const filename = safeFilename(deck.title, "scs-slides.json");
    downloadBlob(blob, filename);
    toast("Презентация сохранена в JSON");
    archiveExportBlob(blob, filename, "application/json");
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
        .el-text-content { width:100%;height:100%;display:flex;flex-direction:column;justify-content:var(--txt-valign,flex-start);overflow:visible;white-space:pre-wrap;word-break:break-word; }
        .el-text-bullet { display:flex;align-items:flex-start;gap:8px; }
        .el-text-bullet-dot { color:${theme.accent};font-weight:700; }
        .el-formula-box { width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px; }
        .el-formula-caption { font-size:14px;opacity:0.72;text-align:center; }
        .el-graph-box, .el-embed-box, .el-axis-box { width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden; }
        .el-graph-header { padding:6px 10px 4px;font-size:14px;font-weight:600; }
        .el-embed-bar { padding:5px 10px;background:#0f172a;color:#e2e8f0;font-size:12px;font-weight:600; }
        .el-image-box { width:100%;height:100%;display:flex;flex-direction:column; }
        .el-image-clip-wrap { width:100%;flex:1;min-height:0;overflow:hidden;position:relative;display:flex;align-items:center;justify-content:center; }
        .el-image-clip-wrap img { width:100%;height:100%;display:block; }
        .el-image-clip-wrap.el-image-frame-polaroid { background:#ffffff;padding:10px 10px 26px 10px;border:1px solid rgba(15,23,42,0.18); }
        .slide-master-bar-top, .slide-master-bar-bottom { position:absolute;left:0;right:0;z-index:1; }
        .slide-master-bar-top { top:0; } .slide-master-bar-bottom { bottom:0; }
        .slide-master-logo { position:absolute;z-index:4;object-fit:contain;max-height:22%; }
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
      const pngName = safeFilename(`${deck.title || "slide"}_s${slideIdx}`, "png");
      downloadBlob(blob, pngName);
      toast(`Слайд #${slideIdx} экспортирован в PNG`);
      archiveExportBlob(blob, pngName, "image/png");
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

      const master = deck.master && deck.master.enabled ? deck.master : null;

      for (let sIdx = 0; sIdx < deck.slides.length; sIdx++) {
        const slide = deck.slides[sIdx];
        const sz = Core.getSlideSize(slide, deck);
        const pSlide = pptx.addSlide();
        pSlide.background = { color: hexClean(slide.background || theme.bg, "0F172A") };

        // Экспорт декоративных полос и логотипа Мастера слайдов
        if (master && !(master.hideOnFirst && sIdx === 0)) {
          if (master.topBarHeight > 0) {
            pSlide.addShape(pptx.ShapeType.rect, {
              x: 0, y: 0, w: pxToIn(sz.width), h: pxToIn(master.topBarHeight),
              fill: toPptxFill(theme.accent, "6366F1")
            });
          }
          if (master.bottomBarHeight > 0) {
            pSlide.addShape(pptx.ShapeType.rect, {
              x: 0, y: pxToIn(sz.height - master.bottomBarHeight), w: pxToIn(sz.width), h: pxToIn(master.bottomBarHeight),
              fill: toPptxFill(theme.accent, "6366F1")
            });
          }
          if (master.logoSrc && master.logoSrc.startsWith("data:image/")) {
            const lwPx = master.logoWidth || 110;
            const lhPx = Math.round(lwPx * 0.5);
            const padX = 28;
            const padTop = Math.max(20, (master.topBarHeight || 0) + 14);
            const padBot = Math.max(20, (master.bottomBarHeight || 0) + 14);
            let lx = sz.width - padX - lwPx;
            let ly = padTop;
            if (master.logoPos === "top-left") { lx = padX; ly = padTop; }
            else if (master.logoPos === "bottom-left") { lx = padX; ly = sz.height - padBot - lhPx; }
            else if (master.logoPos === "bottom-right") { lx = sz.width - padX - lwPx; ly = sz.height - padBot - lhPx; }
            pSlide.addImage({ data: master.logoSrc, x: pxToIn(lx), y: pxToIn(ly), w: pxToIn(lwPx), h: pxToIn(lhPx), sizing: { type: "contain", w: pxToIn(lwPx), h: pxToIn(lhPx) } });
          }
        }

        const sorted = [...(slide.elements || [])].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

        for (const el of sorted) {
          const x = pxToIn(el.x), y = pxToIn(el.y);
          const w = Math.max(0.2, pxToIn(el.w)), h = Math.max(0.08, pxToIn(el.h));
          const rotate = Number(el.rotation || 0);
          const st = el.style || {};

          if (el.type === "text") {
            const colorHex = hexClean(T.resolveThemeColor(st.color, theme, theme.text), "F1F5F9");
            const bgToken = T.resolveThemeColor(st.bgColor, theme, "transparent");
            const rawLines = el.data?.plainText
              ? String(el.data?.text || "").split("\n")
              : String(el.data?.text || "").split("\n").map(line =>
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
              valign: st.verticalAlign || "top",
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

            if (nativeShape && !st.gradEnabled && !el.data?.lineMeta) {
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
              // Сложные векторные фигуры, наклонные/пунктирные линии и градиенты -> чёткий 2× PNG
              try {
                const gradOpts = st.gradEnabled
                  ? { enabled: true, id: el.id, color1: fillTok === "transparent" ? theme.accent : fillTok, color2: st.gradColor2 || theme.accent, angle: Number(st.gradAngle ?? 135) }
                  : null;
                const svg = T.buildShapeSvg(kind, el.w, el.h, fillTok, strokeTok, Number(st.strokeWidth ?? 2), gradOpts, { borderRadius: st.borderRadius, lineMeta: el.data?.lineMeta });
                const png = await svgStringToPng(svg, Math.max(12, Math.round(el.w)), Math.max(12, Math.round(el.h)), 2);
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

      const pptxFilename = safeFilename(deck.title, "pptx");
      const pptxOut = await pptx.write({ outputType: "blob" });
      const pptxBlob = pptxOut instanceof Blob
        ? pptxOut
        : new Blob([pptxOut], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
      downloadBlob(pptxBlob, pptxFilename);
      toast("PowerPoint (.pptx) успешно экспортирован");
      archiveExportBlob(pptxBlob, pptxFilename, "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    } catch (err) {
      console.error("[SCSSlidesIO] PPTX error:", err);
      toast(`Ошибка экспорта PPTX: ${err.message}`);
    }
  }

  /* === 5. Автономный импорт PowerPoint (.pptx -> SCS Presentations) === */
  const EMU_PER_PX = 9525;

  const PPTX_PRST_MAP = {
    rect: "rect",
    roundRect: "rounded",
    snip1Rect: "rounded",
    round2SameRect: "rounded",
    round1Rect: "rounded",
    ellipse: "ellipse",
    triangle: "triangle",
    rtTriangle: "right-triangle",
    diamond: "diamond",
    flowChartDecision: "flow-decision",
    flowChartProcess: "flow-process",
    flowChartInputOutput: "flow-data",
    parallelogram: "parallelogram",
    trapezoid: "trapezoid",
    pentagon: "pentagon",
    homePlate: "chevron",
    hexagon: "hexagon",
    octagon: "octagon",
    plus: "cross",
    pie: "semicircle",
    frame: "frame",
    donut: "ring",
    line: "line",
    straightConnector1: "line",
    rightArrow: "arrow",
    leftArrow: "arrow-left",
    upArrow: "arrow-up",
    downArrow: "arrow-down",
    leftRightArrow: "double-arrow",
    chevron: "chevron",
    bentArrow: "elbow-arrow",
    can: "cylinder",
    flowChartMagneticDisk: "cylinder",
    flowChartDocument: "document",
    cloud: "cloud",
    star4: "star-4",
    star5: "star-5",
    star6: "star-6",
    star8: "star-8",
    wedgeRectCallout: "callout",
    wedgeRoundRectCallout: "callout-round",
    cloudCallout: "callout-cloud",
    ribbon: "ribbon",
    ribbon2: "ribbon",
    heart: "heart",
    shield: "shield"
  };

  async function unzipPptx(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd === -1) throw new Error("Файл не является корректным ZIP / .pptx архивом");

    const count = view.getUint16(eocd + 10, true);
    let cd = view.getUint32(eocd + 16, true);
    const dec = new TextDecoder("utf-8");
    const entries = new Map();

    for (let i = 0; i < count; i++) {
      if (cd + 46 > bytes.length || view.getUint32(cd, true) !== 0x02014b50) break;
      const method = view.getUint16(cd + 10, true);
      const compSize = view.getUint32(cd + 20, true);
      const nameLen = view.getUint16(cd + 28, true);
      const extraLen = view.getUint16(cd + 30, true);
      const commentLen = view.getUint16(cd + 32, true);
      const lhOff = view.getUint32(cd + 42, true);
      const name = dec.decode(bytes.subarray(cd + 46, cd + 46 + nameLen)).replace(/\\/g, "/");
      cd += 46 + nameLen + extraLen + commentLen;

      const isMedia = name.startsWith("ppt/media/");
      const wantXml =
        name === "ppt/presentation.xml" ||
        name === "ppt/_rels/presentation.xml.rels" ||
        /^ppt\/slides\/slide\d+\.xml$/i.test(name) ||
        /^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/i.test(name) ||
        /^ppt\/slideLayouts\/slideLayout\d*\.xml$/i.test(name) ||
        /^ppt\/slideLayouts\/_rels\/slideLayout\d*\.xml\.rels$/i.test(name) ||
        /^ppt\/theme\/theme\d*\.xml$/i.test(name) ||
        /^ppt\/slideMasters\/slideMaster\d*\.xml$/i.test(name) ||
        /^ppt\/slideMasters\/_rels\/slideMaster\d*\.xml\.rels$/i.test(name);

      if (!isMedia && !wantXml) continue;

      const lNameLen = view.getUint16(lhOff + 26, true);
      const lExtraLen = view.getUint16(lhOff + 28, true);
      const start = lhOff + 30 + lNameLen + lExtraLen;
      const slice = bytes.subarray(start, start + compSize);
      let raw;
      if (method === 0) {
        raw = slice;
      } else if (method === 8) {
        const ds = new DecompressionStream("deflate-raw");
        const w = ds.writable.getWriter();
        w.write(slice);
        w.close();
        raw = new Uint8Array(await new Response(ds.readable).arrayBuffer());
      } else {
        continue;
      }
      entries.set(name, isMedia ? raw : dec.decode(raw));
    }
    return entries;
  }

  function xmlParse(str) {
    if (!str) return null;
    try {
      const doc = new DOMParser().parseFromString(str, "application/xml");
      if (doc.querySelector("parsererror")) return null;
      return doc;
    } catch {
      return null;
    }
  }

  function xmlChildren(node, localName) {
    if (!node || !node.childNodes) return [];
    const target = localName ? localName.toLowerCase() : null;
    const out = [];
    for (let i = 0; i < node.childNodes.length; i++) {
      const ch = node.childNodes[i];
      if (ch.nodeType !== 1) continue;
      if (!target || (ch.localName || ch.nodeName || "").toLowerCase() === target) out.push(ch);
    }
    return out;
  }

  function xmlChild(node, localName) {
    return xmlChildren(node, localName)[0] || null;
  }

  function xmlDescendant(node, localName) {
    if (!node) return null;
    const target = localName.toLowerCase();
    const all = node.getElementsByTagName("*");
    for (let i = 0; i < all.length; i++) {
      if ((all[i].localName || "").toLowerCase() === target) return all[i];
    }
    return null;
  }

  function xmlDescendants(node, localName) {
    if (!node) return [];
    const target = localName.toLowerCase();
    const all = node.getElementsByTagName("*");
    const out = [];
    for (let i = 0; i < all.length; i++) {
      if ((all[i].localName || "").toLowerCase() === target) out.push(all[i]);
    }
    return out;
  }

  function xmlAttrLocal(node, localName) {
    if (!node || !node.attributes) return "";
    const target = localName.toLowerCase();
    for (let i = 0; i < node.attributes.length; i++) {
      const a = node.attributes[i];
      if ((a.localName || a.name || "").toLowerCase() === target) return a.value || "";
    }
    return "";
  }

  function resolveZipRelPath(baseDir, target) {
    const clean = String(target || "").replace(/\\/g, "/");
    if (clean.startsWith("/")) return clean.slice(1);
    const parts = (baseDir ? baseDir.split("/").filter(Boolean) : []).concat(clean.split("/"));
    const stack = [];
    for (const p of parts) {
      if (!p || p === ".") continue;
      if (p === "..") stack.pop();
      else stack.push(p);
    }
    return stack.join("/");
  }

  function parseRelsMap(relsStr, baseDir) {
    const map = new Map();
    const doc = xmlParse(relsStr);
    if (!doc) return map;
    for (const rel of xmlDescendants(doc, "relationship")) {
      const id = rel.getAttribute("Id") || "";
      const target = rel.getAttribute("Target") || "";
      const type = rel.getAttribute("Type") || "";
      if (id && target) map.set(id, { target: resolveZipRelPath(baseDir, target), type });
    }
    return map;
  }

  function relTarget(relsMap, rId) {
    const entry = rId ? relsMap.get(rId) : null;
    return entry ? entry.target : "";
  }

  function findRelByType(relsMap, suffix) {
    for (const entry of relsMap.values()) {
      if (entry.type && entry.type.toLowerCase().endsWith(suffix.toLowerCase())) return entry.target;
    }
    return "";
  }

  function parseThemeColors(themeStr) {
    const defaults = {
      dk1: "#0f172a", tx1: "#0f172a",
      lt1: "#ffffff", bg1: "#ffffff",
      dk2: "#334155", tx2: "#334155",
      lt2: "#f1f5f9", bg2: "#f1f5f9",
      accent1: "#6366f1", accent2: "#ec4899", accent3: "#10b981",
      accent4: "#f59e0b", accent5: "#3b82f6", accent6: "#8b5cf6"
    };
    const doc = xmlParse(themeStr);
    const clrScheme = doc ? xmlDescendant(doc, "clrscheme") : null;
    if (!clrScheme) return defaults;
    for (const child of xmlChildren(clrScheme)) {
      const name = (child.localName || "").toLowerCase();
      const srgb = xmlChild(child, "srgbclr");
      const sys = xmlChild(child, "sysclr");
      const val = srgb?.getAttribute("val") || sys?.getAttribute("lastClr") || "";
      if (/^[0-9a-fA-F]{6}$/.test(val)) {
        defaults[name] = `#${val.toLowerCase()}`;
      }
    }
    defaults.tx1 = defaults.dk1;
    defaults.bg1 = defaults.lt1;
    defaults.tx2 = defaults.dk2;
    defaults.bg2 = defaults.lt2;
    return defaults;
  }

  function parseDrawingColor(container, scheme) {
    if (!container) return null;
    const srgb = xmlChild(container, "srgbclr");
    const schemeClr = xmlChild(container, "schemeclr");
    const clrNode = srgb || schemeClr;
    if (!clrNode) return null;

    let hex = null;
    if (srgb) {
      const v = (srgb.getAttribute("val") || "").trim();
      if (/^[0-9a-fA-F]{6}$/.test(v)) hex = `#${v.toLowerCase()}`;
    } else if (schemeClr) {
      const key = (schemeClr.getAttribute("val") || "").toLowerCase();
      hex = scheme[key] || null;
    }
    if (!hex) return null;

    const alphaNode = xmlChild(clrNode, "alpha");
    if (alphaNode) {
      const aVal = parseInt(alphaNode.getAttribute("val") || "100000", 10);
      if (Number.isFinite(aVal)) {
        if (aVal <= 0) return "transparent";
        if (aVal < 100000) {
          const alpha = Math.max(0, Math.min(1, aVal / 100000));
          const r = parseInt(hex.slice(1, 3), 16);
          const g = parseInt(hex.slice(3, 5), 16);
          const b = parseInt(hex.slice(5, 7), 16);
          return `rgba(${r},${g},${b},${alpha.toFixed(2)})`;
        }
      }
    }
    return hex;
  }

  function parseFillInfo(container, scheme) {
    if (!container) return null;
    if (xmlChild(container, "nofill")) return { kind: "none" };
    const solid = xmlChild(container, "solidfill");
    if (solid) {
      const c = parseDrawingColor(solid, scheme);
      if (!c || c === "transparent") return { kind: "none" };
      return { kind: "solid", color: c };
    }
    const grad = xmlChild(container, "gradfill");
    if (grad) {
      const gsLst = xmlChild(grad, "gslst");
      const stops = xmlChildren(gsLst, "gs").map(gs => parseDrawingColor(gs, scheme)).filter(c => c && c !== "transparent");
      const lin = xmlChild(grad, "lin");
      const rawAng = lin ? parseInt(lin.getAttribute("ang") || "0", 10) / 60000 : 45;
      const cssAngle = Math.round((rawAng + 90) % 360);
      if (stops.length >= 2) {
        return { kind: "grad", color1: stops[0], color2: stops[stops.length - 1], angle: cssAngle };
      }
      if (stops.length === 1) return { kind: "solid", color: stops[0] };
    }
    return null;
  }

  function extractBgFromCSld(cSld, scheme) {
    if (!cSld) return null;
    const bgNode = xmlChild(cSld, "bg");
    if (!bgNode) return null;
    const bgPr = xmlChild(bgNode, "bgpr");
    const bgFill = parseFillInfo(bgPr, scheme);
    if (bgFill?.kind === "solid") return { css: bgFill.color, primary: bgFill.color };
    if (bgFill?.kind === "grad") return { css: `linear-gradient(${bgFill.angle}deg, ${bgFill.color1}, ${bgFill.color2})`, primary: bgFill.color1 };
    const bgRef = xmlChild(bgNode, "bgref");
    const refCol = parseDrawingColor(bgRef, scheme);
    if (refCol && refCol !== "transparent") return { css: refCol, primary: refCol };
    return null;
  }

  function isBrightColor(colorStr) {
    const m = String(colorStr || "").match(/^#([0-9a-fA-F]{6})$/);
    if (!m) return false;
    const r = parseInt(m[1].slice(0, 2), 16);
    const g = parseInt(m[1].slice(2, 4), 16);
    const b = parseInt(m[1].slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }

  function readXfrm(node) {
    const xfrm = xmlChild(node, "xfrm");
    if (!xfrm) return null;
    const off = xmlChild(xfrm, "off");
    const ext = xmlChild(xfrm, "ext");
    const chOff = xmlChild(xfrm, "choff");
    const chExt = xmlChild(xfrm, "chext");
    const rotAttr = parseInt(xfrm.getAttribute("rot") || "0", 10);
    return {
      x: off ? (parseInt(off.getAttribute("x") || "0", 10) || 0) : 0,
      y: off ? (parseInt(off.getAttribute("y") || "0", 10) || 0) : 0,
      w: ext ? (parseInt(ext.getAttribute("cx") || "0", 10) || 0) : 0,
      h: ext ? (parseInt(ext.getAttribute("cy") || "0", 10) || 0) : 0,
      chX: chOff ? (parseInt(chOff.getAttribute("x") || "0", 10) || 0) : 0,
      chY: chOff ? (parseInt(chOff.getAttribute("y") || "0", 10) || 0) : 0,
      chW: chExt ? (parseInt(chExt.getAttribute("cx") || "0", 10) || 0) : 0,
      chH: chExt ? (parseInt(chExt.getAttribute("cy") || "0", 10) || 0) : 0,
      flipH: xfrm.getAttribute("flipH") === "1",
      flipV: xfrm.getAttribute("flipV") === "1",
      rot: Number.isFinite(rotAttr) ? Math.round(rotAttr / 60000) : 0
    };
  }

  function mapEmuBoxRaw(xf, ctx) {
    const rawX = ((xf.x - ctx.chX) * ctx.sx + ctx.offX) / EMU_PER_PX;
    const rawY = ((xf.y - ctx.chY) * ctx.sy + ctx.offY) / EMU_PER_PX;
    const rawW = (xf.w * ctx.sx) / EMU_PER_PX;
    const rawH = (xf.h * ctx.sy) / EMU_PER_PX;
    return {
      rawX, rawY, rawW, rawH,
      x: Math.round(rawX),
      y: Math.round(rawY),
      w: Math.max(2, Math.round(rawW)),
      h: Math.max(2, Math.round(rawH)),
      flipH: Boolean(xf.flipH),
      flipV: Boolean(xf.flipV),
      rotation: ((xf.rot + (ctx.rot || 0)) % 360)
    };
  }

  async function mediaBytesToDataUrl(bytes, path) {
    const ext = (path.split(".").pop() || "png").toLowerCase();
    const mimeMap = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
    const mime = mimeMap[ext];
    if (!mime) return "";

    const blob = new Blob([bytes], { type: mime });
    // Сжимаем крупные растровые картинки, чтобы 27+ слайдов свободно помещались в localStorage
    if (mime !== "image/svg+xml" && bytes.length > 180 * 1024 && global.SCSImage?.convertImageFileToJpegDataUrl) {
      try {
        return await global.SCSImage.convertImageFileToJpegDataUrl(blob, 0.84, 1280);
      } catch {}
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
  }

  function parseRPrStyle(rPr, scheme, fontScale = 1) {
    if (!rPr) return {};
    const out = {};
    const szRaw = parseInt(rPr.getAttribute("sz") || "0", 10);
    if (szRaw >= 400) {
      out.fontSize = Math.max(8, Math.min(160, Math.round((szRaw / 100) * 1.333 * fontScale)));
    }
    const bAttr = rPr.getAttribute("b");
    if (bAttr !== null) out.fontWeight = bAttr === "1" ? 700 : 400;
    const iAttr = rPr.getAttribute("i");
    if (iAttr !== null) out.fontStyle = iAttr === "1" ? "italic" : "normal";
    const u = rPr.getAttribute("u") || "";
    const strike = rPr.getAttribute("strike") || "";
    if (u && u !== "none") out.textDecoration = "underline";
    else if (strike && strike !== "noStrike") out.textDecoration = "line-through";
    const col = parseDrawingColor(xmlChild(rPr, "solidfill"), scheme);
    if (col && col !== "transparent") out.color = col;
    const latin = xmlChild(rPr, "latin");
    const face = latin?.getAttribute("typeface") || "";
    if (face && !face.startsWith("+")) {
      out.fontFamily = `"${face}", Inter, system-ui, sans-serif`;
    }
    const spcRaw = parseInt(rPr.getAttribute("spc") || "0", 10);
    if (Number.isFinite(spcRaw) && spcRaw !== 0) {
      out.letterSpacing = Number(((spcRaw / 100) * 1.333).toFixed(2));
    }
    return out;
  }

  function extractPlaceholderDefaults(doc, scheme) {
    const map = new Map();
    if (!doc) return map;
    const spTree = xmlDescendant(doc, "sptree");
    if (!spTree) return map;
    for (const sp of xmlChildren(spTree, "sp")) {
      const ph = xmlDescendant(xmlChild(sp, "nvsppr"), "ph");
      if (!ph) continue;
      const phType = (ph.getAttribute("type") || "body").toLowerCase();
      const txBody = xmlChild(sp, "txbody");
      const lstStyle = xmlChild(txBody, "lststyle");
      const lvl1 = xmlChild(lstStyle, "lvl1ppr");
      const defRPr = xmlChild(lvl1, "defrpr");
      const pNode = xmlChild(txBody, "p");
      const pPr = xmlChild(pNode, "ppr");
      const style = parseRPrStyle(defRPr, scheme, 1);
      const algn = pPr?.getAttribute("algn") || lvl1?.getAttribute("algn") || "";
      if (algn === "ctr") style.textAlign = "center";
      else if (algn === "r") style.textAlign = "right";
      else if (algn === "just") style.textAlign = "justify";
      else if (algn === "l") style.textAlign = "left";
      map.set(phType, style);
    }
    return map;
  }

  function extractTxBodyInfo(txBody, scheme, slideNumber = 1, inheritedStyle = null) {
    if (!txBody) return { text: "", style: {} };

    const bodyPr = xmlChild(txBody, "bodypr");
    let fontScale = 1;
    let verticalAlign = "top";
    let padLeft = 10, padRight = 10, padTop = 5, padBottom = 5;
    if (bodyPr) {
      const anchor = bodyPr.getAttribute("anchor") || "";
      if (anchor === "ctr") verticalAlign = "middle";
      else if (anchor === "b") verticalAlign = "bottom";
      const readIns = (attr, defPx) => {
        const v = bodyPr.getAttribute(attr);
        if (v === null || v === "") return defPx;
        const n = parseInt(v, 10);
        return Number.isFinite(n) ? Math.max(0, Math.round(n / EMU_PER_PX)) : defPx;
      };
      padLeft = readIns("lIns", 10);
      padRight = readIns("rIns", 10);
      padTop = readIns("tIns", 5);
      padBottom = readIns("bIns", 5);

      const normFit = xmlChild(bodyPr, "normautofit");
      if (normFit && normFit.getAttribute("fontScale")) {
        const fs = parseInt(normFit.getAttribute("fontScale"), 10);
        if (Number.isFinite(fs) && fs > 10000 && fs <= 100000) fontScale = fs / 100000;
      }
    }

    const lstStyle = xmlChild(txBody, "lststyle");
    const lvl1DefRPr = xmlChild(xmlChild(lstStyle, "lvl1ppr"), "defrpr");
    const localDefStyle = parseRPrStyle(lvl1DefRPr, scheme, fontScale);

    const paras = xmlChildren(txBody, "p");
    const lines = [];
    let firstRunStyle = null;
    let firstAlign = null;
    let lineHeight = 1.18;

    for (const p of paras) {
      const pPr = xmlChild(p, "ppr");
      if (pPr) {
        if (!firstAlign) {
          const algn = pPr.getAttribute("algn") || "";
          if (algn === "ctr") firstAlign = "center";
          else if (algn === "r") firstAlign = "right";
          else if (algn === "just") firstAlign = "justify";
          else if (algn === "l") firstAlign = "left";
        }
        const lnSpc = xmlChild(pPr, "lnspc");
        const spcPct = xmlChild(lnSpc, "spcpct");
        if (spcPct && spcPct.getAttribute("val")) {
          const pct = parseInt(spcPct.getAttribute("val"), 10) / 100000;
          if (Number.isFinite(pct) && pct >= 0.7 && pct <= 3) {
            lineHeight = Number(Math.max(1.12, pct * 1.15).toFixed(2));
          }
        }
      }
      const hasBullet = Boolean(pPr && !xmlChild(pPr, "bunone") && (xmlChild(pPr, "buchar") || xmlChild(pPr, "buautonum")));
      let line = "";
      for (const ch of xmlChildren(p)) {
        const ln = (ch.localName || "").toLowerCase();
        if (ln === "r" || ln === "fld") {
          const tNode = xmlChild(ch, "t");
          let txt = tNode ? (tNode.textContent || "") : "";
          if (ln === "fld" && (ch.getAttribute("type") || "").toLowerCase() === "slidenum" && !txt.trim()) {
            txt = String(slideNumber);
          }
          line += txt;
          if (!firstRunStyle && txt.trim()) {
            firstRunStyle = parseRPrStyle(xmlChild(ch, "rpr"), scheme, fontScale);
          }
        } else if (ln === "br") {
          line += "\n";
        }
      }
      if (hasBullet && line.trim()) lines.push(`• ${line}`);
      else lines.push(line);
    }

    const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd();
    const style = {
      ...(inheritedStyle || {}),
      ...localDefStyle,
      ...(firstRunStyle || {}),
      verticalAlign,
      lineHeight,
      paddingTop: padTop,
      paddingRight: padRight,
      paddingBottom: padBottom,
      paddingLeft: padLeft,
      padding: Math.min(padTop, padLeft)
    };
    if (firstAlign) style.textAlign = firstAlign;
    return { text, style };
  }

  function buildPptxLineElement(box, lnNode, lnFill, scheme, groupId, zIndex) {
    const rawSw = lnNode && lnNode.getAttribute("w") ? parseInt(lnNode.getAttribute("w"), 10) / EMU_PER_PX : 1.5;
    const sw = Math.max(1, Number(rawSw.toFixed(2)));
    const strokeColor = lnFill && lnFill.kind !== "none" ? (lnFill.color || lnFill.color1 || "#64748b") : "#64748b";
    const dash = xmlChild(lnNode, "prstdash")?.getAttribute("val") || "solid";
    const headEnd = xmlChild(lnNode, "headend")?.getAttribute("type") || "none";
    const tailEnd = xmlChild(lnNode, "tailend")?.getAttribute("type") || "none";
    const hasArrow = (headEnd && headEnd !== "none") || (tailEnd && tailEnd !== "none");

    let x = Math.round(box.rawX);
    let y = Math.round(box.rawY);
    let w = Math.round(box.rawW);
    let h = Math.round(box.rawH);
    let x1, y1, x2, y2;

    if (box.rawH < 1.5) {
      // Горизонтальная линия
      const padH = Math.max(hasArrow ? 16 : 10, Math.ceil(sw) + 8);
      y = Math.round(box.rawY - padH / 2);
      h = padH;
      w = Math.max(4, w);
      x1 = box.flipH ? 1 : 0; y1 = 0.5;
      x2 = box.flipH ? 0 : 1; y2 = 0.5;
    } else if (box.rawW < 1.5) {
      // Вертикальная линия
      const padW = Math.max(hasArrow ? 16 : 10, Math.ceil(sw) + 8);
      x = Math.round(box.rawX - padW / 2);
      w = padW;
      h = Math.max(4, h);
      x1 = 0.5; y1 = box.flipV ? 1 : 0;
      x2 = 0.5; y2 = box.flipV ? 0 : 1;
    } else {
      // Диагональная линия (как графики ренты Тюнена на слайдах 15 и 18)
      w = Math.max(4, w);
      h = Math.max(4, h);
      x1 = box.flipH ? 1 : 0; y1 = box.flipV ? 1 : 0;
      x2 = box.flipH ? 0 : 1; y2 = box.flipV ? 0 : 1;
    }

    return {
      id: Core.makeId("el"),
      groupId: groupId || null,
      type: "shape",
      x, y, w, h,
      rotation: box.rotation,
      zIndex,
      opacity: 1,
      locked: false,
      style: {
        fillColor: "transparent",
        strokeColor,
        strokeWidth: sw,
        color: strokeColor,
        fontSize: 16,
        fontWeight: 500
      },
      data: {
        shapeKind: "line",
        label: "",
        lineMeta: { x1, y1, x2, y2, dash, headEnd, tailEnd }
      }
    };
  }

  async function parseSpTreeNodes(spTree, ctx, groupId, slideRels, entries, scheme, defaultTextColor, outElements, zCounter, parseOpts = {}) {
    const skipPlaceholders = Boolean(parseOpts.skipPlaceholders);
    const slideNumber = parseOpts.slideNumber || 1;
    const phDefaults = parseOpts.phDefaults || null;
    const children = xmlChildren(spTree);

    for (const node of children) {
      const ln = (node.localName || "").toLowerCase();

      if (ln === "grpsp") {
        const grpSpPr = xmlChild(node, "grpsppr");
        const gxf = readXfrm(grpSpPr);
        let childCtx = ctx;
        if (gxf && gxf.w > 0 && gxf.h > 0) {
          const chW = gxf.chW > 0 ? gxf.chW : gxf.w;
          const chH = gxf.chH > 0 ? gxf.chH : gxf.h;
          const parentOffX = (gxf.x - ctx.chX) * ctx.sx + ctx.offX;
          const parentOffY = (gxf.y - ctx.chY) * ctx.sy + ctx.offY;
          childCtx = {
            offX: parentOffX,
            offY: parentOffY,
            chX: gxf.chX,
            chY: gxf.chY,
            sx: ctx.sx * (gxf.w / chW),
            sy: ctx.sy * (gxf.h / chH),
            rot: (ctx.rot || 0) + (gxf.rot || 0)
          };
        }
        const nextGroupId = groupId || Core.makeId("grp");
        await parseSpTreeNodes(node, childCtx, nextGroupId, slideRels, entries, scheme, defaultTextColor, outElements, zCounter, parseOpts);
        continue;
      }

      if (ln === "sp") {
        const nvSpPr = xmlChild(node, "nvsppr");
        const cNvSpPr = xmlChild(nvSpPr, "cnvsppr");
        const nvPr = xmlChild(nvSpPr, "nvpr");
        const ph = xmlChild(nvPr, "ph");
        if (skipPlaceholders && ph) continue;

        const spPr = xmlChild(node, "sppr");
        const xf = readXfrm(spPr);
        if (!xf || (xf.w <= 0 && xf.h <= 0)) continue;
        const box = mapEmuBoxRaw(xf, ctx);

        const phType = (ph?.getAttribute("type") || "").toLowerCase();
        const isTxBox = cNvSpPr?.getAttribute("txBox") === "1";

        const prstGeom = xmlChild(spPr, "prstgeom");
        const prst = prstGeom?.getAttribute("prst") || "rect";
        const fillInfo = parseFillInfo(spPr, scheme);
        const lnNode = xmlChild(spPr, "ln");
        const lnFill = lnNode ? parseFillInfo(lnNode, scheme) : null;
        const lnWidthPx = lnNode && lnNode.getAttribute("w") ? Math.max(0.75, Number((parseInt(lnNode.getAttribute("w"), 10) / EMU_PER_PX).toFixed(2))) : 0;
        const hasVisibleFill = Boolean(fillInfo && fillInfo.kind !== "none");
        const hasVisibleStroke = Boolean(lnFill && lnFill.kind !== "none");

        // Точные линии (горизонтальные, вертикальные, диагональные, пунктирные и со стрелками)
        if (prst === "line" || prst === "straightConnector1") {
          if (hasVisibleStroke || lnNode) {
            outElements.push(buildPptxLineElement(box, lnNode, lnFill, scheme, groupId, ++zCounter.val));
          }
          continue;
        }

        const inheritedPhStyle = ph && phDefaults ? (phDefaults.get(phType) || phDefaults.get("body") || null) : null;
        const txBody = xmlChild(node, "txbody");
        const tx = extractTxBodyInfo(txBody, scheme, slideNumber, inheritedPhStyle);
        const hasText = Boolean(tx.text && tx.text.trim());

        const isPlainTextBox = isTxBox || (ph && !hasVisibleFill && !hasVisibleStroke) || (hasText && prst === "rect" && !hasVisibleFill && !hasVisibleStroke);

        if (isPlainTextBox) {
          if (!hasText && !hasVisibleFill && !hasVisibleStroke) continue;
          const role = (phType === "title" || phType === "ctrtitle") ? "title"
            : (phType === "subtitle" ? "subtitle" : "body");
          const fallbackSize = role === "title" ? 44 : (role === "subtitle" ? 26 : 18);
          const style = {
            fontFamily: tx.style.fontFamily || "Inter, system-ui, sans-serif",
            fontSize: tx.style.fontSize || fallbackSize,
            fontWeight: tx.style.fontWeight ?? (role === "title" ? 700 : 400),
            fontStyle: tx.style.fontStyle || "normal",
            textDecoration: tx.style.textDecoration || "none",
            textAlign: tx.style.textAlign || (phType === "ctrtitle" ? "center" : "left"),
            verticalAlign: tx.style.verticalAlign || "top",
            lineHeight: tx.style.lineHeight || 1.18,
            letterSpacing: tx.style.letterSpacing || 0,
            color: tx.style.color || defaultTextColor,
            bgColor: fillInfo?.kind === "solid" ? fillInfo.color : (fillInfo?.kind === "grad" ? fillInfo.color1 : "transparent"),
            borderColor: hasVisibleStroke ? (lnFill.color || lnFill.color1 || "#64748b") : "transparent",
            borderWidth: hasVisibleStroke ? (lnWidthPx || 1) : 0,
            padding: tx.style.padding ?? 0,
            paddingTop: tx.style.paddingTop ?? 0,
            paddingRight: tx.style.paddingRight ?? 0,
            paddingBottom: tx.style.paddingBottom ?? 0,
            paddingLeft: tx.style.paddingLeft ?? 0
          };
          if (fillInfo?.kind === "grad") {
            style.gradEnabled = true;
            style.gradColor2 = fillInfo.color2;
            style.gradAngle = fillInfo.angle;
          }
          outElements.push({
            id: Core.makeId("el"),
            groupId: groupId || null,
            type: "text",
            x: box.x, y: box.y, w: box.w, h: Math.max(12, box.h),
            rotation: box.rotation,
            zIndex: ++zCounter.val,
            opacity: 1,
            locked: false,
            style,
            data: { text: tx.text || "", role, plainText: true }
          });
        } else if (hasVisibleFill || hasVisibleStroke || hasText || prst !== "rect") {
          const shapeKind = PPTX_PRST_MAP[prst] || "rect";
          const fillColor = fillInfo?.kind === "solid" ? fillInfo.color : (fillInfo?.kind === "grad" ? fillInfo.color1 : "transparent");
          const strokeColor = hasVisibleStroke ? (lnFill.color || lnFill.color1 || "#6366f1") : "transparent";
          const style = {
            fillColor,
            strokeColor,
            strokeWidth: hasVisibleStroke ? (lnWidthPx || 1.5) : 0,
            color: tx.style.color || defaultTextColor,
            fontSize: tx.style.fontSize || 20,
            fontWeight: tx.style.fontWeight ?? 600
          };
          if (prst === "roundRect" || prst === "round1Rect" || prst === "round2SameRect") {
            const avLst = xmlChild(prstGeom, "avlst");
            const gd = xmlChildren(avLst, "gd").find(g => g.getAttribute("name") === "adj");
            const fmla = gd?.getAttribute("fmla") || "";
            const mAdj = fmla.match(/val\s+(\d+)/i);
            if (mAdj) {
              const adjRatio = Math.min(0.5, parseInt(mAdj[1], 10) / 100000);
              style.borderRadius = Number((Math.min(box.w, box.h) * adjRatio).toFixed(1));
            }
          }
          if (fillInfo?.kind === "grad") {
            style.gradEnabled = true;
            style.gradColor2 = fillInfo.color2;
            style.gradAngle = fillInfo.angle;
          }
          outElements.push({
            id: Core.makeId("el"),
            groupId: groupId || null,
            type: "shape",
            x: box.x, y: box.y, w: box.w, h: box.h,
            rotation: box.rotation,
            zIndex: ++zCounter.val,
            opacity: 1,
            locked: false,
            style,
            data: { shapeKind, label: tx.text || "" }
          });
        }
        continue;
      }

      if (ln === "cxnsp") {
        const spPr = xmlChild(node, "sppr");
        const xf = readXfrm(spPr);
        if (!xf) continue;
        const box = mapEmuBoxRaw(xf, ctx);
        const lnNode = xmlChild(spPr, "ln");
        const lnFill = lnNode ? parseFillInfo(lnNode, scheme) : null;
        outElements.push(buildPptxLineElement(box, lnNode, lnFill, scheme, groupId, ++zCounter.val));
        continue;
      }

      if (ln === "pic") {
        const spPr = xmlChild(node, "sppr");
        const xf = readXfrm(spPr);
        if (!xf || xf.w <= 0 || xf.h <= 0) continue;
        const box = mapEmuBoxRaw(xf, ctx);
        const blip = xmlDescendant(node, "blip");
        const rId = xmlAttrLocal(blip, "embed");
        const mediaPath = relTarget(slideRels, rId);
        const bytes = mediaPath ? entries.get(mediaPath) : null;
        if (!bytes) continue;
        const dataUrl = await mediaBytesToDataUrl(bytes, mediaPath);
        if (!dataUrl) continue;

        const prst = xmlChild(spPr, "prstgeom")?.getAttribute("prst") || "";
        let clipShape = "none";
        if (prst === "ellipse") clipShape = Math.abs(box.w - box.h) <= Math.max(box.w, box.h) * 0.12 ? "circle" : "ellipse";
        else if (prst === "roundRect") clipShape = "rounded";
        else if (prst === "diamond") clipShape = "diamond";
        else if (prst === "hexagon") clipShape = "hexagon";
        else if (prst === "star5") clipShape = "star";
        else if (prst === "triangle") clipShape = "triangle";

        const hasStretch = Boolean(xmlDescendant(node, "stretch"));
        outElements.push({
          id: Core.makeId("el"),
          groupId: groupId || null,
          type: "image",
          x: box.x, y: box.y, w: box.w, h: Math.max(16, box.h),
          rotation: box.rotation,
          zIndex: ++zCounter.val,
          opacity: 1,
          locked: false,
          style: { objectFit: clipShape !== "none" ? "cover" : (hasStretch ? "fill" : "contain"), clipShape, borderWidth: 0, bgColor: "transparent" },
          data: { src: dataUrl, alt: mediaPath.split("/").pop() || "Изображение", caption: "" }
        });
        continue;
      }

      if (ln === "graphicframe") {
        const tbl = xmlDescendant(node, "tbl");
        if (!tbl) continue;
        const xf = readXfrm(node);
        const box = xf ? mapEmuBoxRaw(xf, ctx) : { x: 80, y: 140, w: 800, h: 320, rotation: 0 };
        const rows = xmlChildren(tbl, "tr").map(tr =>
          xmlChildren(tr, "tc").map(tc => {
            const txBody = xmlChild(tc, "txbody");
            return extractTxBodyInfo(txBody, scheme, slideNumber).text;
          })
        ).filter(r => r.length > 0);
        if (!rows.length) continue;

        outElements.push({
          id: Core.makeId("el"),
          groupId: groupId || null,
          type: "table",
          x: box.x, y: box.y, w: Math.max(180, box.w), h: Math.max(80, box.h),
          rotation: box.rotation,
          zIndex: ++zCounter.val,
          opacity: 1,
          locked: false,
          style: { fontSize: 18, color: defaultTextColor, borderColor: "border", headerBg: "accentSoft" },
          data: { cells: rows, headerRow: true }
        });
      }
    }
  }

  async function importPPTXFile(file) {
    if (!file) return;
    toast(`Импорт PowerPoint: ${file.name}...`);
    try {
      const buf = await file.arrayBuffer();
      const entries = await unzipPptx(buf);

      const presDoc = xmlParse(entries.get("ppt/presentation.xml"));
      if (!presDoc) throw new Error("Не найден ppt/presentation.xml внутри .pptx");

      const sldSz = xmlDescendant(presDoc, "sldsz");
      const rawW = sldSz ? Math.round((parseInt(sldSz.getAttribute("cx") || "12192000", 10) || 12192000) / EMU_PER_PX) : T.SLIDE_WIDTH;
      const rawH = sldSz ? Math.round((parseInt(sldSz.getAttribute("cy") || "6858000", 10) || 6858000) / EMU_PER_PX) : T.SLIDE_HEIGHT;
      const deckW = Math.max(320, Math.min(3840, rawW));
      const deckH = Math.max(240, Math.min(2160, rawH));

      const presRels = parseRelsMap(entries.get("ppt/_rels/presentation.xml.rels"), "ppt");
      const themeEntry = Array.from(entries.keys()).find(k => /^ppt\/theme\/theme\d*\.xml$/i.test(k));
      const scheme = parseThemeColors(themeEntry ? entries.get(themeEntry) : "");

      // Собираем упорядоченный список путей к слайдам
      let slidePaths = [];
      const sldIdLst = xmlDescendant(presDoc, "sldidlst");
      if (sldIdLst) {
        for (const sldId of xmlChildren(sldIdLst, "sldid")) {
          const rId = xmlAttrLocal(sldId, "id");
          const target = relTarget(presRels, rId);
          if (target && entries.has(target)) slidePaths.push(target);
        }
      }
      if (!slidePaths.length) {
        slidePaths = Array.from(entries.keys())
          .filter(k => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
          .sort((a, b) => {
            const na = parseInt(a.match(/(\d+)\.xml$/)?.[1] || "0", 10);
            const nb = parseInt(b.match(/(\d+)\.xml$/)?.[1] || "0", 10);
            return na - nb;
          });
      }
      if (!slidePaths.length) throw new Error("В файле .pptx не найдены слайды");

      // Кэшируем slideMaster и slideLayout (фоны, декоративные элементы и стили плейсхолдеров)
      const masterEntry = Array.from(entries.keys()).find(k => /^ppt\/slideMasters\/slideMaster\d*\.xml$/i.test(k));
      const masterDoc = masterEntry ? xmlParse(entries.get(masterEntry)) : null;
      const masterBgInfo = masterDoc ? extractBgFromCSld(xmlDescendant(masterDoc, "csld"), scheme) : null;
      const masterPhDefaults = extractPlaceholderDefaults(masterDoc, scheme);

      const layoutCache = new Map();
      const getLayoutInfo = (layoutPath) => {
        if (!layoutPath || !entries.has(layoutPath)) return null;
        if (layoutCache.has(layoutPath)) return layoutCache.get(layoutPath);
        const lDoc = xmlParse(entries.get(layoutPath));
        if (!lDoc) { layoutCache.set(layoutPath, null); return null; }
        const lCSld = xmlDescendant(lDoc, "csld");
        const lFile = layoutPath.split("/").pop();
        const lRels = parseRelsMap(entries.get(`ppt/slideLayouts/_rels/${lFile}.rels`), "ppt/slideLayouts");
        const lPhDefaults = new Map(masterPhDefaults);
        for (const [k, v] of extractPlaceholderDefaults(lDoc, scheme).entries()) {
          lPhDefaults.set(k, { ...(lPhDefaults.get(k) || {}), ...v });
        }
        const info = {
          bgInfo: extractBgFromCSld(lCSld, scheme),
          spTree: xmlChild(lCSld, "sptree"),
          rels: lRels,
          phDefaults: lPhDefaults
        };
        layoutCache.set(layoutPath, info);
        return info;
      };

      const slides = [];
      let totalElements = 0;
      let firstBgBright = true;

      for (let i = 0; i < slidePaths.length; i++) {
        const sPath = slidePaths[i];
        const sDoc = xmlParse(entries.get(sPath));
        if (!sDoc) continue;

        const fileName = sPath.split("/").pop();
        const relsPath = `ppt/slides/_rels/${fileName}.rels`;
        const slideRels = parseRelsMap(entries.get(relsPath), "ppt/slides");
        const layoutPath = findRelByType(slideRels, "/slidelayout");
        const layoutInfo = getLayoutInfo(layoutPath);

        const cSld = xmlDescendant(sDoc, "csld");
        const bgInfo = extractBgFromCSld(cSld, scheme) || layoutInfo?.bgInfo || masterBgInfo || { css: "#ffffff", primary: "#ffffff" };
        const slideBg = bgInfo.css;

        const isLight = isBrightColor(bgInfo.primary);
        if (i === 0) firstBgBright = isLight;
        const defaultTextColor = isLight ? "#0f172a" : "#f1f5f9";

        const elements = [];
        const zCounter = { val: 0 };
        const rootCtx = { offX: 0, offY: 0, chX: 0, chY: 0, sx: 1, sy: 1, rot: 0 };

        // 1. Декоративные элементы макета слайда (подложка, нижние разделители, колонтитулы)
        if (layoutInfo?.spTree) {
          await parseSpTreeNodes(layoutInfo.spTree, rootCtx, null, layoutInfo.rels, entries, scheme, defaultTextColor, elements, zCounter, {
            skipPlaceholders: true,
            slideNumber: i + 1,
            phDefaults: layoutInfo.phDefaults
          });
        }

        // 2. Элементы самого слайда
        const spTree = xmlChild(cSld, "sptree");
        if (spTree) {
          await parseSpTreeNodes(spTree, rootCtx, null, slideRels, entries, scheme, defaultTextColor, elements, zCounter, {
            skipPlaceholders: false,
            slideNumber: i + 1,
            phDefaults: layoutInfo?.phDefaults || masterPhDefaults
          });
        }

        totalElements += elements.length;
        slides.push({
          id: Core.makeId("slide"),
          layout: "blank",
          width: null,
          height: null,
          background: slideBg,
          transition: "fade",
          transitionDuration: 0.45,
          elements
        });
      }

      if (!slides.length) throw new Error("Не удалось прочитать содержимое слайдов .pptx");

      const cleanTitle = String(file.name || "Импортированная презентация").replace(/\.pptx$/i, "");
      const importedDeck = {
        version: 1,
        id: Core.makeId("pres"),
        title: cleanTitle,
        tag: "PPTX",
        themeId: firstBgBright ? "clean-light" : "scs-dark",
        width: deckW,
        height: deckH,
        activeSlideId: slides[0].id,
        slides
      };

      Core.loadDeck(importedDeck, { resetHistory: false });
      toast(`Импортирован ${file.name} (слайдов: ${slides.length}, объектов: ${totalElements})`);
    } catch (err) {
      console.error("[SCSSlidesIO] PPTX import error:", err);
      toast(`Ошибка импорта PPTX: ${err.message || "неизвестная ошибка"}`);
    }
  }

  global.SCSSlidesIO = {
    exportJSON,
    importJSONFile,
    importPPTXFile,
    exportPDF,
    exportPPTX,
    exportCurrentSlidePNG
  };
})(window);
