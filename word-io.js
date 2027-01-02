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

  /* === 2. Двусторонний конвертер LaTeX <-> OMML (<m:oMath>) для нативных формул Word === */
  const LATEX_SYM_MAP = {
    "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ", "\\epsilon": "ϵ", "\\varepsilon": "ε",
    "\\zeta": "ζ", "\\eta": "η", "\\theta": "θ", "\\vartheta": "ϑ", "\\iota": "ι", "\\kappa": "κ",
    "\\lambda": "λ", "\\mu": "μ", "\\nu": "ν", "\\xi": "ξ", "\\pi": "π", "\\varpi": "ϖ",
    "\\rho": "ρ", "\\varrho": "ϱ", "\\sigma": "σ", "\\varsigma": "ς", "\\tau": "τ", "\\upsilon": "υ",
    "\\phi": "ϕ", "\\varphi": "φ", "\\chi": "χ", "\\psi": "ψ", "\\omega": "ω",
    "\\Gamma": "Γ", "\\Delta": "Δ", "\\Theta": "Θ", "\\Lambda": "Λ", "\\Xi": "Ξ", "\\Pi": "Π",
    "\\Sigma": "Σ", "\\Upsilon": "Υ", "\\Phi": "Φ", "\\Psi": "Ψ", "\\Omega": "Ω",
    "\\infty": "∞", "\\to": "→", "\\rightarrow": "→", "\\leftarrow": "←", "\\leftrightarrow": "↔",
    "\\Rightarrow": "⇒", "\\implies": "⇒", "\\Leftarrow": "⇐", "\\Leftrightarrow": "⇔", "\\iff": "⇔",
    "\\mapsto": "↦", "\\longrightarrow": "⟶", "\\longleftarrow": "⟵", "\\uparrow": "↑", "\\downarrow": "↓",
    "\\le": "≤", "\\leq": "≤", "\\ge": "≥", "\\geq": "≥", "\\ll": "≪", "\\gg": "≫",
    "\\neq": "≠", "\\ne": "≠", "\\approx": "≈", "\\equiv": "≡", "\\sim": "∼", "\\simeq": "≃",
    "\\cong": "≅", "\\propto": "∝", "\\pm": "±", "\\mp": "∓", "\\times": "×", "\\cdot": "·",
    "\\div": "÷", "\\circ": "∘", "\\ast": "∗", "\\oplus": "⊕", "\\otimes": "⊗",
    "\\sum": "∑", "\\prod": "∏", "\\coprod": "∐", "\\int": "∫", "\\iint": "∬", "\\iiint": "∭", "\\oint": "∮",
    "\\partial": "∂", "\\nabla": "∇", "\\forall": "∀", "\\exists": "∃", "\\nexists": "∄",
    "\\neg": "¬", "\\lnot": "¬", "\\land": "∧", "\\wedge": "∧", "\\lor": "∨", "\\vee": "∨",
    "\\in": "∈", "\\notin": "∉", "\\ni": "∋", "\\notni": "∌", "\\subset": "⊂", "\\subseteq": "⊆", "\\supset": "⊃", "\\supseteq": "⊇",
    "\\subsetneq": "⊊", "\\supsetneq": "⊋", "\\nsubset": "⊄", "\\nsubseteq": "⊈", "\\nsupset": "⊅", "\\nsupseteq": "⊉",
    "\\cup": "∪", "\\cap": "∩", "\\bigcup": "⋃", "\\bigcap": "⋂", "\\setminus": "∖",
    "\\emptyset": "∅", "\\varnothing": "∅", "\\perp": "⊥", "\\parallel": "∥", "\\angle": "∠",
    "\\dots": "…", "\\ldots": "…", "\\cdots": "⋯", "\\vdots": "⋮", "\\ddots": "⋱",
    "\\prime": "′", "\\degree": "°", "\\ell": "ℓ", "\\hbar": "ℏ", "\\aleph": "ℵ",
    "\\langle": "⟨", "\\rangle": "⟩", "\\lfloor": "⌊", "\\rfloor": "⌋", "\\lceil": "⌈", "\\rceil": "⌉",
    "\\|": "‖", "\\{": "{", "\\}": "}", "\\quad": " ", "\\qquad": "  ", "\\,": " ", "\\;": " ", "\\:": " "
  };

  const BLACKBOARD_TO_UNI = { R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ", E: "𝔼", F: "𝔽", I: "𝕀", K: "𝕂" };
  const UNI_TO_BLACKBOARD = Object.fromEntries(Object.entries(BLACKBOARD_TO_UNI).map(([k, v]) => [v, k]));

  // Обратная таблица Unicode-символов Word OMML -> канонический LaTeX (совместимый с latex.js)
  const UNI_TO_LATEX = {
    "α": "\\alpha", "β": "\\beta", "γ": "\\gamma", "δ": "\\delta", "ε": "\\varepsilon", "ϵ": "\\epsilon",
    "ζ": "\\zeta", "η": "\\eta", "θ": "\\theta", "ϑ": "\\vartheta", "ι": "\\iota", "κ": "\\kappa",
    "λ": "\\lambda", "μ": "\\mu", "ν": "\\nu", "ξ": "\\xi", "π": "\\pi", "ϖ": "\\varpi",
    "ρ": "\\rho", "ϱ": "\\varrho", "σ": "\\sigma", "ς": "\\varsigma", "τ": "\\tau", "υ": "\\upsilon",
    "φ": "\\varphi", "ϕ": "\\phi", "χ": "\\chi", "ψ": "\\psi", "ω": "\\omega",
    "Γ": "\\Gamma", "Δ": "\\Delta", "Θ": "\\Theta", "Λ": "\\Lambda", "Ξ": "\\Xi", "Π": "\\Pi",
    "Σ": "\\Sigma", "Υ": "\\Upsilon", "Φ": "\\Phi", "Ψ": "\\Psi", "Ω": "\\Omega",
    "∞": "\\infty", "→": "\\to", "←": "\\leftarrow", "↔": "\\leftrightarrow",
    "⇒": "\\Rightarrow", "⇐": "\\Leftarrow", "⇔": "\\Leftrightarrow", "↦": "\\mapsto",
    "⟶": "\\longrightarrow", "⟵": "\\longleftarrow", "↑": "\\uparrow", "↓": "\\downarrow",
    "≤": "\\le", "≥": "\\ge", "≪": "\\ll", "≫": "\\gg", "≠": "\\neq", "≈": "\\approx",
    "≡": "\\equiv", "∼": "\\sim", "≃": "\\simeq", "≅": "\\cong", "∝": "\\propto",
    "±": "\\pm", "∓": "\\mp", "×": "\\times", "·": "\\cdot", "∙": "\\cdot", "⋅": "\\cdot",
    "÷": "\\div", "∘": "\\circ", "∗": "\\ast", "⊕": "\\oplus", "⊗": "\\otimes",
    "∑": "\\sum", "∏": "\\prod", "∐": "\\coprod", "∫": "\\int", "∬": "\\iint", "∭": "\\iiint", "∮": "\\oint",
    "∂": "\\partial", "∇": "\\nabla", "∀": "\\forall", "∃": "\\exists", "∄": "\\nexists",
    "¬": "\\neg", "∧": "\\land", "∨": "\\lor", "∈": "\\in", "∉": "\\notin", "∋": "\\ni", "∌": "\\notni",
    "⊂": "\\subset", "⊆": "\\subseteq", "⊃": "\\supset", "⊇": "\\supseteq",
    "⊊": "\\subsetneq", "⊋": "\\supsetneq", "⊄": "\\nsubset", "⊈": "\\nsubseteq",
    "⊅": "\\nsupset", "⊉": "\\nsupseteq",
    "∪": "\\cup", "∩": "\\cap", "⋃": "\\bigcup", "⋂": "\\bigcap", "∖": "\\setminus",
    "∅": "\\emptyset", "⊥": "\\perp", "∥": "\\parallel", "∠": "\\angle",
    "…": "\\ldots", "⋯": "\\cdots", "⋮": "\\vdots", "⋱": "\\ddots",
    "′": "'", "″": "''", "°": "\\degree", "ℓ": "\\ell", "ℏ": "\\hbar", "ℵ": "\\aleph",
    "⟨": "\\langle", "⟩": "\\rangle", "〈": "\\langle", "〉": "\\rangle",
    "⌊": "\\lfloor", "⌋": "\\rfloor", "⌈": "\\lceil", "⌉": "\\rceil",
    "‖": "\\|", "−": "-", "–": "-", "‐": "-", "\u2061": "", "\u2062": "", "\u2063": "", "\u200B": ""
  };

  const MATH_GREEK_UPPER = [
    "\\Alpha", "\\Beta", "\\Gamma", "\\Delta", "\\Epsilon", "\\Zeta", "\\Eta", "\\Theta",
    "\\Iota", "\\Kappa", "\\Lambda", "\\Mu", "\\Nu", "\\Xi", "\\Omicron", "\\Pi",
    "\\Rho", "\\Theta", "\\Sigma", "\\Tau", "\\Upsilon", "\\Phi", "\\Chi", "\\Psi", "\\Omega", "\\nabla"
  ];
  const MATH_GREEK_LOWER = [
    "\\alpha", "\\beta", "\\gamma", "\\delta", "\\varepsilon", "\\zeta", "\\eta", "\\theta",
    "\\iota", "\\kappa", "\\lambda", "\\mu", "\\nu", "\\xi", "o", "\\pi",
    "\\rho", "\\varsigma", "\\sigma", "\\tau", "\\upsilon", "\\varphi", "\\chi", "\\psi", "\\omega",
    "\\partial", "\\epsilon", "\\vartheta", "\\kappa", "\\phi", "\\varrho", "\\varpi"
  ];

  // Нормализация Unicode Mathematical Alphanumeric Symbols (U+1D400..U+1D7FF), которые Word часто пишет в <m:t>
  function decodeMathAlnumChar(ch) {
    if (ch === "\u210E") return "h"; // italic h
    if (UNI_TO_BLACKBOARD[ch]) return `\\mathbb{${UNI_TO_BLACKBOARD[ch]}}`;
    const cp = ch.codePointAt(0);
    if (cp < 0x1D400 || cp > 0x1D7FF) return null;

    // Цифры (bold, double-struck, sans, sans-bold, mono)
    if (cp >= 0x1D7CE && cp <= 0x1D7FF) {
      return String((cp - 0x1D7CE) % 10);
    }
    // Греческие математические символы (5 блоков по 58 кодов, начиная с 0x1D6A8)
    if (cp >= 0x1D6A8 && cp <= 0x1D7C9) {
      const offset = (cp - 0x1D6A8) % 58;
      if (offset < 26) return MATH_GREEK_UPPER[offset] || ch;
      return MATH_GREEK_LOWER[offset - 26] || ch;
    }
    // Латинские математические блоки по 52 символа (A-Z, a-z)
    const latinBlocks = [
      { start: 0x1D400, wrap: "mathbf" }, // Bold
      { start: 0x1D434, wrap: "" },       // Italic
      { start: 0x1D468, wrap: "mathbf" }, // Bold Italic
      { start: 0x1D49C, wrap: "mathcal" },// Script
      { start: 0x1D4D0, wrap: "mathcal" },// Bold Script
      { start: 0x1D504, wrap: "mathfrak" },// Fraktur
      { start: 0x1D538, wrap: "mathbb" }, // Double-struck
      { start: 0x1D56C, wrap: "mathfrak" },// Bold Fraktur
      { start: 0x1D5A0, wrap: "" },       // Sans-Serif
      { start: 0x1D5D4, wrap: "mathbf" }, // Sans-Serif Bold
      { start: 0x1D608, wrap: "" },       // Sans-Serif Italic
      { start: 0x1D63C, wrap: "mathbf" }, // Sans-Serif Bold Italic
      { start: 0x1D670, wrap: "mathrm" }  // Monospace
    ];
    for (const blk of latinBlocks) {
      if (cp >= blk.start && cp < blk.start + 52) {
        const idx = cp - blk.start;
        const letter = idx < 26 ? String.fromCharCode(65 + idx) : String.fromCharCode(97 + idx - 26);
        return blk.wrap ? `\\${blk.wrap}{${letter}}` : letter;
      }
    }
    return null;
  }

  function joinLatexTokens(parts) {
    let out = "";
    for (const raw of parts) {
      if (!raw) continue;
      if (out && /\\[a-zA-Z]+$/.test(out) && /^[a-zA-Z]/.test(raw)) {
        out += " " + raw;
      } else {
        out += raw;
      }
    }
    return out;
  }

  function ommlTextToLatex(text) {
    const tokens = [];
    for (const ch of String(text || "")) {
      const alnum = decodeMathAlnumChar(ch);
      if (alnum !== null) {
        tokens.push(alnum);
      } else if (Object.prototype.hasOwnProperty.call(UNI_TO_LATEX, ch)) {
        tokens.push(UNI_TO_LATEX[ch]);
      } else {
        tokens.push(ch);
      }
    }
    return joinLatexTokens(tokens);
  }

  function xmlLocalName(node) {
    if (!node || node.nodeType !== 1) return "";
    return (node.localName || node.nodeName.replace(/^[^:]+:/, "")).toLowerCase();
  }

  function xmlChildByName(el, name) {
    if (!el) return null;
    for (const ch of Array.from(el.childNodes)) {
      if (ch.nodeType === 1 && xmlLocalName(ch) === name) return ch;
    }
    return null;
  }

  function xmlChildrenByName(el, name) {
    if (!el) return [];
    return Array.from(el.childNodes).filter(ch => ch.nodeType === 1 && xmlLocalName(ch) === name);
  }

  function xmlValAttr(el, fallback = "") {
    if (!el) return fallback;
    if (el.hasAttribute("m:val")) return el.getAttribute("m:val");
    if (el.hasAttribute("w:val")) return el.getAttribute("w:val");
    if (el.hasAttribute("val")) return el.getAttribute("val");
    return fallback;
  }

  function wrapBaseForScript(base) {
    const b = String(base || "").trim();
    if (!b) return "{}";
    if (/^[a-zA-Z0-9]$/.test(b) || /^\\[a-zA-Z]+$/.test(b)) return b;
    if (b.startsWith("{") && b.endsWith("}")) return b;
    return `{${b}}`;
  }

  const OMML_NARY_MAP = {
    "∫": "\\int", "∬": "\\iint", "∭": "\\iiint", "∮": "\\oint",
    "∑": "\\sum", "∏": "\\prod", "∐": "\\coprod", "⋃": "\\bigcup", "⋂": "\\bigcap"
  };

  const OMML_ACC_MAP = {
    "\u0302": "hat", "^": "hat", "ˆ": "hat",
    "\u20D7": "vec", "\u20D1": "vec", "→": "vec",
    "\u0304": "bar", "\u0305": "bar", "¯": "bar", "‾": "bar", "-": "bar",
    "\u0303": "tilde", "~": "tilde", "˜": "tilde",
    "\u0307": "dot", "˙": "dot", ".": "dot",
    "\u0308": "ddot", "¨": "ddot"
  };

  const OMML_KNOWN_FUNCS = new Set([
    "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
    "sinh", "cosh", "tanh", "ln", "log", "exp", "det", "dim", "ker", "gcd",
    "arg", "deg", "Pr", "hom", "sgn", "lim", "sup", "inf", "max", "min"
  ]);

  function mapOmmlDelimToLatex(ch) {
    if (!ch) return ".";
    if (ch === "{") return "\\{";
    if (ch === "}") return "\\}";
    if (ch === "‖") return "\\|";
    if (ch === "⟨" || ch === "〈") return "\\langle";
    if (ch === "⟩" || ch === "〉") return "\\rangle";
    if (ch === "⌊") return "\\lfloor";
    if (ch === "⌋") return "\\rfloor";
    if (ch === "⌈") return "\\lceil";
    if (ch === "⌉") return "\\rceil";
    return ch;
  }

  function ommlChildrenToLatex(el) {
    if (!el) return "";
    const parts = [];
    for (const ch of Array.from(el.childNodes)) {
      if (ch.nodeType === 1) {
        const s = ommlNodeToLatex(ch);
        if (s) parts.push(s);
      }
    }
    return joinLatexTokens(parts);
  }

  function ommlMatrixRowsLatex(mEl) {
    const rows = xmlChildrenByName(mEl, "mr").map(mr =>
      xmlChildrenByName(mr, "e").map(cell => ommlChildrenToLatex(cell).trim()).join(" & ")
    );
    return rows.join(" \\\\ ");
  }

  function ommlNodeToLatex(node) {
    if (!node || node.nodeType !== 1) return "";
    const name = xmlLocalName(node);

    // Игнорируем служебные теги свойств
    if (name.endsWith("pr") || name === "ctrlpr") return "";

    if (name === "omathpara") {
      const maths = xmlChildrenByName(node, "omath").map(ommlNodeToLatex).filter(Boolean);
      return maths.join(" \\\\ ");
    }

    if (name === "omath" || name === "e" || name === "num" || name === "den" || name === "deg" || name === "sub" || name === "sup" || name === "lim" || name === "fname") {
      return ommlChildrenToLatex(node);
    }

    if (name === "r") {
      const rPr = xmlChildByName(node, "rpr");
      const rawText = xmlChildrenByName(node, "t").map(t => t.textContent || "").join("");
      if (!rawText) return "";

      const isNor = Boolean(rPr && xmlChildByName(rPr, "nor"));
      const sty = xmlValAttr(rPr && xmlChildByName(rPr, "sty"), "");
      const scr = xmlValAttr(rPr && xmlChildByName(rPr, "scr"), "");

      // Если обычный текст (например, слова «при», «если» внутри кусочной функции)
      if (isNor || /[а-яА-ЯёЁ]{2,}/.test(rawText)) {
        const trimmed = rawText;
        if (/^[а-яА-ЯёЁ\s,.;:!?-]+$/.test(trimmed)) return `\\text{${trimmed}}`;
        if (isNor && /^[a-zA-Zа-яА-ЯёЁ0-9\s,.;:!?-]+$/.test(trimmed)) return `\\text{${trimmed}}`;
      }

      let converted = ommlTextToLatex(rawText);
      if (scr === "double-struck" && /^[A-Z]+$/.test(converted)) return `\\mathbb{${converted}}`;
      if (scr === "script" && /^[A-Za-z]+$/.test(converted)) return `\\mathcal{${converted}}`;
      if (scr === "fraktur" && /^[A-Za-z]+$/.test(converted)) return `\\mathfrak{${converted}}`;
      if ((sty === "b" || sty === "bi") && converted.trim()) return `\\mathbf{${converted}}`;
      if (sty === "p" && OMML_KNOWN_FUNCS.has(converted.trim())) return `\\${converted.trim()}`;
      return converted;
    }

    if (name === "f") {
      const fPr = xmlChildByName(node, "fpr");
      const fType = xmlValAttr(fPr && xmlChildByName(fPr, "type"), "bar");
      const num = ommlChildrenToLatex(xmlChildByName(node, "num")).trim();
      const den = ommlChildrenToLatex(xmlChildByName(node, "den")).trim();
      if (fType === "noBar") return `\\begin{matrix} ${num} \\\\ ${den} \\end{matrix}`;
      if (fType === "lin") return `(${num})/(${den})`;
      return `\\frac{${num}}{${den}}`;
    }

    if (name === "rad") {
      const radPr = xmlChildByName(node, "radpr");
      const degHide = xmlValAttr(radPr && xmlChildByName(radPr, "deghide"), "");
      const deg = ommlChildrenToLatex(xmlChildByName(node, "deg")).trim();
      const body = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      return (deg && degHide !== "1" && degHide !== "true") ? `\\sqrt[${deg}]{${body}}` : `\\sqrt{${body}}`;
    }

    if (name === "ssup") {
      const base = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      const sup = ommlChildrenToLatex(xmlChildByName(node, "sup")).trim();
      return `${wrapBaseForScript(base)}^{${sup}}`;
    }

    if (name === "ssub") {
      const base = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      const sub = ommlChildrenToLatex(xmlChildByName(node, "sub")).trim();
      return `${wrapBaseForScript(base)}_{${sub}}`;
    }

    if (name === "ssubsup") {
      const base = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      const sub = ommlChildrenToLatex(xmlChildByName(node, "sub")).trim();
      const sup = ommlChildrenToLatex(xmlChildByName(node, "sup")).trim();
      return `${wrapBaseForScript(base)}_{${sub}}^{${sup}}`;
    }

    if (name === "spre") {
      const base = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      const sub = ommlChildrenToLatex(xmlChildByName(node, "sub")).trim();
      const sup = ommlChildrenToLatex(xmlChildByName(node, "sup")).trim();
      return `{}${sub ? `_{${sub}}` : ""}${sup ? `^{${sup}}` : ""}${wrapBaseForScript(base)}`;
    }

    if (name === "nary") {
      const naryPr = xmlChildByName(node, "narypr");
      const chr = xmlValAttr(naryPr && xmlChildByName(naryPr, "chr"), "∫");
      const op = OMML_NARY_MAP[chr] || ommlTextToLatex(chr) || "\\int";
      const sub = ommlChildrenToLatex(xmlChildByName(node, "sub")).trim();
      const sup = ommlChildrenToLatex(xmlChildByName(node, "sup")).trim();
      const body = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      let res = op;
      if (sub) res += `_{${sub}}`;
      if (sup) res += `^{${sup}}`;
      return body ? `${res} ${body}` : res;
    }

    if (name === "limlow") {
      const base = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      const lim = ommlChildrenToLatex(xmlChildByName(node, "lim")).trim();
      const cleanBase = base.replace(/^\\text\{(.+)\}$/, "$1").trim();
      const op = OMML_KNOWN_FUNCS.has(cleanBase) ? `\\${cleanBase}` : wrapBaseForScript(base);
      return lim ? `${op}_{${lim}}` : op;
    }

    if (name === "limupp") {
      const base = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      const lim = ommlChildrenToLatex(xmlChildByName(node, "lim")).trim();
      return lim ? `${wrapBaseForScript(base)}^{${lim}}` : base;
    }

    if (name === "func") {
      const fName = ommlChildrenToLatex(xmlChildByName(node, "fname")).trim();
      const arg = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      const bare = fName.replace(/^\\text\{(.+)\}$/, "$1").trim();
      const fn = OMML_KNOWN_FUNCS.has(bare) ? `\\${bare}` : fName;
      return arg ? `${fn} ${arg}` : fn;
    }

    if (name === "d") {
      const dPr = xmlChildByName(node, "dpr");
      const begEl = dPr && xmlChildByName(dPr, "begchr");
      const endEl = dPr && xmlChildByName(dPr, "endchr");
      const sepEl = dPr && xmlChildByName(dPr, "sepchr");
      const begChr = begEl ? xmlValAttr(begEl, "") : "(";
      const endChr = endEl ? xmlValAttr(endEl, "") : ")";
      const sepChr = sepEl ? xmlValAttr(sepEl, "|") : "|";

      const eNodes = xmlChildrenByName(node, "e");
      // Проверяем матрицы и системы уравнений (Word оборачивает <m:m> или <m:eqArr> в <m:d>)
      if (eNodes.length === 1) {
        const innerEls = Array.from(eNodes[0].childNodes).filter(n => n.nodeType === 1 && !xmlLocalName(n).endsWith("pr"));
        if (innerEls.length === 1) {
          const innerName = xmlLocalName(innerEls[0]);
          if (innerName === "m") {
            const matBody = ommlMatrixRowsLatex(innerEls[0]);
            if (begChr === "(" && endChr === ")") return `\\begin{pmatrix} ${matBody} \\end{pmatrix}`;
            if (begChr === "[" && endChr === "]") return `\\begin{bmatrix} ${matBody} \\end{bmatrix}`;
            if (begChr === "{" && endChr === "}") return `\\begin{Bmatrix} ${matBody} \\end{Bmatrix}`;
            if (begChr === "|" && endChr === "|") return `\\begin{vmatrix} ${matBody} \\end{vmatrix}`;
            if (begChr === "‖" && endChr === "‖") return `\\begin{Vmatrix} ${matBody} \\end{Vmatrix}`;
            if (begChr === "{" && endChr === "") return `\\begin{cases} ${matBody} \\end{cases}`;
          }
          if (innerName === "eqarr" && begChr === "{" && endChr === "") {
            const rows = xmlChildrenByName(innerEls[0], "e").map(r => ommlChildrenToLatex(r).trim());
            return `\\begin{cases} ${rows.join(" \\\\ ")} \\end{cases}`;
          }
        }
      }

      const sepLatex = sepChr === "|" ? " | " : `${ommlTextToLatex(sepChr)} `;
      const inner = eNodes.map(e => ommlChildrenToLatex(e).trim()).join(sepLatex);
      return `\\left${mapOmmlDelimToLatex(begChr)} ${inner} \\right${mapOmmlDelimToLatex(endChr)}`;
    }

    if (name === "m") {
      return `\\begin{matrix} ${ommlMatrixRowsLatex(node)} \\end{matrix}`;
    }

    if (name === "eqarr") {
      const rows = xmlChildrenByName(node, "e").map(r => ommlChildrenToLatex(r).trim());
      return `\\begin{aligned} ${rows.join(" \\\\ ")} \\end{aligned}`;
    }

    if (name === "acc") {
      const accPr = xmlChildByName(node, "accpr");
      const chr = xmlValAttr(accPr && xmlChildByName(accPr, "chr"), "\u0302");
      const cmd = OMML_ACC_MAP[chr] || "hat";
      const body = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      return `\\${cmd}{${body}}`;
    }

    if (name === "bar") {
      const barPr = xmlChildByName(node, "barpr");
      const pos = xmlValAttr(barPr && xmlChildByName(barPr, "pos"), "top");
      const body = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      return pos === "bot" ? `\\underline{${body}}` : `\\overline{${body}}`;
    }

    if (name === "groupchr") {
      const gcPr = xmlChildByName(node, "groupchrpr");
      const pos = xmlValAttr(gcPr && xmlChildByName(gcPr, "pos"), "bot");
      const body = ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
      return pos === "top" ? `\\overline{${body}}` : `\\underline{${body}}`;
    }

    if (name === "box" || name === "borderbox" || name === "phant") {
      return ommlChildrenToLatex(xmlChildByName(node, "e")).trim();
    }

    return ommlChildrenToLatex(node);
  }

  // Экспортируем OMML -> LaTeX конвертер для отладки и сторонних модулей
  global.ommlToLatex = ommlNodeToLatex;

  // Поддержка старых полей Word EQ (например, EQ \f(a,b), EQ \r(3,x))
  function eqFieldToLatex(instr) {
    let s = String(instr || "").trim().replace(/^EQ\s+/i, "");
    if (!s) return "";
    // Простые подстановки \f(a,b) -> \frac{a}{b}, \r(n,x) -> \sqrt[n]{x}, \r(x) -> \sqrt{x}
    let guard = 0;
    while (/\\[fr]\s*\(/i.test(s) && guard++ < 15) {
      s = s.replace(/\\f\s*\(([^(),]+),([^()]+)\)/gi, "\\frac{$1}{$2}");
      s = s.replace(/\\r\s*\(([^(),]+),([^()]+)\)/gi, "\\sqrt[$1]{$2}");
      s = s.replace(/\\r\s*\(([^(),]+)\)/gi, "\\sqrt{$1}");
    }
    return s.trim();
  }

  function latexTextToUnicode(s) {
    let out = String(s || "");
    const keys = Object.keys(LATEX_SYM_MAP).sort((a, b) => b.length - a.length);
    for (const k of keys) {
      out = out.split(k).join(LATEX_SYM_MAP[k]);
    }
    return out.replace(/\\mathbb\{([A-Z])\}/g, (_, ch) => BLACKBOARD_TO_UNI[ch] || ch);
  }

  function ommlRun(text, opts = {}) {
    const val = opts.raw ? String(text || "") : latexTextToUnicode(text);
    if (!val) return "";
    const rPrParts = [];
    if (opts.nor) rPrParts.push("<m:nor/>");
    if (opts.scr) rPrParts.push(`<m:scr m:val="${opts.scr}"/>`);
    if (opts.sty) rPrParts.push(`<m:sty m:val="${opts.sty}"/>`);
    const rPr = rPrParts.length ? `<m:rPr>${rPrParts.join("")}</m:rPr>` : "";
    return `<m:r>${rPr}<m:t xml:space="preserve">${xmlEsc(val)}</m:t></m:r>`;
  }

  const LATEX_NARY_UNI = {
    sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮", bigcup: "⋃", bigcap: "⋂"
  };
  const LATEX_LIM_OPS = new Set(["lim", "sup", "inf", "max", "min"]);
  const LATEX_ACC_UNI = {
    hat: "\u0302", vec: "\u20D7", bar: "\u0304", tilde: "\u0303", dot: "\u0307", ddot: "\u0308"
  };
  const LATEX_MAT_DELIMS = {
    pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"],
    vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"], matrix: ["", ""]
  };

  function latexToOmmlInner(latex) {
    const s = String(latex || "").trim();
    if (!s) return "";
    const parts = [];
    let i = 0;

    function skipWs() { while (i < s.length && /\s/.test(s[i])) i++; }

    function readGroup() {
      skipWs();
      if (i >= s.length) return "";
      if (s[i] === "{") {
        let depth = 0, start = i + 1;
        while (i < s.length) {
          if (s[i] === "\\" && i + 1 < s.length) { i += 2; continue; }
          if (s[i] === "{") depth++;
          else if (s[i] === "}") { depth--; if (depth === 0) { const inner = s.slice(start, i); i++; return inner; } }
          i++;
        }
        return s.slice(start);
      }
      if (s[i] === "\\") {
        const m = s.slice(i).match(/^\\([A-Za-z]+|.)/);
        if (m) { i += m[0].length; return m[0]; }
      }
      return s[i++] || "";
    }

    function readScriptsAfter() {
      let sub = null, sup = null;
      while (true) {
        const save = i;
        skipWs();
        if (s[i] === "_" && sub === null) { i++; sub = readGroup(); }
        else if (s[i] === "^" && sup === null) { i++; sup = readGroup(); }
        else { i = save; break; }
      }
      return { sub, sup };
    }

    function mapDelimChar(tok) {
      if (!tok || tok === ".") return "";
      if (tok === "\\{") return "{";
      if (tok === "\\}") return "}";
      if (tok === "\\|") return "‖";
      if (tok === "\\langle") return "⟨";
      if (tok === "\\rangle") return "⟩";
      if (tok === "\\lfloor") return "⌊";
      if (tok === "\\rfloor") return "⌋";
      if (tok === "\\lceil") return "⌈";
      if (tok === "\\rceil") return "⌉";
      return tok;
    }

    let buf = "";
    const flushBuf = () => {
      if (buf) { parts.push(ommlRun(buf)); buf = ""; }
    };

    const pushAtom = (atomXml) => {
      const sc = readScriptsAfter();
      if (sc.sub !== null && sc.sup !== null) {
        parts.push(`<m:sSubSup><m:e>${atomXml}</m:e><m:sub>${latexToOmmlInner(sc.sub)}</m:sub><m:sup>${latexToOmmlInner(sc.sup)}</m:sup></m:sSubSup>`);
      } else if (sc.sup !== null) {
        parts.push(`<m:sSup><m:e>${atomXml}</m:e><m:sup>${latexToOmmlInner(sc.sup)}</m:sup></m:sSup>`);
      } else if (sc.sub !== null) {
        parts.push(`<m:sSub><m:e>${atomXml}</m:e><m:sub>${latexToOmmlInner(sc.sub)}</m:sub></m:sSub>`);
      } else {
        parts.push(atomXml);
      }
    };

    while (i < s.length) {
      // Матрицы, системы (cases), aligned
      if (s.startsWith("\\begin{", i)) {
        const endName = s.indexOf("}", i + 7);
        if (endName !== -1) {
          const env = s.slice(i + 7, endName);
          const closeTag = `\\end{${env}}`;
          const endEnv = s.indexOf(closeTag, endName + 1);
          if (endEnv !== -1) {
            flushBuf();
            const body = s.slice(endName + 1, endEnv).trim();
            i = endEnv + closeTag.length;
            const rawRows = body.split(/\\\\/).map(r => r.trim()).filter((r, idx, arr) => r.length > 0 || arr.length === 1);
            if (env === "cases") {
              const eqRows = rawRows.map(r => `<m:e>${latexToOmmlInner(r.replace(/&/g, "  "))}</m:e>`).join("");
              pushAtom(`<m:d><m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr><m:e><m:eqArr>${eqRows}</m:eqArr></m:e></m:d>`);
            } else if (env === "aligned") {
              const eqRows = rawRows.map(r => `<m:e>${latexToOmmlInner(r.replace(/&/g, ""))}</m:e>`).join("");
              pushAtom(`<m:eqArr>${eqRows}</m:eqArr>`);
            } else if (LATEX_MAT_DELIMS[env]) {
              const [beg, end] = LATEX_MAT_DELIMS[env];
              const mRows = rawRows.map(r => `<m:mr>${r.split("&").map(c => `<m:e>${latexToOmmlInner(c.trim())}</m:e>`).join("")}</m:mr>`).join("");
              const matXml = `<m:m>${mRows}</m:m>`;
              pushAtom(beg || end ? `<m:d><m:dPr><m:begChr m:val="${xmlEsc(beg)}"/><m:endChr m:val="${xmlEsc(end)}"/></m:dPr><m:e>${matXml}</m:e></m:d>` : matXml);
            } else {
              pushAtom(latexToOmmlInner(body));
            }
            continue;
          }
        }
      }

      // Парные масштабируемые скобки \left ... \right
      if (s.startsWith("\\left", i) && !/[a-zA-Z]/.test(s[i + 5] || "")) {
        const saveI = i;
        i += 5;
        const begTok = readGroup();
        let depth = 1;
        let scan = i;
        let foundRight = -1;
        while (scan < s.length) {
          if (s.startsWith("\\left", scan) && !/[a-zA-Z]/.test(s[scan + 5] || "")) { depth++; scan += 5; continue; }
          if (s.startsWith("\\right", scan) && !/[a-zA-Z]/.test(s[scan + 6] || "")) {
            depth--;
            if (depth === 0) { foundRight = scan; break; }
            scan += 6;
            continue;
          }
          scan++;
        }
        if (foundRight !== -1) {
          flushBuf();
          const innerLatex = s.slice(i, foundRight);
          i = foundRight + 6;
          const endTok = readGroup();
          const beg = mapDelimChar(begTok);
          const end = mapDelimChar(endTok);
          pushAtom(`<m:d><m:dPr><m:begChr m:val="${xmlEsc(beg)}"/><m:endChr m:val="${xmlEsc(end)}"/></m:dPr><m:e>${latexToOmmlInner(innerLatex)}</m:e></m:d>`);
          continue;
        }
        i = saveI;
      }

      if (s[i] === "\\") {
        const m = s.slice(i + 1).match(/^[A-Za-z]+|./);
        const cmd = m ? m[0] : "";
        i += 1 + cmd.length;

        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          flushBuf();
          const num = readGroup();
          const den = readGroup();
          pushAtom(`<m:f><m:num>${latexToOmmlInner(num)}</m:num><m:den>${latexToOmmlInner(den)}</m:den></m:f>`);
          continue;
        }
        if (cmd === "sqrt") {
          flushBuf();
          skipWs();
          let deg = "";
          if (s[i] === "[") {
            const endB = s.indexOf("]", i);
            if (endB !== -1) { deg = s.slice(i + 1, endB); i = endB + 1; }
          }
          const rad = readGroup();
          pushAtom(`<m:rad>${deg ? `<m:deg>${latexToOmmlInner(deg)}</m:deg>` : `<m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>`}<m:e>${latexToOmmlInner(rad)}</m:e></m:rad>`);
          continue;
        }
        if (Object.prototype.hasOwnProperty.call(LATEX_NARY_UNI, cmd)) {
          flushBuf();
          const sc = readScriptsAfter();
          const subXml = sc.sub !== null ? `<m:sub>${latexToOmmlInner(sc.sub)}</m:sub>` : `<m:sub/>`;
          const supXml = sc.sup !== null ? `<m:sup>${latexToOmmlInner(sc.sup)}</m:sup>` : `<m:sup/>`;
          const hideSub = sc.sub === null ? `<m:subHide m:val="1"/>` : "";
          const hideSup = sc.sup === null ? `<m:supHide m:val="1"/>` : "";
          parts.push(`<m:nary><m:naryPr><m:chr m:val="${xmlEsc(LATEX_NARY_UNI[cmd])}"/>${hideSub}${hideSup}</m:naryPr>${subXml}${supXml}<m:e/></m:nary>`);
          continue;
        }
        if (LATEX_LIM_OPS.has(cmd)) {
          flushBuf();
          const sc = readScriptsAfter();
          if (sc.sub !== null) {
            parts.push(`<m:limLow><m:e>${ommlRun(cmd, { sty: "p", raw: true })}</m:e><m:lim>${latexToOmmlInner(sc.sub)}</m:lim></m:limLow>`);
          } else {
            parts.push(ommlRun(cmd, { sty: "p", raw: true }));
          }
          continue;
        }
        if (Object.prototype.hasOwnProperty.call(LATEX_ACC_UNI, cmd)) {
          flushBuf();
          const body = readGroup();
          pushAtom(`<m:acc><m:accPr><m:chr m:val="${LATEX_ACC_UNI[cmd]}"/></m:accPr><m:e>${latexToOmmlInner(body)}</m:e></m:acc>`);
          continue;
        }
        if (cmd === "overline" || cmd === "underline") {
          flushBuf();
          const body = readGroup();
          pushAtom(`<m:bar><m:barPr><m:pos m:val="${cmd === "underline" ? "bot" : "top"}"/></m:barPr><m:e>${latexToOmmlInner(body)}</m:e></m:bar>`);
          continue;
        }
        if (cmd === "text" || cmd === "textrm" || cmd === "operatorname") {
          flushBuf();
          const body = readGroup();
          pushAtom(ommlRun(body, { nor: true, raw: true }));
          continue;
        }
        if (cmd === "mathbf" || cmd === "bf" || cmd === "boldsymbol") {
          flushBuf();
          const body = readGroup();
          pushAtom(ommlRun(body, { sty: "b" }));
          continue;
        }
        if (cmd === "mathbb") {
          flushBuf();
          const body = readGroup();
          const mapped = body.split("").map(c => BLACKBOARD_TO_UNI[c] || c).join("");
          pushAtom(ommlRun(mapped, { raw: true, sty: "p" }));
          continue;
        }
        if (cmd === "mathrm" || cmd === "mathcal" || cmd === "mathfrak") {
          flushBuf();
          const body = readGroup();
          const scr = cmd === "mathcal" ? "script" : cmd === "mathfrak" ? "fraktur" : "";
          pushAtom(ommlRun(body, scr ? { scr } : { sty: "p" }));
          continue;
        }
        if (OMML_KNOWN_FUNCS.has(cmd)) {
          flushBuf();
          pushAtom(ommlRun(cmd, { sty: "p", raw: true }));
          continue;
        }
        const fullCmd = "\\" + cmd;
        if (Object.prototype.hasOwnProperty.call(LATEX_SYM_MAP, fullCmd)) {
          flushBuf();
          pushAtom(ommlRun(LATEX_SYM_MAP[fullCmd], { raw: true }));
          continue;
        }
        buf += fullCmd;
        continue;
      }

      if (s[i] === "{") {
        flushBuf();
        const grp = readGroup();
        pushAtom(latexToOmmlInner(grp));
        continue;
      }

      if ((s[i] === "^" || s[i] === "_") && (buf.length > 0 || parts.length > 0)) {
        let baseXml;
        if (buf.length > 0) {
          const baseChar = buf[buf.length - 1];
          buf = buf.slice(0, -1);
          flushBuf();
          baseXml = ommlRun(baseChar);
        } else {
          baseXml = parts.pop() || ommlRun(" ", { raw: true });
        }
        pushAtom(baseXml);
        continue;
      }

      buf += s[i++];
    }
    flushBuf();
    return parts.join("");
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
    if (typeof window.renumberAcademicObjects === "function") window.renumberAcademicObjects();
    if (typeof window.renumberFootnotes === "function") window.renumberFootnotes();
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
    const docxName = `${safeName}.docx`;
    a.href = url;
    a.download = docxName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof showToast === "function") showToast(`Экспортирован ${docxName} (колонтитулы, таблицы, рисунки, OMML, сноски)`);
    try {
      const editorWorkId = (typeof activeWorkId !== "undefined") ? activeWorkId : null;
      if (editorWorkId && global.SCSApi && global.SCSApi.isLoggedIn()) {
        global.SCSApi.uploadWorkExport(editorWorkId, docxName, blob, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
          .then(() => { if (typeof showToast === "function") showToast(`Файл ${docxName} отправлен в архив`); })
          .catch((err) => { if (typeof showToast === "function") showToast(`DOCX скачан, но не отправлен в архив: ${(err && err.message) || "ошибка"}`); });
      }
    } catch {}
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

      const wantXml =
        name === "word/document.xml" ||
        name === "word/_rels/document.xml.rels" ||
        name === "word/styles.xml" ||
        name === "word/numbering.xml" ||
        name === "word/footnotes.xml" ||
        name === "word/endnotes.xml" ||
        name === "word/comments.xml" ||
        /^word\/(header|footer)\d*\.xml$/i.test(name);

      if (wantXml || name.startsWith("word/media/")) {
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

  const WORD_HIGHLIGHT_MAP = {
    yellow: "#fef08a", green: "#bbf7d0", cyan: "#a5f3fc", magenta: "#f5d0fe",
    blue: "#bfdbfe", red: "#fecaca", darkBlue: "#93c5fd", darkCyan: "#67e8f9",
    darkGreen: "#86efac", darkMagenta: "#e879f9", darkRed: "#fca5a5",
    darkYellow: "#fde047", darkGray: "#cbd5e1", lightGray: "#e2e8f0"
  };

  function isWordFlagOn(parentEl, tagName) {
    const el = xmlChildByName(parentEl, tagName);
    if (!el) return false;
    const v = xmlValAttr(el, "1").toLowerCase();
    return v !== "0" && v !== "false" && v !== "none";
  }

  function isLightHexBg(hex) {
    const clean = String(hex || "").replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 155;
  }

  function extractRunPropsFromRPr(rPr) {
    if (!rPr) return {};
    const out = {};
    const rFonts = xmlChildByName(rPr, "rfonts");
    if (rFonts) {
      const ff = rFonts.getAttribute("w:ascii") || rFonts.getAttribute("w:hAnsi") || rFonts.getAttribute("w:cs") || rFonts.getAttribute("ascii") || "";
      if (ff && !ff.startsWith("+")) out.fontFamily = ff;
    }
    const szEl = xmlChildByName(rPr, "sz");
    if (szEl) {
      const halfPt = parseInt(xmlValAttr(szEl, "0"), 10);
      if (halfPt >= 10 && halfPt <= 160) out.fontSizePt = halfPt / 2;
    }
    if (xmlChildByName(rPr, "b")) out.bold = isWordFlagOn(rPr, "b");
    if (xmlChildByName(rPr, "i")) out.italic = isWordFlagOn(rPr, "i");
    if (xmlChildByName(rPr, "u")) out.underline = isWordFlagOn(rPr, "u");
    if (xmlChildByName(rPr, "strike") || xmlChildByName(rPr, "dstrike")) {
      out.strike = isWordFlagOn(rPr, "strike") || isWordFlagOn(rPr, "dstrike");
    }
    const va = xmlValAttr(xmlChildByName(rPr, "vertalign"), "").toLowerCase();
    if (va === "superscript") out.vertAlign = "sup";
    else if (va === "subscript") out.vertAlign = "sub";

    const col = xmlValAttr(xmlChildByName(rPr, "color"), "");
    if (col && /^[0-9a-fA-F]{6}$/.test(col) && col.toLowerCase() !== "auto") out.color = col.toUpperCase();

    const hl = xmlValAttr(xmlChildByName(rPr, "highlight"), "");
    if (hl && WORD_HIGHLIGHT_MAP[hl]) out.bg = WORD_HIGHLIGHT_MAP[hl];
    else {
      const shd = xmlChildByName(rPr, "shd");
      const fill = shd ? (shd.getAttribute("w:fill") || shd.getAttribute("fill") || "") : "";
      if (/^[0-9a-fA-F]{6}$/.test(fill) && fill.toUpperCase() !== "FFFFFF" && fill.toUpperCase() !== "000000") {
        out.bg = `#${fill}`;
      }
    }
    return out;
  }

  function extractParaPropsFromPPr(pPr) {
    if (!pPr) return {};
    const out = {};
    const olEl = xmlChildByName(pPr, "outlinelvl");
    if (olEl) {
      const lvl = parseInt(xmlValAttr(olEl, "-1"), 10);
      if (lvl >= 0 && lvl <= 5) out.outlineLvl = lvl;
    }
    const jc = xmlValAttr(xmlChildByName(pPr, "jc"), "").toLowerCase();
    if (jc) out.jc = jc === "both" ? "justify" : (jc === "center" || jc === "right" || jc === "left" ? jc : "");

    const ind = xmlChildByName(pPr, "ind");
    if (ind) {
      const fl = parseInt(ind.getAttribute("w:firstLine") || ind.getAttribute("firstLine") || "0", 10);
      const hg = parseInt(ind.getAttribute("w:hanging") || ind.getAttribute("hanging") || "0", 10);
      const lf = parseInt(ind.getAttribute("w:left") || ind.getAttribute("left") || ind.getAttribute("w:start") || "0", 10);
      const rt = parseInt(ind.getAttribute("w:right") || ind.getAttribute("right") || ind.getAttribute("w:end") || "0", 10);
      if (fl > 0) out.firstLineMm = Math.round((fl / 56.6929) * 10) / 10;
      if (hg > 0) out.hangingMm = Math.round((hg / 56.6929) * 10) / 10;
      if (lf > 0) out.leftMm = Math.round((lf / 56.6929) * 10) / 10;
      if (rt > 0) out.rightMm = Math.round((rt / 56.6929) * 10) / 10;
    }

    const sp = xmlChildByName(pPr, "spacing");
    if (sp) {
      const line = parseInt(sp.getAttribute("w:line") || sp.getAttribute("line") || "0", 10);
      const rule = (sp.getAttribute("w:lineRule") || sp.getAttribute("lineRule") || "auto").toLowerCase();
      if (line > 0) {
        if (rule === "auto") {
          const ratio = Math.round((line / 240) * 100) / 100;
          if (ratio >= 0.85 && ratio <= 3.5) out.lineHeight = String(ratio);
        } else {
          const pt = Math.round((line / 20) * 10) / 10;
          if (pt >= 8 && pt <= 72) out.lineHeight = `${pt}pt`;
        }
      }
      const bef = parseInt(sp.getAttribute("w:before") || sp.getAttribute("before") || "-1", 10);
      const aft = parseInt(sp.getAttribute("w:after") || sp.getAttribute("after") || "-1", 10);
      if (bef >= 0) out.spaceBeforePt = Math.round((bef / 20) * 10) / 10;
      if (aft >= 0) out.spaceAfterPt = Math.round((aft / 20) * 10) / 10;
    }

    const pBdr = xmlChildByName(pPr, "pbdr");
    if (pBdr) {
      const leftB = xmlChildByName(pBdr, "left");
      if (leftB && xmlValAttr(leftB, "none") !== "none" && xmlValAttr(leftB, "nil") !== "nil") {
        out.isQuote = true;
      }
    }

    const shd = xmlChildByName(pPr, "shd");
    if (shd) {
      const fill = shd.getAttribute("w:fill") || shd.getAttribute("fill") || "";
      if (/^[0-9a-fA-F]{6}$/.test(fill) && fill.toUpperCase() !== "FFFFFF" && fill.toUpperCase() !== "000000") {
        out.paraBg = `#${fill}`;
      }
    }

    const numPr = xmlChildByName(pPr, "numpr");
    if (numPr) {
      const numId = xmlValAttr(xmlChildByName(numPr, "numid"), "");
      const ilvl = parseInt(xmlValAttr(xmlChildByName(numPr, "ilvl"), "0"), 10) || 0;
      if (numId && numId !== "0") out.numPr = { numId, ilvl: Math.max(0, Math.min(8, ilvl)) };
    }
    return out;
  }

  function parseDocxStyles(stylesXml, parser) {
    const rawMap = new Map();
    const defaults = { r: {}, p: {} };
    if (!stylesXml) return { defaults, resolve: () => ({ name: "", r: {}, p: {} }) };

    const doc = parser.parseFromString(stylesXml, "application/xml");
    const docDefs = Array.from(doc.getElementsByTagName("*")).find(e => xmlLocalName(e) === "docdefaults");
    if (docDefs) {
      const rDef = xmlChildByName(docDefs, "rprdefault");
      const pDef = xmlChildByName(docDefs, "pprdefault");
      if (rDef) defaults.r = extractRunPropsFromRPr(xmlChildByName(rDef, "rpr"));
      if (pDef) defaults.p = extractParaPropsFromPPr(xmlChildByName(pDef, "ppr"));
    }

    Array.from(doc.getElementsByTagName("*")).forEach(st => {
      if (xmlLocalName(st) !== "style") return;
      const id = st.getAttribute("w:styleId") || st.getAttribute("styleId") || "";
      if (!id) return;
      const name = xmlValAttr(xmlChildByName(st, "name"), "");
      const basedOn = xmlValAttr(xmlChildByName(st, "basedon"), "");
      const p = extractParaPropsFromPPr(xmlChildByName(st, "ppr"));
      const r = extractRunPropsFromRPr(xmlChildByName(st, "rpr"));
      rawMap.set(id, { id, name, basedOn, p, r });
    });

    const resolvedCache = new Map();
    function resolve(styleId, depth = 0) {
      if (!styleId || !rawMap.has(styleId) || depth > 8) return { name: "", r: {}, p: {} };
      if (resolvedCache.has(styleId)) return resolvedCache.get(styleId);
      const cur = rawMap.get(styleId);
      const base = cur.basedOn ? resolve(cur.basedOn, depth + 1) : { name: "", r: {}, p: {} };
      const merged = {
        name: cur.name || base.name,
        p: { ...base.p, ...cur.p },
        r: { ...base.r, ...cur.r }
      };
      resolvedCache.set(styleId, merged);
      return merged;
    }

    return { defaults, resolve };
  }

  function parseDocxNumbering(numberingXml, parser) {
    const abstractMap = new Map(); // abstractNumId -> Map(ilvl -> { numFmt, lvlText })
    const numToAbstract = new Map(); // numId -> { abstractId, overrides: Map }
    if (!numberingXml) return { getListInfo: () => null };

    const doc = parser.parseFromString(numberingXml, "application/xml");
    const root = doc.documentElement;
    if (!root) return { getListInfo: () => null };

    Array.from(root.childNodes).forEach(ch => {
      if (ch.nodeType !== 1) return;
      const ln = xmlLocalName(ch);
      if (ln === "abstractnum") {
        const aid = ch.getAttribute("w:abstractNumId") || ch.getAttribute("abstractNumId") || "";
        const lvls = new Map();
        xmlChildrenByName(ch, "lvl").forEach(lvl => {
          const ilvl = parseInt(lvl.getAttribute("w:ilvl") || lvl.getAttribute("ilvl") || "0", 10) || 0;
          const numFmt = xmlValAttr(xmlChildByName(lvl, "numfmt"), "decimal");
          const lvlText = xmlValAttr(xmlChildByName(lvl, "lvltext"), "");
          lvls.set(ilvl, { numFmt, lvlText });
        });
        if (aid) abstractMap.set(aid, lvls);
      } else if (ln === "num") {
        const nid = ch.getAttribute("w:numId") || ch.getAttribute("numId") || "";
        const aid = xmlValAttr(xmlChildByName(ch, "abstractnumid"), "");
        const overrides = new Map();
        xmlChildrenByName(ch, "lvloverride").forEach(ov => {
          const ilvl = parseInt(ov.getAttribute("w:ilvl") || ov.getAttribute("ilvl") || "0", 10) || 0;
          const lvl = xmlChildByName(ov, "lvl");
          if (lvl) {
            overrides.set(ilvl, {
              numFmt: xmlValAttr(xmlChildByName(lvl, "numfmt"), "decimal"),
              lvlText: xmlValAttr(xmlChildByName(lvl, "lvltext"), "")
            });
          }
        });
        if (nid && aid) numToAbstract.set(nid, { abstractId: aid, overrides });
      }
    });

    function getListInfo(numId, ilvl = 0) {
      const ref = numToAbstract.get(String(numId));
      if (!ref) return { tag: "ul", cls: "scs-list-disc" };
      const lvls = abstractMap.get(ref.abstractId);
      const spec = ref.overrides.get(ilvl) || (lvls && (lvls.get(ilvl) || lvls.get(0))) || { numFmt: "decimal", lvlText: "" };
      const fmt = String(spec.numFmt || "decimal").toLowerCase();
      if (fmt === "bullet" || fmt === "none") {
        const lt = spec.lvlText || "";
        if (lt.includes("○") || lt.includes("◦") || lt === "o") return { tag: "ul", cls: "scs-list-circle" };
        if (lt.includes("▪") || lt.includes("■") || lt.includes("§")) return { tag: "ul", cls: "scs-list-square" };
        if (lt.includes("—") || lt.includes("–") || lt === "-") return { tag: "ul", cls: "scs-list-dash" };
        return { tag: "ul", cls: "scs-list-disc" };
      }
      if (fmt.includes("roman")) return { tag: "ol", cls: "scs-list-roman" };
      if (fmt.includes("russian")) return { tag: "ol", cls: "scs-list-rus" };
      if (fmt.includes("letter")) return { tag: "ol", cls: "scs-list-alpha" };
      if (spec.lvlText && /\)\s*$/.test(spec.lvlText)) return { tag: "ol", cls: "scs-list-paren" };
      return { tag: "ol", cls: "scs-list-dec" };
    }

    return { getListInfo };
  }

  function extractHfTextWithTokens(el) {
    if (!el) return "";
    let out = "";
    let fldMode = "none";
    let fldInstr = "";
    let fldAddedToken = false;

    function walk(parent) {
      for (const node of Array.from(parent.childNodes)) {
        if (node.nodeType !== 1) continue;
        const ln = xmlLocalName(node);
        if (ln === "ppr" || ln === "rpr" || ln === "del") continue;
        if (ln === "fldsimple") {
          const instr = (node.getAttribute("w:instr") || node.getAttribute("instr") || "").toUpperCase();
          if (/\bNUMPAGES\b/.test(instr)) out += "{total}";
          else if (/\bPAGE\b/.test(instr)) out += "{page}";
          else walk(node);
          continue;
        }
        if (ln === "r") {
          for (const rn of Array.from(node.childNodes)) {
            if (rn.nodeType !== 1) continue;
            const rln = xmlLocalName(rn);
            if (rln === "fldchar") {
              const t = (rn.getAttribute("w:fldCharType") || rn.getAttribute("fldCharType") || "").toLowerCase();
              if (t === "begin") { fldMode = "instr"; fldInstr = ""; fldAddedToken = false; }
              else if (t === "separate") {
                if (/\bNUMPAGES\b/i.test(fldInstr)) { out += "{total}"; fldAddedToken = true; }
                else if (/\bPAGE\b/i.test(fldInstr)) { out += "{page}"; fldAddedToken = true; }
                fldMode = "result";
              } else if (t === "end") {
                if (fldMode === "instr" && !fldAddedToken) {
                  if (/\bNUMPAGES\b/i.test(fldInstr)) out += "{total}";
                  else if (/\bPAGE\b/i.test(fldInstr)) out += "{page}";
                }
                fldMode = "none"; fldInstr = ""; fldAddedToken = false;
              }
            } else if (rln === "instrtext") {
              if (fldMode === "instr") fldInstr += rn.textContent || "";
            } else if (rln === "t") {
              if (fldMode === "instr" || fldAddedToken) continue;
              out += rn.textContent || "";
            } else if (rln === "tab") {
              out += "\t";
            }
          }
          continue;
        }
        walk(node);
      }
    }
    walk(el);
    return out;
  }

  function parseDocxHeaderFooterPart(xmlStr, kind, parser) {
    if (!xmlStr) return null;
    const doc = parser.parseFromString(xmlStr, "application/xml");
    const root = doc.documentElement;
    if (!root) return null;

    let left = "", center = "", right = "";
    let hasLine = false;

    const tbl = xmlChildByName(root, "tbl");
    if (tbl) {
      const tblPr = xmlChildByName(tbl, "tblpr");
      const bdrs = tblPr && xmlChildByName(tblPr, "tblborders");
      const sideEl = bdrs && xmlChildByName(bdrs, kind === "header" ? "bottom" : "top");
      if (sideEl && !["none", "nil", ""].includes(xmlValAttr(sideEl, "none").toLowerCase())) hasLine = true;

      const firstRow = xmlChildByName(tbl, "tr");
      if (firstRow) {
        const cells = xmlChildrenByName(firstRow, "tc").map(tc =>
          xmlChildrenByName(tc, "p").map(p => extractHfTextWithTokens(p).trim()).filter(Boolean).join(" ")
        );
        if (cells.length >= 3) {
          left = cells[0]; center = cells[1]; right = cells[2];
        } else if (cells.length === 2) {
          left = cells[0]; right = cells[1];
        } else if (cells.length === 1) {
          center = cells[0];
        }
      }
    } else {
      const paras = xmlChildrenByName(root, "p");
      for (const p of paras) {
        const pPr = xmlChildByName(p, "ppr");
        const pBdr = pPr && xmlChildByName(pPr, "pbdr");
        const sideEl = pBdr && xmlChildByName(pBdr, kind === "header" ? "bottom" : "top");
        if (sideEl && !["none", "nil", ""].includes(xmlValAttr(sideEl, "none").toLowerCase())) hasLine = true;

        const txt = extractHfTextWithTokens(p);
        if (!txt.trim()) continue;
        if (txt.includes("\t")) {
          const segs = txt.split("\t").map(s => s.trim());
          if (segs[0]) left = left ? `${left} ${segs[0]}` : segs[0];
          if (segs[1]) center = center ? `${center} ${segs[1]}` : segs[1];
          if (segs[2]) right = right ? `${right} ${segs[2]}` : segs[2];
        } else {
          const jc = xmlValAttr(pPr && xmlChildByName(pPr, "jc"), "left").toLowerCase();
          if (jc === "center") center = center ? `${center} ${txt.trim()}` : txt.trim();
          else if (jc === "right") right = right ? `${right} ${txt.trim()}` : txt.trim();
          else left = left ? `${left} ${txt.trim()}` : txt.trim();
        }
      }
    }

    if (!left && !center && !right) return null;
    return { left, center, right, hasLine };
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
        const body = doc.getElementsByTagName("w:body")[0]
          || Array.from(doc.getElementsByTagName("*")).find(el => xmlLocalName(el) === "body");
        if (!body) throw new Error("Пустой документ Word");

        // 1. Разбираем связи (изображения, ссылки, колонтитулы)
        const relImageMap = new Map();
        const relLinkMap = new Map();
        const relPartMap = new Map();
        const relsXml = entries.get("word/_rels/document.xml.rels");
        if (relsXml) {
          const relDoc = parser.parseFromString(relsXml, "application/xml");
          Array.from(relDoc.getElementsByTagName("*")).forEach(rel => {
            if (xmlLocalName(rel) !== "relationship") return;
            const id = rel.getAttribute("Id");
            const target = rel.getAttribute("Target") || "";
            if (!id || !target) return;
            if (rel.getAttribute("TargetMode") === "External") {
              relLinkMap.set(id, target);
              return;
            }
            const cleanTarget = target.replace(/^\/+/, "");
            const partKey = cleanTarget.startsWith("word/") ? cleanTarget : `word/${cleanTarget}`;
            relPartMap.set(id, partKey);
            const rawBytes = entries.get(partKey);
            if (rawBytes instanceof Uint8Array) {
              let bin = "";
              for (let k = 0; k < rawBytes.length; k++) bin += String.fromCharCode(rawBytes[k]);
              const ext = partKey.split(".").pop()?.toLowerCase() || "png";
              const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg"
                : ext === "webp" ? "image/webp"
                : ext === "gif" ? "image/gif"
                : ext === "svg" ? "image/svg+xml"
                : "image/png";
              relImageMap.set(id, `data:${mime};base64,${btoa(bin)}`);
            }
          });
        }

        // 2. Разбираем styles.xml и numbering.xml
        const stylesCtx = parseDocxStyles(entries.get("word/styles.xml"), parser);
        const numberingCtx = parseDocxNumbering(entries.get("word/numbering.xml"), parser);

        // 3. Разбираем comments.xml
        const commentDefs = new Map();
        const commentsXml = entries.get("word/comments.xml");
        if (commentsXml) {
          const cDoc = parser.parseFromString(commentsXml, "application/xml");
          Array.from(cDoc.getElementsByTagName("*")).forEach(c => {
            if (xmlLocalName(c) !== "comment") return;
            const id = c.getAttribute("w:id") || c.getAttribute("id") || "";
            if (!id) return;
            const author = c.getAttribute("w:author") || c.getAttribute("author") || "";
            const dateRaw = c.getAttribute("w:date") || c.getAttribute("date") || "";
            const text = xmlChildrenByName(c, "p")
              .map(p => Array.from(p.getElementsByTagName("*")).filter(n => xmlLocalName(n) === "t").map(t => t.textContent || "").join(""))
              .filter(Boolean).join("\n").trim();
            if (text) commentDefs.set(id, { id, author, dateRaw, text, quote: "" });
          });
        }

        const buildDocMathHtml = (latex) => {
          const clean = String(latex || "").trim();
          if (!clean) return "";
          return `<span class="doc-math" contenteditable="false" data-latex="${escapeHtml(clean)}" data-font="latex" title="Нажми, чтобы редактировать формулу вживую"></span>`;
        };

        let importedFormulaCount = 0;
        let importedListCount = 0;
        let importedTableCount = 0;
        let importedFootnoteCount = 0;
        let importedCommentCount = 0;

        // 4. Разбираем footnotes.xml и endnotes.xml (включая формулы OMML внутри сносок)
        const footnoteDefs = new Map();
        const endnoteDefs = new Map();

        function extractImageHtmlFromRunChild(node) {
          let html = "";
          // DrawingML (<w:drawing><wp:inline><wp:extent cx="..."/><a:blip r:embed="..."/></w:drawing>)
          let widthPx = 420;
          const extentEl = Array.from(node.getElementsByTagName("*")).find(el => xmlLocalName(el) === "extent");
          if (extentEl) {
            const cx = parseInt(extentEl.getAttribute("cx") || "0", 10);
            if (cx > 0) widthPx = Math.max(48, Math.min(640, Math.round(cx / 9525)));
          }
          const blips = Array.from(node.getElementsByTagName("*")).filter(el => xmlLocalName(el) === "blip");
          blips.forEach(bl => {
            const rId = bl.getAttribute("r:embed") || bl.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "embed");
            const dataUrl = rId ? relImageMap.get(rId) : null;
            if (dataUrl) {
              html += `<div class="resizable-media media-align-center" contenteditable="false" style="width:${widthPx}px;"><img src="${dataUrl}" alt="Изображение из Word" /></div>`;
            }
          });
          // VML fallback (<v:imagedata r:id="..."/> — старые картинки и OLE-формулы Word 2003 / MathType)
          if (!html) {
            const vImgs = Array.from(node.getElementsByTagName("*")).filter(el => xmlLocalName(el) === "imagedata");
            vImgs.forEach(vi => {
              const rId = vi.getAttribute("r:id") || vi.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
              const dataUrl = rId ? relImageMap.get(rId) : null;
              if (dataUrl) {
                html += `<span class="resizable-media media-align-inline" contenteditable="false" style="width:${Math.min(widthPx, 280)}px;"><img src="${dataUrl}" alt="Формула / рисунок Word" /></span>`;
              }
            });
          }
          return html;
        }

        function serializeWordRunToHtml(rEl, inheritedRunProps = {}, pageFnCollector = null) {
          const rPr = xmlChildByName(rEl, "rpr");
          const ownProps = extractRunPropsFromRPr(rPr);
          const props = { ...inheritedRunProps, ...ownProps };

          let out = "";
          let hasBlockImg = false;
          for (const node of Array.from(rEl.childNodes)) {
            if (node.nodeType !== 1) continue;
            const ln = xmlLocalName(node);
            if (ln === "t") {
              const txt = node.textContent || "";
              if (txt) out += escapeHtml(txt);
            } else if (ln === "tab") {
              out += "&emsp;";
            } else if (ln === "br") {
              if ((node.getAttribute("w:type") || node.getAttribute("type")) !== "page") out += "<br>";
            } else if (ln === "drawing" || ln === "pict" || ln === "object") {
              const imgHtml = extractImageHtmlFromRunChild(node);
              if (imgHtml) {
                if (imgHtml.includes("<div class=\"resizable-media")) hasBlockImg = true;
                out += imgHtml;
              }
            } else if ((ln === "footnotereference" || ln === "endnotereference") && pageFnCollector) {
              const refId = node.getAttribute("w:id") || node.getAttribute("id") || "";
              const defMap = ln === "endnotereference" ? endnoteDefs : footnoteDefs;
              const def = refId ? defMap.get(refId) : null;
              if (def) {
                importedFootnoteCount++;
                const fnKey = `fn_imp_${ln === "endnotereference" ? "e" : "f"}${refId}_${importedFootnoteCount}`;
                pageFnCollector.push({ fnId: fnKey, html: def.html, text: def.text });
                out += `<sup class="scs-fn-ref" data-fn-id="${fnKey}" contenteditable="false" title="${escapeHtml(def.text)}">${importedFootnoteCount}</sup>`;
              }
            }
          }

          if (!out || hasBlockImg) return out;

          // Применяем inline-стили (цвет, шрифт, размер, маркер, начертание)
          const styles = [];
          if (props.color && props.color !== "000000") styles.push(`color:#${props.color}`);
          if (props.bg) {
            styles.push(`background-color:${props.bg}`);
            styles.push("padding:0 2px");
            if (!props.color && isLightHexBg(props.bg)) styles.push("color:#0f172a");
          }
          if (props.fontFamily && props.fontFamily !== stylesCtx.defaults.r.fontFamily) {
            styles.push(`font-family:'${props.fontFamily.replace(/['"]/g, "")}',serif`);
          }
          if (props.fontSizePt && props.fontSizePt !== stylesCtx.defaults.r.fontSizePt) {
            styles.push(`font-size:${props.fontSizePt}pt`);
          }
          if (styles.length) out = `<span style="${styles.join(";")}">${out}</span>`;
          if (props.bold) out = `<b>${out}</b>`;
          if (props.italic) out = `<i>${out}</i>`;
          if (props.underline) out = `<u>${out}</u>`;
          if (props.strike) out = `<s>${out}</s>`;
          if (props.vertAlign === "sup") out = `<sup>${out}</sup>`;
          else if (props.vertAlign === "sub") out = `<sub>${out}</sub>`;
          return out;
        }

        const usedCommentIds = [];

        function serializeWordNodesInOrder(parentEl, meta, inheritedRunProps = {}, pageFnCollector = null) {
          let html = "";
          let fldMode = "none";
          let fldInstr = "";
          let fldLinkHref = "";
          let fldResultHtml = "";
          let activeCommentId = "";

          function flushFieldResult() {
            if (fldLinkHref && fldResultHtml) {
              html += `<a href="${escapeHtml(fldLinkHref)}" target="_blank" rel="noopener noreferrer">${fldResultHtml}</a>`;
            } else if (/^\s*EQ\s+/i.test(fldInstr) && !fldResultHtml.includes("doc-math")) {
              const latex = eqFieldToLatex(fldInstr);
              if (latex) {
                importedFormulaCount++;
                meta.eqCount++;
                html += buildDocMathHtml(latex);
              } else {
                html += fldResultHtml;
              }
            } else {
              html += fldResultHtml;
            }
            fldMode = "none";
            fldInstr = "";
            fldLinkHref = "";
            fldResultHtml = "";
          }

          function appendPiece(piece, plainText = "") {
            if (!piece) return;
            if (activeCommentId && commentDefs.has(activeCommentId)) {
              const def = commentDefs.get(activeCommentId);
              if (plainText) def.quote = (def.quote + plainText).slice(0, 120);
              const cid = `cmt_imp_${activeCommentId}`;
              piece = `<mark class="scs-comment-ref" data-comment-id="${cid}">${piece}</mark>`;
            }
            if (fldMode === "result") fldResultHtml += piece;
            else html += piece;
          }

          for (const node of Array.from(parentEl.childNodes)) {
            if (node.nodeType !== 1) continue;
            const ln = xmlLocalName(node);
            if (ln === "ppr" || ln === "rpr" || ln === "del" || ln === "bookmarkstart" || ln === "bookmarkend" || ln === "prooferr") continue;

            if (ln === "commentrangestart") {
              const cid = node.getAttribute("w:id") || node.getAttribute("id") || "";
              if (cid && commentDefs.has(cid)) {
                activeCommentId = cid;
                if (!usedCommentIds.includes(cid)) usedCommentIds.push(cid);
              }
              continue;
            }
            if (ln === "commentrangeend") {
              activeCommentId = "";
              continue;
            }

            if (ln === "omathpara") {
              const latex = ommlNodeToLatex(node).trim();
              if (latex) {
                importedFormulaCount++;
                meta.hasDisplayMath = true;
                meta.eqCount++;
                appendPiece(buildDocMathHtml(latex));
              }
            } else if (ln === "omath") {
              const latex = ommlNodeToLatex(node).trim();
              if (latex) {
                importedFormulaCount++;
                meta.eqCount++;
                appendPiece(buildDocMathHtml(latex));
              }
            } else if (ln === "r") {
              // Проверяем наличие сложного поля (fldChar / instrText)
              const fldChar = xmlChildByName(node, "fldchar");
              if (fldChar) {
                const fType = (fldChar.getAttribute("w:fldCharType") || fldChar.getAttribute("fldCharType") || "").toLowerCase();
                if (fType === "begin") { fldMode = "instr"; fldInstr = ""; fldLinkHref = ""; fldResultHtml = ""; continue; }
                if (fType === "separate") {
                  const hm = fldInstr.match(/HYPERLINK\s+"([^"]+)"/i);
                  if (hm) fldLinkHref = hm[1];
                  fldMode = "result";
                  continue;
                }
                if (fType === "end") { flushFieldResult(); continue; }
              }
              const instrEl = xmlChildByName(node, "instrtext");
              if (instrEl) {
                if (fldMode === "instr") fldInstr += instrEl.textContent || "";
                continue;
              }
              if (fldMode === "instr") continue;

              const runHtml = serializeWordRunToHtml(node, inheritedRunProps, pageFnCollector);
              if (runHtml) {
                const rawTxt = Array.from(node.childNodes)
                  .filter(c => c.nodeType === 1 && xmlLocalName(c) === "t")
                  .map(c => c.textContent || "").join("");
                meta.textLen += rawTxt.trim().length;
                appendPiece(runHtml, rawTxt);
              }
            } else if (ln === "hyperlink") {
              const rId = node.getAttribute("r:id") || node.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
              const href = rId ? relLinkMap.get(rId) : "";
              const inner = serializeWordNodesInOrder(node, meta, inheritedRunProps, pageFnCollector);
              appendPiece(href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : inner);
            } else if (ln === "fldsimple") {
              const instr = (node.getAttribute("w:instr") || node.getAttribute("instr") || "").trim();
              if (/^EQ\s+/i.test(instr)) {
                const latex = eqFieldToLatex(instr);
                if (latex) {
                  importedFormulaCount++;
                  meta.eqCount++;
                  appendPiece(buildDocMathHtml(latex));
                  continue;
                }
              }
              const hm = instr.match(/^HYPERLINK\s+"([^"]+)"/i);
              const inner = serializeWordNodesInOrder(node, meta, inheritedRunProps, pageFnCollector);
              appendPiece(hm ? `<a href="${escapeHtml(hm[1])}" target="_blank" rel="noopener noreferrer">${inner}</a>` : inner);
            } else if (ln === "ins" || ln === "sdt" || ln === "sdtcontent" || ln === "smarttag" || ln === "customxml") {
              appendPiece(serializeWordNodesInOrder(node, meta, inheritedRunProps, pageFnCollector));
            }
          }
          if (fldMode === "result") flushFieldResult();
          return html;
        }

        function parseNotesXml(xmlStr, targetMap, tagName) {
          if (!xmlStr) return;
          const nDoc = parser.parseFromString(xmlStr, "application/xml");
          Array.from(nDoc.getElementsByTagName("*")).forEach(el => {
            if (xmlLocalName(el) !== tagName) return;
            const id = el.getAttribute("w:id") || el.getAttribute("id") || "";
            const type = (el.getAttribute("w:type") || el.getAttribute("type") || "").toLowerCase();
            if (!id || parseInt(id, 10) <= 0 || type === "separator" || type === "continuationseparator") return;
            const noteMeta = { hasDisplayMath: false, eqCount: 0, textLen: 0 };
            const html = xmlChildrenByName(el, "p")
              .map(p => serializeWordNodesInOrder(p, noteMeta, {}, null))
              .filter(Boolean).join(" ").trim();
            const text = (el.textContent || "").trim();
            if (html || text) targetMap.set(id, { html: html || escapeHtml(text), text: text || "Сноска" });
          });
        }
        parseNotesXml(entries.get("word/footnotes.xml"), footnoteDefs, "footnote");
        parseNotesXml(entries.get("word/endnotes.xml"), endnoteDefs, "endnote");

        function resolveHeadingTag(pStyleId, styleInfo, ownParaProps) {
          const ol = ownParaProps.outlineLvl !== undefined ? ownParaProps.outlineLvl : styleInfo.p.outlineLvl;
          if (ol !== undefined && ol >= 0 && ol <= 3) return `h${ol + 1}`;
          const candidate = `${pStyleId} ${styleInfo.name || ""}`;
          if (/\b(heading\s*1|заголовок\s*1|title)\b|^1$/i.test(candidate.trim())) return "h1";
          if (/\b(heading\s*2|заголовок\s*2|subtitle)\b|^2$/i.test(candidate.trim())) return "h2";
          if (/\b(heading\s*3|заголовок\s*3)\b|^3$/i.test(candidate.trim())) return "h3";
          if (/\b(heading\s*4|заголовок\s*4)\b|^4$/i.test(candidate.trim())) return "h4";
          return "p";
        }

        function buildParaStyleAttr(pProps, fallbackAlign = "") {
          const css = [];
          const align = pProps.jc || fallbackAlign;
          if (align && align !== "left") css.push(`text-align:${align}`);
          if (pProps.firstLineMm > 0) css.push(`text-indent:${pProps.firstLineMm}mm`);
          if (pProps.leftMm > 0) css.push(`margin-left:${pProps.leftMm}mm`);
          if (pProps.rightMm > 0) css.push(`margin-right:${pProps.rightMm}mm`);
          if (pProps.lineHeight) css.push(`line-height:${pProps.lineHeight}`);
          if (pProps.spaceBeforePt > 0) css.push(`margin-top:${pProps.spaceBeforePt}pt`);
          if (pProps.spaceAfterPt >= 0 && pProps.spaceAfterPt !== undefined) css.push(`margin-bottom:${pProps.spaceAfterPt}pt`);
          if (pProps.paraBg) css.push(`background-color:${pProps.paraBg};padding:4px 8px`);
          return css.length ? ` style="${css.join(";")}"` : "";
        }

        function parseTableBordersToAttrs(tblEl) {
          const tblPr = xmlChildByName(tblEl, "tblpr");
          const bdrs = tblPr && xmlChildByName(tblPr, "tblborders");
          if (!bdrs) return { scope: "all", style: "solid", width: "1px", color: "#475569" };

          const sideInfo = (side) => {
            const el = xmlChildByName(bdrs, side);
            if (!el) return null;
            const val = xmlValAttr(el, "single").toLowerCase();
            if (val === "none" || val === "nil") return { visible: false };
            const sz = parseInt(el.getAttribute("w:sz") || el.getAttribute("sz") || "6", 10) || 6;
            const col = el.getAttribute("w:color") || el.getAttribute("color") || "";
            const cssStyle = val.includes("dash") ? "dashed" : val.includes("dot") ? "dotted" : val === "double" ? "double" : "solid";
            return {
              visible: true,
              style: cssStyle,
              width: `${Math.max(1, Math.min(3, Math.round(sz / 6)))}px`,
              color: /^[0-9a-fA-F]{6}$/.test(col) ? `#${col}` : "#475569"
            };
          };

          const top = sideInfo("top"), bot = sideInfo("bottom"), left = sideInfo("left"), right = sideInfo("right");
          const inH = sideInfo("insideh"), inV = sideInfo("insidev");
          const vis = [top, bot, left, right, inH, inV].filter(Boolean);
          const anyVis = vis.find(s => s.visible);

          let scope = "all";
          if (!anyVis) scope = "none";
          else if ((inH && !inH.visible) && (inV && !inV.visible)) scope = "outer";
          else if ((left && !left.visible) && (right && !right.visible) && (inV && !inV.visible)) scope = "horizontal";

          return {
            scope,
            style: anyVis?.style || "solid",
            width: anyVis?.width || "1px",
            color: anyVis?.color || "#475569"
          };
        }

        if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);
        const pagesData = [{ html: "", landscape: false, footnotes: [] }];
        let firstSectPr = null;
        let listStack = []; // [{ tag, cls, ilvl }]

        function closeAllLists() {
          while (listStack.length) {
            const top = listStack.pop();
            pagesData[pagesData.length - 1].html += `</${top.tag}>`;
          }
        }

        function adjustListStackFor(listInfo, ilvl) {
          const curPage = pagesData[pagesData.length - 1];
          // Закрываем более глубокие уровни или списки другого типа на том же уровне
          while (listStack.length && (listStack[listStack.length - 1].ilvl > ilvl ||
            (listStack[listStack.length - 1].ilvl === ilvl && listStack[listStack.length - 1].tag !== listInfo.tag))) {
            const top = listStack.pop();
            curPage.html += `</${top.tag}>`;
          }
          if (!listStack.length || listStack[listStack.length - 1].ilvl < ilvl) {
            importedListCount++;
            curPage.html += `<${listInfo.tag} class="${listInfo.cls}">`;
            listStack.push({ tag: listInfo.tag, cls: listInfo.cls, ilvl });
          }
        }

        for (const child of Array.from(body.childNodes)) {
          if (child.nodeType !== 1) continue;
          const cln = xmlLocalName(child);
          const curPage = () => pagesData[pagesData.length - 1];

          if (cln === "p") {
            const pPr = xmlChildByName(child, "ppr");
            const hasPageBreak = Array.from(child.getElementsByTagName("*")).some(
              b => xmlLocalName(b) === "br" && (b.getAttribute("w:type") || b.getAttribute("type")) === "page"
            );
            const pbbEl = pPr && xmlChildByName(pPr, "pagebreakbefore");
            const hasPageBreakBefore = Boolean(
              pbbEl && !/^(0|false)$/i.test(pbbEl.getAttribute("w:val") || pbbEl.getAttribute("val") || "true")
            );
            if (hasPageBreak || (hasPageBreakBefore && (curPage().html.trim() || curPage().footnotes.length))) {
              closeAllLists();
              pagesData.push({ html: "", landscape: false, hardBreak: true, footnotes: [] });
            }

            const pStyleId = xmlValAttr(pPr && xmlChildByName(pPr, "pstyle"), "");
            const styleInfo = stylesCtx.resolve(pStyleId);
            const ownParaProps = extractParaPropsFromPPr(pPr);
            const paraProps = { ...stylesCtx.defaults.p, ...styleInfo.p, ...ownParaProps };
            const inheritedRun = { ...stylesCtx.defaults.r, ...styleInfo.r };

            const tag = resolveHeadingTag(pStyleId, styleInfo, ownParaProps);
            const meta = { hasDisplayMath: false, eqCount: 0, textLen: 0 };
            const innerHtml = serializeWordNodesInOrder(child, meta, inheritedRun, curPage().footnotes);

            const numPr = ownParaProps.numPr || styleInfo.p.numPr;
            if (numPr && tag === "p" && innerHtml.trim()) {
              const listInfo = numberingCtx.getListInfo(numPr.numId, numPr.ilvl);
              adjustListStackFor(listInfo, numPr.ilvl);
              const styleAttr = buildParaStyleAttr({ jc: paraProps.jc, lineHeight: paraProps.lineHeight });
              curPage().html += `<li${styleAttr}>${innerHtml}</li>`;
            } else {
              closeAllLists();
              if (innerHtml.trim()) {
                if (innerHtml.trim().startsWith('<div class="resizable-media') && meta.textLen === 0 && meta.eqCount === 0) {
                  curPage().html += innerHtml;
                } else {
                  const effAlign = paraProps.jc || (meta.hasDisplayMath && meta.textLen === 0 ? "center" : "");
                  const styleAttr = buildParaStyleAttr(paraProps, effAlign);
                  const blockTag = paraProps.isQuote && tag === "p"
                    ? "blockquote"
                    : (tag === "p" && meta.eqCount > 0 ? "div" : tag);
                  curPage().html += `<${blockTag}${styleAttr}>${innerHtml}</${blockTag}>`;
                }
              }
            }

            const pSectPr = pPr && xmlChildByName(pPr, "sectpr");
            if (pSectPr) {
              closeAllLists();
              if (!firstSectPr) firstSectPr = pSectPr;
              const pgSz = xmlChildByName(pSectPr, "pgsz");
              const orient = (pgSz?.getAttribute("w:orient") || pgSz?.getAttribute("orient") || "").toLowerCase();
              if (orient === "landscape") curPage().landscape = true;
              pagesData.push({ html: "", landscape: false, hardBreak: true, footnotes: [] });
            }
          } else if (cln === "tbl") {
            closeAllLists();
            importedTableCount++;
            const bdr = parseTableBordersToAttrs(child);

            // Пропорциональные ширины столбцов из <w:tblGrid>
            const tblGrid = xmlChildByName(child, "tblgrid");
            let colgroupHtml = "";
            if (tblGrid) {
              const colWs = xmlChildrenByName(tblGrid, "gridcol")
                .map(gc => parseInt(gc.getAttribute("w:w") || gc.getAttribute("w") || "0", 10))
                .filter(w => w > 0);
              const sumW = colWs.reduce((a, b) => a + b, 0);
              if (sumW > 0) {
                colgroupHtml = `<colgroup>${colWs.map(w => `<col style="width:${((w / sumW) * 100).toFixed(2)}%"/>`).join("")}</colgroup>`;
              }
            }

            const rows = xmlChildrenByName(child, "tr");
            const parsedRows = [];
            const activeVert = new Map();

            // Проход 1: собираем ячейки и накапливаем rowSpan по <w:vMerge/>
            rows.forEach((tr, rIdx) => {
              const rowCells = [];
              let col = 0;
              const trPr = xmlChildByName(tr, "trpr");
              const isExplicitHdr = Boolean(trPr && xmlChildByName(trPr, "tblheader"));
              const isHdr = isExplicitHdr || (rIdx === 0 && rows.length > 1 && !rows.some(r => {
                const pr = xmlChildByName(r, "trpr");
                return Boolean(pr && xmlChildByName(pr, "tblheader"));
              }));

              xmlChildrenByName(tr, "tc").forEach(tc => {
                const tcPr = xmlChildByName(tc, "tcpr");
                const gsEl = tcPr && xmlChildByName(tcPr, "gridspan");
                const colSpan = Math.max(1, parseInt(xmlValAttr(gsEl, "1"), 10) || 1);
                const vmEl = tcPr && xmlChildByName(tcPr, "vmerge");

                const shdEl = tcPr && xmlChildByName(tcPr, "shd");
                const fillRaw = shdEl ? (shdEl.getAttribute("w:fill") || shdEl.getAttribute("fill") || "") : "";
                const fillHex = /^[0-9a-fA-F]{6}$/.test(fillRaw) && fillRaw.toUpperCase() !== "FFFFFF" && fillRaw.toUpperCase() !== "000000" ? `#${fillRaw}` : "";

                const vaRaw = xmlValAttr(tcPr && xmlChildByName(tcPr, "valign"), "").toLowerCase();
                const vAlign = vaRaw === "center" ? "middle" : (vaRaw === "bottom" || vaRaw === "top" ? vaRaw : "");

                let cellAlign = "";
                const cellPs = xmlChildrenByName(tc, "p");
                const cellHtml = cellPs.map(p => {
                  const cpPr = xmlChildByName(p, "ppr");
                  const cpStyle = stylesCtx.resolve(xmlValAttr(cpPr && xmlChildByName(cpPr, "pstyle"), ""));
                  const jc = xmlValAttr(cpPr && xmlChildByName(cpPr, "jc"), "").toLowerCase();
                  if (!cellAlign && jc) cellAlign = jc === "both" ? "justify" : jc;
                  return serializeWordNodesInOrder(p, { hasDisplayMath: false, eqCount: 0, textLen: 0 }, { ...stylesCtx.defaults.r, ...cpStyle.r }, curPage().footnotes);
                }).filter(Boolean).join("<br>");

                if (vmEl && xmlValAttr(vmEl, "").toLowerCase() !== "restart") {
                  const topCell = activeVert.get(col);
                  if (topCell) topCell.rowSpan += 1;
                } else {
                  const cellObj = { tag: isHdr ? "th" : "td", colSpan, rowSpan: 1, html: cellHtml, fillHex, vAlign, cellAlign };
                  rowCells.push(cellObj);
                  if (vmEl && xmlValAttr(vmEl, "").toLowerCase() === "restart") activeVert.set(col, cellObj);
                  else activeVert.delete(col);
                }
                col += colSpan;
              });

              parsedRows.push({ isHdr, rowCells });
            });

            // Проход 2: генерируем HTML уже с финальными значениями rowSpan и colSpan
            const headRows = [];
            const bodyRows = [];
            parsedRows.forEach(({ isHdr, rowCells }) => {
              const trHtml = `<tr>${rowCells.map(c => {
                const stParts = [];
                if (c.fillHex) {
                  stParts.push(`background-color:${c.fillHex}`);
                  if (isLightHexBg(c.fillHex)) stParts.push("color:#0f172a");
                }
                if (c.vAlign) stParts.push(`vertical-align:${c.vAlign}`);
                if (c.cellAlign && c.cellAlign !== "left") stParts.push(`text-align:${c.cellAlign}`);
                const stAttr = stParts.length ? ` style="${stParts.join(";")}"` : "";
                const spanAttrs = `${c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ""}${c.rowSpan > 1 ? ` rowspan="${c.rowSpan}"` : ""}`;
                return `<${c.tag} contenteditable="true"${spanAttrs}${stAttr}>${c.html}</${c.tag}>`;
              }).join("")}</tr>`;

              if (isHdr && bodyRows.length === 0) headRows.push(trHtml);
              else bodyRows.push(trHtml);
            });

            const theadHtml = headRows.length ? `<thead>${headRows.join("")}</thead>` : "";
            const tbodyHtml = `<tbody>${bodyRows.join("")}</tbody>`;
            curPage().html += `<div class="doc-table-wrap" contenteditable="false" data-no-title="1" data-border-scope="${bdr.scope}" style="--tbl-border-style:${bdr.style};--tbl-border-width:${bdr.width};--tbl-border-color:${bdr.color};"><div class="doc-table-tools"><button type="button" data-tbl-act="add-row">+ Строка</button><button type="button" data-tbl-act="del-row">− Строка</button><button type="button" data-tbl-act="add-col">+ Столбец</button><button type="button" data-tbl-act="del-col">− Столбец</button><button type="button" data-tbl-act="toggle-header">Заголовок</button><button type="button" data-tbl-act="toggle-title">Название</button><button type="button" data-tbl-act="del-tbl" class="danger">Удалить</button></div><table class="doc-table">${colgroupHtml}${theadHtml}${tbodyHtml}</table></div>`;
          } else if (cln === "sectpr") {
            closeAllLists();
            if (!firstSectPr) firstSectPr = child;
            const pgSz = xmlChildByName(child, "pgsz");
            const orient = (pgSz?.getAttribute("w:orient") || pgSz?.getAttribute("orient") || "").toLowerCase();
            if (orient === "landscape" && pagesData.length) {
              curPage().landscape = true;
            }
          }
        }
        closeAllLists();

        while (pagesData.length > 1 && !pagesData[pagesData.length - 1].html.trim() && !pagesData[pagesData.length - 1].footnotes.length) {
          pagesData.pop();
        }

        // 5. Восстанавливаем поля страницы (<w:pgMar>) и колонтитулы (<w:headerReference>/<w:footerReference>/<w:titlePg>/<w:pgNumType>)
        let importedHf = false;
        const sectPr = firstSectPr || xmlChildByName(body, "sectpr");
        if (sectPr) {
          const pgMar = xmlChildByName(sectPr, "pgmar");
          if (pgMar) {
            const twToMm = (attr, fb) => {
              const v = parseInt(pgMar.getAttribute(`w:${attr}`) || pgMar.getAttribute(attr) || "0", 10);
              return v > 0 ? Math.max(5, Math.min(60, Math.round((v / 56.6929) * 10) / 10)) : fb;
            };
            const margins = {
              left: twToMm("left", 30),
              right: twToMm("right", 15),
              top: twToMm("top", 20),
              bottom: twToMm("bottom", 20)
            };
            try { localStorage.setItem("scs-page-margins-v1", JSON.stringify(margins)); } catch {}
            document.documentElement.style.setProperty("--sheet-pad-left", `${margins.left}mm`);
            document.documentElement.style.setProperty("--sheet-pad-right", `${margins.right}mm`);
            document.documentElement.style.setProperty("--sheet-pad-top", `${margins.top}mm`);
            document.documentElement.style.setProperty("--sheet-pad-bottom", `${margins.bottom}mm`);
          }

          const findRefPart = (tag) => {
            const refs = xmlChildrenByName(sectPr, tag);
            const def = refs.find(r => (r.getAttribute("w:type") || r.getAttribute("type") || "default") === "default") || refs[0];
            if (!def) return null;
            const rId = def.getAttribute("r:id") || def.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
            const partKey = rId ? relPartMap.get(rId) : null;
            return partKey ? entries.get(partKey) : null;
          };

          const hdrData = parseDocxHeaderFooterPart(findRefPart("headerreference"), "header", parser);
          const ftrData = parseDocxHeaderFooterPart(findRefPart("footerreference"), "footer", parser);
          if (hdrData || ftrData) {
            importedHf = true;
            const diffFirst = Boolean(xmlChildByName(sectPr, "titlepg"));
            const pgNumEl = xmlChildByName(sectPr, "pgnumtype");
            const startNum = Math.max(1, parseInt(pgNumEl?.getAttribute("w:start") || pgNumEl?.getAttribute("start") || "1", 10) || 1);
            const hfCfg = {
              style: "classic",
              differentFirstPage: diffFirst,
              startPageNumber: startNum,
              headerEnabled: Boolean(hdrData),
              headerLine: Boolean(hdrData?.hasLine),
              headerLeft: hdrData?.left || "",
              headerCenter: hdrData?.center || "",
              headerRight: hdrData?.right || "",
              footerEnabled: Boolean(ftrData),
              footerLine: Boolean(ftrData?.hasLine),
              footerLeft: ftrData?.left || "",
              footerCenter: ftrData?.center || "",
              footerRight: ftrData?.right || "",
              overrides: {}
            };
            try { localStorage.setItem("scs-headers-footers-v1", JSON.stringify(hfCfg)); } catch {}
            window._pendingImportedHfCfg = hfCfg;
          }
        }

        // 6. Монтируем страницы, гидрируем .doc-math, сноски и комментарии
        const stack = document.getElementById("pages-stack");
        if (stack) {
          stack.innerHTML = "";
          pagesData.forEach((pg, pgIdx) => {
            const sh = createPageElement(pg.html);
            if (pg.hardBreak && pgIdx > 0) sh.dataset.scsHardBreak = "1";
            if (pg.landscape) sh.closest(".page-frame")?.classList.add("page-landscape");
            if (typeof renderLatexToHtml === "function") {
              sh.querySelectorAll(".doc-math[data-latex]").forEach(span => {
                span.innerHTML = renderLatexToHtml(span.dataset.latex || "");
              });
            }
            if (pg.footnotes.length && typeof window.setPageFootnotesHtml === "function") {
              const fnHtml = pg.footnotes.map((fn, idx) =>
                `<div class="scs-fn-item" data-fn-id="${fn.fnId}"><span class="scs-fn-num">${idx + 1}.</span> <span class="scs-fn-body" contenteditable="true">${fn.html}</span></div>`
              ).join("");
              window.setPageFootnotesHtml(sh, fnHtml);
              if (typeof renderLatexToHtml === "function") {
                sh.closest(".page-paper")?.querySelectorAll(".page-footnotes .doc-math[data-latex]").forEach(span => {
                  span.innerHTML = renderLatexToHtml(span.dataset.latex || "");
                });
              }
            }
          });
          activePageEl = getPages()[0] || null;
          if (typeof attachTableResizers === "function") {
            stack.querySelectorAll(".doc-table-wrap").forEach(attachTableResizers);
          }
        }

        // Сохраняем импортированные комментарии Word в боковую панель
        if (usedCommentIds.length) {
          const existing = loadComments().filter(c => !String(c.id || "").startsWith("cmt_imp_"));
          const added = usedCommentIds.map(rawId => {
            const c = commentDefs.get(rawId);
            const authorPrefix = c.author ? `[${c.author}] ` : "";
            return {
              id: `cmt_imp_${rawId}`,
              quote: c.quote || "Фрагмент текста",
              text: `${authorPrefix}${c.text}`,
              time: c.dateRaw ? c.dateRaw.slice(0, 10) : "Word",
              replies: []
            };
          });
          importedCommentCount = added.length;
          saveComments([...added, ...existing]);
          renderCommentsList();
        }

        if (window._pendingImportedHfCfg && typeof window.applyHeadersFooters === "function") {
          window.applyHeadersFooters(window._pendingImportedHfCfg);
          delete window._pendingImportedHfCfg;
        }

        const titleEl = document.getElementById("doc-title");
        if (titleEl && !titleEl.value) titleEl.value = file.name.replace(/\.docx$/i, "");
        if (typeof window.renumberFootnotes === "function") window.renumberFootnotes();
        if (typeof window.reflowAllPagesForCurrentSize === "function") {
          window.reflowAllPagesForCurrentSize();
          const rerunReflow = () => {
            if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
            if (typeof refreshPageNumbers === "function") refreshPageNumbers();
            if (typeof window.refreshRulers === "function") window.refreshRulers();
          };
          const importedImgs = Array.from(document.querySelectorAll("#pages-stack img"));
          const waitImgs = importedImgs.length
            ? Promise.all(importedImgs.map(img => (
                img.complete
                  ? Promise.resolve()
                  : new Promise(res => { img.addEventListener("load", res, { once: true }); img.addEventListener("error", res, { once: true }); })
              ).then(() => (img.decode ? img.decode().catch(() => {}) : undefined))))
            : Promise.resolve();
          const waitFonts = document.fonts && document.fonts.ready ? document.fonts.ready.catch(() => {}) : Promise.resolve();
          Promise.all([waitImgs, waitFonts]).then(() => requestAnimationFrame(() => setTimeout(rerunReflow, 80)));
        }
        if (typeof window.refreshOutlinePanel === "function") window.refreshOutlinePanel();
        if (typeof window.renumberAcademicObjects === "function") window.renumberAcademicObjects();
        if (typeof window.refreshRulers === "function") window.refreshRulers();
        if (typeof pushHistorySnapshot === "function") pushHistorySnapshot(true);

        const stats = [];
        if (importedFormulaCount) stats.push(`формул: ${importedFormulaCount}`);
        if (importedListCount) stats.push(`списков: ${importedListCount}`);
        if (importedTableCount) stats.push(`таблиц: ${importedTableCount}`);
        if (importedFootnoteCount) stats.push(`сносок: ${importedFootnoteCount}`);
        if (importedCommentCount) stats.push(`коммент.: ${importedCommentCount}`);
        if (importedHf) stats.push("колонтитулы");
        showToast(`Импортирован ${file.name}${stats.length ? ` (${stats.join(", ")})` : ""}`);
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
