/* SCS Local LaTeX Renderer + Live Visual Editor — полностью автономный */
(function (global) {
  const SYMBOLS = {
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε",
    zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
    lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ",
    varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "ϕ",
    varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π",
    Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
    forall: "∀", exists: "∃", nexists: "∄", neg: "¬", lnot: "¬",
    land: "∧", wedge: "∧", lor: "∨", vee: "∨", veebar: "⊻",
    vdash: "⊢", vDash: "⊨", nvDash: "⊭", top: "⊤", bot: "⊥",
    therefore: "∴", because: "∵", blacksquare: "∎", square: "□",
    to: "→", rightarrow: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔",
    Rightarrow: "⇒", implies: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", iff: "⇔",
    mapsto: "↦", longrightarrow: "⟶", longleftarrow: "⟵", longleftrightarrow: "⟷",
    Longrightarrow: "⟹", Longleftarrow: "⟸", Longleftrightarrow: "⟺",
    uparrow: "↑", downarrow: "↓", updownarrow: "↕",
    nearrow: "↗", searrow: "↘", swarrow: "↙", nwarrow: "↖",
    hookrightarrow: "↪", hookleftarrow: "↩", twoheadrightarrow: "↠",
    in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", supset: "⊃",
    supseteq: "⊇", subsetneq: "⊊", supsetneq: "⊋", cup: "∪", cap: "∩",
    bigcup: "⋃", bigcap: "⋂",
    setminus: "∖", emptyset: "∅", varnothing: "∅", aleph: "ℵ",
    neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", simeq: "≃",
    cong: "≅", leq: "≤", le: "≤", geq: "≥", ge: "≥", ll: "≪", gg: "≫",
    prec: "≺", preceq: "⪯", succ: "≻", succeq: "⪰", triangleq: "≜",
    propto: "∝", perp: "⊥", parallel: "∥", mid: "∣", nmid: "∤",
    sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮",
    partial: "∂", nabla: "∇", infty: "∞", pm: "±", mp: "∓",
    times: "×", cdot: "·", div: "÷", circ: "∘", bullet: "•", ast: "∗",
    oplus: "⊕", otimes: "⊗", ominus: "⊖", odot: "⊙",
    dagger: "†", ddagger: "‡", star: "★",
    dots: "…", ldots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱",
    prime: "′", degree: "°", angle: "∠", triangle: "△",
    ell: "ℓ", hbar: "ℏ", wp: "℘", Re: "Re", Im: "Im",
    langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉",
    "|": "‖",
    quad: " ", qquad: "  ", ",": " ", ";": " ", ":": " ", "!": "", " ": " ",
    "{": "{", "}": "}", "%": "%", "$": "$", "&": "&", "_": "_", "#": "#"
  };

  const BLACKBOARD = {
    R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ", E: "𝔼", F: "𝔽", I: "𝕀", K: "𝕂"
  };

  const MATH_FUNCS = new Set([
    "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
    "sinh", "cosh", "tanh", "ln", "log", "exp", "det", "dim", "ker", "gcd",
    "arg", "deg", "Pr", "hom", "sgn"
  ]);

  const ACCENTS = {
    vec: "→",
    hat: "^",
    tilde: "~",
    dot: "˙",
    ddot: "¨",
    bar: "¯"
  };

  const BIG_OPS = new Set([
    "sum", "prod", "coprod", "int", "iint", "iiint", "oint",
    "bigcup", "bigcap", "lim", "sup", "inf", "max", "min"
  ]);

  const MATRIX_DELIMS = {
    pmatrix: ["(", ")"],
    bmatrix: ["[", "]"],
    Bmatrix: ["{", "}"],
    vmatrix: ["|", "|"],
    Vmatrix: ["‖", "‖"],
    matrix: ["", ""],
    aligned: ["", ""]
  };

  const CASES_BRACE_SVG =
    '<svg class="scs-m-cases-brace-svg" viewBox="0 0 14 100" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="M12,2 C6,2 7,12 7,26 L7,42 C7,48 4,50 2,50 C4,50 7,52 7,58 L7,74 C7,88 6,98 12,98" ' +
    'fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>' +
    '</svg>';

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function makeDelimSvg(ch) {
    if (!ch) return "";
    let path = "";
    if (ch === "(") {
      path = '<path d="M8,2 C2,20 2,80 8,98" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>';
    } else if (ch === ")") {
      path = '<path d="M2,2 C8,20 8,80 2,98" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>';
    } else if (ch === "[") {
      path = '<path d="M8,2 L3,2 L3,98 L8,98" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>';
    } else if (ch === "]") {
      path = '<path d="M2,2 L7,2 L7,98 L2,98" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>';
    } else if (ch === "|") {
      path = '<path d="M5,2 L5,98" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>';
    } else if (ch === "‖") {
      path = '<path d="M3,2 L3,98 M7,2 L7,98" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>';
    } else if (ch === "{") {
      path = '<path d="M9,2 C5,2 6,12 6,26 L6,42 C6,48 3,50 1,50 C3,50 6,52 6,58 L6,74 C6,88 5,98 9,98" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>';
    } else if (ch === "}") {
      path = '<path d="M1,2 C5,2 4,12 4,26 L4,42 C4,48 7,50 9,50 C7,50 4,52 4,58 L4,74 C4,88 5,98 1,98" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>';
    } else {
      return `<span class="scs-m-delim">${esc(ch)}</span>`;
    }
    return `<span class="scs-m-delim-svg"><svg viewBox="0 0 10 100" preserveAspectRatio="none" aria-hidden="true">${path}</svg></span>`;
  }

  function skipSpaces(str, i) {
    while (i < str.length && /\s/.test(str[i])) i++;
    return i;
  }

  function readGroup(str, i) {
    i = skipSpaces(str, i);
    if (i >= str.length) return { content: "", next: i };
    if (str[i] === "{") {
      let depth = 0;
      const start = i + 1;
      while (i < str.length) {
        if (str[i] === "\\" && i + 1 < str.length) { i += 2; continue; }
        if (str[i] === "{") depth++;
        else if (str[i] === "}") {
          depth--;
          if (depth === 0) return { content: str.slice(start, i), next: i + 1 };
        }
        i++;
      }
      return { content: str.slice(start), next: str.length };
    }
    if (str[i] === "\\") {
      const m = str.slice(i + 1).match(/^[a-zA-Z]+|./);
      const len = m ? m[0].length + 1 : 1;
      return { content: str.slice(i, i + len), next: i + len };
    }
    return { content: str[i], next: i + 1 };
  }

  function readScriptArg(str, i) {
    i = skipSpaces(str, i);
    if (i >= str.length) return { content: "", next: i };
    if (str[i] === "{" || str[i] === "\\") return readGroup(str, i);
    const m = str.slice(i).match(/^[a-zA-Z0-9]+/);
    if (m) return { content: m[0], next: i + m[0].length };
    return { content: str[i], next: i + 1 };
  }

  function readOptionalBracket(str, i) {
    i = skipSpaces(str, i);
    if (str[i] !== "[") return null;
    const end = str.indexOf("]", i + 1);
    if (end === -1) return null;
    return { content: str.slice(i + 1, end), next: end + 1 };
  }

  function splitMatrixRows(body) {
    const rawRows = body.trim().split(/\\\\/);
    const rows = rawRows
      .map(r => r.trim())
      .filter((r, idx, arr) => r.length > 0 || arr.length === 1)
      .map(row => row.split("&").map(cell => cell.trim()));
    return rows.length ? rows : [[""]];
  }

  function parseMatrix(env, body, editable) {
    const [left, right] = MATRIX_DELIMS[env] || ["(", ")"];
    const rows = splitMatrixRows(body);
    const ce = editable ? ' contenteditable="true"' : "";
    const wrapCe = editable ? ' contenteditable="false"' : "";
    const rowsHtml = rows
      .map(cols =>
        `<tr>${cols.map(c => `<td class="scs-m-cell"${ce}>${parseLatex(c, editable)}</td>`).join("")}</tr>`
      )
      .join("");
    return `<span class="scs-m-matrix" data-node="matrix" data-env="${esc(env)}"${wrapCe}>${makeDelimSvg(left)}<table class="scs-m-table"><tbody>${rowsHtml}</tbody></table>${makeDelimSvg(right)}</span>`;
  }

  function parseCases(body, editable) {
    const rows = splitMatrixRows(body);
    const ce = editable ? ' contenteditable="true"' : "";
    const wrapCe = editable ? ' contenteditable="false"' : "";
    const rowsHtml = rows
      .map(cols =>
        `<tr>${cols.map(c => `<td class="scs-m-case-cell"${ce}>${parseLatex(c, editable)}</td>`).join("")}</tr>`
      )
      .join("");
    return `<span class="scs-m-cases" data-node="cases" data-env="cases"${wrapCe}><span class="scs-m-cases-brace">${CASES_BRACE_SVG}</span><table class="scs-m-cases-table"><tbody>${rowsHtml}</tbody></table></span>`;
  }

  function parseLatex(src, editable) {
    let i = 0;
    let out = "";
    const n = src.length;
    const ce = editable ? ' contenteditable="true"' : "";
    const wrapCe = editable ? ' contenteditable="false"' : "";

    while (i < n) {
      const ch = src[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      let base = "";

      if (ch === "\\" && src.startsWith("\\begin{", i)) {
        const endName = src.indexOf("}", i + 7);
        if (endName !== -1) {
          const env = src.slice(i + 7, endName);
          const closeTag = `\\end{${env}}`;
          const endEnv = src.indexOf(closeTag, endName + 1);
          if (endEnv !== -1) {
            const body = src.slice(endName + 1, endEnv);
            if (env === "cases") {
              base = parseCases(body, editable);
            } else if (MATRIX_DELIMS[env]) {
              base = parseMatrix(env, body, editable);
            } else {
              base = parseLatex(body, editable);
            }
            i = endEnv + closeTag.length;
          }
        }
      }

      if (!base && ch === "\\") {
        const m = src.slice(i + 1).match(/^[a-zA-Z]+|./);
        const cmd = m ? m[0] : "";
        i += 1 + cmd.length;

        if (cmd === "\\") {
          out += "<br>";
          continue;
        }
        if (cmd === "left") {
          const g = readGroup(src, i);
          i = g.next;
          if (g.content !== ".") {
            const sym = g.content.startsWith("\\") ? (SYMBOLS[g.content.slice(1)] || g.content.slice(1)) : g.content;
            out += `<span class="scs-m-delim-inline" data-node="left" data-raw="${esc(g.content)}">${esc(sym)}</span>`;
          }
          continue;
        }
        if (cmd === "right") {
          const g = readGroup(src, i);
          i = g.next;
          if (g.content !== ".") {
            const sym = g.content.startsWith("\\") ? (SYMBOLS[g.content.slice(1)] || g.content.slice(1)) : g.content;
            base = `<span class="scs-m-delim-inline" data-node="right" data-raw="${esc(g.content)}">${esc(sym)}</span>`;
          } else {
            continue;
          }
        } else if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          const num = readGroup(src, i);
          const den = readGroup(src, num.next);
          i = den.next;
          base = `<span class="scs-m-frac" data-node="frac"${wrapCe}><span class="scs-m-num"${ce}>${parseLatex(num.content, editable)}</span><span class="scs-m-den"${ce}>${parseLatex(den.content, editable)}</span></span>`;
        } else if (cmd === "sqrt") {
          const deg = readOptionalBracket(src, i);
          const body = readGroup(src, deg ? deg.next : i);
          i = body.next;
          const degHtml = deg ? `<sup class="scs-m-root-deg"${ce}>${parseLatex(deg.content, editable)}</sup>` : "";
          const radSvg = '<svg viewBox="0 0 12 24" preserveAspectRatio="none" aria-hidden="true"><path d="M0.5,14 L3,12 L6.5,23 L12,0.75" fill="none" stroke="currentColor" stroke-width="1.35" vector-effect="non-scaling-stroke" stroke-linejoin="miter"/></svg>';
          base = `<span class="scs-m-sqrt" data-node="sqrt"${wrapCe}>${degHtml}<span class="scs-m-rad">${radSvg}</span><span class="scs-m-radicand"${ce}>${parseLatex(body.content, editable)}</span></span>`;
```[cite: 6]

---

### 2. Стили для корня и пустой дроби в `editor.css`

Найди в **`editor.css`**:
```css
.scs-m-frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; margin: 0 3px; font-size: 0.88em; }
.scs-m-num { padding: 0 4px 1px; border-bottom: 1px solid currentColor; width: 100%; text-align: center; }
.scs-m-den { padding: 1px 4px 0; text-align: center; }
.scs-m-sqrt { display: inline-flex; align-items: stretch; vertical-align: middle; margin: 0 2px; }
.scs-m-root-deg { font-size: 0.65em; margin-right: -2px; }
.scs-m-rad { font-size: 1.15em; line-height: 1; }
.scs-m-radicand { border-top: 1px solid currentColor; padding: 1px 3px 0; }
        } else if (cmd === "text" || cmd === "textrm" || cmd === "operatorname") {
          const g = readGroup(src, i);
          i = g.next;
          base = `<span class="scs-m-text" data-node="text" data-cmd="${esc(cmd)}">${esc(g.content)}</span>`;
        } else if (cmd === "mathbf" || cmd === "bf" || cmd === "boldsymbol") {
          const g = readGroup(src, i);
          i = g.next;
          base = `<span class="scs-m-bold" data-node="bold" data-cmd="${esc(cmd)}">${parseLatex(g.content, editable)}</span>`;
        } else if (cmd === "mathbb") {
          const g = readGroup(src, i);
          i = g.next;
          const mapped = g.content.split("").map(c => BLACKBOARD[c] || c).join("");
          base = `<span class="scs-m-bb" data-node="bb" data-raw="${esc(g.content)}">${esc(mapped)}</span>`;
        } else if (cmd === "mathrm" || cmd === "mathcal" || cmd === "mathfrak") {
          const g = readGroup(src, i);
          i = g.next;
          base = `<span class="scs-m-rm" data-node="styled" data-cmd="${esc(cmd)}">${parseLatex(g.content, editable)}</span>`;
        } else if (cmd === "overline") {
          const g = readGroup(src, i);
          i = g.next;
          base = `<span class="scs-m-overline" data-node="overline">${parseLatex(g.content, editable)}</span>`;
        } else if (cmd === "underline") {
          const g = readGroup(src, i);
          i = g.next;
          base = `<span class="scs-m-underline" data-node="underline">${parseLatex(g.content, editable)}</span>`;
        } else if (Object.prototype.hasOwnProperty.call(ACCENTS, cmd)) {
          const g = readGroup(src, i);
          i = g.next;
          base = `<span class="scs-m-accent" data-node="accent" data-cmd="${esc(cmd)}"${wrapCe}><span class="scs-m-accent-mark">${esc(ACCENTS[cmd])}</span><span class="scs-m-accent-body"${ce}>${parseLatex(g.content, editable)}</span></span>`;
        } else if (cmd === "lim" || cmd === "sup" || cmd === "inf" || cmd === "max" || cmd === "min") {
          const res = readScripts(src, i);
          i = res.next;
          out += buildBigOp(cmd, cmd, res.sub, res.sup, false, editable);
          continue;
        } else if (BIG_OPS.has(cmd)) {
          const res = readScripts(src, i);
          i = res.next;
          out += buildBigOp(cmd, SYMBOLS[cmd] || cmd, res.sub, res.sup, true, editable);
          continue;
        } else if (MATH_FUNCS.has(cmd)) {
          base = `<span class="scs-m-rm" data-cmd="${esc(cmd)}">${esc(cmd)}</span>`;
        } else if (Object.prototype.hasOwnProperty.call(SYMBOLS, cmd)) {
          base = `<span class="scs-m-sym" data-cmd="${esc(cmd)}">${esc(SYMBOLS[cmd])}</span>`;
        } else {
          base = `<span class="scs-m-rm" data-cmd="${esc(cmd)}">${esc(cmd)}</span>`;
        }
      }

      if (!base) {
        if (ch === "{") {
          const g = readGroup(src, i);
          i = g.next;
          base = parseLatex(g.content, editable);
        } else if (/[a-zA-Z]/.test(ch)) {
          base = `<var class="scs-m-var">${esc(ch)}</var>`;
          i++;
        } else if (/[0-9]/.test(ch)) {
          base = `<span class="scs-m-num-lit">${esc(ch)}</span>`;
          i++;
        } else {
          const sym = ch === "-" ? "−" : ch;
          base = `<span class="scs-m-op">${esc(sym)}</span>`;
          i++;
        }
      }

      const scripts = readScripts(src, i);
      i = scripts.next;
      if (scripts.sub !== null || scripts.sup !== null) {
        const baseSlot = `<span class="scs-m-base"${ce}>${base}</span>`;
        if (scripts.sub !== null && scripts.sup !== null) {
          out += `<span class="scs-m-base-wrap" data-node="scripted"${wrapCe}>${baseSlot}<span class="scs-m-subsup" data-node="subsup"${wrapCe}><sup${ce}>${parseLatex(scripts.sup, editable)}</sup><sub${ce}>${parseLatex(scripts.sub, editable)}</sub></span></span>`;
        } else if (scripts.sup !== null) {
          out += `<span class="scs-m-base-wrap" data-node="scripted"${wrapCe}>${baseSlot}<sup class="scs-m-sup" data-node="sup"${ce}>${parseLatex(scripts.sup, editable)}</sup></span>`;
        } else {
          out += `<span class="scs-m-base-wrap" data-node="scripted"${wrapCe}>${baseSlot}<sub class="scs-m-sub" data-node="sub"${ce}>${parseLatex(scripts.sub, editable)}</sub></span>`;
        }
      } else {
        out += base;
      }
    }
    return out;
  }

  function readScripts(src, i) {
    let sub = null;
    let sup = null;
    while (true) {
      const p = skipSpaces(src, i);
      if (src[p] === "_" && sub === null) {
        const g = readScriptArg(src, p + 1);
        sub = g.content;
        i = g.next;
      } else if (src[p] === "^" && sup === null) {
        const g = readScriptArg(src, p + 1);
        sup = g.content;
        i = g.next;
      } else {
        break;
      }
    }
    return { sub, sup, next: i };
  }

  function buildBigOp(cmd, opText, sub, sup, isSymbol, editable) {
    const cls = isSymbol ? "scs-m-bigsym" : "scs-m-bigfn";
    const ce = editable ? ' contenteditable="true"' : "";
    const wrapCe = editable ? ' contenteditable="false"' : "";
    if (sub === null && sup === null) {
      return `<span class="${cls}" data-cmd="${esc(cmd)}">${esc(opText)}</span>`;
    }
    const supHtml = sup !== null ? `<span class="scs-m-lim-sup"${ce}>${parseLatex(sup, editable)}</span>` : "";
    const subHtml = sub !== null ? `<span class="scs-m-lim-sub"${ce}>${parseLatex(sub, editable)}</span>` : "";
    return `<span class="scs-m-bigop" data-node="bigop" data-cmd="${esc(cmd)}"${wrapCe}>${supHtml}<span class="${cls}">${esc(opText)}</span>${subHtml}</span>`;
  }

  function domToLatex(node) {
    if (!node) return "";
    if (node.nodeType === 3) {
      return node.nodeValue.replace(/−/g, "-").replace(/\u00A0/g, " ").replace(/\u200B/g, "");
    }
    if (node.nodeType !== 1) return "";
    if (node.tagName === "BR") return "";

    const type = node.dataset ? node.dataset.node : null;

    if (type === "frac") {
      const num = domToLatex(node.querySelector(".scs-m-num")).trim();
      const den = domToLatex(node.querySelector(".scs-m-den")).trim();
      return `\\frac{${num}}{${den}}`;
    }
    if (type === "sqrt") {
      const degEl = node.querySelector(".scs-m-root-deg");
      const rad = domToLatex(node.querySelector(".scs-m-radicand")).trim();
      return degEl ? `\\sqrt[${domToLatex(degEl).trim()}]{${rad}}` : `\\sqrt{${rad}}`;
    }
    if (type === "matrix") {
      const env = node.dataset.env || "pmatrix";
      const rows = Array.from(node.querySelectorAll(":scope > table > tbody > tr")).map(tr =>
        Array.from(tr.querySelectorAll(":scope > td")).map(td => domToLatex(td).trim()).join(" & ")
      );
      return `\\begin{${env}} ${rows.join(" \\\\ ")} \\end{${env}}`;
    }
    if (type === "cases") {
      const rows = Array.from(node.querySelectorAll(":scope > table > tbody > tr")).map(tr =>
        Array.from(tr.querySelectorAll(":scope > td")).map(td => domToLatex(td).trim()).join(" & ")
      );
      return `\\begin{cases} ${rows.join(" \\\\ ")} \\end{cases}`;
    }
    if (type === "accent") {
      const cmd = node.dataset.cmd || "vec";
      const bodyEl = node.querySelector(".scs-m-accent-body");
      return `\\${cmd}{${domToLatex(bodyEl).trim()}}`;
    }
    if (type === "overline") {
      return `\\overline{${Array.from(node.childNodes).map(domToLatex).join("").trim()}}`;
    }
    if (type === "underline") {
      return `\\underline{${Array.from(node.childNodes).map(domToLatex).join("").trim()}}`;
    }
    if (type === "text") {
      const cmd = node.dataset.cmd || "text";
      return `\\${cmd}{${Array.from(node.childNodes).map(domToLatex).join("")}}`;
    }
    if (type === "bold") {
      const cmd = node.dataset.cmd || "mathbf";
      return `\\${cmd}{${Array.from(node.childNodes).map(domToLatex).join("").trim()}}`;
    }
    if (type === "styled") {
      const cmd = node.dataset.cmd || "mathrm";
      return `\\${cmd}{${Array.from(node.childNodes).map(domToLatex).join("").trim()}}`;
    }
    if (type === "left" && node.dataset.raw) {
      return `\\left${node.dataset.raw} `;
    }
    if (type === "right" && node.dataset.raw) {
      return `\\right${node.dataset.raw}`;
    }
    if (type === "bigop") {
      const cmd = node.dataset.cmd || "sum";
      const supEl = node.querySelector(".scs-m-lim-sup");
      const subEl = node.querySelector(".scs-m-lim-sub");
      let res = `\\${cmd}`;
      if (subEl) res += `_{${domToLatex(subEl).trim()}}`;
      if (supEl) res += `^{${domToLatex(supEl).trim()}}`;
      return res + " ";
    }
    if (type === "scripted") {
      const baseEl = node.querySelector(":scope > .scs-m-base");
      const baseText = baseEl ? domToLatex(baseEl).trim() : "";
      const subsupEl = node.querySelector(':scope > [data-node="subsup"]');
      if (subsupEl) return `${baseText}${domToLatex(subsupEl)}`;
      const supEl = node.querySelector(':scope > [data-node="sup"]');
      if (supEl) return `${baseText}${domToLatex(supEl)}`;
      const subEl = node.querySelector(':scope > [data-node="sub"]');
      if (subEl) return `${baseText}${domToLatex(subEl)}`;
      return baseText;
    }
    if (type === "subsup") {
      const supEl = node.querySelector(":scope > sup");
      const subEl = node.querySelector(":scope > sub");
      return `_{${domToLatex(subEl).trim()}}^{${domToLatex(supEl).trim()}}`;
    }
    if (type === "sub") {
      const val = Array.from(node.childNodes).map(domToLatex).join("").trim();
      return val ? `_{${val}}` : "";
    }
    if (type === "sup") {
      const val = Array.from(node.childNodes).map(domToLatex).join("").trim();
      return val ? `^{${val}}` : "";
    }
    if (type === "bb" && node.dataset.raw) {
      return `\\mathbb{${node.dataset.raw}}`;
    }
    if (node.dataset && node.dataset.cmd) {
      const expected = SYMBOLS[node.dataset.cmd] || node.dataset.cmd;
      if (node.textContent.trim() === expected) {
        return `\\${node.dataset.cmd} `;
      }
    }

    return Array.from(node.childNodes).map(domToLatex).join("");
  }

  function renderToString(latex, displayMode, editable) {
    const trimmed = String(latex || "").trim();
    if (!trimmed) return "";
    const inner = parseLatex(trimmed, Boolean(editable));
    const cls = displayMode ? "scs-math scs-math-display" : "scs-math";
    return `<span class="${cls}">${inner}</span>`;
  }

  function renderRichText(raw) {
    let text = String(raw || "");
    const blocks = [];
    const pushBlock = (expr, display) => {
      blocks.push(renderToString(expr, display, false));
      return `\u0000B${blocks.length - 1}\u0000`;
    };

    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => pushBlock(expr, true));
    text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => pushBlock(expr, true));
    text = text.replace(/\$([^$\n]+?)\$/g, (_, expr) => pushBlock(expr, false));
    text = text.replace(/\\\(([^)\n]+?)\\\)/g, (_, expr) => pushBlock(expr, false));

    text = esc(text)
      .replace(/`([^`]+)`/g, `<code class="ai-code">$1</code>`)
      .replace(/\*\*([^*]+)\*\*/g, `<strong>$1</strong>`)
      .replace(/^###\s+(.+)$/gm, `<strong>$1</strong>`)
      .replace(/^##\s+(.+)$/gm, `<strong>$1</strong>`)
      .replace(/\n/g, "<br>");
    return text.replace(/\u0000B(\d+)\u0000/g, (_, idx) => blocks[Number(idx)]);
  }

  global.SCSLatex = { renderToString, renderRichText, domToLatex };
})(window);
