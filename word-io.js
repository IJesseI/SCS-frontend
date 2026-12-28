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

  /* === 3. Экспорт документа в нативный .docx === */
  function serializeInlineRunsToOoxml(node, fmt = {}) {
    if (!node) return "";
    if (node.nodeType === 3) {
      const txt = node.nodeValue || "";
      if (!txt) return "";
      const rPrParts = [];
      if (fmt.bold) rPrParts.push("<w:b/>");
      if (fmt.italic) rPrParts.push("<w:i/>");
      if (fmt.underline) rPrParts.push('<w:u w:val="single"/>');
      if (fmt.sup) rPrParts.push('<w:vertAlign w:val="superscript"/>');
      if (fmt.sub) rPrParts.push('<w:vertAlign w:val="subscript"/>');
      const rPr = rPrParts.length ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
      return `<w:r>${rPr}<w:t xml:space="preserve">${xmlEsc(txt)}</w:t></w:r>`;
    }
    if (node.nodeType !== 1) return "";
    if (node.classList.contains("doc-math") && node.dataset.latex) {
      return latexToOmmlXml(node.dataset.latex, false);
    }
    if (node.tagName === "BR") return "<w:r><w:br/></w:r>";

    const tag = node.tagName;
    const nextFmt = {
      bold: fmt.bold || tag === "B" || tag === "STRONG",
      italic: fmt.italic || tag === "I" || tag === "EM",
      underline: fmt.underline || tag === "U",
      sup: fmt.sup || tag === "SUP",
      sub: fmt.sub || tag === "SUB"
    };
    return Array.from(node.childNodes).map(ch => serializeInlineRunsToOoxml(ch, nextFmt)).join("");
  }

  function serializeBlockToOoxml(el) {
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

    // Таблица -> нативная <w:tbl>
    if (el.classList.contains("doc-table-wrap") || el.tagName === "TABLE") {
      const table = el.tagName === "TABLE" ? el : el.querySelector("table.doc-table");
      if (!table) return "";
      const titleEl = el.querySelector?.(".doc-table-title");
      const titleTxt = titleEl ? (titleEl.textContent || "").trim() : "";
      let xml = titleTxt ? `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${xmlEsc(titleTxt)}</w:t></w:r></w:p>` : "";
      const rowsXml = Array.from(table.rows).map(tr => {
        const cellsXml = Array.from(tr.cells).map(cell => {
          const isTh = cell.tagName === "TH";
          const spanXml = (cell.colSpan > 1) ? `<w:gridSpan w:val="${cell.colSpan}"/>` : "";
          const shdXml = isTh ? `<w:shd w:val="clear" w:color="auto" w:fill="E2E8F0"/>` : "";
          const inner = serializeInlineRunsToOoxml(cell, { bold: isTh });
          return `<w:tc><w:tcPr>${spanXml}${shdXml}</w:tcPr><w:p>${inner || "<w:r><w:t/></w:r>"}</w:p></w:tc>`;
        }).join("");
        return `<w:tr>${cellsXml}</w:tr>`;
      }).join("");
      xml += `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="475569"/><w:left w:val="single" w:sz="4" w:color="475569"/><w:bottom w:val="single" w:sz="4" w:color="475569"/><w:right w:val="single" w:sz="4" w:color="475569"/><w:insideH w:val="single" w:sz="4" w:color="475569"/><w:insideV w:val="single" w:sz="4" w:color="475569"/></w:tblBorders></w:tblPr>${rowsXml}</w:tbl>`;
      return xml;
    }

    // Списки
    if (el.tagName === "UL" || el.tagName === "OL") {
      return Array.from(el.querySelectorAll(":scope > li")).map((li, idx) => {
        const prefix = el.tagName === "OL" ? `${idx + 1}. ` : "• ";
        return `<w:p><w:pPr><w:ind w:left="720"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEsc(prefix)}</w:t></w:r>${serializeInlineRunsToOoxml(li)}</w:p>`;
      }).join("");
    }

    // Подпись изображения (если есть)
    if (el.classList.contains("resizable-media")) {
      const cap = el.querySelector(".media-caption")?.textContent?.trim();
      const alt = el.querySelector("img")?.alt || "Изображение";
      return `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t>[${xmlEsc(cap || alt)}]</w:t></w:r></w:p>`;
    }

    const styleMap = { H1: "Heading1", H2: "Heading2", H3: "Heading3", H4: "Heading4" };
    const pStyle = styleMap[el.tagName] ? `<w:pStyle w:val="${styleMap[el.tagName]}"/>` : "";
    const alignMap = { center: "center", right: "right", justify: "both" };
    const jc = alignMap[el.style?.textAlign] ? `<w:jc w:val="${alignMap[el.style.textAlign]}"/>` : "";
    const pPr = (pStyle || jc) ? `<w:pPr>${pStyle}${jc}</w:pPr>` : "";
    const runs = serializeInlineRunsToOoxml(el);
    return `<w:p>${pPr}${runs}</w:p>`;
  }

  global.exportDocumentDocx = function () {
    const pages = typeof getPages === "function" ? getPages() : [];
    const title = (document.getElementById("doc-title")?.value || "document").trim();
    const mmToTwip = (mm) => Math.round((Number(mm) || 15) * 56.6929);

    const cs = getComputedStyle(document.documentElement);
    const mLeft = parseFloat(cs.getPropertyValue("--sheet-pad-left")) || 30;
    const mRight = parseFloat(cs.getPropertyValue("--sheet-pad-right")) || 15;
    const mTop = parseFloat(cs.getPropertyValue("--sheet-pad-top")) || 20;
    const mBottom = parseFloat(cs.getPropertyValue("--sheet-pad-bottom")) || 20;

    let bodyXml = "";
    if (title) {
      bodyXml += `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${xmlEsc(title)}</w:t></w:r></w:p>`;
    }

    pages.forEach((sheet, pIdx) => {
      if (pIdx > 0) bodyXml += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
      Array.from(sheet.childNodes).forEach(node => {
        bodyXml += serializeBlockToOoxml(node);
      });
      const fns = sheet.closest(".page-paper")?.querySelectorAll(".page-footnotes .scs-fn-item");
      if (fns && fns.length) {
        bodyXml += `<w:p><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>──────────</w:t></w:r></w:p>`;
        fns.forEach(fn => {
          bodyXml += `<w:p><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>${xmlEsc(fn.textContent || "")}</w:t></w:r></w:p>`;
        });
      }
    });

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="${mmToTwip(mTop)}" w:right="${mmToTwip(mRight)}" w:bottom="${mmToTwip(mBottom)}" w:left="${mmToTwip(mLeft)}" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:i/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading4"><w:name w:val="heading 4"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:i/><w:sz w:val="26"/></w:rPr></w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const blob = buildZipBlob([
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: relsXml },
      { name: "word/_rels/document.xml.rels", data: docRelsXml },
      { name: "word/styles.xml", data: stylesXml },
      { name: "word/document.xml", data: documentXml }
    ]);

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = title.replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, "_").slice(0, 50) || "scs-document";
    a.href = url;
    a.download = `${safeName}.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof showToast === "function") showToast(`Экспортирован файл ${safeName}.docx (стили, таблицы, OMML-формулы)`);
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

        if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
        const pagesHtml = [""];

        for (const child of Array.from(body.childNodes)) {
          if (child.nodeName === "w:p") {
            const hasPageBreak = Array.from(child.getElementsByTagName("w:br")).some(b => b.getAttribute("w:type") === "page");
            if (hasPageBreak) pagesHtml.push("");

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
            const trsHtml = rows.map((tr, rIdx) => {
              const cells = Array.from(tr.getElementsByTagName("w:tc")).map(tc => {
                const txt = Array.from(tc.getElementsByTagName("w:t")).map(t => t.textContent || "").join("");
                const cellTag = rIdx === 0 ? "th" : "td";
                return `<${cellTag} contenteditable="true">${escapeHtml(txt)}</${cellTag}>`;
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
