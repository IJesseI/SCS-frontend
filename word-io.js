/* === SCS Word I/O: Экспорт .docx (с нативными таблицами, стилями и OMML-формулами), импорт .docx, JSON AST, IndexedDB автосохранение, История версий, Комментарии на полях === */
(function (global) {
  const STORAGE_COMMENTS_KEY = "scs-comments-v1";
  const IDB_NAME = "scs-editor-db";
  const IDB_VERSION = 1;

  /* === 1. Автономный ZIP-архиватор (CRC32 + store) для экспорта .docx === */
  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function buildZipBlob(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lhv = new DataView(lh.buffer);
      lhv.setUint32(0, 0x04034b50, true);
      lhv.setUint16(4, 20, true);
      lhv.setUint16(6, 0x0800, true); // UTF-8
      lhv.setUint16(8, 0, true);      // store
      lhv.setUint32(14, crc, true);
      lhv.setUint32(18, dataBytes.length, true);
      lhv.setUint32(22, dataBytes.length, true);
      lhv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const chv = new DataView(ch.buffer);
      chv.setUint32(0, 0x02014b50, true);
      chv.setUint16(4, 20, true);
      chv.setUint16(6, 20, true);
      chv.setUint16(8, 0x0800, true);
      chv.setUint16(10, 0, true);
      chv.setUint32(16, crc, true);
      chv.setUint32(20, dataBytes.length, true);
      chv.setUint32(24, dataBytes.length, true);
      chv.setUint16(28, nameBytes.length, true);
      chv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      centralParts.push(ch);

      offset += lh.length + dataBytes.length;
    }

    const cdStart = offset;
    const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdStart, true);

    return new Blob([...localParts, ...centralParts, eocd], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
  }

  function xmlEsc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* === 2. Конвертер LaTeX -> OMML (<m:oMath>) для нативных формул Word === */
  const LATEX_SYM_MAP = {
    "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ", "\\epsilon": "ε",
    "\\theta": "θ", "\\lambda": "λ", "\\mu": "μ", "\\pi": "π", "\\rho": "ρ",
    "\\sigma": "σ", "\\tau": "τ", "\\phi": "φ", "\\omega": "ω", "\\Delta": "Δ",
    "\\Sigma": "Σ", "\\Omega": "Ω", "\\infty": "∞", "\\to": "→", "\\rightarrow": "→",
    "\\Rightarrow": "⇒", "\\le": "≤", "\\leq": "≤", "\\ge": "≥", "\\geq": "≥",
    "\\neq": "≠", "\\approx": "≈", "\\pm": "±", "\\times": "×", "\\cdot": "·",
    "\\sum": "∑", "\\prod": "∏", "\\int": "∫", "\\partial": "∂", "\\nabla": "∇",
    "\\forall": "∀", "\\exists": "∃", "\\in": "∈", "\\notin": "∉", "\\subset": "⊂",
    "\\cup": "∪", "\\cap": "∩", "\\emptyset": "∅"
  };

  function latexTextToUnicode(s) {
    let out = String(s || "");
    Object.entries(LATEX_SYM_MAP).forEach(([k, v]) => {
      out = out.split(k).join(v);
    });
    return out.replace(/\\mathbb\{([A-Z])\}/g, (_, ch) => ({ R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ" }[ch] || ch));
  }

  function ommlRun(text) {
    return `<m:r><m:t xml:space="preserve">${xmlEsc(latexTextToUnicode(text))}</m:t></m:r>`;
  }

  function latexToOmmlInner(latex) {
    let s = String(latex || "").trim();
    if (!s) return "";
    let out = "";
    let i = 0;

    function readGroup() {
      while (i < s.length && s[i] === " ") i++;
      if (s[i] === "{") {
        let depth = 0, start = i + 1;
        while (i < s.length) {
          if (s[i] === "{") depth++;
          else if (s[i] === "}") { depth--; if (depth === 0) { const inner = s.slice(start, i); i++; return inner; } }
          i++;
        }
        return s.slice(start);
      }
      if (s[i] === "\\") {
        const m = s.slice(i).match(/^\\[A-Za-z]+/);
        if (m) { i += m[0].length; return m[0]; }
      }
      return s[i++] || "";
    }

    let buf = "";
    const flush = () => { if (buf) { out += ommlRun(buf); buf = ""; } };

    while (i < s.length) {
      if (s.startsWith("\\frac", i)) {
        flush();
        i += 5;
        const num = readGroup();
        const den = readGroup();
        out += `<m:f><m:num>${latexToOmmlInner(num)}</m:num><m:den>${latexToOmmlInner(den)}</m:den></m:f>`;
        continue;
      }
      if (s.startsWith("\\sqrt", i)) {
        flush();
        i += 5;
        let deg = "";
        if (s[i] === "[") {
          const endB = s.indexOf("]", i);
          if (endB !== -1) { deg = s.slice(i + 1, endB); i = endB + 1; }
        }
        const rad = readGroup();
        out += `<m:rad>${deg ? `<m:deg>${latexToOmmlInner(deg)}</m:deg>` : `<m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>`}<m:e>${latexToOmmlInner(rad)}</m:e></m:rad>`;
        continue;
      }
      if ((s[i] === "^" || s[i] === "_") && (buf.length > 0 || out.length > 0)) {
        const baseChar = buf.length > 0 ? buf[buf.length - 1] : "";
        if (baseChar) buf = buf.slice(0, -1);
        flush();
        const op = s[i++];
        const arg = readGroup();
        const baseXml = baseChar ? ommlRun(baseChar) : ommlRun(" ");
        if (op === "^") {
          out += `<m:sSup><m:e>${baseXml}</m:e><m:sup>${latexToOmmlInner(arg)}</m:sup></m:sSup>`;
        } else {
          out += `<m:sSub><m:e>${baseXml}</m:e><m:sub>${latexToOmmlInner(arg)}</m:sub></m:sSub>`;
        }
        continue;
      }
      buf += s[i++];
    }
    flush();
    return out;
  }

  function latexToOmmlXml(latex, display = false) {
    const inner = latexToOmmlInner(latex);
    return display
      ? `<m:oMathPara><m:oMath>${inner}</m:oMath></m:oMathPara>`
      : `<m:oMath>${inner}</m:oMath>`;
  }

  /* === 3. Экспорт документа в нативный .docx (колонтитулы, таблицы с colspan/rowspan/tblHeader, встроенные рисунки/графики, сноски, альбомные разделы, OMML) === */
  function cssColorToHex(color) {
    const raw = String(color || "").trim();
    if (!raw || raw === "transparent" || raw === "inherit" || raw === "initial" || raw === "none") return "";
    const hexM = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hexM) {
      let h = hexM[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return h.toUpperCase();
    }
    const rgbM = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (rgbM) {
      if (rgbM[4] !== undefined && parseFloat(rgbM[4]) === 0) return "";
      const toHex = (n) => Math.max(0, Math.min(255, parseInt(n, 10) || 0)).toString(16).padStart(2, "0");
      return (toHex(rgbM[1]) + toHex(rgbM[2]) + toHex(rgbM[3])).toUpperCase();
    }
    return "";
  }

  function dataUrlToBytes(dataUrl) {
    const m = String(dataUrl || "").match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!m) return null;
    const rawMime = m[1].toLowerCase();
    const ext = rawMime === "jpg" ? "jpeg" : (rawMime === "jpeg" ? "jpeg" : "png");
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { ext, bytes };
  }

  async function rasterizeSvgToPng(svgEl, scale = 3) {
    try {
      const clone = svgEl.cloneNode(true);
      if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const rect = svgEl.getBoundingClientRect();
      const w = Math.max(120, Math.round(parseFloat(svgEl.getAttribute("width")) || rect.width || 520));
      const h = Math.max(60, Math.round(parseFloat(svgEl.getAttribute("height")) || rect.height || 140));
      clone.setAttribute("width", String(w));
      clone.setAttribute("height", String(h));
      const svgText = new XMLSerializer().serializeToString(clone);
      const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      const blobUrl = URL.createObjectURL(svgBlob);
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = blobUrl;
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const parsed = dataUrlToBytes(canvas.toDataURL("image/png"));
        return parsed ? { ...parsed, widthPx: w, heightPx: h } : null;
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    } catch {
      return null;
    }
  }

  async function rasterizeMediaElement(mediaEl) {
    if (!mediaEl) return null;
    const rect = mediaEl.getBoundingClientRect();
    const imgEl = mediaEl.querySelector("img");
    if (imgEl && imgEl.src) {
      const w = Math.max(40, Math.round(imgEl.clientWidth || rect.width || imgEl.naturalWidth || 420));
      const h = Math.max(30, Math.round(imgEl.clientHeight || (imgEl.naturalHeight && imgEl.naturalWidth ? (w * imgEl.naturalHeight / imgEl.naturalWidth) : 260)));
      const direct = dataUrlToBytes(imgEl.src);
      if (direct && (direct.ext === "png" || direct.ext === "jpeg")) {
        return { ...direct, widthPx: w, heightPx: h };
      }
      try {
        const canvas = document.createElement("canvas");
        const scale = 2;
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
        const parsed = dataUrlToBytes(canvas.toDataURL("image/png"));
        if (parsed) return { ...parsed, widthPx: w, heightPx: h };
      } catch {}
    }

    const svgEl = mediaEl.querySelector("svg");
    if (svgEl) {
      const res = await rasterizeSvgToPng(svgEl, 3);
      if (res) return res;
    }

    const canvasEl = mediaEl.querySelector("canvas");
    if (canvasEl) {
      try {
        const parsed = dataUrlToBytes(canvasEl.toDataURL("image/png"));
        if (parsed) {
          return {
            ...parsed,
            widthPx: Math.max(80, Math.round(canvasEl.clientWidth || canvasEl.width || 480)),
            heightPx: Math.max(60, Math.round(canvasEl.clientHeight || canvasEl.height || 260))
          };
        }
      } catch {}
    }

    const iframeEl = mediaEl.querySelector("iframe");
    if (iframeEl && iframeEl.src) {
      return { embedUrl: iframeEl.src };
    }
    return null;
  }

  function buildDrawingXml(rId, picId, ext, widthPx, heightPx, maxWidthMm, alt) {
    const maxEmu = Math.round(Math.max(60, maxWidthMm) * 36000);
    let cx = Math.round(Math.max(40, widthPx) * 9525);
    let cy = Math.round(Math.max(30, heightPx) * 9525);
    if (cx > maxEmu) {
      const ratio = maxEmu / cx;
      cx = maxEmu;
      cy = Math.max(95250, Math.round(cy * ratio));
    }
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${picId}" name="Picture ${picId}" descr="${xmlEsc(alt || "Изображение")}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${picId}" name="image${picId}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  function buildHfFieldRuns(tpl, docTitle) {
    const date = new Date().toLocaleDateString("ru-RU");
    const raw = String(tpl || "")
      .replace(/\{title\}/gi, docTitle)
      .replace(/\{date\}/gi, date);
    if (!raw) return "";
    const parts = raw.split(/(\{page\}|\{total\})/gi);
    return parts.map(part => {
      if (!part) return "";
      if (/^\{page\}$/i.test(part)) return `<w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>`;
      if (/^\{total\}$/i.test(part)) return `<w:fldSimple w:instr=" NUMPAGES "><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>`;
      return `<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${xmlEsc(part)}</w:t></w:r>`;
    }).join("");
  }

  function buildHfPartXml(kind, leftTpl, centerTpl, rightTpl, showLine, docTitle) {
    const tag = kind === "header" ? "w:hdr" : "w:ftr";
    const borderSide = kind === "header" ? "bottom" : "top";
    const tblBorders = showLine
      ? `<w:tblBorders><w:top w:val="${borderSide === "top" ? "single" : "none"}" w:sz="4" w:color="94A3B8"/><w:bottom w:val="${borderSide === "bottom" ? "single" : "none"}" w:sz="4" w:color="94A3B8"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>`
      : `<w:tblBorders><w:top w:val="none"/><w:bottom w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>`;

    const cell = (tpl, jc) => `<w:tc><w:tcPr><w:tcW w:w="1666" w:type="pct"/></w:tcPr><w:p><w:pPr><w:jc w:val="${jc}"/></w:pPr>${buildHfFieldRuns(tpl, docTitle) || "<w:r><w:t/></w:r>"}</w:p></w:tc>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<${tag} xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:tbl>
    <w:tblPr><w:tblW w:w="5000" w:type="pct"/>${tblBorders}</w:tblPr>
    <w:tr>${cell(leftTpl, "left")}${cell(centerTpl, "center")}${cell(rightTpl, "right")}</w:tr>
  </w:tbl>
</${tag}>`;
  }

  function serializeInlineRunsToOoxml(node, fmt = {}, ctx = null) {
    if (!node) return "";
    if (node.nodeType === 3) {
      const txt = node.nodeValue || "";
      if (!txt) return "";
      const rPrParts = [];
      if (fmt.fontFamily) {
        const ff = xmlEsc(fmt.fontFamily);
        rPrParts.push(`<w:rFonts w:ascii="${ff}" w:hAnsi="${ff}" w:cs="${ff}"/>`);
      }
      if (fmt.bold) rPrParts.push("<w:b/>");
      if (fmt.italic) rPrParts.push("<w:i/>");
      if (fmt.underline) rPrParts.push('<w:u w:val="single"/>');
      if (fmt.strike) rPrParts.push("<w:strike/>");
      if (fmt.color) rPrParts.push(`<w:color w:val="${fmt.color}"/>`);
      if (fmt.sizeHalfPt) rPrParts.push(`<w:sz w:val="${fmt.sizeHalfPt}"/><w:szCs w:val="${fmt.sizeHalfPt}"/>`);
      if (fmt.sup) rPrParts.push('<w:vertAlign w:val="superscript"/>');
      if (fmt.sub) rPrParts.push('<w:vertAlign w:val="subscript"/>');
      const rPr = rPrParts.length ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
      return `<w:r>${rPr}<w:t xml:space="preserve">${xmlEsc(txt)}</w:t></w:r>`;
    }
    if (node.nodeType !== 1) return "";
    if (node.classList.contains("doc-math") && node.dataset.latex) {
      return latexToOmmlXml(node.dataset.latex, false);
    }
    if (node.classList.contains("scs-fn-ref") && ctx && ctx.fnMap) {
      const fnKey = node.dataset.fnId || (node.textContent || "").trim();
      const fnNum = ctx.fnMap.get(fnKey);
      if (fnNum) {
        return `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="${fnNum}"/></w:r>`;
      }
    }
    if (node.tagName === "BR") return "<w:r><w:br/></w:r>";

    const tag = node.tagName;
    const st = node.style || {};
    const colorHex = cssColorToHex(st.color) || fmt.color || "";
    let sizeHalfPt = fmt.sizeHalfPt || 0;
    if (st.fontSize) {
      const fs = parseFloat(st.fontSize);
      if (fs > 0) {
        const pt = st.fontSize.includes("pt") ? fs : (fs * 0.75);
        sizeHalfPt = Math.max(12, Math.min(144, Math.round(pt * 2)));
      }
    }
    let fontFamily = fmt.fontFamily || "";
    if (st.fontFamily) {
      fontFamily = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
    }

    const nextFmt = {
      bold: fmt.bold || tag === "B" || tag === "STRONG" || st.fontWeight === "bold" || Number(st.fontWeight) >= 600,
      italic: fmt.italic || tag === "I" || tag === "EM" || st.fontStyle === "italic",
      underline: fmt.underline || tag === "U" || (st.textDecoration || "").includes("underline"),
      strike: fmt.strike || tag === "S" || tag === "STRIKE" || tag === "DEL" || (st.textDecoration || "").includes("line-through"),
      sup: fmt.sup || tag === "SUP",
      sub: fmt.sub || tag === "SUB",
      color: colorHex,
      sizeHalfPt,
      fontFamily
    };
    return Array.from(node.childNodes).map(ch => serializeInlineRunsToOoxml(ch, nextFmt, ctx)).join("");
  }

  function serializeTableToOoxml(wrapEl, extraRows = [], ctx = null) {
    const table = wrapEl.tagName === "TABLE" ? wrapEl : wrapEl.querySelector("table.doc-table");
    if (!table) return "";

    const titleEl = wrapEl.querySelector?.(".doc-table-title");
    const titleTxt = titleEl && wrapEl.dataset?.noTitle !== "1" ? (titleEl.textContent || "").trim() : "";
    let xml = titleTxt
      ? `<w:p><w:pPr><w:keepNext/><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>${xmlEsc(titleTxt)}</w:t></w:r></w:p>`
      : "";

    const scope = wrapEl.dataset?.borderScope || "all";
    const rawStyle = (wrapEl.style?.getPropertyValue("--tbl-border-style") || "solid").trim();
    const borderValMap = { solid: "single", dashed: "dashed", dotted: "dotted", double: "double" };
    const bVal = borderValMap[rawStyle] || "single";
    const bPx = parseFloat(wrapEl.style?.getPropertyValue("--tbl-border-width")) || 1;
    const bSz = Math.max(4, Math.min(24, Math.round(bPx * 6)));
    const bCol = cssColorToHex(wrapEl.style?.getPropertyValue("--tbl-border-color")) || "475569";

    const mkBdr = (side, show) => show
      ? `<w:${side} w:val="${bVal}" w:sz="${bSz}" w:space="0" w:color="${bCol}"/>`
      : `<w:${side} w:val="none"/>`;

    const tblBordersXml = `<w:tblBorders>${
      mkBdr("top", scope !== "none")
    }${mkBdr("bottom", scope !== "none")}${
      mkBdr("left", scope === "all" || scope === "outer")
    }${mkBdr("right", scope === "all" || scope === "outer")}${
      mkBdr("insideH", scope === "all" || scope === "horizontal")
    }${mkBdr("insideV", scope === "all")}</w:tblBorders>`;

    const allTrs = [...Array.from(table.rows), ...extraRows];

    // Строим виртуальную сетку занятых ячеек для корректного rowSpan (<w:vMerge/>) и colSpan (<w:gridSpan/>)
    const occupied = new Map(); // key: "r,c" -> { colSpan, isTh, fillHex, vAlign }
    const rowsXml = allTrs.map((tr, rIdx) => {
      const cells = Array.from(tr.cells);
      const isHeaderRow = Boolean(tr.closest("thead")) || (cells.length > 0 && cells.every(c => c.tagName === "TH"));
      let col = 0;
      let cellsXml = "";

      const emitContinueIfOccupied = () => {
        while (occupied.has(`${rIdx},${col}`)) {
          const info = occupied.get(`${rIdx},${col}`);
          const spanXml = info.colSpan > 1 ? `<w:gridSpan w:val="${info.colSpan}"/>` : "";
          const shdXml = info.fillHex ? `<w:shd w:val="clear" w:color="auto" w:fill="${info.fillHex}"/>` : "";
          const vAlXml = info.vAlign ? `<w:vAlign w:val="${info.vAlign}"/>` : "";
          cellsXml += `<w:tc><w:tcPr>${spanXml}<w:vMerge/>${shdXml}${vAlXml}</w:tcPr><w:p/></w:tc>`;
          col += info.colSpan;
        }
      };

      for (const cell of cells) {
        emitContinueIfOccupied();
        const isTh = cell.tagName === "TH";
        const cs = Math.max(1, parseInt(cell.colSpan, 10) || 1);
        const rs = Math.max(1, parseInt(cell.rowSpan, 10) || 1);
        const fillHex = cssColorToHex(cell.style?.backgroundColor) || (isTh ? "E2E8F0" : "");
        const vaMap = { top: "top", middle: "center", bottom: "bottom" };
        const vAlign = vaMap[cell.style?.verticalAlign] || "";

        if (rs > 1) {
          for (let dr = 1; dr < rs; dr++) {
            occupied.set(`${rIdx + dr},${col}`, { colSpan: cs, isTh, fillHex, vAlign });
          }
        }

        const spanXml = cs > 1 ? `<w:gridSpan w:val="${cs}"/>` : "";
        const vMergeXml = rs > 1 ? `<w:vMerge w:val="restart"/>` : "";
        const shdXml = fillHex ? `<w:shd w:val="clear" w:color="auto" w:fill="${fillHex}"/>` : "";
        const vAlXml = vAlign ? `<w:vAlign w:val="${vAlign}"/>` : "";
        const alignMap = { center: "center", right: "right", justify: "both" };
        const jcXml = alignMap[cell.style?.textAlign] ? `<w:pPr><w:jc w:val="${alignMap[cell.style.textAlign]}"/></w:pPr>` : "";
        const inner = serializeInlineRunsToOoxml(cell, { bold: isTh }, ctx);

        cellsXml += `<w:tc><w:tcPr>${spanXml}${vMergeXml}${shdXml}${vAlXml}</w:tcPr><w:p>${jcXml}${inner || "<w:r><w:t/></w:r>"}</w:p></w:tc>`;
        col += cs;
      }
      emitContinueIfOccupied();

      const trPr = `<w:trPr><w:cantSplit/>${isHeaderRow ? "<w:tblHeader/>" : ""}</w:trPr>`;
      return `<w:tr>${trPr}${cellsXml}</w:tr>`;
    }).join("");

    xml += `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${tblBordersXml}</w:tblPr>${rowsXml}</w:tbl>`;
    return xml;
  }

  async function serializeBlockToOoxml(el, ctx, extraTableRows = []) {
    if (!el) return "";
    if (el.nodeType === 3) {
      const t = (el.nodeValue || "").trim();
      return t ? `<w:p><w:r><w:t xml:space="preserve">${xmlEsc(el.nodeValue)}</w:t></w:r></w:p>` : "";
    }
    if (el.nodeType !== 1) return "";

    // Нумерованная выключная формула
    if (el.classList.contains("scs-eq-block")) {
      const mathEl = el.querySelector(".doc-math");
      const num = el.querySelector(".scs-eq-num")?.textContent || "";
      const omml = mathEl?.dataset?.latex ? latexToOmmlXml(mathEl.dataset.latex, false) : "";
      return `<w:p><w:pPr><w:jc w:val="center"/></w:pPr>${omml}<w:r><w:t xml:space="preserve">    ${xmlEsc(num)}</w:t></w:r></w:p>`;
    }

    // Таблица -> нативная <w:tbl> с colspan, rowspan, tblHeader и границами
    if (el.classList.contains("doc-table-wrap") || el.tagName === "TABLE") {
      return serializeTableToOoxml(el, extraTableRows, ctx);
    }

    // Списки
    if (el.tagName === "UL" || el.tagName === "OL") {
      return Array.from(el.querySelectorAll(":scope > li")).map((li, idx) => {
        const prefix = el.tagName === "OL" ? `${idx + 1}. ` : "• ";
        return `<w:p><w:pPr><w:ind w:left="720"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEsc(prefix)}</w:t></w:r>${serializeInlineRunsToOoxml(li, {}, ctx)}</w:p>`;
      }).join("");
    }

    // Изображения, графики (canvas/SVG/числовые оси) и GeoGebra
    if (el.classList.contains("resizable-media") || el.querySelector?.("svg.axis-svg")) {
      const cap = el.querySelector(".media-caption")?.textContent?.trim() || "";
      const alt = el.querySelector("img")?.alt || cap || "Изображение";
      const media = await rasterizeMediaElement(el);
      let out = "";

      if (media && media.bytes) {
        const picId = ++ctx.mediaSeq;
        const rId = `rIdImg${picId}`;
        const fileName = `media/image${picId}.${media.ext}`;
        ctx.mediaEntries.push({ name: `word/${fileName}`, data: media.bytes });
        ctx.docRels.push({
          id: rId,
          type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
          target: fileName
        });
        ctx.usedExts.add(media.ext);

        const drawingXml = buildDrawingXml(rId, picId, media.ext, media.widthPx, media.heightPx, ctx.printableWidthMm, alt);
        const keepNext = cap ? "<w:keepNext/>" : "";
        out += `<w:p><w:pPr><w:jc w:val="center"/>${keepNext}</w:pPr>${drawingXml}</w:p>`;
      } else if (media && media.embedUrl) {
        const linkId = `rIdLink${++ctx.linkSeq}`;
        ctx.docRels.push({
          id: linkId,
          type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
          target: media.embedUrl,
          targetMode: "External"
        });
        const keepNext = cap ? "<w:keepNext/>" : "";
        out += `<w:p><w:pPr><w:jc w:val="center"/>${keepNext}<w:pBdr><w:top w:val="single" w:sz="4" w:color="94A3B8"/><w:bottom w:val="single" w:sz="4" w:color="94A3B8"/><w:left w:val="single" w:sz="4" w:color="94A3B8"/><w:right w:val="single" w:sz="4" w:color="94A3B8"/></w:pBdr></w:pPr><w:r><w:t xml:space="preserve">Интерактивный график: </w:t></w:r><w:hyperlink r:id="${linkId}"><w:r><w:rPr><w:color w:val="4F46E5"/><w:u w:val="single"/></w:rPr><w:t>${xmlEsc(media.embedUrl)}</w:t></w:r></w:hyperlink></w:p>`;
      } else {
        out += `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t>[${xmlEsc(alt)}]</w:t></w:r></w:p>`;
      }

      if (cap) {
        out += `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="60" w:after="160"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="22"/></w:rPr><w:t>${xmlEsc(cap)}</w:t></w:r></w:p>`;
      }
      return out;
    }

    const styleMap = { H1: "Heading1", H2: "Heading2", H3: "Heading3", H4: "Heading4" };
    const isHeading = Boolean(styleMap[el.tagName]);
    const pStyle = isHeading ? `<w:pStyle w:val="${styleMap[el.tagName]}"/>` : "";
    const alignMap = { center: "center", right: "right", justify: "both" };
    const jc = alignMap[el.style?.textAlign] ? `<w:jc w:val="${alignMap[el.style.textAlign]}"/>` : "";

    const pPrParts = [pStyle, "<w:widowControl/>"];
    if (isHeading) pPrParts.push("<w:keepNext/><w:keepLines/>");
    if (jc) pPrParts.push(jc);
    if (el.tagName === "BLOCKQUOTE") {
      pPrParts.push('<w:ind w:left="720"/><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="6366F1"/></w:pBdr>');
    }
    if (el.style?.textIndent) {
      const ti = parseFloat(el.style.textIndent);
      if (ti > 0) {
        const tw = el.style.textIndent.includes("cm") ? Math.round(ti * 566.93) : el.style.textIndent.includes("mm") ? Math.round(ti * 56.69) : Math.round(ti * 15);
        pPrParts.push(`<w:ind w:firstLine="${tw}"/>`);
      }
    }
    if (el.style?.lineHeight) {
      const lh = parseFloat(el.style.lineHeight);
      if (lh >= 0.8 && lh <= 4) {
        pPrParts.push(`<w:spacing w:line="${Math.round(lh * 240)}" w:lineRule="auto"/>`);
      }
    }

    const pPr = `<w:pPr>${pPrParts.filter(Boolean).join("")}</w:pPr>`;
    const runs = serializeInlineRunsToOoxml(el, {}, ctx);
    return `<w:p>${pPr}${runs}</w:p>`;
  }

  global.printDocumentClean = function () {
    if (typeof window.closeAllRibbonGroups === "function") window.closeAllRibbonGroups();
    document.querySelectorAll(".doc-table-wrap.is-active").forEach(el => el.classList.remove("is-active"));
    if (typeof window.syncHeadersFooters === "function") window.syncHeadersFooters();
    if (typeof window.refreshAutoNumbering === "function") window.refreshAutoNumbering();
    if (typeof window.renderFootnotesForAllPages === "function") window.renderFootnotesForAllPages();
    setTimeout(() => window.print(), 40);
  };

  global.exportDocumentDocx = async function () {
    const pages = typeof getPages === "function" ? getPages() : [];
    const title = (document.getElementById("doc-title")?.value || "document").trim();
    const mmToTwip = (mm) => Math.round((Number(mm) || 15) * 56.6929);

    const cs = getComputedStyle(document.documentElement);
    const mLeft = parseFloat(cs.getPropertyValue("--sheet-pad-left")) || 30;
    const mRight = parseFloat(cs.getPropertyValue("--sheet-pad-right")) || 15;
    const mTop = parseFloat(cs.getPropertyValue("--sheet-pad-top")) || 20;
    const mBottom = parseFloat(cs.getPropertyValue("--sheet-pad-bottom")) || 20;

    // Читаем настройки колонтитулов (включая «Особый колонтитул на 1-й странице» и «Начать нумерацию с»)
    let hfCfg = null;
    try {
      const rawHf = localStorage.getItem("scs-headers-footers-v1");
      if (rawHf) hfCfg = JSON.parse(rawHf);
    } catch {}

    const ctx = {
      mediaSeq: 0,
      linkSeq: 0,
      mediaEntries: [],
      docRels: [
        { id: "rId1", type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles", target: "styles.xml" }
      ],
      usedExts: new Set(),
      fnMap: new Map(),
      footnotes: [],
      printableWidthMm: Math.max(80, 210 - mLeft - mRight)
    };

    // Собираем постраничные сноски в нативный word/footnotes.xml
    pages.forEach(sheet => {
      const fns = sheet.closest(".page-paper")?.querySelectorAll(".page-footnotes .scs-fn-item");
      if (!fns) return;
      fns.forEach(fnEl => {
        const key = fnEl.dataset.fnId || fnEl.querySelector(".scs-fn-num")?.textContent?.trim() || String(ctx.footnotes.length + 1);
        if (ctx.fnMap.has(key)) return;
        const num = ctx.footnotes.length + 1;
        ctx.fnMap.set(key, num);
        const bodyText = (fnEl.textContent || "").replace(/^\s*\d+\s*\.?\s*/, "").trim();
        ctx.footnotes.push({ id: num, text: bodyText });
      });
    });

    const extraZipEntries = [];
    const contentTypeOverrides = [
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`,
      `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`
    ];

    let headerRefXml = "";
    let footerRefXml = "";
    if (hfCfg && hfCfg.headerEnabled) {
      const hdrXml = buildHfPartXml("header", hfCfg.headerLeft, hfCfg.headerCenter, hfCfg.headerRight, hfCfg.headerLine !== false, title);
      extraZipEntries.push({ name: "word/header1.xml", data: hdrXml });
      ctx.docRels.push({ id: "rIdHdr1", type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/header", target: "header1.xml" });
      contentTypeOverrides.push(`<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`);
      headerRefXml = `<w:headerReference w:type="default" r:id="rIdHdr1"/>`;
    }
    if (hfCfg && hfCfg.footerEnabled) {
      const ftrXml = buildHfPartXml("footer", hfCfg.footerLeft, hfCfg.footerCenter, hfCfg.footerRight, hfCfg.footerLine !== false, title);
      extraZipEntries.push({ name: "word/footer1.xml", data: ftrXml });
      ctx.docRels.push({ id: "rIdFtr1", type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer", target: "footer1.xml" });
      contentTypeOverrides.push(`<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>`);
      footerRefXml = `<w:footerReference w:type="default" r:id="rIdFtr1"/>`;
    }

    if (ctx.footnotes.length) {
      const fnBodyXml = ctx.footnotes.map(f =>
        `<w:footnote w:id="${f.id}"><w:p><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve"> ${xmlEsc(f.text)}</w:t></w:r></w:p></w:footnote>`
      ).join("");
      const footnotesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote>
  <w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>
  ${fnBodyXml}
</w:footnotes>`;
      extraZipEntries.push({ name: "word/footnotes.xml", data: footnotesXml });
      ctx.docRels.push({ id: "rIdFn1", type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes", target: "footnotes.xml" });
      contentTypeOverrides.push(`<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>`);
    }

    const startPageNum = hfCfg ? Math.max(1, parseInt(hfCfg.startPageNumber, 10) || 1) : 1;
    const diffFirstPage = Boolean(hfCfg && hfCfg.differentFirstPage);

    function buildSectPrXml(isLandscape, isFirstSection) {
      const pgSz = isLandscape
        ? `<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>`
        : `<w:pgSz w:w="11906" w:h="16838"/>`;
      const titlePg = isFirstSection && diffFirstPage ? "<w:titlePg/>" : "";
      const pgNum = isFirstSection && startPageNum > 1 ? `<w:pgNumType w:start="${startPageNum}"/>` : "";
      return `<w:sectPr>${headerRefXml}${footerRefXml}${pgSz}<w:pgMar w:top="${mmToTwip(mTop)}" w:right="${mmToTwip(mRight)}" w:bottom="${mmToTwip(mBottom)}" w:left="${mmToTwip(mLeft)}" w:header="708" w:footer="708" w:gutter="0"/>${pgNum}${titlePg}</w:sectPr>`;
    }

    // Собираем продолжения разорванных при пагинации таблиц, чтобы в Word таблица шла единым блоком с <w:tblHeader/>
    const skipContTables = new Set();
    const mergedRowsByTable = new Map();
    for (let i = 0; i < pages.length; i++) {
      const nodes = Array.from(pages[i].childNodes);
      for (let j = 0; j < nodes.length; j++) {
        const n = nodes[j];
        if (n.nodeType === 1 && n.classList.contains("doc-table-wrap") && n.dataset.scsTblCont !== "1") {
          let extra = [];
          let lookPage = i + 1;
          while (lookPage < pages.length) {
            const firstNext = pages[lookPage].firstElementChild;
            if (firstNext && firstNext.classList.contains("doc-table-wrap") && firstNext.dataset.scsTblCont === "1") {
              skipContTables.add(firstNext);
              const tNext = firstNext.querySelector("table.doc-table");
              if (tNext) {
                Array.from(tNext.rows).forEach(tr => {
                  if (tr.dataset.scsTblRepHdr !== "1") extra.push(tr);
                });
              }
              lookPage++;
            } else {
              break;
            }
          }
          if (extra.length) mergedRowsByTable.set(n, extra);
        }
      }
    }

    let bodyXml = "";
    if (title) {
      bodyXml += `<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:keepNext/></w:pPr><w:r><w:t>${xmlEsc(title)}</w:t></w:r></w:p>`;
    }

    let prevLandscape = pages[0]?.closest(".page-frame")?.classList.contains("page-landscape") || false;
    let firstSectionUsed = false;

    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const sheet = pages[pIdx];
      const isLandscape = sheet.closest(".page-frame")?.classList.contains("page-landscape") || false;
      ctx.printableWidthMm = Math.max(80, (isLandscape ? 297 : 210) - mLeft - mRight);

      if (pIdx > 0) {
        if (isLandscape !== prevLandscape) {
          bodyXml += `<w:p><w:pPr>${buildSectPrXml(prevLandscape, !firstSectionUsed)}</w:pPr></w:p>`;
          firstSectionUsed = true;
          prevLandscape = isLandscape;
        } else {
          const firstChild = sheet.firstElementChild;
          const isAutoCont = firstChild && (firstChild.dataset?.scsSplitCont === "1" || skipContTables.has(firstChild));
          if (!isAutoCont) {
            bodyXml += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
          }
        }
      }

      for (const node of Array.from(sheet.childNodes)) {
        if (node.nodeType === 1 && skipContTables.has(node)) continue;
        const extraRows = mergedRowsByTable.get(node) || [];
        bodyXml += await serializeBlockToOoxml(node, ctx, extraRows);
      }
    }

    const finalSectPr = buildSectPrXml(prevLandscape, !firstSectionUsed);

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${bodyXml}
    ${finalSectPr}
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:widowControl/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:keepLines/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:keepLines/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:keepLines/></w:pPr><w:rPr><w:b/><w:i/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading4"><w:name w:val="heading 4"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:keepLines/></w:pPr><w:rPr><w:i/><w:sz w:val="26"/></w:rPr></w:style>
</w:styles>`;

    const imgDefaults = Array.from(ctx.usedExts).map(ext =>
      `<Default Extension="${ext}" ContentType="image/${ext === "jpeg" ? "jpeg" : "png"}"/>`
    ).join("\n  ");

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${imgDefaults}
  ${contentTypeOverrides.join("\n  ")}
</Types>`;

    const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${ctx.docRels.map(r => `<Relationship Id="${r.id}" Type="${r.type}" Target="${xmlEsc(r.target)}"${r.targetMode ? ` TargetMode="${r.targetMode}"` : ""}/>`).join("\n  ")}
</Relationships>`;

    const blob = buildZipBlob([
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: relsXml },
      { name: "word/_rels/document.xml.rels", data: docRelsXml },
      { name: "word/styles.xml", data: stylesXml },
      ...extraZipEntries,
      ...ctx.mediaEntries,
      { name: "word/document.xml", data: documentXml }
    ]);

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = title.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, "_").slice(0, 50) || "scs-document";
    a.href = url;
    a.download = `${safeName}.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof showToast === "function") showToast(`Экспортирован ${safeName}.docx (колонтитулы, таблицы, рисунки, OMML, сноски)`);
  };

  /* === 4. Импорт .docx (Word -> SCS Platform) === */
  async function unzipDocx(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd === -1) throw new Error("Некорректный .docx архив");

    const count = view.getUint16(eocd + 10, true);
    let cd = view.getUint32(eocd + 16, true);
    const dec = new TextDecoder("utf-8");
    const entries = new Map();

    for (let i = 0; i < count; i++) {
      if (view.getUint32(cd, true) !== 0x02014b50) break;
      const method = view.getUint16(cd + 10, true);
      const compSize = view.getUint32(cd + 20, true);
      const nameLen = view.getUint16(cd + 28, true);
      const extraLen = view.getUint16(cd + 30, true);
      const commentLen = view.getUint16(cd + 32, true);
      const lhOff = view.getUint32(cd + 42, true);
      const name = dec.decode(bytes.subarray(cd + 46, cd + 46 + nameLen));
      cd += 46 + nameLen + extraLen + commentLen;

      if (name === "word/document.xml" || name === "word/_rels/document.xml.rels" || name.startsWith("word/media/")) {
        const lNameLen = view.getUint16(lhOff + 26, true);
        const lExtraLen = view.getUint16(lhOff + 28, true);
        const start = lhOff + 30 + lNameLen + lExtraLen;
        const slice = bytes.subarray(start, start + compSize);
        let raw;
        if (method === 0) raw = slice;
        else if (method === 8) {
          const ds = new DecompressionStream("deflate-raw");
          const w = ds.writable.getWriter();
          w.write(slice); w.close();
          raw = new Uint8Array(await new Response(ds.readable).arrayBuffer());
        } else continue;
        entries.set(name, name.startsWith("word/media/") ? raw : dec.decode(raw));
      }
    }
    return entries;
  }

  global.importDocumentDocx = function () {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return;
      try {
        const entries = await unzipDocx(await file.arrayBuffer());
        const docXml = entries.get("word/document.xml");
        if (!docXml) throw new Error("Внутри .docx не найден word/document.xml");

        const parser = new DOMParser();
        const doc = parser.parseFromString(docXml, "application/xml");
        const body = doc.getElementsByTagName("w:body")[0];
        if (!body) throw new Error("Пустой документ Word");

        // Карта связей rId -> data URL для встроенных изображений
        const relImageMap = new Map();
        const relsXml = entries.get("word/_rels/document.xml.rels");
        if (relsXml) {
          const relDoc = parser.parseFromString(relsXml, "application/xml");
          Array.from(relDoc.getElementsByTagName("Relationship")).forEach(rel => {
            const id = rel.getAttribute("Id");
            const target = (rel.getAttribute("Target") || "").replace(/^\/+/, "");
            const mediaKey = target.startsWith("word/") ? target : `word/${target}`;
            const rawBytes = entries.get(mediaKey);
            if (id && rawBytes instanceof Uint8Array) {
              let bin = "";
              for (let k = 0; k < rawBytes.length; k++) bin += String.fromCharCode(rawBytes[k]);
              const ext = mediaKey.split(".").pop()?.toLowerCase() || "png";
              const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "webp" ? "image/webp" : "image/png";
              relImageMap.set(id, `data:${mime};base64,${btoa(bin)}`);
            }
          });
        }

        if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
        const pagesHtml = [""];

        for (const child of Array.from(body.childNodes)) {
          if (child.nodeName === "w:p") {
            const hasPageBreak = Array.from(child.getElementsByTagName("w:br")).some(b => b.getAttribute("w:type") === "page");
            if (hasPageBreak) pagesHtml.push("");

            // Проверка на встроенные изображения (<a:blip r:embed="..."/>)
            const blips = Array.from(child.getElementsByTagName("a:blip"));
            if (blips.length) {
              blips.forEach(bl => {
                const rId = bl.getAttribute("r:embed") || bl.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "embed");
                const dataUrl = rId ? relImageMap.get(rId) : null;
                if (dataUrl) {
                  pagesHtml[pagesHtml.length - 1] += `<div class="resizable-media media-align-center" contenteditable="false" style="width:420px;"><img src="${dataUrl}" alt="Изображение из Word" /></div>`;
                }
              });
            }

            const styleEl = child.getElementsByTagName("w:pStyle")[0];
            const styleVal = styleEl?.getAttribute("w:val") || "";
            const tag = /^Heading1|1$/i.test(styleVal) ? "h1"
              : /^Heading2|2$/i.test(styleVal) ? "h2"
              : /^Heading3|3$/i.test(styleVal) ? "h3"
              : /^Heading4|4$/i.test(styleVal) ? "h4" : "p";

            let runsHtml = "";
            Array.from(child.getElementsByTagName("w:r")).forEach(r => {
              const txt = Array.from(r.getElementsByTagName("w:t")).map(t => t.textContent || "").join("");
              if (!txt) return;
              let h = escapeHtml(txt);
              if (r.getElementsByTagName("w:b").length) h = `<b>${h}</b>`;
              if (r.getElementsByTagName("w:i").length) h = `<i>${h}</i>`;
              if (r.getElementsByTagName("w:u").length) h = `<u>${h}</u>`;
              runsHtml += h;
            });
            if (runsHtml.trim()) {
              pagesHtml[pagesHtml.length - 1] += `<${tag}>${runsHtml}</${tag}>`;
            }
          } else if (child.nodeName === "w:tbl") {
            const rows = Array.from(child.getElementsByTagName("w:tr"));
            // Восстанавливаем colSpan (gridSpan) и rowSpan (vMerge)
            const grid = [];
            const activeVert = new Map(); // col -> cellObj
            rows.forEach((tr, rIdx) => {
              const rowCells = [];
              let col = 0;
              const isHdr = rIdx === 0 || tr.getElementsByTagName("w:tblHeader").length > 0;
              Array.from(tr.getElementsByTagName("w:tc")).forEach(tc => {
                const gsEl = tc.getElementsByTagName("w:gridSpan")[0];
                const colSpan = Math.max(1, parseInt(gsEl?.getAttribute("w:val"), 10) || 1);
                const vmEl = tc.getElementsByTagName("w:vMerge")[0];
                const txt = Array.from(tc.getElementsByTagName("w:t")).map(t => t.textContent || "").join("");

                if (vmEl && (vmEl.getAttribute("w:val") || "").toLowerCase() !== "restart") {
                  const topCell = activeVert.get(col);
                  if (topCell) topCell.rowSpan += 1;
                } else {
                  const cellObj = { tag: isHdr ? "th" : "td", colSpan, rowSpan: 1, text: txt };
                  rowCells.push(cellObj);
                  if (vmEl && (vmEl.getAttribute("w:val") || "").toLowerCase() === "restart") {
                    activeVert.set(col, cellObj);
                  } else {
                    activeVert.delete(col);
                  }
                }
                col += colSpan;
              });
              grid.push(rowCells);
            });

            const trsHtml = grid.map(rowCells => {
              const cells = rowCells.map(c => {
                const attrs = `${c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ""}${c.rowSpan > 1 ? ` rowspan="${c.rowSpan}"` : ""}`;
                return `<${c.tag} contenteditable="true"${attrs}>${escapeHtml(c.text)}</${c.tag}>`;
              }).join("");
              return `<tr>${cells}</tr>`;
            }).join("");
            pagesHtml[pagesHtml.length - 1] += `<div class="doc-table-wrap" contenteditable="false" data-no-title="1"><div class="doc-table-tools"><button type="button" data-tbl-act="add-row">+ Строка</button><button type="button" data-tbl-act="del-row">− Строка</button><button type="button" data-tbl-act="add-col">+ Столбец</button><button type="button" data-tbl-act="del-col">− Столбец</button><button type="button" data-tbl-act="toggle-header">Заголовок</button><button type="button" data-tbl-act="toggle-title">Название</button><button type="button" data-tbl-act="del-tbl" class="danger">Удалить</button></div><table class="doc-table"><tbody>${trsHtml}</tbody></table></div>`;
          }
        }

        const stack = document.getElementById("pages-stack");
        if (stack) {
          stack.innerHTML = "";
          pagesHtml.forEach(html => createPageElement(html));
          activePageEl = getPages()[0] || null;
        }
        const titleEl = document.getElementById("doc-title");
        if (titleEl && !titleEl.value) titleEl.value = file.name.replace(/\.docx$/i, "");
        if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
        if (typeof window.refreshOutlinePanel === "function") window.refreshOutlinePanel();
        if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
        showToast(`Импортирован Word-документ: ${file.name}`);
      } catch (err) {
        showToast(err.message || "Не удалось импортировать .docx");
      }
    };
    inp.click();
  };

  /* === 5. Экспорт структурного JSON AST документа === */
  global.exportDocumentAstJson = function () {
    const pages = getPages();
    const ast = {
      schema: "scs-document-ast-v1",
      exportedAt: new Date().toISOString(),
      title: document.getElementById("doc-title")?.value || "",
      tag: document.getElementById("doc-tag")?.value || "",
      pages: pages.map((sheet, idx) => ({
        pageNumber: idx + 1,
        landscape: sheet.closest(".page-frame")?.classList.contains("page-landscape") || false,
        blocks: Array.from(sheet.childNodes).map(n => {
          if (n.nodeType === 3) return { type: "text", text: n.nodeValue };
          if (n.classList?.contains("scs-eq-block")) {
            return { type: "equation", display: true, latex: n.querySelector(".doc-math")?.dataset?.latex || "", number: n.querySelector(".scs-eq-num")?.textContent || "" };
          }
          if (n.classList?.contains("doc-table-wrap")) {
            const tbl = n.querySelector("table");
            return {
              type: "table",
              title: n.querySelector(".doc-table-title")?.textContent || "",
              rows: tbl ? Array.from(tbl.rows).map(r => Array.from(r.cells).map(c => c.textContent || "")) : []
            };
          }
          if (n.classList?.contains("resizable-media")) {
            return { type: "figure", alt: n.querySelector("img")?.alt || "", caption: n.querySelector(".media-caption")?.textContent || "" };
          }
          if (/^H[1-4]$/.test(n.tagName || "")) {
            return { type: "heading", level: parseInt(n.tagName[1], 10), text: n.textContent || "" };
          }
          return { type: "paragraph", tag: (n.tagName || "P").toLowerCase(), text: n.textContent || "" };
        })
      }))
    };
    const blob = new Blob([JSON.stringify(ast, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "scs-document-ast.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Структурная модель документа (AST JSON) скачана");
  };

  /* === 6. IndexedDB автосохранение + История версий === */
  let dbPromise = null;
  let dirtySinceSave = false;
  let lastVersionSnapTime = 0;

  function openEditorDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts", { keyPath: "id" });
        if (!db.objectStoreNames.contains("versions")) db.createObjectStore("versions", { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  global.saveDocumentToIndexedDb = async function (createVersion = false) {
    try {
      const db = await openEditorDb();
      const pages = getPages().map(p => ({
        html: p.innerHTML,
        landscape: p.closest(".page-frame")?.classList.contains("page-landscape") || false,
        footnotes: p.closest(".page-paper")?.querySelector(".page-footnotes")?.innerHTML || ""
      }));
      const payload = {
        id: "current",
        title: document.getElementById("doc-title")?.value || "",
        tag: document.getElementById("doc-tag")?.value || "",
        pages,
        updatedAt: Date.now()
      };
      const tx = db.transaction(["drafts", "versions"], "readwrite");
      tx.objectStore("drafts").put(payload);

      const now = Date.now();
      if (createVersion || now - lastVersionSnapTime > 120000) {
        lastVersionSnapTime = now;
        tx.objectStore("versions").put({
          id: `v_${now}`,
          timestamp: now,
          label: createVersion ? "Ручной снимок" : "Автоснимок",
          title: payload.title || "Без названия",
          charCount: typeof getAllPagesText === "function" ? getAllPagesText().length : 0,
          pages
        });
      }
      dirtySinceSave = false;
      const st = document.getElementById("save-state");
      if (st) {
        const t = new Date(now).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
        st.textContent = `Автосохранено (IDB) в ${t}`;
      }
    } catch {}
  };

  global.openVersionHistoryModal = async function () {
    let modal = document.getElementById("scs-versions-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "scs-versions-modal";
      modal.className = "modal-backdrop hidden";
      modal.setAttribute("onclick", "closeModalOnBackdrop(event, 'scs-versions-modal')");
      modal.innerHTML = `
        <div class="modal-card" style="max-width:580px;">
          <div class="modal-header">
            <h2>История версий документа (IndexedDB)</h2>
            <button type="button" class="icon-close" onclick="closeModal('scs-versions-modal')" aria-label="Закрыть">&times;</button>
          </div>
          <div style="margin-bottom:8px;">
            <button type="button" class="flat-btn primary" onclick="createManualVersionSnapshot()">+ Сохранить снимок сейчас</button>
          </div>
          <div id="scs-versions-list" class="bib-list"></div>
          <div class="modal-footer">
            <button type="button" class="flat-btn" onclick="closeModal('scs-versions-modal')">Закрыть</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const list = document.getElementById("scs-versions-list");
    try {
      const db = await openEditorDb();
      const versions = await new Promise((resolve) => {
        const req = db.transaction("versions", "readonly").objectStore("versions").getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      versions.sort((a, b) => b.timestamp - a.timestamp);
      if (!versions.length) {
        list.innerHTML = `<div class="outline-empty">Снимков пока нет. Нажмите «+ Сохранить снимок сейчас».</div>`;
      } else {
        list.innerHTML = "";
        versions.slice(0, 30).forEach(v => {
          const row = document.createElement("div");
          row.className = "bib-row";
          const dt = new Date(v.timestamp).toLocaleString("ru-RU");
          row.innerHTML = `
            <div class="bib-row-text"><b>${escapeHtml(v.label)}</b> · ${dt} · ${v.charCount || 0} симв. (${v.pages?.length || 1} стр.)</div>
            <button type="button" class="tool-btn accent-tool">Восстановить</button>
          `;
          row.querySelector("button").onclick = () => {
            if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
            const stack = document.getElementById("pages-stack");
            if (stack && Array.isArray(v.pages)) {
              stack.innerHTML = "";
              v.pages.forEach(p => {
                const sh = createPageElement(typeof p === "string" ? p : (p.html || ""));
                if (p?.landscape) sh.closest(".page-frame")?.classList.add("page-landscape");
                if (p?.footnotes && typeof window.setPageFootnotesHtml === "function") window.setPageFootnotesHtml(sh, p.footnotes);
              });
              activePageEl = getPages()[0] || null;
            }
            if (typeof refreshPageNumbers === "function") refreshPageNumbers();
            if (typeof updateStats === "function") updateStats();
            if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
            closeModal("scs-versions-modal");
            showToast(`Восстановлена версия от ${dt}`);
          };
          list.appendChild(row);
        });
      }
    } catch {
      list.innerHTML = `<div class="outline-empty">IndexedDB недоступна в этом браузере.</div>`;
    }
    modal.classList.remove("hidden");
  };

  global.createManualVersionSnapshot = async function () {
    await global.saveDocumentToIndexedDb(true);
    await global.openVersionHistoryModal();
    showToast("Снимок версии сохранён в IndexedDB");
  };

  let idbSaveTimer = null;
  document.addEventListener("input", (e) => {
    if (!e.target?.closest?.(".word-sheet")) return;
    dirtySinceSave = true;
    clearTimeout(idbSaveTimer);
    idbSaveTimer = setTimeout(() => global.saveDocumentToIndexedDb(false), 2000);
  });

  window.addEventListener("beforeunload", (e) => {
    if (dirtySinceSave) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  /* === 7. Комментарии на полях (с тредами ответов) === */
  function loadComments() {
    try { return JSON.parse(localStorage.getItem(STORAGE_COMMENTS_KEY) || "[]") || []; }
    catch { return []; }
  }
  function saveComments(arr) {
    try { localStorage.setItem(STORAGE_COMMENTS_KEY, JSON.stringify(arr)); } catch {}
  }

  function ensureCommentsPanel() {
    let panel = document.getElementById("scs-comments-panel");
    if (panel) return panel;
    panel = document.createElement("aside");
    panel.id = "scs-comments-panel";
    panel.className = "scs-comments-panel hidden";
    panel.innerHTML = `
      <div class="outline-header">
        <span>Комментарии</span>
        <button type="button" class="icon-close" onclick="toggleCommentsPanel(false)" aria-label="Закрыть">&times;</button>
      </div>
      <div id="scs-comments-list" class="comments-list"></div>
    `;
    document.body.appendChild(panel);
    return panel;
  }

  function renderCommentsList() {
    const list = document.getElementById("scs-comments-list");
    if (!list) return;
    const items = loadComments();
    if (!items.length) {
      list.innerHTML = `<div class="outline-empty">Комментариев пока нет. Выделите фрагмент текста и нажмите «Коммент.».</div>`;
      return;
    }
    list.innerHTML = "";
    items.forEach((c) => {
      const card = document.createElement("div");
      card.className = "comment-card";
      const repliesHtml = (c.replies || []).map(r => `<div class="comment-reply">↳ ${escapeHtml(r.text)} <span>${r.time}</span></div>`).join("");
      card.innerHTML = `
        <div class="comment-quote">«${escapeHtml((c.quote || "").slice(0, 70))}»</div>
        <div class="comment-body">${escapeHtml(c.text)}</div>
        ${repliesHtml}
        <div class="comment-actions">
          <button type="button" class="tool-btn" onclick="jumpToComment('${c.id}')">Показать</button>
          <button type="button" class="tool-btn" onclick="replyToComment('${c.id}')">Ответить</button>
          <button type="button" class="tool-btn danger-inline" onclick="resolveComment('${c.id}')">Решено</button>
        </div>
      `;
      list.appendChild(card);
    });
  }

  global.toggleCommentsPanel = function (force) {
    const panel = ensureCommentsPanel();
    const show = typeof force === "boolean" ? force : panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !show);
    if (show) renderCommentsList();
  };

  global.addMarginComment = function () {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      return showToast("Сначала выделите фрагмент текста для комментария");
    }
    const range = sel.getRangeAt(0);
    const quote = sel.toString().trim();
    const text = prompt(`Комментарий к «${quote.slice(0, 40)}»:`);
    if (!text || !text.trim()) return;

    const cid = `cmt_${Date.now().toString(36)}`;
    const mark = document.createElement("mark");
    mark.className = "scs-comment-ref";
    mark.dataset.commentId = cid;
    try {
      const frag = range.extractContents();
      mark.appendChild(frag);
      range.insertNode(mark);
    } catch {
      return showToast("Выделите текст в пределах одного абзаца");
    }

    const items = loadComments();
    items.unshift({
      id: cid,
      quote,
      text: text.trim(),
      time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
      replies: []
    });
    saveComments(items);
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    global.toggleCommentsPanel(true);
  };

  global.jumpToComment = function (cid) {
    const mark = document.querySelector(`mark.scs-comment-ref[data-comment-id="${cid}"]`);
    if (mark) {
      mark.scrollIntoView({ behavior: "smooth", block: "center" });
      mark.classList.add("outline-flash");
      setTimeout(() => mark.classList.remove("outline-flash"), 900);
    }
  };

  global.replyToComment = function (cid) {
    const reply = prompt("Ответ в тред комментария:");
    if (!reply || !reply.trim()) return;
    const items = loadComments();
    const item = items.find(c => c.id === cid);
    if (!item) return;
    item.replies = item.replies || [];
    item.replies.push({ text: reply.trim(), time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) });
    saveComments(items);
    renderCommentsList();
  };

  global.resolveComment = function (cid) {
    const mark = document.querySelector(`mark.scs-comment-ref[data-comment-id="${cid}"]`);
    if (mark && mark.parentNode) {
      while (mark.firstChild) mark.parentNode.insertBefore(mark.firstChild, mark);
      mark.remove();
    }
    const items = loadComments().filter(c => c.id !== cid);
    saveComments(items);
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    renderCommentsList();
    showToast("Комментарий закрыт");
  };
})(window);
