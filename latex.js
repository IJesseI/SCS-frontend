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
    land: "∧", wedge: "∧", lor: "∨", vee: "∨",
    vdash: "⊢", vDash: "⊨", top: "⊤", bot: "⊥", therefore: "∴", because: "∵",
    to: "→", rightarrow: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔",
    Rightarrow: "⇒", implies: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", iff: "⇔",
    mapsto: "↦", longrightarrow: "⟶", longleftarrow: "⟵", longleftrightarrow: "⟷",
    Longrightarrow: "⟹", Longleftarrow: "⟸", Longleftrightarrow: "⟺",
    uparrow: "↑", downarrow: "↓", updownarrow: "↕",
    nearrow: "↗", searrow: "↘", swarrow: "↙", nwarrow: "↖",
    in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", supset: "⊃",
    supseteq: "⊇", subsetneq: "⊊", supsetneq: "⊋", cup: "∪", cap: "∩",
    setminus: "∖", emptyset: "∅", varnothing: "∅",
    neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", simeq: "≃",
    cong: "≅", leq: "≤", le: "≤", geq: "≥", ge: "≥", ll: "≪", gg: "≫",
    propto: "∝", perp: "⊥", parallel: "∥",
    sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮",
    partial: "∂", nabla: "∇", infty: "∞", pm: "±", mp: "∓",
    times: "×", cdot: "·", div: "÷", oplus: "⊕", otimes: "⊗",
    dots: "…", ldots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱",
    prime: "′", degree: "°", angle: "∠", triangle: "△",
    langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉",
    quad: " ", qquad: "  ", ",": " ", ";": " ", ":": " ", "!": "", " ": " ",
    "{": "{", "}": "}", "%": "%", "$": "$", "&": "&", "_": "_", "#": "#"
  };

  const BLACKBOARD = {
    R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ", E: "𝔼", F: "𝔽", I: "𝕀"
  };

  const BIG_OPS = new Set(["sum", "prod", "coprod", "int", "iint", "iiint", "oint", "lim", "sup", "inf", "max", "min"]);

  const MATRIX_DELIMS = {
    pmatrix: ["(", ")"],
    bmatrix: ["[", "]"],
    Bmatrix: ["{", "}"],
    vmatrix: ["|", "|"],
    Vmatrix: ["‖", "‖"],
    matrix: ["", ""]
  };

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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
    return body
      .trim()
      .split(/\\\\/)
      .map(r => r.trim())
      .filter(Boolean)
      .map(row => row.split("&").map(cell => cell.trim()));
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
    const lHtml = left ? `<span class="scs-m-delim">${esc(left)}</span>` : "";
    const rHtml = right ? `<span class="scs-m-delim">${esc(right)}</span>` : "";
    return `<span class="scs-m-matrix" data-node="matrix" data-env="${esc(env)}"${wrapCe}>${lHtml}<table class="scs-m-table"><tbody>${rowsHtml}</tbody></table>${rHtml}</span>`;
  }

  function parseLatex(src, editable) {
    let i = 0;
    let out = "";
    const n = src.length;
    const ce = editable ? ' contenteditable="true"' : "";
    const wrapCe = editable ? ' contenteditable="false"' : "";

    while (i < n) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }

      if (ch === "\\" && src.startsWith("\\begin{", i)) {
        const endName = src.indexOf("}", i + 7);
        if (endName !== -1) {
          const env = src.slice(i + 7, endName);
          const closeTag = `\\end{${env}}`;
          const endEnv = src.indexOf(closeTag, endName + 1);
          if (endEnv !== -1) {
            const body = src.slice(endName + 1, endEnv);
            out += MATRIX_DELIMS[env] ? parseMatrix(env, body, editable) : parseLatex(body, editable);
            i = endEnv + closeTag.length;
            continue;
          }
        }
      }

      if (ch === "\\") {
        const m = src.slice(i + 1).match(/^[a-zA-Z]+|./);
        const cmd = m ? m[0] : "";
        i += 1 + cmd.length;

        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          const num = readGroup(src, i);
          const den = readGroup(src, num.next);
          i = den.next;
          out += `<span class="scs-m-frac" data-node="frac"${wrapCe}><span class="scs-m-num"${ce}>${parseLatex(num.content, editable)}</span><span class="scs-m-den"${ce}>${parseLatex(den.content, editable)}</span></span>`;
          continue;
        }
        if (cmd === "sqrt") {
          const deg = readOptionalBracket(src, i);
          const body = readGroup(src, deg ? deg.next : i);
          i = body.next;
          const degHtml = deg ? `<sup class="scs-m-root-deg"${ce}>${parseLatex(deg.content, editable)}</sup>` : "";
          out += `<span class="scs-m-sqrt" data-node="sqrt"${wrapCe}>${degHtml}<span class="scs-m-rad">&radic;</span><span class="scs-m-radicand"${ce}>${parseLatex(body.content, editable)}</span></span>`;
          continue;
        }
        if (cmd === "text" || cmd === "textrm" || cmd === "operatorname") {
          const g = readGroup(src, i);
          i = g.next;
          out += `<span class="scs-m-text" data-node="text">${esc(g.content)}</span>`;
          continue;
        }
        if (cmd === "mathbf" || cmd === "bf") {
          const g = readGroup(src, i);
          i = g.next;
          out += `<span class="scs-m-bold" data-node="bold">${parseLatex(g.content, editable)}</span>`;
          continue;
        }
        if (cmd === "mathbb") {
          const g = readGroup(src, i);
          i = g.next;
          const mapped = g.content.split("").map(c => BLACKBOARD[c] || c).join("");
          out += `<span class="scs-m-bb" data-node="bb" data-raw="${esc(g.content)}">${esc(mapped)}</span>`;
          continue;
        }
        if (cmd === "mathrm" || cmd === "mathcal") {
          const g = readGroup(src, i);
          i = g.next;
          out += `<span class="scs-m-rm">${parseLatex(g.content, editable)}</span>`;
          continue;
        }
        if (cmd === "left" || cmd === "right") {
          const g = readGroup(src, i);
          i = g.next;
          if (g.content !== ".") {
            const sym = g.content.startsWith("\\") ? (SYMBOLS[g.content.slice(1)] || g.content) : g.content;
            out += `<span class="scs-m-delim-inline">${esc(sym)}</span>`;
          }
          continue;
        }
        if (cmd === "lim" || cmd === "sup" || cmd === "inf" || cmd === "max" || cmd === "min") {
          const res = readScripts(src, i);
          i = res.next;
          out += buildBigOp(cmd, cmd, res.sub, res.sup, false, editable);
          continue;
        }
        if (BIG_OPS.has(cmd)) {
          const res = readScripts(src, i);
          i = res.next;
          out += buildBigOp(cmd, SYMBOLS[cmd] || cmd, res.sub, res.sup, true, editable);
          continue;
        }
        if (Object.prototype.hasOwnProperty.call(SYMBOLS, cmd)) {
          out += `<span class="scs-m-sym" data-cmd="${esc(cmd)}">${esc(SYMBOLS[cmd])}</span>`;
          continue;
        }
        out += `<span class="scs-m-rm">${esc(cmd)}</span>`;
        continue;
      }

      let base = "";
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
      return node.nodeValue.replace(/−/g, "-").replace(/\u00A0/g, " ");
    }
    if (node.nodeType !== 1) return "";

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
      const rows = Array.from(node.querySelectorAll("tr")).map(tr =>
        Array.from(tr.querySelectorAll("td")).map(td => domToLatex(td).trim()).join(" & ")
      );
      return `\\begin{${env}} ${rows.join(" \\\\ ")} \\end{${env}}`;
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
      const baseEl = node.querySelector(".scs-m-base");
      const baseText = baseEl ? domToLatex(baseEl).trim() : "";
      const subsupEl = node.querySelector('[data-node="subsup"]');
      if (subsupEl) return `${baseText}${domToLatex(subsupEl)}`;
      const supEl = node.querySelector('[data-node="sup"]');
      if (supEl) return `${baseText}${domToLatex(supEl)}`;
      const subEl = node.querySelector('[data-node="sub"]');
      if (subEl) return `${baseText}${domToLatex(subEl)}`;
      return baseText;
    }
    if (type === "subsup") {
      const supEl = node.querySelector("sup");
      const subEl = node.querySelector("sub");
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
    if (node.dataset && node.dataset.cmd && node.textContent.trim() === (SYMBOLS[node.dataset.cmd] || node.dataset.cmd)) {
      return `\\${node.dataset.cmd} `;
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
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
      blocks.push(renderToString(expr, true, false));
      return `\u0000B${blocks.length - 1}\u0000`;
    });
    text = text.replace(/\$([^$\n]+?)\$/g, (_, expr) => {
      blocks.push(renderToString(expr, false, false));
      return `\u0000B${blocks.length - 1}\u0000`;
    });
    text = esc(text)
      .replace(/`([^`]+)`/g, `<code class="ai-code">$1</code>`)
      .replace(/\*\*([^*]+)\*\*/g, `<strong>$1</strong>`)
      .replace(/\n/g, "<br>");
    return text.replace(/\u0000B(\d+)\u0000/g, (_, idx) => blocks[Number(idx)]);
  }

  global.SCSLatex = { renderToString, renderRichText, domToLatex };
})(window);
