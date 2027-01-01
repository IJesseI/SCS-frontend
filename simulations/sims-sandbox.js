/* SCS Platform — Безопасная Python-песочница (чистый JS AST-парсер + валидатор + интерпретатор без eval/Function) */
(function (global) {
  "use strict";

  const ALLOWED_IMPORTS = new Set(["scs_sim", "math", "random", "statistics", "numpy", "np", "quantors", "Q"]);

  const FORBIDDEN_NAMES = new Set([
    "eval", "exec", "compile", "open", "__import__", "getattr", "setattr", "delattr",
    "globals", "locals", "vars", "dir", "input", "breakpoint", "memoryview", "type",
    "window", "document", "fetch", "localStorage", "sessionStorage", "XMLHttpRequest",
    "WebSocket", "Function", "globalThis", "self", "top", "parent", "frames", "navigator"
  ]);

  const FORBIDDEN_ATTRS = new Set([
    "__proto__", "prototype", "constructor", "__defineGetter__", "__defineSetter__",
    "__lookupGetter__", "__lookupSetter__", "__class__", "__bases__", "__mro__",
    "__subclasses__", "__globals__", "__builtins__", "__dict__", "__code__", "__closure__"
  ]);

  const KEYWORDS = new Set([
    "if", "elif", "else", "for", "in", "while", "def", "return", "break", "continue",
    "pass", "and", "or", "not", "True", "False", "None", "import", "from", "as", "is",
    "lambda"
  ]);

  const DEGRADATION = {
    maxVisualClasses: 80,
    maxVisualPairs: 240,
    maxVisualPlotPoints: 12000,
    maxVisualSceneFrames: 320,
    maxVisualGridVolume: 480000
  };

  class SandboxSyntaxError extends Error {
    constructor(msg, line) {
      super(msg);
      this.name = "SandboxSyntaxError";
      this.line = line || 1;
    }
  }

  class SandboxRuntimeError extends Error {
    constructor(msg, line) {
      super(msg);
      this.name = "SandboxRuntimeError";
      this.line = line || 1;
    }
  }

  class ReturnSignal { constructor(value) { this.value = value; } }
  class BreakSignal {}
  class ContinueSignal {}

  /* =====================================================================
     1. ЛЕКСЕР PYTHON (отступы INDENT/DEDENT, f-строки, кириллица в именах)
     ===================================================================== */
  function isIdentStart(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return (
      ch === "_" ||
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      (code >= 0x0370 && code <= 0x03FF) ||
      (code >= 0x0400 && code <= 0x04FF) ||
      code === 0x0401 || code === 0x0451 ||
      "ℝℤℕℚ∅∞".includes(ch)
    );
  }

  function isIdentPart(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return isIdentStart(ch) || (code >= 48 && code <= 57) || ch === "₀" || ch === "⁺";
  }

  function isDigit(ch) {
    if (!ch) return false;
    const c = ch.charCodeAt(0);
    return c >= 48 && c <= 57;
  }

  function tokenize(source) {
    const text = String(source || "").replace(/\r\n?/g, "\n");
    const rawLines = text.split("\n");
    const tokens = [];
    const indentStack = [0];
    let parenDepth = 0;

    for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
      const lineNo = lineIdx + 1;
      const line = rawLines[lineIdx];

      // Проверяем пустую строку или строку-комментарий
      let pos = 0;
      let indent = 0;
      while (pos < line.length && (line[pos] === " " || line[pos] === "\t")) {
        indent += line[pos] === "\t" ? 4 : 1;
        pos++;
      }
      if (pos >= line.length || line[pos] === "#") continue;

      // Обработка отступов только вне скобок
      if (parenDepth === 0) {
        const curIndent = indentStack[indentStack.length - 1];
        if (indent > curIndent) {
          indentStack.push(indent);
          tokens.push({ type: "INDENT", value: indent, line: lineNo });
        } else if (indent < curIndent) {
          while (indentStack.length > 1 && indentStack[indentStack.length - 1] > indent) {
            indentStack.pop();
            tokens.push({ type: "DEDENT", value: indent, line: lineNo });
          }
          if (indentStack[indentStack.length - 1] !== indent) {
            throw new SandboxSyntaxError(`Неверный отступ в строке ${lineNo}`, lineNo);
          }
        }
      }

      // Токенизация содержимого строки
      while (pos < line.length) {
        const ch = line[pos];
        if (ch === " " || ch === "\t") { pos++; continue; }
        if (ch === "#") break;

        // f-строки: f"..." или f'...'
        if ((ch === "f" || ch === "F") && (line[pos + 1] === '"' || line[pos + 1] === "'")) {
          const quote = line[pos + 1];
          pos += 2;
          let buf = "";
          let closed = false;
          while (pos < line.length) {
            const c = line[pos];
            if (c === "\\" && pos + 1 < line.length) {
              const nxt = line[pos + 1];
              buf += nxt === "n" ? "\n" : nxt === "t" ? "\t" : nxt;
              pos += 2;
              continue;
            }
            if (c === quote) { pos++; closed = true; break; }
            buf += c;
            pos++;
          }
          if (!closed) throw new SandboxSyntaxError(`Незакрытая f-строка в строке ${lineNo}`, lineNo);
          tokens.push({ type: "FSTRING", value: buf, line: lineNo });
          continue;
        }

        // Обычные строки "..." / '...'
        if (ch === '"' || ch === "'") {
          const quote = ch;
          pos++;
          let buf = "";
          let closed = false;
          while (pos < line.length) {
            const c = line[pos];
            if (c === "\\" && pos + 1 < line.length) {
              const nxt = line[pos + 1];
              buf += nxt === "n" ? "\n" : nxt === "t" ? "\t" : nxt === "r" ? "\r" : nxt;
              pos += 2;
              continue;
            }
            if (c === quote) { pos++; closed = true; break; }
            buf += c;
            pos++;
          }
          if (!closed) throw new SandboxSyntaxError(`Незакрытая строка в строке ${lineNo}`, lineNo);
          tokens.push({ type: "STRING", value: buf, line: lineNo });
          continue;
        }

        // Числа (целые, дробные, научная нотация)
        if (isDigit(ch) || (ch === "." && isDigit(line[pos + 1]))) {
          let start = pos;
          let hasDot = false;
          while (pos < line.length && isDigit(line[pos])) pos++;
          if (line[pos] === "." && !hasDot) {
            hasDot = true;
            pos++;
            while (pos < line.length && isDigit(line[pos])) pos++;
          }
          if ((line[pos] === "e" || line[pos] === "E") && (isDigit(line[pos + 1]) || ((line[pos + 1] === "+" || line[pos + 1] === "-") && isDigit(line[pos + 2])))) {
            pos++;
            if (line[pos] === "+" || line[pos] === "-") pos++;
            while (pos < line.length && isDigit(line[pos])) pos++;
          }
          const numStr = line.slice(start, pos);
          const val = Number(numStr);
          if (!Number.isFinite(val)) throw new SandboxSyntaxError(`Некорректное число "${numStr}"`, lineNo);
          tokens.push({ type: "NUMBER", value: val, line: lineNo });
          continue;
        }

        // Идентификаторы и ключевые слова
        if (isIdentStart(ch)) {
          let start = pos;
          while (pos < line.length && isIdentPart(line[pos])) pos++;
          const word = line.slice(start, pos);
          if (KEYWORDS.has(word)) {
            tokens.push({ type: "KW", value: word, line: lineNo });
          } else {
            tokens.push({ type: "IDENT", value: word, line: lineNo });
          }
          continue;
        }

        // Трёхсимвольные операторы
        const three = line.slice(pos, pos + 3);
        if (three === "//=" || three === "**=") {
          tokens.push({ type: "OP", value: three, line: lineNo });
          pos += 3;
          continue;
        }

        // Двухсимвольные операторы
        const two = line.slice(pos, pos + 2);
        if (two === "=>") { tokens.push({ type: "OP", value: "⇒", line: lineNo }); pos += 2; continue; }
        if (two === "<>") { tokens.push({ type: "OP", value: "!=", line: lineNo }); pos += 2; continue; }
        if (["==", "!=", "<=", ">=", "**", "//", "+=", "-=", "*=", "/=", "%="].includes(two)) {
          tokens.push({ type: "OP", value: two, line: lineNo });
          pos += 2;
          continue;
        }

        // Односимвольные операторы, скобки и математические Unicode-операторы
        if (ch === "≥") { tokens.push({ type: "OP", value: ">=", line: lineNo }); pos++; continue; }
        if (ch === "≤") { tokens.push({ type: "OP", value: "<=", line: lineNo }); pos++; continue; }
        if (ch === "≠" || ch === "≢") { tokens.push({ type: "OP", value: "!=", line: lineNo }); pos++; continue; }
        if (ch === "≈") { tokens.push({ type: "OP", value: "≈", line: lineNo }); pos++; continue; }
        if (ch === "≡") { tokens.push({ type: "OP", value: "==", line: lineNo }); pos++; continue; }
        if (ch === "−" || ch === "–") { tokens.push({ type: "OP", value: "-", line: lineNo }); pos++; continue; }
        if (ch === "×" || ch === "·") { tokens.push({ type: "OP", value: "*", line: lineNo }); pos++; continue; }
        if (ch === "÷" || ch === "∕") { tokens.push({ type: "OP", value: "/", line: lineNo }); pos++; continue; }
        if (ch === "^") { tokens.push({ type: "OP", value: "**", line: lineNo }); pos++; continue; }
        if (ch === "⇒" || ch === "→" || ch === "⟹") { tokens.push({ type: "OP", value: "⇒", line: lineNo }); pos++; continue; }
        if (ch === "←" || ch === "⟸") { tokens.push({ type: "OP", value: "←", line: lineNo }); pos++; continue; }
        if (ch === "↔" || ch === "⇔" || ch === "⟺") { tokens.push({ type: "OP", value: "↔", line: lineNo }); pos++; continue; }
        if (ch === "⊆" || ch === "⊂" || ch === "⊊") { tokens.push({ type: "OP", value: "⊆", line: lineNo }); pos++; continue; }
        if (ch === "⊇" || ch === "⊃" || ch === "⊋") { tokens.push({ type: "OP", value: "⊇", line: lineNo }); pos++; continue; }
        if (ch === "∧") { tokens.push({ type: "KW", value: "and", line: lineNo }); pos++; continue; }
        if (ch === "∨") { tokens.push({ type: "KW", value: "or", line: lineNo }); pos++; continue; }
        if (ch === "¬") { tokens.push({ type: "KW", value: "not", line: lineNo }); pos++; continue; }
        if (ch === "∈") { tokens.push({ type: "KW", value: "in", line: lineNo }); pos++; continue; }
        if (ch === "∉") {
          tokens.push({ type: "KW", value: "not", line: lineNo });
          tokens.push({ type: "KW", value: "in", line: lineNo });
          pos++;
          continue;
        }
        if ("+-*/%<>=:,.;()[]{}".includes(ch)) {
          if (ch === "(" || ch === "[" || ch === "{") parenDepth++;
          if (ch === ")" || ch === "]" || ch === "}") parenDepth = Math.max(0, parenDepth - 1);
          tokens.push({ type: "OP", value: ch, line: lineNo });
          pos++;
          continue;
        }

        throw new SandboxSyntaxError(`Неожиданный символ "${ch}" в строке ${lineNo}`, lineNo);
      }

      if (parenDepth === 0) {
        tokens.push({ type: "NEWLINE", value: "\n", line: lineNo });
      }
    }

    while (indentStack.length > 1) {
      indentStack.pop();
      tokens.push({ type: "DEDENT", value: 0, line: rawLines.length });
    }
    tokens.push({ type: "EOF", value: "", line: rawLines.length });
    return { tokens, rawLines };
  }

  /* =====================================================================
     2. ПАРСЕР PYTHON → AST
     ===================================================================== */
  function parseCode(source, options = {}) {
    const { tokens, rawLines } = tokenize(source);
    let idx = 0;
    let mathExprDepth = 0;

    function withMathExpr(fn) {
      mathExprDepth++;
      try { return fn(); } finally { mathExprDepth--; }
    }

    const peek = (off = 0) => tokens[Math.min(tokens.length - 1, idx + off)];
    const matchOp = (val) => peek().type === "OP" && peek().value === val;
    const matchKw = (val) => peek().type === "KW" && peek().value === val;

    function eat(type, val) {
      const t = peek();
      if (t.type !== type || (val !== undefined && t.value !== val)) {
        const expected = val !== undefined ? `"${val}"` : type;
        throw new SandboxSyntaxError(`Ожидалось ${expected}, но встречено "${t.value || t.type}" (строка ${t.line})`, t.line);
      }
      idx++;
      return t;
    }

    function skipNewlines() {
      while (peek().type === "NEWLINE") idx++;
    }

    function parseProgram() {
      const body = [];
      skipNewlines();
      while (peek().type !== "EOF") {
        const stmts = parseStatement();
        for (const s of stmts) body.push(s);
        skipNewlines();
      }
      return { type: "Program", body, rawLines };
    }

    function parseExpressionOnly() {
      skipNewlines();
      const expr = withMathExpr(() => parseExprOrTuple());
      skipNewlines();
      if (peek().type !== "EOF") {
        throw new SandboxSyntaxError(`Лишний токен "${peek().value || peek().type}" после выражения (строка ${peek().line})`, peek().line);
      }
      return {
        type: "Program",
        body: [{ type: "ExprStmt", expr, line: expr.line, rawLine: (rawLines[(expr.line || 1) - 1] || "").trim() }],
        rawLines,
        expressionOnly: true
      };
    }

    function parseSuite() {
      eat("OP", ":");
      if (peek().type === "NEWLINE") {
        skipNewlines();
        eat("INDENT");
        const body = [];
        skipNewlines();
        while (peek().type !== "DEDENT" && peek().type !== "EOF") {
          const stmts = parseStatement();
          for (const s of stmts) body.push(s);
          skipNewlines();
        }
        if (peek().type === "DEDENT") idx++;
        return body;
      }
      // Однострочный блок: if x > 0: y = 1
      const stmts = parseSimpleStmtList();
      if (peek().type === "NEWLINE") idx++;
      return stmts;
    }

    function parseStatement() {
      if (matchKw("if")) return [parseIf()];
      if (matchKw("for")) return [parseFor()];
      if (matchKw("while")) return [parseWhile()];
      if (matchKw("def")) return [parseDef()];
      const list = parseSimpleStmtList();
      if (peek().type === "NEWLINE") idx++;
      return list;
    }

    function parseSimpleStmtList() {
      const list = [parseSimpleStmt()];
      while (matchOp(";")) {
        idx++;
        if (peek().type === "NEWLINE" || peek().type === "EOF") break;
        list.push(parseSimpleStmt());
      }
      return list;
    }

    function parseSimpleStmt() {
      const t = peek();
      const line = t.line;
      const rawLine = (rawLines[line - 1] || "").trim();

      if (matchKw("pass")) { idx++; return { type: "Pass", line, rawLine }; }
      if (matchKw("break")) { idx++; return { type: "Break", line, rawLine }; }
      if (matchKw("continue")) { idx++; return { type: "Continue", line, rawLine }; }
      if (matchKw("return")) {
        idx++;
        let value = null;
        if (peek().type !== "NEWLINE" && peek().type !== "EOF" && !matchOp(";")) {
          value = withMathExpr(() => parseExprOrTuple());
        }
        return { type: "Return", value, line, rawLine };
      }
      if (matchKw("import")) return parseImport(line, rawLine);
      if (matchKw("from")) return parseImportFrom(line, rawLine);

      // Выражение, присваивание или составное присваивание (+= и т.д.)
      const left = parseExprOrTuple();
      if (matchOp("=")) {
        idx++;
        const value = withMathExpr(() => parseExprOrTuple());
        return { type: "Assign", target: left, value, line, rawLine };
      }
      const augOps = ["+=", "-=", "*=", "/=", "//=", "%=", "**="];
      if (peek().type === "OP" && augOps.includes(peek().value)) {
        const op = peek().value.slice(0, -1);
        idx++;
        const value = withMathExpr(() => parseExpr());
        return { type: "AugAssign", target: left, op, value, line, rawLine };
      }
      return { type: "ExprStmt", expr: left, line, rawLine };
    }

    function parseImport(line, rawLine) {
      eat("KW", "import");
      const names = [];
      do {
        const mod = parseDottedName();
        let alias = mod.split(".")[0];
        if (matchKw("as")) {
          idx++;
          alias = eat("IDENT").value;
        }
        names.push({ module: mod, alias });
      } while (matchOp(",") && (idx++, true));
      return { type: "Import", names, line, rawLine };
    }

    function parseImportFrom(line, rawLine) {
      eat("KW", "from");
      const mod = parseDottedName();
      eat("KW", "import");
      const names = [];
      if (matchOp("*")) {
        idx++;
        names.push({ name: "*", alias: "*" });
      } else {
        const hasParen = matchOp("(");
        if (hasParen) idx++;
        while (true) {
          const n = eat("IDENT").value;
          let alias = n;
          if (matchKw("as")) { idx++; alias = eat("IDENT").value; }
          names.push({ name: n, alias });
          if (matchOp(",")) { idx++; if (hasParen && matchOp(")")) break; }
          else break;
        }
        if (hasParen) eat("OP", ")");
      }
      return { type: "ImportFrom", module: mod, names, line, rawLine };
    }

    function parseDottedName() {
      let name = eat("IDENT").value;
      while (matchOp(".")) { idx++; name += "." + eat("IDENT").value; }
      return name;
    }

    function parseIf() {
      const line = eat("KW", "if").line;
      const test = withMathExpr(() => parseExpr());
      const body = parseSuite();
      const elifs = [];
      skipNewlines();
      while (matchKw("elif")) {
        const elLine = idx && peek().line;
        idx++;
        const elTest = withMathExpr(() => parseExpr());
        const elBody = parseSuite();
        elifs.push({ test: elTest, body: elBody, line: elLine });
        skipNewlines();
      }
      let orelse = [];
      if (matchKw("else")) {
        idx++;
        orelse = parseSuite();
      }
      return { type: "If", test, body, elifs, orelse, line };
    }

    function parseFor() {
      const line = eat("KW", "for").line;
      const targets = [eat("IDENT").value];
      while (matchOp(",")) {
        idx++;
        targets.push(eat("IDENT").value);
      }
      eat("KW", "in");
      const iter = withMathExpr(() => parseExpr());
      const body = parseSuite();
      return { type: "For", targets, iter, body, line };
    }

    function parseWhile() {
      const line = eat("KW", "while").line;
      const test = withMathExpr(() => parseExpr());
      const body = parseSuite();
      return { type: "While", test, body, line };
    }

    function parseDef() {
      const line = eat("KW", "def").line;
      const name = eat("IDENT").value;
      eat("OP", "(");
      const params = [];
      while (!matchOp(")") && peek().type !== "EOF") {
        const pName = eat("IDENT").value;
        let defVal = null;
        if (matchOp("=")) { idx++; defVal = withMathExpr(() => parseExpr()); }
        params.push({ name: pName, defaultValue: defVal });
        if (matchOp(",")) idx++;
        else break;
      }
      eat("OP", ")");
      const body = parseSuite();
      return { type: "Def", name, params, body, line };
    }

    function parseExprOrTuple() {
      const first = parseExpr();
      if (!matchOp(",")) return first;
      const items = [first];
      while (matchOp(",")) {
        idx++;
        if (peek().type === "NEWLINE" || peek().type === "EOF" || matchOp("=") || matchOp(")") || matchOp("]")) break;
        items.push(parseExpr());
      }
      return { type: "Tuple", items, line: first.line };
    }

    function parseExpr() {
      if (matchKw("lambda")) {
        const line = peek().line;
        idx++;
        const params = [];
        if (!matchOp(":")) {
          while (peek().type !== "EOF") {
            const pName = eat("IDENT").value;
            let defVal = null;
            if (matchOp("=")) { idx++; defVal = withMathExpr(() => parseExpr()); }
            params.push({ name: pName, defaultValue: defVal });
            if (matchOp(",")) idx++;
            else break;
          }
        }
        eat("OP", ":");
        const body = withMathExpr(() => parseExpr());
        return { type: "Lambda", params, body, line };
      }
      const expr = parseImpl();
      if (matchKw("if")) {
        const line = peek().line;
        idx++;
        const test = parseImpl();
        eat("KW", "else");
        const orelse = withMathExpr(() => parseExpr());
        return { type: "Ternary", test, body: expr, orelse, line };
      }
      return expr;
    }

    function parseImpl() {
      let left = parseOr();
      while (matchOp("⇒") || matchOp("←") || matchOp("↔")) {
        const tok = peek();
        idx++;
        const right = parseImpl();
        const op = tok.value === "⇒" ? "impl" : tok.value === "←" ? "conv_impl" : "equiv";
        left = { type: "BinOp", op, left, right, line: tok.line };
      }
      return left;
    }

    function parseOr() {
      let left = parseAnd();
      while (matchKw("or")) {
        const line = peek().line;
        idx++;
        left = { type: "BoolOp", op: "or", left, right: parseAnd(), line };
      }
      return left;
    }

    function parseAnd() {
      let left = parseNot();
      while (matchKw("and")) {
        const line = peek().line;
        idx++;
        left = { type: "BoolOp", op: "and", left, right: parseNot(), line };
      }
      return left;
    }

    function parseNot() {
      if (matchKw("not")) {
        const line = peek().line;
        idx++;
        return { type: "UnaryOp", op: "not", arg: parseNot(), line };
      }
      return parseCompare();
    }

    function parseCompare() {
      let left = parseAdd();
      const ops = [];
      const comparators = [];
      while (true) {
        const t = peek();
        if (t.type === "OP" && (["==", "!=", "≈", "<", "<=", ">", ">=", "⊆", "⊇"].includes(t.value) || (t.value === "=" && mathExprDepth > 0))) {
          ops.push(t.value === "=" ? "==" : t.value); idx++; comparators.push(parseAdd()); continue;
        }
        if (matchKw("in")) { ops.push("in"); idx++; comparators.push(parseAdd()); continue; }
        if (matchKw("not") && peek(1).type === "KW" && peek(1).value === "in") {
          ops.push("not in"); idx += 2; comparators.push(parseAdd()); continue;
        }
        if (matchKw("is")) {
          idx++;
          if (matchKw("not")) { idx++; ops.push("is not"); }
          else ops.push("is");
          comparators.push(parseAdd());
          continue;
        }
        break;
      }
      if (!ops.length) return left;
      return { type: "Compare", left, ops, comparators, line: left.line };
    }

    function parseAdd() {
      let left = parseMul();
      while (matchOp("+") || matchOp("-")) {
        const op = peek().value, line = peek().line;
        idx++;
        left = { type: "BinOp", op, left, right: parseMul(), line };
      }
      return left;
    }

    function parseMul() {
      let left = parseUnary();
      while (matchOp("*") || matchOp("/") || matchOp("//") || matchOp("%")) {
        const op = peek().value, line = peek().line;
        idx++;
        left = { type: "BinOp", op, left, right: parseUnary(), line };
      }
      return left;
    }

    function parseUnary() {
      if (matchOp("-") || matchOp("+")) {
        const op = peek().value, line = peek().line;
        idx++;
        return { type: "UnaryOp", op, arg: parseUnary(), line };
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePostfix();
      if (matchOp("**")) {
        const line = peek().line;
        idx++;
        return { type: "BinOp", op: "**", left: base, right: parseUnary(), line };
      }
      return base;
    }

    function parsePostfix() {
      let node = parseAtom();
      while (true) {
        if (matchOp(".")) {
          const line = peek().line;
          idx++;
          const attr = eat("IDENT").value;
          node = { type: "Attr", obj: node, attr, line };
          continue;
        }
        if (matchOp("(")) {
          const line = peek().line;
          idx++;
          const args = [];
          const kwargs = [];
          while (!matchOp(")") && peek().type !== "EOF") {
            if (peek().type === "IDENT" && peek(1).type === "OP" && peek(1).value === "=") {
              const k = eat("IDENT").value;
              idx++;
              kwargs.push({ key: k, value: withMathExpr(() => parseExpr()) });
            } else {
              const argExpr = withMathExpr(() => parseExpr());
              if (matchKw("for")) {
                const genLine = argExpr.line;
                idx++;
                const target = eat("IDENT").value;
                eat("KW", "in");
                const iter = withMathExpr(() => parseImpl());
                let cond = null;
                if (matchKw("if")) { idx++; cond = withMathExpr(() => parseExpr()); }
                args.push({ type: "ListComp", expr: argExpr, target, iter, cond, line: genLine });
              } else {
                args.push(argExpr);
              }
            }
            if (matchOp(",")) idx++;
            else break;
          }
          eat("OP", ")");
          node = { type: "Call", callee: node, args, kwargs, line };
          continue;
        }
        if (matchOp("[")) {
          const line = peek().line;
          idx++;
          let start = null, stop = null, step = null, isSlice = false;
          if (!matchOp(":")) start = withMathExpr(() => parseExpr());
          if (matchOp(":")) {
            isSlice = true;
            idx++;
            if (!matchOp(":") && !matchOp("]")) stop = withMathExpr(() => parseExpr());
            if (matchOp(":")) {
              idx++;
              if (!matchOp("]")) step = withMathExpr(() => parseExpr());
            }
          }
          eat("OP", "]");
          node = isSlice
            ? { type: "Slice", obj: node, start, stop, step, line }
            : { type: "Index", obj: node, index: start, line };
          continue;
        }
        break;
      }
      return node;
    }

    function parseAtom() {
      const t = peek();
      if (t.type === "NUMBER") { idx++; return { type: "Literal", value: t.value, line: t.line }; }
      if (t.type === "STRING") { idx++; return { type: "Literal", value: t.value, line: t.line }; }
      if (t.type === "FSTRING") { idx++; return { type: "FString", template: t.value, line: t.line }; }
      if (t.type === "KW" && t.value === "True") { idx++; return { type: "Literal", value: true, line: t.line }; }
      if (t.type === "KW" && t.value === "False") { idx++; return { type: "Literal", value: false, line: t.line }; }
      if (t.type === "KW" && t.value === "None") { idx++; return { type: "Literal", value: null, line: t.line }; }
      if (t.type === "IDENT") { idx++; return { type: "Name", id: t.value, line: t.line }; }

      if (matchOp("(")) {
        const line = t.line;
        idx++;
        if (matchOp(")")) { idx++; return { type: "Tuple", items: [], line }; }
        const first = withMathExpr(() => parseExpr());
        if (matchKw("for")) {
          idx++;
          const target = eat("IDENT").value;
          eat("KW", "in");
          const iter = withMathExpr(() => parseImpl());
          let cond = null;
          if (matchKw("if")) { idx++; cond = withMathExpr(() => parseExpr()); }
          eat("OP", ")");
          return { type: "ListComp", expr: first, target, iter, cond, line };
        }
        if (matchOp(",")) {
          const items = [first];
          while (matchOp(",")) {
            idx++;
            if (matchOp(")")) break;
            items.push(withMathExpr(() => parseExpr()));
          }
          eat("OP", ")");
          return { type: "Tuple", items, line };
        }
        eat("OP", ")");
        return first;
      }

      if (matchOp("[")) {
        const line = t.line;
        idx++;
        if (matchOp("]")) { idx++; return { type: "List", items: [], line }; }
        const first = withMathExpr(() => parseExpr());
        if (matchKw("for")) {
          idx++;
          const target = eat("IDENT").value;
          eat("KW", "in");
          const iter = withMathExpr(() => parseImpl());
          let cond = null;
          if (matchKw("if")) { idx++; cond = withMathExpr(() => parseExpr()); }
          eat("OP", "]");
          return { type: "ListComp", expr: first, target, iter, cond, line };
        }
        const items = [first];
        while (matchOp(",")) {
          idx++;
          if (matchOp("]")) break;
          items.push(withMathExpr(() => parseExpr()));
        }
        eat("OP", "]");
        return { type: "List", items, line };
      }

      if (matchOp("{")) {
        const line = t.line;
        idx++;
        const entries = [];
        while (!matchOp("}") && peek().type !== "EOF") {
          const key = withMathExpr(() => parseExpr());
          eat("OP", ":");
          const val = withMathExpr(() => parseExpr());
          entries.push({ key, value: val });
          if (matchOp(",")) idx++;
          else break;
        }
        eat("OP", "}");
        return { type: "Dict", entries, line };
      }

      throw new SandboxSyntaxError(`Неожиданный токен "${t.value || t.type}" в строке ${t.line}`, t.line);
    }

    return options.expression ? parseExpressionOnly() : parseProgram();
  }

  /* =====================================================================
     3. СТАТИЧЕСКАЯ ВАЛИДАЦИЯ БЕЗОПАСНОСТИ AST (ДО ЗАПУСКА!)
     ===================================================================== */
  function walkAst(node, fn) {
    if (!node || typeof node !== "object") return;
    fn(node);
    for (const key of Object.keys(node)) {
      if (key === "rawLines" || key === "rawLine") continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === "object") walkAst(item, fn);
        }
      } else if (val && typeof val === "object" && val.type) {
        walkAst(val, fn);
      }
    }
  }

  function validateCode(source, options = {}) {
    const errors = [];
    const warnings = [];
    const trimmed = String(source || "").trim();
    if (!trimmed) {
      return { ok: true, empty: true, errors, warnings, ast: null };
    }

    let ast = null;
    try {
      ast = parseCode(source, options);
    } catch (err) {
      errors.push({ line: err.line || 1, msg: err.message });
      return { ok: false, empty: false, errors, warnings, ast: null };
    }

    let consumerShares = [];

    walkAst(ast, (node) => {
      if (node.type === "Import") {
        for (const item of node.names) {
          const root = item.module.split(".")[0];
          if (!ALLOWED_IMPORTS.has(root)) {
            errors.push({
              line: node.line,
              msg: `Запрещённый системный импорт «import ${item.module}» (в песочнице разрешены: scs_sim, quantors, math, random, statistics, numpy).`
            });
          }
        }
      }
      if (node.type === "ImportFrom") {
        const root = node.module.split(".")[0];
        if (!ALLOWED_IMPORTS.has(root)) {
          errors.push({
            line: node.line,
            msg: `Запрещённый импорт «from ${node.module} import ...» (разрешены: scs_sim, quantors, math, random, statistics, numpy).`
          });
        }
      }
      if (node.type === "Name" && FORBIDDEN_NAMES.has(node.id)) {
        errors.push({
          line: node.line,
          msg: `Опасный идентификатор «${node.id}» заблокирован песочницей.`
        });
      }
      if (node.type === "Attr") {
        if (FORBIDDEN_ATTRS.has(node.attr) || node.attr.startsWith("__")) {
          errors.push({
            line: node.line,
            msg: `Доступ к служебному атрибуту «.${node.attr}» запрещён политикой песочницы.`
          });
        }
      }
      if (node.type === "While" && node.test?.type === "Literal" && node.test.value === true) {
        let hasBreak = false;
        walkAst({ body: node.body }, (sub) => { if (sub.type === "Break" || sub.type === "Return") hasBreak = true; });
        if (!hasBreak) {
          warnings.push({
            line: node.line,
            msg: `Цикл «while True:» без break/return — песочница остановит его по лимиту операций.`
          });
        }
      }
      if (node.type === "Call" && node.callee?.type === "Name" && node.callee.id === "range") {
        const arg0 = node.args[0];
        if (arg0?.type === "Literal" && typeof arg0.value === "number" && arg0.value > 50000) {
          warnings.push({
            line: node.line,
            msg: `Очень большой цикл range(${arg0.value}) — возможен лимит операций песочницы (макс. 250 000 оп.).`
          });
        }
      }
      if (node.type === "Call" && node.callee?.type === "Name" && node.callee.id === "ConsumerClass") {
        const shareKw = (node.kwargs || []).find(k => k.key === "share");
        const shareNode = shareKw ? shareKw.value : node.args[1];
        if (shareNode?.type === "Literal" && typeof shareNode.value === "number") {
          consumerShares.push(shareNode.value);
        }
      }
    });

    if (consumerShares.length >= 2) {
      const sum = consumerShares.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 1) > 0.02) {
        warnings.push({
          line: 1,
          msg: `Сумма долей ConsumerClass равна ${sum.toFixed(2)} (рекомендуется 1.00; при расчёте доли нормируются автоматически).`
        });
      }
    }

    return { ok: errors.length === 0, empty: false, errors, warnings, ast };
  }

  /* =====================================================================
     4. БЕЗОПАСНЫЕ ОБЪЕКТЫ SDK (Grid, Agent, ConsumerClass, Firm, optimize)
     ===================================================================== */
  function createPrng(seed) {
    let s = (Number(seed) >>> 0) || 123456789;
    return () => {
      s = (1664525 * s + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function parseBSRuleLocal(ruleStr) {
    const m = String(ruleStr || "B3/S23").toUpperCase().match(/B([0-8]*)\s*\/\s*S([0-8]*)/);
    const birth = new Set((m ? m[1] : "3").split("").map(Number));
    const survive = new Set((m ? m[2] : "23").split("").map(Number));
    return { birth, survive };
  }

  function makeSafeGrid(w, h, pattern, density, seed) {
    const E = global.SCSSimsEngine;
    const width = Math.max(6, Math.min(90, Math.round(Number(w) || 44)));
    const height = Math.max(6, Math.min(70, Math.round(Number(h) || 30)));
    const pat = String(pattern || "empty");
    const dens = Number(density ?? 28);
    const sd = Number(seed ?? 42);

    let data;
    if (E && typeof E.buildInitialGrid === "function") {
      data = E.buildInitialGrid({
        model: pat === "forest" ? "forest" : (pat === "center" ? "diffusion" : "life"),
        width, height,
        params: { pattern: pat, density: dens, seed: sd, treeDensity: dens }
      }, null);
    } else {
      data = new Float32Array(width * height);
    }

    const rng = createPrng(sd + 77);
    const obj = Object.create(null);
    obj.__scsType = "Grid";
    obj.width = width;
    obj.height = height;
    obj._data = data;

    obj.get = (x, y) => {
      const xi = Math.floor(Number(x)), yi = Math.floor(Number(y));
      if (xi < 0 || xi >= width || yi < 0 || yi >= height) return 0;
      return obj._data[yi * width + xi];
    };
    obj.set = (x, y, v) => {
      const xi = Math.floor(Number(x)), yi = Math.floor(Number(y));
      if (xi >= 0 && xi < width && yi >= 0 && yi < height) {
        obj._data[yi * width + xi] = Number(v) || 0;
      }
      return null;
    };
    obj.count_active = (thr = 0.25) => {
      let c = 0;
      for (let i = 0; i < obj._data.length; i++) if (obj._data[i] > thr) c++;
      return c;
    };
    obj.density = (thr = 0.25) => Number(((obj.count_active(thr) / obj._data.length) * 100).toFixed(2));
    obj.step_life = (rule = "B3/S23", wrap = true) => {
      const { birth, survive } = parseBSRuleLocal(rule);
      const next = new Float32Array(width * height);
      const cur = obj._data;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let n = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              let nx = x + dx, ny = y + dy;
              if (wrap) { nx = (nx + width) % width; ny = (ny + height) % height; }
              else if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
              if (cur[ny * width + nx] > 0.5) n++;
            }
          }
          const alive = cur[y * width + x] > 0.5;
          next[y * width + x] = (alive ? survive.has(n) : birth.has(n)) ? 1 : 0;
        }
      }
      obj._data = next;
      return obj.count_active(0.5);
    };
    obj.step_diffuse = (rate = 0.22, decay = 0.01) => {
      const r = Math.max(0.01, Math.min(0.45, Number(rate)));
      const d = Math.max(0, Math.min(0.3, Number(decay)));
      const next = new Float32Array(width * height);
      const cur = obj._data;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const c = cur[y * width + x];
          const up = cur[Math.max(0, y - 1) * width + x];
          const dn = cur[Math.min(height - 1, y + 1) * width + x];
          const lf = cur[y * width + Math.max(0, x - 1)];
          const rt = cur[y * width + Math.min(width - 1, x + 1)];
          const lap = (up + dn + lf + rt) / 4 - c;
          next[y * width + x] = Math.max(0, Math.min(1, (c + r * 4 * lap) * (1 - d)));
        }
      }
      obj._data = next;
      let sum = 0;
      for (let i = 0; i < next.length; i++) sum += next[i];
      return Number(((sum / next.length) * 100).toFixed(2));
    };
    obj.step_forest = (pGrow = 0.015, pFire = 0.002) => {
      const pg = Number(pGrow), pf = Number(pFire);
      const next = new Float32Array(width * height);
      const cur = obj._data;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const v = cur[y * width + x];
          if (v === 2) { next[y * width + x] = 0; continue; }
          if (v === 1) {
            let burning = false;
            for (let dy = -1; dy <= 1 && !burning; dy++) {
              for (let dx = -1; dx <= 1 && !burning; dx++) {
                if (!dx && !dy) continue;
                const nx = x + dx, ny = y + dy;
                if (nx >= 0 && nx < width && ny >= 0 && ny < height && cur[ny * width + nx] === 2) burning = true;
              }
            }
            next[y * width + x] = (burning || rng() < pf) ? 2 : 1;
          } else {
            next[y * width + x] = rng() < pg ? 1 : 0;
          }
        }
      }
      obj._data = next;
      return obj.count_active(0.5);
    };
    return obj;
  }

  /* =====================================================================
     5. БЕЗОПАСНЫЙ TREE-WALKING ИНТЕРПРЕТАТОР AST
     ===================================================================== */
  function isTruthy(v) {
    if (v === null || v === undefined || v === false || v === 0 || v === "") return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === "object" && v.__scsDict) return Object.keys(v.map).length > 0;
    return true;
  }

  function approxEqual(a, b, tol = 1e-3) {
    const x = Number(a), y = Number(b);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const scale = Math.max(1, Math.abs(x), Math.abs(y));
    return Math.abs(x - y) <= tol * scale;
  }

  /* === Символьные константы (буквы без заданного значения) === */
  function isSymbolic(v) { return Boolean(v && v.__scsType === "Sym"); }
  function makeSymbolic(expr, prec = 5) {
    return {
      __scsType: "Sym", __scsSym: true,
      expr: String(expr), prec,
      toString() { return this.expr; },
      valueOf() { return NaN; }
    };
  }
  function symNumText(n) {
    const x = Number(n);
    if (!Number.isFinite(x)) return String(n);
    return Number.isInteger(x) ? String(x) : String(Number(x.toPrecision(12)));
  }
  function symOperand(v, parentPrec = 0, strict = false) {
    if (isSymbolic(v)) {
      const p = v.prec ?? 5;
      return (p < parentPrec || (strict && p === parentPrec)) ? `(${v.expr})` : v.expr;
    }
    return symNumText(v);
  }
  function symAddLocal(a, b) {
    if (!isSymbolic(a) && !isSymbolic(b)) return Number(a) + Number(b);
    if (!isSymbolic(a) && Number(a) === 0) return b;
    if (!isSymbolic(b) && Number(b) === 0) return a;
    return makeSymbolic(`${symOperand(a, 1)} + ${symOperand(b, 1)}`, 1);
  }
  function symSubLocal(a, b) {
    if (!isSymbolic(a) && !isSymbolic(b)) return Number(a) - Number(b);
    if (!isSymbolic(b) && Number(b) === 0) return a;
    if (!isSymbolic(a) && Number(a) === 0) return symNegLocal(b);
    return makeSymbolic(`${symOperand(a, 1)} - ${symOperand(b, 1, true)}`, 1);
  }
  function symMulLocal(a, b) {
    if (!isSymbolic(a) && !isSymbolic(b)) return Number(a) * Number(b);
    if ((!isSymbolic(a) && Number(a) === 0) || (!isSymbolic(b) && Number(b) === 0)) return 0;
    if (!isSymbolic(a) && Number(a) === 1) return b;
    if (!isSymbolic(b) && Number(b) === 1) return a;
    if (!isSymbolic(a) && Number(a) === -1) return symNegLocal(b);
    if (!isSymbolic(b) && Number(b) === -1) return symNegLocal(a);
    return makeSymbolic(`${symOperand(a, 2)} * ${symOperand(b, 2)}`, 2);
  }
  function symDivLocal(a, b) {
    if (!isSymbolic(a) && !isSymbolic(b)) return Number(a) / Number(b);
    if (!isSymbolic(a) && Number(a) === 0) return 0;
    if (!isSymbolic(b) && Number(b) === 1) return a;
    return makeSymbolic(`${symOperand(a, 2)} / ${symOperand(b, 2, true)}`, 2);
  }
  function symPowLocal(a, b) {
    if (!isSymbolic(a) && !isSymbolic(b)) return Math.pow(Number(a), Number(b));
    if (!isSymbolic(b) && Number(b) === 1) return a;
    if (!isSymbolic(b) && Number(b) === 0) return 1;
    return makeSymbolic(`${symOperand(a, 3)} ** ${symOperand(b, 3, true)}`, 3);
  }
  function symNegLocal(a) {
    if (!isSymbolic(a)) return -Number(a);
    return makeSymbolic(`-${symOperand(a, 4, true)}`, 4);
  }
  function symFuncLocal(name, args) {
    return makeSymbolic(`${name}(${args.map(v => symOperand(v, 0)).join(", ")})`, 5);
  }
  function isConstantLetter(name) {
    return /^[A-Za-z\u0370-\u03FF]$/u.test(String(name || ""));
  }

  function makeDict(entries = []) {
    const map = Object.create(null);
    for (const [k, v] of entries) map[String(k)] = v;
    return { __scsDict: true, map };
  }

  function formatValue(v) {
    if (v === null || v === undefined) return "None";
    if (isSymbolic(v)) return v.expr;
    if (typeof v === "boolean") return v ? "True" : "False";
    if (typeof v === "number") {
      if (v === Infinity) return "+∞";
      if (v === -Infinity) return "-∞";
      return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(6)));
    }
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return "[" + v.slice(0, 24).map(formatValue).join(", ") + (v.length > 24 ? ", ..." : "") + "]";
    if (typeof v === "object") {
      if (v.__scsDict) {
        const ks = Object.keys(v.map).slice(0, 12);
        return "{" + ks.map(k => `"${k}": ${formatValue(v.map[k])}`).join(", ") + "}";
      }
      if (v.__scsType === "MathSet") {
        return v.label || "MathSet";
      }
      if (v.__scsType) {
        return `${v.__scsType}(${v.name || v.state || `${v.width}x${v.height}`})`;
      }
    }
    return String(v);
  }

  function runCode(source, options = {}) {
    const t0 = performance.now();
    const maxOps = options.maxOps || 250000;
    const maxMs = options.maxMs || 2500;
    const upstreamOutput = options.upstreamOutput || null;
    const simName = options.simName || "Симуляция";

    const val = validateCode(source);
    if (val.empty) {
      return {
        status: "ok",
        empty: true,
        render_mode: "visual",
        warning: null,
        primaryVisual: "empty",
        elapsedMs: 0,
        opsUsed: 0,
        series: {},
        kpis: [],
        logs: [],
        sceneFrames: [],
        gridFrames: [],
        gridWidth: 0,
        gridHeight: 0,
        econData: null,
        econModel: null,
        asciiFinal: "(Пустой холст — перетащите блоки или напишите код Python)",
        summaryText: "Холст пуст. Перетащите блоки из палитры слева или напишите код Python справа и нажмите «Запустить».",
        finalGrid: null,
        stats: { stepsRun: 0, elapsedMs: 0, finalActive: 0, finalDensityPct: 0, peakStep: 0, peakValue: 0, clustersCount: 0 }
      };
    }

    if (!val.ok) {
      const first = val.errors[0];
      return {
        status: "error",
        error: first.msg,
        errorLine: first.line,
        errors: val.errors,
        warnings: val.warnings,
        render_mode: "text_only",
        primaryVisual: "text",
        elapsedMs: Number((performance.now() - t0).toFixed(1)),
        opsUsed: 0,
        series: {},
        kpis: [],
        logs: [`Ошибка (стр. ${first.line}): ${first.msg}`],
        sceneFrames: [],
        gridFrames: [],
        gridWidth: 0,
        gridHeight: 0,
        econData: null,
        econModel: null,
        asciiFinal: "",
        summaryText: `ОШИБКА ПРОВЕРКИ БЕЗОПАСНОСТИ / СИНТАКСИСА (строка ${first.line}):\n${first.msg}`,
        finalGrid: null,
        stats: { stepsRun: 0, elapsedMs: 0, finalActive: 0, finalDensityPct: 0, peakStep: 0, peakValue: 0, clustersCount: 0 }
      };
    }

    // Сборщики вывода пользовательской симуляции
    const logs = [];
    const kpiMap = new Map();
    const series = Object.create(null);
    const bars = [];
    let totalPlotPoints = 0;
    const gridFrames = [];
    let gridWidth = 0, gridHeight = 0, gridKind = "life";
    let sceneCurrent = [];
    const sceneFrames = [];
    let econResult = null;
    let econModel = null;
    let degradedReason = null;

    let rng = () => Math.random();
    let ops = 0;
    let callDepth = 0;

    function tick(line) {
      ops++;
      if (ops > maxOps) {
        throw new SandboxRuntimeError(`Превышен лимит операций песочницы (${maxOps.toLocaleString("ru-RU")} оп.) — проверьте условия циклов.`, line);
      }
      if ((ops & 1023) === 0 && performance.now() - t0 > maxMs) {
        throw new SandboxRuntimeError(`Превышен таймаут выполнения песочницы (${maxMs} мс).`, line);
      }
    }

    // Безопасный SDK для пользовательского кода
    const fnPlot = (name, yVal, xVal) => {
      const key = String(name || "Серия");
      const y = Number(yVal);
      if (!Number.isFinite(y)) return null;
      if (!series[key]) series[key] = [];
      totalPlotPoints++;
      if (totalPlotPoints > DEGRADATION.maxVisualPlotPoints) {
        degradedReason = `Слишком много точек графика (${totalPlotPoints.toLocaleString("ru-RU")}). Автоматически включён текстовый режим (text_only).`;
        // Децимация для защиты памяти браузера
        if (series[key].length < 4000 && totalPlotPoints % 5 === 0) {
          series[key].push({ x: xVal !== undefined && xVal !== null ? Number(xVal) : series[key].length, y });
        }
        return null;
      }
      series[key].push({ x: xVal !== undefined && xVal !== null ? Number(xVal) : series[key].length, y });
      return null;
    };

    const fnKpi = (label, value) => {
      const key = String(label || "Метрика");
      const display = typeof value === "number"
        ? (Number.isInteger(value) ? String(value) : Number(value.toFixed(4)).toString())
        : formatValue(value);
      kpiMap.set(key, display);
      return null;
    };

    const fnPrint = (...args) => {
      const line = args.map(formatValue).join(" ");
      if (logs.length < 2000) logs.push(line);
      else if (logs.length === 2000) {
        logs.push("... (вывод лога ограничен 2 000 строками)");
        degradedReason = degradedReason || "Слишком длинный консольный вывод (> 2 000 строк).";
      }
      return null;
    };

    const fnShow = (label, value) => {
      const key = String(label || "Ответ");
      fnKpi(key, value);
      fnPrint(`${key} = ${formatValue(value)}`);
      return value;
    };

    const fnCheck = (label, cond) => {
      const key = String(label || "Проверка");
      const ok = isTruthy(cond);
      const text = ok ? "Да (True)" : "Нет (False)";
      fnKpi(key, text);
      fnPrint(`${key}: ${text}`);
      return ok;
    };

    const fnShowSet = (label, dom, line) => {
      const SQ = requireQuantors(line);
      const ms = SQ.toMathSet(dom);
      const card = SQ.cardinality(ms);
      const samples = ms.toArray().slice(0, 6).map(formatValue).join(", ");
      const key = String(label || "Множество");
      fnKpi(`${key} (|${key}|)`, card);
      fnPrint(`${key} = ${ms.label} | мощность: ${card}${samples ? ` | примеры: [${samples}${ms.toArray().length > 6 ? ", ..." : ""}]` : ""}`);
      return ms;
    };

    const fnBar = (label, value, color = "") => {
      const y = Number(value);
      if (!Number.isFinite(y)) return null;
      if (bars.length < 60) {
        bars.push({ label: String(label || `Эл. ${bars.length + 1}`), value: y, color: String(color || "") });
      }
      return y;
    };

    const fnPlotSeries = (name, data, line) => {
      const arr = Array.isArray(data)
        ? data
        : (data && data.__scsType === "MathSet" ? data.toArray() : null);
      if (!arr) throw new SandboxRuntimeError("plot_series() ожидает список или множество", line);
      for (let i = 0; i < arr.length; i++) {
        const y = Number(arr[i]);
        if (Number.isFinite(y)) fnPlot(name, y, i);
      }
      return null;
    };

    const fnPlotFunc = (name, fn, loOrSet = 0, hi = 10, steps = 60, line = 1) => {
      if (!isCallable(fn)) throw new SandboxRuntimeError("plot_func() ожидает функцию (например, lambda x: x**2)", line);
      const key = String(name || "f(x)");
      if (loOrSet && loOrSet.__scsType === "MathSet") {
        const pts = loOrSet.toArray();
        for (let i = 0; i < pts.length; i++) {
          tick(line);
          const x = Number(pts[i]);
          if (!Number.isFinite(x)) continue;
          const y = Number(callValue(fn, [x], Object.create(null), line));
          if (Number.isFinite(y)) fnPlot(key, y, x);
        }
        return null;
      }
      const a = Number(loOrSet), b = Number(hi);
      const n = Math.max(4, Math.min(400, Math.round(Number(steps) || 60)));
      for (let i = 0; i <= n; i++) {
        tick(line);
        const x = a + ((b - a) * i) / n;
        const y = Number(callValue(fn, [x], Object.create(null), line));
        if (Number.isFinite(y)) fnPlot(key, y, x);
      }
      return null;
    };

    const fnTableRow = (...args) => {
      if (!args.length) return null;
      fnPrint("| " + args.map(formatValue).join(" | ") + " |");
      return null;
    };

    const fnHeading = (title) => {
      fnPrint(`\n--- ${String(title || "Раздел")} ---`);
      return null;
    };

    const fnClearScene = () => { sceneCurrent = []; return null; };
    const fnDrawPoint = (x, y, color = "#6366f1", r = 5, label = "") => {
      if (sceneCurrent.length < 2500) {
        sceneCurrent.push({ kind: "point", x: Number(x) || 0, y: Number(y) || 0, color: String(color || "#6366f1"), r: Math.max(1, Math.min(30, Number(r) || 5)), label: String(label || "") });
      }
      return null;
    };
    const fnDrawLine = (x1, y1, x2, y2, color = "#94a3b8", width = 1.5) => {
      if (sceneCurrent.length < 2500) {
        sceneCurrent.push({ kind: "line", x1: Number(x1) || 0, y1: Number(y1) || 0, x2: Number(x2) || 0, y2: Number(y2) || 0, color: String(color || "#94a3b8"), width: Number(width) || 1.5 });
      }
      return null;
    };
    const fnDrawCircle = (x, y, r, color = "#6366f1", fill = false) => {
      if (sceneCurrent.length < 2500) {
        sceneCurrent.push({ kind: "circle", x: Number(x) || 0, y: Number(y) || 0, r: Math.max(0.5, Number(r) || 5), color: String(color || "#6366f1"), fill: Boolean(fill) });
      }
      return null;
    };
    const fnDrawRect = (x, y, w, h, color = "#6366f1", fill = true) => {
      if (sceneCurrent.length < 2500) {
        sceneCurrent.push({ kind: "rect", x: Number(x) || 0, y: Number(y) || 0, w: Number(w) || 5, h: Number(h) || 5, color: String(color || "#6366f1"), fill: Boolean(fill) });
      }
      return null;
    };
    const fnDrawText = (x, y, text, color = "#f8fafc") => {
      if (sceneCurrent.length < 2500) {
        sceneCurrent.push({ kind: "text", x: Number(x) || 0, y: Number(y) || 0, text: String(text ?? ""), color: String(color || "#f8fafc") });
      }
      return null;
    };
    const fnCommitFrame = () => {
      if (sceneFrames.length < DEGRADATION.maxVisualSceneFrames) {
        sceneFrames.push(sceneCurrent.slice());
      } else {
        degradedReason = degradedReason || `Слишком много кадров 2D-сцены (> ${DEGRADATION.maxVisualSceneFrames}). Включён текстовый режим.`;
      }
      sceneCurrent = [];
      return null;
    };

    const fnEmitFrame = (grid, kind) => {
      if (!grid || grid.__scsType !== "Grid") {
        throw new SandboxRuntimeError("emit_frame(grid) ожидает объект Grid(...)");
      }
      gridWidth = grid.width;
      gridHeight = grid.height;
      if (kind) gridKind = String(kind);
      if ((gridFrames.length + 1) * gridWidth * gridHeight <= DEGRADATION.maxVisualGridVolume && gridFrames.length < 400) {
        gridFrames.push(Float32Array.from(grid._data));
      } else {
        degradedReason = degradedReason || `Объём кадров сетки (${gridWidth}×${gridHeight}×${gridFrames.length + 1}) превысил порог визуализации.`;
      }
      return null;
    };

    const fnAgent = (args, kwargs) => {
      const a = Object.create(null);
      a.__scsType = "Agent";
      a.x = Number(kwargs.x ?? args[0] ?? 50);
      a.y = Number(kwargs.y ?? args[1] ?? 50);
      a.vx = Number(kwargs.vx ?? args[2] ?? 0);
      a.vy = Number(kwargs.vy ?? args[3] ?? 0);
      a.state = String(kwargs.state ?? args[4] ?? "S");
      a.color = String(kwargs.color ?? args[5] ?? "#6366f1");
      a.r = Number(kwargs.r ?? kwargs.size ?? args[6] ?? 5);
      a.energy = Number(kwargs.energy ?? 1);
      for (const [k, v] of Object.entries(kwargs)) {
        if (!FORBIDDEN_ATTRS.has(k) && !k.startsWith("__") && !(k in a)) a[k] = v;
      }
      return a;
    };

    const fnGrid = (args, kwargs) => {
      const w = kwargs.w ?? kwargs.width ?? args[0] ?? 44;
      const h = kwargs.h ?? kwargs.height ?? args[1] ?? 30;
      const pattern = kwargs.pattern ?? args[2] ?? "empty";
      const density = kwargs.density ?? args[3] ?? 28;
      const seed = kwargs.seed ?? args[4] ?? 42;
      return makeSafeGrid(w, h, pattern, density, seed);
    };

    const fnConsumerClass = (args, kwargs) => {
      const o = Object.create(null);
      o.__scsType = "ConsumerClass";
      o.name = String(kwargs.name ?? args[0] ?? "Класс");
      o.share = Number(kwargs.share ?? args[1] ?? 0.5);
      o.transport_cost = Number(kwargs.transport_cost ?? kwargs.t ?? args[2] ?? 1.5);
      o.valuation = Number(kwargs.valuation ?? args[3] ?? 50);
      return o;
    };

    const fnFirm = (args, kwargs) => {
      const o = Object.create(null);
      o.__scsType = "Firm";
      o.name = String(kwargs.name ?? args[0] ?? "A");
      o.pos = Number(kwargs.pos ?? args[1] ?? 0.5);
      o.cost = Number(kwargs.cost ?? args[2] ?? 10);
      o.fixedPrice = kwargs.fixed_price ?? kwargs.fixedPrice ?? args[3] ?? "";
      return o;
    };

    const fnActivity = (args, kwargs) => {
      const o = Object.create(null);
      o.__scsType = "Activity";
      o.name = String(kwargs.name ?? args[0] ?? "Культура");
      o.Y = Number(kwargs.Y ?? kwargs.y ?? args[1] ?? 10);
      o.p = Number(kwargs.p ?? args[2] ?? 14);
      o.c = Number(kwargs.c ?? args[3] ?? 5);
      o.f = Number(kwargs.f ?? args[4] ?? 1.0);
      return o;
    };

    const fnGenerateClasses = (args, kwargs) => {
      const count = Math.max(1, Math.min(20000, Math.round(Number(kwargs.count ?? args[0] ?? 100))));
      const tMin = Number(kwargs.t_min ?? args[1] ?? 0.5);
      const tMax = Number(kwargs.t_max ?? args[2] ?? 6.5);
      const seed = Number(kwargs.seed ?? args[3] ?? 42);
      const o = Object.create(null);
      o.__scsType = "GeneratedClasses";
      o.count = count;
      o.tMin = tMin;
      o.tMax = tMax;
      o.seed = seed;
      return o;
    };

    const E = global.SCSSimsEngine;
    const optimizeMod = Object.create(null);
    optimizeMod.__scsModule = "optimize";

    optimizeMod.nash_equilibrium = makeNative((args, kwargs) => {
      const firmsArg = kwargs.firms ?? args[0] ?? [];
      const consArg = kwargs.consumers ?? args[1] ?? [];
      const marketSize = Number(kwargs.market_size ?? args[2] ?? 1000);
      const quadratic = Boolean(kwargs.quadratic ?? args[3] ?? false);

      const isGen = consArg && consArg.__scsType === "GeneratedClasses";
      const simObj = {
        id: "sandbox-hotelling",
        name: simName,
        model: "hotelling",
        paradigm: "run_classes",
        params: {
          marketSize,
          quadratic,
          generatedClassCount: isGen ? consArg.count : 0,
          genTMin: isGen ? consArg.tMin : 0.5,
          genTMax: isGen ? consArg.tMax : 6.5,
          seed: isGen ? consArg.seed : 42,
          consumers: isGen ? [{ name: "Когорта", share: 1, transport_cost: 2.5, valuation: 55 }] : (Array.isArray(consArg) ? consArg : []),
          firms: Array.isArray(firmsArg) ? firmsArg : []
        }
      };
      const out = E.runSimulationLocal(simObj, null);
      econResult = out;
      econModel = "hotelling";
      if (out.render_mode === "text_only") degradedReason = out.warning;
      // Заполняем KPI и возвращаем удобный Python-словарь
      fnKpi("Средн. цена p*", out.stats.avgPrice);
      fnKpi("Классов / Фирм", `${out.econData.numClasses.toLocaleString("ru-RU")} / ${out.econData.firms.length}`);
      fnKpi("Σ Прибыль", out.stats.peakValue);
      return makeDict([
        ["avg_price", out.stats.avgPrice],
        ["total_profit", out.stats.peakValue],
        ["classes", out.econData.numClasses],
        ["render_mode", out.render_mode],
        ["firms", out.econData.firms.map(f => makeDict([
          ["name", f.name], ["pos", f.pos], ["price", f.price], ["share", f.sharePct], ["profit", f.profit]
        ]))]
      ]);
    });

    optimizeMod.salop_equilibrium = makeNative((args, kwargs) => {
      const consArg = kwargs.consumers ?? args[0] ?? [];
      const simObj = {
        id: "sandbox-salop",
        name: simName,
        model: "salop",
        paradigm: "solve",
        params: {
          marketSize: Number(kwargs.market_size ?? args[1] ?? 1000),
          marginalCost: Number(kwargs.marginal_cost ?? args[2] ?? 10),
          fixedCost: Number(kwargs.fixed_cost ?? args[3] ?? 125),
          valuation: Number(kwargs.valuation ?? args[4] ?? 30),
          fixedN: kwargs.fixed_n ?? "",
          consumers: Array.isArray(consArg) ? consArg : []
        }
      };
      const out = E.runSimulationLocal(simObj, null);
      econResult = out;
      econModel = "salop";
      fnKpi("Фирм N*", out.econData.N);
      fnKpi("Цена p*", out.econData.pStar);
      fnKpi("Спрос Dᵢ", out.econData.demandPerFirm);
      fnKpi("Прибыль π", out.econData.profitPerFirm);
      return makeDict([
        ["N", out.econData.N],
        ["free_entry_N", out.econData.freeEntryN],
        ["price", out.econData.pStar],
        ["demand", out.econData.demandPerFirm],
        ["profit", out.econData.profitPerFirm]
      ]);
    });

    optimizeMod.thunen_rings = makeNative((args, kwargs) => {
      const acts = kwargs.activities ?? args[0] ?? [];
      const simObj = {
        id: "sandbox-thunen",
        name: simName,
        model: "thunen",
        paradigm: "solve",
        params: {
          maxDist: Number(kwargs.max_dist ?? args[1] ?? 12),
          activities: Array.isArray(acts) ? acts : []
        }
      };
      const out = E.runSimulationLocal(simObj, null);
      econResult = out;
      econModel = "thunen";
      fnKpi("Колец (зон)", out.econData.zones.length);
      fnKpi("Макс. R(0)", out.econData.maxRent0);
      fnKpi("Макс. радиус", `${out.econData.outerRadius} км`);
      return makeDict([
        ["zones_count", out.econData.zones.length],
        ["max_rent", out.econData.maxRent0],
        ["outer_radius", out.econData.outerRadius]
      ]);
    });

    const fnGetUpstream = () => {
      if (!upstreamOutput) return makeDict([["connected", false], ["kpis", makeDict()], ["last", makeDict()], ["logs", []]]);
      const lastMap = [];
      for (const [k, pts] of Object.entries(upstreamOutput.series || {})) {
        if (pts.length) lastMap.push([k, pts[pts.length - 1].y]);
      }
      const kpiEntries = (upstreamOutput.kpis || []).map(k => {
        const num = Number(String(k.value).replace(",", "."));
        return [k.label, Number.isFinite(num) ? num : k.value];
      });
      return makeDict([
        ["connected", true],
        ["name", upstreamOutput.name || ""],
        ["kpis", makeDict(kpiEntries)],
        ["last", makeDict(lastMap)],
        ["logs", (upstreamOutput.logs || []).slice(0, 100)]
      ]);
    };

    function makeNative(fn) {
      return { __scsNative: true, fn };
    }

    // Модуль math
    const mathMod = Object.create(null);
    mathMod.__scsModule = "math";
    mathMod.pi = Math.PI;
    mathMod.e = Math.E;
    const symUnaryMath = (name, fn) => makeNative(([x]) => isSymbolic(x) ? symFuncLocal(name, [x]) : fn(Number(x)));
    mathMod.sin = symUnaryMath("sin", Math.sin);
    mathMod.cos = symUnaryMath("cos", Math.cos);
    mathMod.tan = symUnaryMath("tan", Math.tan);
    mathMod.asin = symUnaryMath("asin", Math.asin);
    mathMod.acos = symUnaryMath("acos", Math.acos);
    mathMod.atan = symUnaryMath("atan", Math.atan);
    mathMod.atan2 = makeNative(([y, x]) => (isSymbolic(y) || isSymbolic(x)) ? symFuncLocal("atan2", [y, x]) : Math.atan2(Number(y), Number(x)));
    mathMod.sqrt = makeNative(([x]) => isSymbolic(x) ? symFuncLocal("sqrt", [x]) : Math.sqrt(Math.max(0, Number(x))));
    mathMod.exp = symUnaryMath("exp", Math.exp);
    mathMod.log = makeNative(([x, b]) => {
      if (isSymbolic(x) || isSymbolic(b)) return b !== undefined ? symFuncLocal("log", [x, b]) : symFuncLocal("log", [x]);
      return b !== undefined ? Math.log(Number(x)) / Math.log(Number(b)) : Math.log(Number(x));
    });
    mathMod.log10 = makeNative(([x]) => isSymbolic(x) ? symFuncLocal("log10", [x]) : Math.log10(Number(x)));
    mathMod.floor = makeNative(([x]) => isSymbolic(x) ? symFuncLocal("floor", [x]) : Math.floor(Number(x)));
    mathMod.ceil = makeNative(([x]) => isSymbolic(x) ? symFuncLocal("ceil", [x]) : Math.ceil(Number(x)));
    mathMod.fabs = makeNative(([x]) => isSymbolic(x) ? symFuncLocal("abs", [x]) : Math.abs(Number(x)));
    mathMod.pow = makeNative(([a, b]) => (isSymbolic(a) || isSymbolic(b)) ? symPowLocal(a, b) : Math.pow(Number(a), Number(b)));
    mathMod.hypot = makeNative(([a, b]) => (isSymbolic(a) || isSymbolic(b)) ? symFuncLocal("hypot", [a, b]) : Math.hypot(Number(a), Number(b)));

    // Модуль random
    const randomMod = Object.create(null);
    randomMod.__scsModule = "random";
    randomMod.seed = makeNative(([s]) => { rng = createPrng(s); return null; });
    randomMod.random = makeNative(() => rng());
    randomMod.uniform = makeNative(([a = 0, b = 1]) => Number(a) + rng() * (Number(b) - Number(a)));
    randomMod.randint = makeNative(([a = 0, b = 10]) => Math.floor(Number(a) + rng() * (Number(b) - Number(a) + 1)));
    randomMod.gauss = makeNative(([mu = 0, sigma = 1]) => {
      const u1 = Math.max(1e-9, rng()), u2 = rng();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      return Number(mu) + z * Number(sigma);
    });
    randomMod.choice = makeNative(([arr]) => {
      if (!Array.isArray(arr) || !arr.length) throw new SandboxRuntimeError("random.choice: пустой список");
      return arr[Math.floor(rng() * arr.length)];
    });

    // Модуль statistics
    const statsMod = Object.create(null);
    statsMod.__scsModule = "statistics";
    statsMod.mean = makeNative(([arr]) => {
      if (!Array.isArray(arr) || !arr.length) return 0;
      return arr.reduce((a, b) => a + Number(b), 0) / arr.length;
    });
    statsMod.stdev = makeNative(([arr]) => {
      if (!Array.isArray(arr) || arr.length < 2) return 0;
      const m = arr.reduce((a, b) => a + Number(b), 0) / arr.length;
      return Math.sqrt(arr.reduce((a, b) => a + (Number(b) - m) ** 2, 0) / (arr.length - 1));
    });

    // Облегчённый безопасный модуль numpy (для совместимости с AI-кодом)
    const npMod = Object.create(null);
    npMod.__scsModule = "numpy";
    npMod.pi = Math.PI;
    npMod.e = Math.E;
    npMod.sin = mathMod.sin;
    npMod.cos = mathMod.cos;
    npMod.sqrt = mathMod.sqrt;
    npMod.exp = mathMod.exp;
    npMod.log = mathMod.log;
    npMod.abs = mathMod.fabs;
    npMod.mean = statsMod.mean;
    npMod.std = statsMod.stdev;
    npMod.sum = makeNative(([arr]) => Array.isArray(arr) ? arr.reduce((a, b) => a + Number(b), 0) : Number(arr));
    npMod.zeros = makeNative(([n]) => new Array(Math.max(0, Math.min(20000, Math.round(Number(n) || 0)))).fill(0));
    npMod.ones = makeNative(([n]) => new Array(Math.max(0, Math.min(20000, Math.round(Number(n) || 0)))).fill(1));
    npMod.linspace = makeNative(([a, b, n = 50]) => {
      const cnt = Math.max(1, Math.min(10000, Math.round(Number(n))));
      const start = Number(a), stop = Number(b);
      if (cnt === 1) return [start];
      const out = [];
      for (let i = 0; i < cnt; i++) out.push(start + ((stop - start) * i) / (cnt - 1));
      return out;
    });
    npMod.clip = makeNative(([v, lo, hi]) => Math.max(Number(lo), Math.min(Number(hi), Number(v))));
    npMod.random = randomMod;

    // Модуль quantors / Q (мост к window.SCSQuantors: логические, кардинальные, оптимизация, Fix, LTL, пространственные)
    function isCallable(v) {
      return Boolean(v && (v.__scsFunc || v.__scsNative));
    }

    function toJsFn(fn, line) {
      if (!isCallable(fn)) {
        throw new SandboxRuntimeError("Квантор ожидает функцию (например, lambda x: ...)", line);
      }
      return (...callArgs) => {
        tick(line);
        return callValue(fn, callArgs, Object.create(null), line);
      };
    }

    function toJsPred(fn, line) {
      const f = toJsFn(fn, line);
      return (...callArgs) => isTruthy(f(...callArgs));
    }

    function toJsNumFn(fn, line) {
      const f = toJsFn(fn, line);
      return (...callArgs) => Number(f(...callArgs));
    }

    function unwrapInterval(domain) {
      if (domain && domain.__scsDict && domain.map && typeof domain.map.lo === "number" && typeof domain.map.hi === "number") {
        return { lo: domain.map.lo, hi: domain.map.hi, steps: domain.map.steps };
      }
      return domain;
    }

    function requireQuantors(line) {
      const SQ = global.SCSQuantors;
      if (!SQ) throw new SandboxRuntimeError("Модуль кванторов (SCSQuantors) не загружен.", line);
      return SQ;
    }

    const fnInterval = makeNative((args, kw) => {
      const lo = Number(kw.lo ?? args[0] ?? 0);
      const hi = Number(kw.hi ?? args[1] ?? 1);
      const steps = Math.max(8, Math.min(500, Math.round(Number(kw.steps ?? args[2] ?? 64))));
      return makeDict([["lo", lo], ["hi", hi], ["steps", steps]]);
    });

    const quantorsMod = Object.create(null);
    quantorsMod.__scsModule = "quantors";
    quantorsMod.interval = fnInterval;

    // 1. Логические связки
    quantorsMod.neg = makeNative(([p], _kw, line) => requireQuantors(line).neg(isTruthy(p)));
    quantorsMod.conj = makeNative(([p, q], _kw, line) => requireQuantors(line).conj(isTruthy(p), isTruthy(q)));
    quantorsMod.disj = makeNative(([p, q], _kw, line) => requireQuantors(line).disj(isTruthy(p), isTruthy(q)));
    quantorsMod.impl = makeNative(([p, q], _kw, line) => requireQuantors(line).impl(isTruthy(p), isTruthy(q)));
    quantorsMod.equiv = makeNative(([p, q], _kw, line) => requireQuantors(line).equiv(isTruthy(p), isTruthy(q)));
    quantorsMod.xor = makeNative(([p, q], _kw, line) => requireQuantors(line).xor(isTruthy(p), isTruthy(q)));
    quantorsMod.nand = makeNative(([p, q], _kw, line) => requireQuantors(line).nand(isTruthy(p), isTruthy(q)));
    quantorsMod.nor = makeNative(([p, q], _kw, line) => requireQuantors(line).nor(isTruthy(p), isTruthy(q)));
    quantorsMod.nimpl = makeNative(([p, q], _kw, line) => requireQuantors(line).nimpl(isTruthy(p), isTruthy(q)));
    quantorsMod.conv_impl = makeNative(([p, q], _kw, line) => requireQuantors(line).conv_impl(isTruthy(p), isTruthy(q)));
    quantorsMod.big_and = makeNative(([vals], _kw, line) => requireQuantors(line).big_and(Array.isArray(vals) ? vals.map(isTruthy) : []));
    quantorsMod.big_or = makeNative(([vals], _kw, line) => requireQuantors(line).big_or(Array.isArray(vals) ? vals.map(isTruthy) : []));
    quantorsMod.deduce = makeNative(([cond, val, fallback], _kw, line) => requireQuantors(line).deduce(isTruthy(cond), val, fallback === undefined ? null : fallback));
    quantorsMod.ite = makeNative(([cond, tVal, eVal], _kw, line) => requireQuantors(line).ite(isTruthy(cond), tVal, eVal));
    quantorsMod.cases = makeNative(([c1, v1, c2, v2, fb], _kw, line) => requireQuantors(line).cases(isTruthy(c1), v1, isTruthy(c2), v2, fb === undefined ? null : fb));
    quantorsMod.modus_ponens = makeNative(([p, pq, val, fb], _kw, line) => requireQuantors(line).modus_ponens(isTruthy(p), isTruthy(pq), val === undefined ? true : val, fb === undefined ? null : fb));
    quantorsMod.modus_tollens = makeNative(([notQ, pq], _kw, line) => requireQuantors(line).modus_tollens(isTruthy(notQ), isTruthy(pq)));
    quantorsMod.assert_rule = makeNative(([cond, label]) => {
      const ok = isTruthy(cond);
      const lbl = String(label || "Утверждение");
      fnKpi(lbl, ok ? "Выполнено" : "Нарушено");
      fnPrint(`${ok ? "[OK]" : "[Нарушено]"} ${lbl}`);
      return ok;
    });

    // Для непрерывного множества и условия вида f(x) ≈ g(x) ищем корень численно:
    // это позволяет ε-квантору Гильберта находить недискретное значение, а не только пробную точку сетки.
    function solveApproxEqualityWitness(dom, predNode, line) {
      try {
        if (!dom || dom.__scsType !== "MathSet" || !dom.isContinuous) return undefined;
        if (!predNode) return undefined;
        const isLambdaAst = predNode.type === "Lambda";
        const isCallableObj = Boolean(predNode.__scsFunc);
        if (!isLambdaAst && !isCallableObj) return undefined;
        const params = predNode.params || [];
        const body = isCallableObj ? predNode.exprBody : predNode.body;
        if (!params.length || !body) return undefined;
        if (body.type !== "Compare" || !Array.isArray(body.ops) || body.ops.length !== 1 || body.ops[0] !== "≈") return undefined;
        const varName = params[0].name;
        const parentScope = isCallableObj ? (predNode.closure || globalScope) : globalScope;
        const evalSide = (node, x) => {
          tick(line);
          const childScope = { vars: Object.create(null), parent: parentScope };
          childScope.vars[varName] = x;
          return Number(evalExpr(node, childScope));
        };
        const diff = (x) => evalSide(body.left, x) - evalSide(body.comparators[0], x);
        const rawPts = typeof dom.toArray === "function" ? dom.toArray() : [];
        const pts = rawPts.map(Number).filter(Number.isFinite).sort((a, b) => a - b);
        if (!pts.length) return null;
        const tightZero = (v) => Number.isFinite(v) && Math.abs(v) <= 1e-12 * Math.max(1, Math.abs(v));
        let prevX = pts[0], prevH = diff(prevX);
        let bestX = prevX, bestAbs = Math.abs(prevH);
        if (tightZero(prevH)) return prevX;
        for (let i = 1; i < pts.length; i++) {
          const curX = pts[i], curH = diff(curX);
          const absH = Math.abs(curH);
          if (Number.isFinite(curH) && absH < bestAbs) { bestAbs = absH; bestX = curX; }
          if (tightZero(curH)) return curX;
          if (Number.isFinite(prevH) && Number.isFinite(curH) && prevH !== 0 && curH !== 0 && (prevH < 0) !== (curH < 0)) {
            let l = prevX, r = curX, hl = prevH;
            for (let k = 0; k < 80; k++) {
              const mid = 0.5 * (l + r);
              const hm = diff(mid);
              if (!Number.isFinite(hm)) break;
              if ((hl < 0) !== (hm < 0)) r = mid;
              else { l = mid; hl = hm; }
            }
            const root = 0.5 * (l + r);
            if (typeof dom.has !== "function" || dom.has(root)) return root;
          }
          prevX = curX;
          prevH = curH;
        }
        if (approxEqual(bestAbs, 0) && (typeof dom.has !== "function" || dom.has(bestX))) return bestX;
        return null;
      } catch {
        return undefined;
      }
    }

    // 2. Классические кванторы (логика 1-го порядка)
    quantorsMod.forall = makeNative(([dom, pred], _kw, line) => requireQuantors(line).forall(dom, toJsPred(pred, line)));
    quantorsMod.exists = makeNative(([dom, pred], _kw, line) => requireQuantors(line).exists(dom, toJsPred(pred, line)));
    quantorsMod.not_exists = makeNative(([dom, pred], _kw, line) => requireQuantors(line).not_exists(dom, toJsPred(pred, line)));
    quantorsMod.exists_unique = makeNative(([dom, pred], _kw, line) => requireQuantors(line).exists_unique(dom, toJsPred(pred, line)));
    quantorsMod.at_most_one = makeNative(([dom, pred], _kw, line) => requireQuantors(line).at_most_one(dom, toJsPred(pred, line)));
    quantorsMod.forall_impl = makeNative(([dom, pA, pB], _kw, line) => requireQuantors(line).forall_impl(dom, toJsPred(pA, line), toJsPred(pB, line)));
    quantorsMod.exists_and = makeNative(([dom, pA, pB], _kw, line) => requireQuantors(line).exists_and(dom, toJsPred(pA, line), toJsPred(pB, line)));
    quantorsMod.iota = makeNative(([dom, pred], _kw, line) => requireQuantors(line).iota(dom, toJsPred(pred, line)));
    quantorsMod.hilbert_eps = makeNative(([dom, pred], _kw, line) => {
      const solved = solveApproxEqualityWitness(dom, pred, line);
      if (solved !== undefined && solved !== null) return solved;
      return requireQuantors(line).hilbert_eps(dom, toJsPred(pred, line));
    });
    quantorsMod.epsilon = quantorsMod.hilbert_eps;
    quantorsMod.symbol = makeNative(([name]) => makeSymbolic(String(name ?? "x"), 5));
    quantorsMod.constant = quantorsMod.symbol;
    quantorsMod.eps = quantorsMod.hilbert_eps;
    quantorsMod.hilbert_epsilon = quantorsMod.hilbert_eps;
    quantorsMod.forall2 = makeNative(([domA, domB, rel], _kw, line) => requireQuantors(line).forall2(domA, domB, toJsPred(rel, line)));
    quantorsMod.forall_exists = makeNative(([domA, domB, rel], _kw, line) => requireQuantors(line).forall_exists(domA, domB, toJsPred(rel, line)));

    // 3. Кардинальные и обобщённые кванторы
    quantorsMod.count_where = makeNative(([dom, pred], _kw, line) => requireQuantors(line).count_where(dom, toJsPred(pred, line)));
    quantorsMod.at_least = makeNative(([dom, k, pred], _kw, line) => requireQuantors(line).at_least(dom, Number(k), toJsPred(pred, line)));
    quantorsMod.at_most = makeNative(([dom, k, pred], _kw, line) => requireQuantors(line).at_most(dom, Number(k), toJsPred(pred, line)));
    quantorsMod.exactly = makeNative(([dom, k, pred], _kw, line) => requireQuantors(line).exactly(dom, Number(k), toJsPred(pred, line)));
    quantorsMod.between_count = makeNative(([dom, a, b, pred], _kw, line) => requireQuantors(line).between_count(dom, Number(a), Number(b), toJsPred(pred, line)));
    quantorsMod.most = makeNative(([dom, pred, thr], kw, line) => requireQuantors(line).most(dom, toJsPred(pred, line), kw.threshold ?? thr ?? 0.5));
    quantorsMod.majority = makeNative(([dom, pred], _kw, line) => requireQuantors(line).majority(dom, toJsPred(pred, line)));
    quantorsMod.parity_mod = makeNative(([dom, m, r, pred], _kw, line) => requireQuantors(line).parity_mod(dom, Number(m), Number(r), toJsPred(pred, line)));
    quantorsMod.hartig = makeNative(([dom, pA, pB], _kw, line) => requireQuantors(line).hartig(dom, toJsPred(pA, line), toJsPred(pB, line)));
    quantorsMod.more_than = makeNative(([dom, pA, pB], _kw, line) => requireQuantors(line).more_than(dom, toJsPred(pA, line), toJsPred(pB, line)));

    // 4. Множества и агрегация
    quantorsMod.filter = makeNative(([dom, pred], _kw, line) => requireQuantors(line).filter(dom, toJsPred(pred, line)));
    quantorsMod.sum = makeNative(([dom, fn, wFn], _kw, line) => requireQuantors(line).sum(dom, fn ? toJsNumFn(fn, line) : null, wFn ? toJsNumFn(wFn, line) : null));
    quantorsMod.prod = makeNative(([dom, fn], _kw, line) => requireQuantors(line).prod(dom, fn ? toJsNumFn(fn, line) : null));
    quantorsMod.subset_pred = makeNative(([dom, pA, pB], _kw, line) => requireQuantors(line).subset_pred(dom, toJsPred(pA, line), toJsPred(pB, line)));
    quantorsMod.disjoint_pred = makeNative(([dom, pA, pB], _kw, line) => requireQuantors(line).disjoint_pred(dom, toJsPred(pA, line), toJsPred(pB, line)));
    quantorsMod.map_set = makeNative(([dom, fn], _kw, line) => requireQuantors(line).map_set(dom, toJsFn(fn, line)));
    quantorsMod.set_union = makeNative(([domA, domB], _kw, line) => requireQuantors(line).set_union(domA, domB));
    quantorsMod.set_inter = makeNative(([domA, domB], _kw, line) => requireQuantors(line).set_inter(domA, domB));
    quantorsMod.set_diff = makeNative(([domA, domB], _kw, line) => requireQuantors(line).set_diff(domA, domB));

    // 4b. Произвольные математические множества (MathSet: {x | x >= π}, [a, b), ℝ/ℤ/ℕ/ℚ/∅, ∈, ⊆, △, ᶜ, ×, 𝒫, |A|)
    function findTopLevelChar(str, chars) {
      let depth = 0, inStr = null;
      for (let i = 0; i < str.length; i++) {
        const c = str[i];
        if (inStr) { if (c === "\\" && i + 1 < str.length) { i++; continue; } if (c === inStr) inStr = null; continue; }
        if (c === '"' || c === "'") { inStr = c; continue; }
        if (c === "(" || c === "[" || c === "{") depth++;
        else if (c === ")" || c === "]" || c === "}") depth = Math.max(0, depth - 1);
        else if (depth === 0 && chars.includes(c)) return i;
      }
      return -1;
    }

    function evalSubExprSafe(exprStr, scope, line) {
      const subVal = validateCode(exprStr, { expression: true });
      if (!subVal.ok) {
        throw new SandboxRuntimeError(`Ошибка в выражении множества «${exprStr}»: ${subVal.errors[0]?.msg || "синтаксис"}`, line);
      }
      const stmt = subVal.ast?.body?.[0];
      if (!stmt || stmt.type !== "ExprStmt" || !stmt.expr) {
        throw new SandboxRuntimeError(`Ожидалось выражение в «${exprStr}»`, line);
      }
      return evalExpr(stmt.expr, scope);
    }

    function parseMathSetSpec(raw, line, callerScope, allowVarEval = false) {
      const SQ = requireQuantors(line);
      if (raw === undefined || raw === null) return SQ.universe("empty");
      if (typeof raw !== "string") return SQ.toMathSet(raw);
      const s = raw.trim();
      const scope = callerScope || globalScope;

      if (!s || s === "∅" || s === "{}") return SQ.universe("empty");
      if (["R", "ℝ", "R+", "R_pos", "ℝ+", "ℝ⁺", "Z", "ℤ", "N", "ℕ", "N0", "ℕ0", "ℕ₀", "Q", "ℚ"].includes(s)) {
        return SQ.universe(s);
      }

      // Интервальная нотация: [a, b], (a, b), [π, ∞), (-∞, 0]
      if ((s.startsWith("[") || s.startsWith("(")) && (s.endsWith("]") || s.endsWith(")"))) {
        const inner = s.slice(1, -1).trim();
        const commaIdx = findTopLevelChar(inner, ",");
        if (commaIdx > 0) {
          const loStr = inner.slice(0, commaIdx).trim();
          const hiStr = inner.slice(commaIdx + 1).trim();
          const loVal = Number(evalSubExprSafe(loStr, scope, line));
          const hiVal = Number(evalSubExprSafe(hiStr, scope, line));
          return SQ.math_interval(loVal, hiVal, s.startsWith("["), s.endsWith("]"));
        }
      }

      // Нотация множества в фигурных скобках: {x | x >= π}, {x ∈ ℤ | x > 0}, {1, 2, 3}
      if (s.startsWith("{") && s.endsWith("}")) {
        const inner = s.slice(1, -1).trim();
        if (!inner) return SQ.universe("empty");
        const barIdx = findTopLevelChar(inner, "|:");
        if (barIdx >= 0) {
          let lhs = inner.slice(0, barIdx).trim();
          const rhs = inner.slice(barIdx + 1).trim();
          if (!rhs) throw new SandboxRuntimeError(`Пустое условие в множестве «${s}»`, line);

          // Совместимость со старыми записями: допускаем ∀x и Vx как префикс,
          // но в подсказках и примерах используем корректную запись {x | P(x)}.
          lhs = lhs.replace(/^(?:∀\s*|V\s+|V(?=[a-zа-яё_](?:\b|\s|∈)))/u, "").trim();
          let varName = "x";
          let baseSet = SQ.universe("R");
          const mIn = lhs.match(/^([^\s∈]+)\s*(?:∈|\bin\b)\s*(.+)$/);
          if (mIn) {
            varName = mIn[1].trim();
            baseSet = parseMathSetSpec(mIn[2].trim(), line, scope, true);
          } else if (lhs) {
            varName = lhs;
          }

          const subVal = validateCode(rhs, { expression: true });
          if (!subVal.ok) {
            throw new SandboxRuntimeError(`Ошибка в условии «${rhs}»: ${subVal.errors[0]?.msg || "синтаксис"}`, line);
          }
          const stmt = subVal.ast?.body?.[0];
          if (!stmt || stmt.type !== "ExprStmt" || !stmt.expr) {
            throw new SandboxRuntimeError(`Условие «${rhs}» должно быть выражением`, line);
          }
          const condNode = stmt.expr;
          const predFn = (val) => {
            tick(line);
            const childScope = { vars: Object.create(null), parent: scope };
            childScope.vars[varName] = val;
            return isTruthy(evalExpr(condNode, childScope));
          };
          const cleanLabel = `{${varName} ∈ ${baseSet.label} | ${rhs}}`;
          return SQ.set_builder(baseSet, predFn, { varName, condText: rhs, label: cleanLabel });
        }

        // Явное перечисление элементов: {1, 2, 3, π}
        const elems = evalSubExprSafe(`[${inner}]`, scope, line);
        return SQ.finite_set(Array.isArray(elems) ? elems : [elems]);
      }

      if (allowVarEval) {
        return SQ.toMathSet(evalSubExprSafe(s, scope, line));
      }
      throw new SandboxRuntimeError(`Не удалось распознать запись множества «${s}». Пример: {x | x >= π}, [0, ∞), {1, 2, 3}`, line);
    }

    quantorsMod.math_set = makeNative(([spec], _kw, line, scope) => parseMathSetSpec(spec, line, scope, false));
    quantorsMod.set = quantorsMod.math_set;
    quantorsMod.universe = makeNative(([code], _kw, line) => requireQuantors(line).universe(code || "R"));
    quantorsMod.finite_set = makeNative(([items], _kw, line) => requireQuantors(line).finite_set(items || []));
    quantorsMod.math_interval = makeNative(([lo, hi, loC, hiC, steps], kw, line) => {
      const lc = kw.lo_closed ?? kw.loClosed ?? loC ?? true;
      const rc = kw.hi_closed ?? kw.hiClosed ?? hiC ?? true;
      const st = kw.steps ?? steps ?? 64;
      return requireQuantors(line).math_interval(lo, hi, Boolean(lc), Boolean(rc), st);
    });
    quantorsMod.set_builder = makeNative(([baseDom, pred, label], kw, line) => {
      const varName = pred?.params?.[0]?.name || "x";
      return requireQuantors(line).set_builder(baseDom, toJsPred(pred, line), {
        varName,
        condText: kw.cond ?? "",
        label: kw.label ?? label ?? null
      });
    });
    quantorsMod.is_in = makeNative(([x, dom], _kw, line) => requireQuantors(line).is_in(x, dom));
    quantorsMod.not_in = makeNative(([x, dom], _kw, line) => requireQuantors(line).not_in(x, dom));
    quantorsMod.is_subset = makeNative(([a, b], _kw, line) => requireQuantors(line).is_subset(a, b));
    quantorsMod.set_eq = makeNative(([a, b], _kw, line) => requireQuantors(line).set_eq(a, b));
    quantorsMod.set_complement = makeNative(([a, u], _kw, line) => requireQuantors(line).set_complement(a, u));
    quantorsMod.set_symdiff = makeNative(([a, b], _kw, line) => requireQuantors(line).set_symdiff(a, b));
    quantorsMod.cartesian = makeNative(([a, b], _kw, line) => requireQuantors(line).cartesian(a, b));
    quantorsMod.powerset = makeNative(([a], _kw, line) => requireQuantors(line).powerset(a));
    quantorsMod.cardinality = makeNative(([a], _kw, line) => requireQuantors(line).cardinality(a));

    // 5. Вероятность, мера и статистика
    quantorsMod.expect = makeNative(([dom, fn, wFn], _kw, line) => requireQuantors(line).expect(dom, fn ? toJsNumFn(fn, line) : null, wFn ? toJsNumFn(wFn, line) : null));
    quantorsMod.variance = makeNative(([dom, fn, wFn], _kw, line) => requireQuantors(line).variance(dom, fn ? toJsNumFn(fn, line) : null, wFn ? toJsNumFn(wFn, line) : null));
    quantorsMod.stddev = makeNative(([dom, fn, wFn], _kw, line) => requireQuantors(line).stddev(dom, fn ? toJsNumFn(fn, line) : null, wFn ? toJsNumFn(wFn, line) : null));
    quantorsMod.quantile = makeNative(([dom, alpha, fn], kw, line) => {
      const a = kw.alpha ?? alpha ?? 0.5;
      const f = kw.fn ?? fn ?? null;
      return requireQuantors(line).quantile(dom, a, f ? toJsNumFn(f, line) : null);
    });
    quantorsMod.prob = makeNative(([samples, pred], _kw, line) => requireQuantors(line).prob(samples, toJsPred(pred, line)));
    quantorsMod.cond_prob = makeNative(([samples, pA, pB], _kw, line) => requireQuantors(line).cond_prob(samples, toJsPred(pA, line), toJsPred(pB, line)));
    quantorsMod.entropy = makeNative(([samples], _kw, line) => requireQuantors(line).entropy(samples));
    quantorsMod.sample = makeNative(([dom], _kw, line) => requireQuantors(line).sample(dom, rng));
    quantorsMod.almost_all = makeNative(([samples, pred, eps], kw, line) => requireQuantors(line).almost_all(samples, toJsPred(pred, line), kw.eps ?? eps ?? 0.05));

    // 6. Оптимизация, порядок и неподвижные точки
    quantorsMod.argmax = makeNative(([dom, fn], _kw, line) => requireQuantors(line).argmax(unwrapInterval(dom), toJsNumFn(fn, line)));
    quantorsMod.argmin = makeNative(([dom, fn], _kw, line) => requireQuantors(line).argmin(unwrapInterval(dom), toJsNumFn(fn, line)));
    quantorsMod.max_of = makeNative(([dom, fn], _kw, line) => requireQuantors(line).max_of(unwrapInterval(dom), toJsNumFn(fn, line)));
    quantorsMod.min_of = makeNative(([dom, fn], _kw, line) => requireQuantors(line).min_of(unwrapInterval(dom), toJsNumFn(fn, line)));
    quantorsMod.best_response = makeNative(([dom, payoff, others], _kw, line) => requireQuantors(line).best_response(unwrapInterval(dom), toJsNumFn(payoff, line), others));
    quantorsMod.pareto = makeNative(([dom, fn1, fn2], _kw, line) => requireQuantors(line).pareto(dom, toJsNumFn(fn1, line), toJsNumFn(fn2, line)));
    quantorsMod.is_monotone = makeNative(([dom, dir], kw, line) => requireQuantors(line).is_monotone(dom, String(kw.dir ?? dir ?? "inc")));
    quantorsMod.integrate = makeNative(([lo, hi, steps, fn], _kw, line) => requireQuantors(line).integrate(Number(lo), Number(hi), Number(steps), toJsNumFn(fn, line)));
    quantorsMod.derivative = makeNative(([fn, x, order], _kw, line) => requireQuantors(line).derivative(toJsNumFn(fn, line), Number(x), order === undefined ? 1 : Number(order)));
    quantorsMod.limit = makeNative(([fn, x, side], _kw, line) => requireQuantors(line).limit(toJsNumFn(fn, line), Number(x), side === undefined ? "both" : String(side)));
    quantorsMod.matrix_transpose = makeNative(([A]) => requireQuantors().matrix_transpose(A));
    quantorsMod.matrix_mul = makeNative(([A, B]) => requireQuantors().matrix_mul(A, B));
    quantorsMod.matrix_det = makeNative(([A]) => requireQuantors().matrix_det(A));
    quantorsMod.matrix_inverse = makeNative(([A]) => requireQuantors().matrix_inverse(A));
    quantorsMod.matrix_rank = makeNative(([A]) => requireQuantors().matrix_rank(A));
    quantorsMod.matrix_trace = makeNative(([A]) => requireQuantors().matrix_trace(A));
    quantorsMod.solve_linear = makeNative(([A, b]) => requireQuantors().solve_linear(A, b));
    quantorsMod.fix = makeNative(([initState, op, maxIter, tol, damping], kw, line) => {
      const opts = {
        maxIter: kw.max_iter ?? kw.maxIter ?? maxIter ?? 80,
        tol: kw.tol ?? tol ?? 1e-4,
        damping: kw.damping ?? damping ?? 0.7
      };
      const r = requireQuantors(line).fix(initState, toJsFn(op, line), opts);
      return makeDict([
        ["state", r.state],
        ["converged", Boolean(r.converged)],
        ["iterations", r.iterations],
        ["error", r.error]
      ]);
    });

    // 7. Темпоральные и асимптотические (LTL)
    quantorsMod.globally = makeNative(([traj, pred], _kw, line) => requireQuantors(line).globally(traj, toJsPred(pred, line)));
    quantorsMod.eventually = makeNative(([traj, pred], _kw, line) => requireQuantors(line).finally(traj, toJsPred(pred, line)));
    quantorsMod.finally = quantorsMod.eventually;
    quantorsMod.next = makeNative(([traj, t, pred], _kw, line) => requireQuantors(line).next(traj, Number(t), toJsPred(pred, line)));
    quantorsMod.until = makeNative(([traj, predP, predQ], _kw, line) => requireQuantors(line).until(traj, toJsPred(predP, line), toJsPred(predQ, line)));
    quantorsMod.weak_until = makeNative(([traj, predP, predQ], _kw, line) => requireQuantors(line).weak_until(traj, toJsPred(predP, line), toJsPred(predQ, line)));
    quantorsMod.release = makeNative(([traj, predP, predQ], _kw, line) => requireQuantors(line).release(traj, toJsPred(predP, line), toJsPred(predQ, line)));
    quantorsMod.eventually_always = makeNative(([traj, pred, minTail], kw, line) => requireQuantors(line).eventually_always(traj, toJsPred(pred, line), kw.min_tail ?? minTail ?? 2));
    quantorsMod.always_eventually = makeNative(([traj, pred, minHits], kw, line) => requireQuantors(line).always_eventually(traj, toJsPred(pred, line), kw.min_hits ?? minHits ?? 2));

    // 8. Пространственные и дифференциальные
    quantorsMod.neighbors = makeNative(([grid, x, y, mode, wrap], kw, line) => {
      if (!grid || grid.__scsType !== "Grid") throw new SandboxRuntimeError("neighbors() ожидает объект Grid(...)", line);
      const opts = {
        mode: String(kw.mode ?? mode ?? "moore"),
        wrap: (kw.wrap ?? wrap) !== false
      };
      return requireQuantors(line).neighbors(grid, Math.floor(Number(x)), Math.floor(Number(y)), opts);
    });
    quantorsMod.nearest = makeNative(([pt, cands, distFn], kw, line) => {
      const df = kw.dist_fn ?? kw.distFn ?? distFn ?? null;
      return requireQuantors(line).nearest(pt, cands, df ? toJsNumFn(df, line) : undefined);
    });
    quantorsMod.ball = makeNative(([pt, r, cands, distFn], kw, line) => {
      const df = kw.dist_fn ?? kw.distFn ?? distFn ?? null;
      return requireQuantors(line).ball(pt, Number(r), cands, df ? toJsNumFn(df, line) : undefined);
    });
    quantorsMod.diameter = makeNative(([dom, distFn], kw, line) => {
      const df = kw.dist_fn ?? kw.distFn ?? distFn ?? null;
      return requireQuantors(line).diameter(dom, df ? toJsNumFn(df, line) : undefined);
    });
    quantorsMod.grad = makeNative(([grid, x, y, wrap], kw, line) => {
      if (!grid || grid.__scsType !== "Grid") throw new SandboxRuntimeError("grad() ожидает объект Grid(...)", line);
      const r = requireQuantors(line).grad(grid, Math.floor(Number(x)), Math.floor(Number(y)), (kw.wrap ?? wrap) !== false);
      return makeDict([["gx", r.gx], ["gy", r.gy], ["norm", r.norm]]);
    });
    quantorsMod.laplacian = makeNative(([grid, x, y, wrap], kw, line) => {
      if (!grid || grid.__scsType !== "Grid") throw new SandboxRuntimeError("laplacian() ожидает объект Grid(...)", line);
      return requireQuantors(line).laplacian(grid, Math.floor(Number(x)), Math.floor(Number(y)), (kw.wrap ?? wrap) !== false);
    });

    // Модуль scs_sim
    const scsSimMod = Object.create(null);
    scsSimMod.__scsModule = "scs_sim";
    scsSimMod.ConsumerClass = makeNative(fnConsumerClass);
    scsSimMod.Firm = makeNative(fnFirm);
    scsSimMod.Activity = makeNative(fnActivity);
    scsSimMod.generate_classes = makeNative(fnGenerateClasses);
    scsSimMod.optimize = optimizeMod;
    scsSimMod.quantors = quantorsMod;
    scsSimMod.Q = quantorsMod;
    scsSimMod.interval = fnInterval;
    scsSimMod.Grid = makeNative(fnGrid);
    scsSimMod.Agent = makeNative(fnAgent);
    scsSimMod.plot = makeNative(([n, y, x]) => fnPlot(n, y, x));
    scsSimMod.kpi = makeNative(([l, v]) => fnKpi(l, v));
    scsSimMod.show = makeNative(([l, v]) => fnShow(l, v));
    scsSimMod.check = makeNative(([l, c]) => fnCheck(l, c));
    scsSimMod.show_set = makeNative(([l, d], _kw, line) => fnShowSet(l, d, line));
    scsSimMod.bar = makeNative(([l, v, c]) => fnBar(l, v, c));
    scsSimMod.plot_series = makeNative(([n, d], _kw, line) => fnPlotSeries(n, d, line));
    scsSimMod.plot_func = makeNative(([n, fn, lo, hi, steps], _kw, line) => fnPlotFunc(n, fn, lo, hi, steps, line));
    scsSimMod.table_row = makeNative((args) => fnTableRow(...args));
    scsSimMod.heading = makeNative(([t]) => fnHeading(t));
    scsSimMod.emit_frame = makeNative(([g, k]) => fnEmitFrame(g, k));
    scsSimMod.clear_scene = makeNative(() => fnClearScene());
    scsSimMod.draw_point = makeNative((a, kw) => fnDrawPoint(kw.x ?? a[0], kw.y ?? a[1], kw.color ?? a[2], kw.r ?? a[3], kw.label ?? a[4]));
    scsSimMod.draw_line = makeNative((a, kw) => fnDrawLine(kw.x1 ?? a[0], kw.y1 ?? a[1], kw.x2 ?? a[2], kw.y2 ?? a[3], kw.color ?? a[4], kw.width ?? a[5]));
    scsSimMod.draw_circle = makeNative((a, kw) => fnDrawCircle(kw.x ?? a[0], kw.y ?? a[1], kw.r ?? a[2], kw.color ?? a[3], kw.fill ?? a[4]));
    scsSimMod.draw_rect = makeNative((a, kw) => fnDrawRect(kw.x ?? a[0], kw.y ?? a[1], kw.w ?? a[2], kw.h ?? a[3], kw.color ?? a[4], kw.fill ?? a[5]));
    scsSimMod.draw_text = makeNative((a, kw) => fnDrawText(kw.x ?? a[0], kw.y ?? a[1], kw.text ?? a[2], kw.color ?? a[3]));
    scsSimMod.commit_frame = makeNative(() => fnCommitFrame());
    scsSimMod.get_upstream = makeNative(() => fnGetUpstream());

    const MODULES = {
      scs_sim: scsSimMod,
      quantors: quantorsMod,
      Q: quantorsMod,
      math: mathMod,
      random: randomMod,
      statistics: statsMod,
      numpy: npMod,
      np: npMod
    };

    // Глобальная область видимости (чистый null-prototype объект!)
    const globalScope = { vars: Object.create(null), parent: null };
    const G = globalScope.vars;

    // Встроенные безопасные функции Python
    G.range = makeNative((args) => {
      let start = 0, stop = 0, step = 1;
      if (args.length === 1) { stop = Math.trunc(Number(args[0])); }
      else if (args.length === 2) { start = Math.trunc(Number(args[0])); stop = Math.trunc(Number(args[1])); }
      else { start = Math.trunc(Number(args[0])); stop = Math.trunc(Number(args[1])); step = Math.trunc(Number(args[2])); }
      if (step === 0) throw new SandboxRuntimeError("range(): шаг не может быть 0");
      const out = [];
      if (step > 0) {
        for (let i = start; i < stop; i += step) {
          out.push(i);
          if (out.length > 50000) throw new SandboxRuntimeError("range(): превышен лимит длины (50 000)");
        }
      } else {
        for (let i = start; i > stop; i += step) {
          out.push(i);
          if (out.length > 50000) throw new SandboxRuntimeError("range(): превышен лимит длины (50 000)");
        }
      }
      return out;
    });
    G.len = makeNative(([x], _kw, line) => {
      if (Array.isArray(x) || typeof x === "string") return x.length;
      if (x && x.__scsDict) return Object.keys(x.map).length;
      if (x && x.__scsType === "MathSet") {
        if (x.isFinite) return x.toArray().length;
        throw new SandboxRuntimeError("len(): бесконечное множество (используйте Q.cardinality(A))", line);
      }
      throw new SandboxRuntimeError("len(): объект не имеет длины", line);
    });
    G.abs = makeNative(([x]) => isSymbolic(x) ? symFuncLocal("abs", [x]) : Math.abs(Number(x)));
    G.min = makeNative((args, kw, line) => {
      const arr = (args.length === 1 && Array.isArray(args[0])) ? args[0] : args;
      if (!arr.length) throw new SandboxRuntimeError("min(): пустой набор", line);
      if (kw && kw.key) {
        let best = arr[0];
        let bestK = Number(callValue(kw.key, [best], Object.create(null), line));
        for (let i = 1; i < arr.length; i++) {
          const k = Number(callValue(kw.key, [arr[i]], Object.create(null), line));
          if (k < bestK) { bestK = k; best = arr[i]; }
        }
        return best;
      }
      return Math.min(...arr.map(Number));
    });
    G.max = makeNative((args, kw, line) => {
      const arr = (args.length === 1 && Array.isArray(args[0])) ? args[0] : args;
      if (!arr.length) throw new SandboxRuntimeError("max(): пустой набор", line);
      if (kw && kw.key) {
        let best = arr[0];
        let bestK = Number(callValue(kw.key, [best], Object.create(null), line));
        for (let i = 1; i < arr.length; i++) {
          const k = Number(callValue(kw.key, [arr[i]], Object.create(null), line));
          if (k > bestK) { bestK = k; best = arr[i]; }
        }
        return best;
      }
      return Math.max(...arr.map(Number));
    });
    G.sum = makeNative(([arr, initOrFn = 0, wFn = null], _kw, line) => {
      if (isCallable(initOrFn)) {
        return requireQuantors(line).sum(arr, toJsNumFn(initOrFn, line), wFn ? toJsNumFn(wFn, line) : null);
      }
      if (!Array.isArray(arr)) throw new SandboxRuntimeError("sum(): ожидается список", line);
      return arr.reduce((a, b) => a + Number(b), Number(initOrFn));
    });
    G.all = makeNative((args, _kw, line) => {
      if (args.length >= 2 && isCallable(args[1])) {
        return requireQuantors(line).forall(args[0], toJsPred(args[1], line));
      }
      const arr = Array.isArray(args[0]) ? args[0] : [];
      for (let i = 0; i < arr.length; i++) if (!isTruthy(arr[i])) return false;
      return true;
    });
    G.any = makeNative((args, _kw, line) => {
      if (args.length >= 2 && isCallable(args[1])) {
        return requireQuantors(line).exists(args[0], toJsPred(args[1], line));
      }
      const arr = Array.isArray(args[0]) ? args[0] : [];
      for (let i = 0; i < arr.length; i++) if (isTruthy(arr[i])) return true;
      return false;
    });
    G.filter = makeNative(([a, b], _kw, line) => {
      if (isCallable(b)) return requireQuantors(line).filter(a, toJsPred(b, line));
      if (isCallable(a)) return requireQuantors(line).filter(b, toJsPred(a, line));
      throw new SandboxRuntimeError("filter(): ожидается функция-предикат и список", line);
    });
    G.round = makeNative(([x, d = 0]) => {
      if (isSymbolic(x)) return makeSymbolic(`round(${symOperand(x)}${d ? `, ${symOperand(d)}` : ""})`, 5);
      const f = Math.pow(10, Math.round(Number(d) || 0));
      return Math.round(Number(x) * f) / f;
    });
    G.int = makeNative(([x]) => Math.trunc(Number(x)));
    G.float = makeNative(([x]) => Number(x));
    G.str = makeNative(([x]) => formatValue(x));
    G.bool = makeNative(([x]) => isTruthy(x));
    G.list = makeNative(([x]) => Array.isArray(x) ? x.slice() : (x && x.__scsType === "MathSet" ? x.toArray() : (typeof x === "string" ? x.split("") : [])));
    G.set = quantorsMod.math_set;
    G.enumerate = makeNative(([arr, start = 0]) => {
      if (!Array.isArray(arr)) throw new SandboxRuntimeError("enumerate(): ожидается список");
      return arr.map((v, i) => [i + Number(start), v]);
    });
    G.zip = makeNative((args) => {
      if (!args.length || !args.every(Array.isArray)) throw new SandboxRuntimeError("zip(): ожидаются списки");
      const n = Math.min(...args.map(a => a.length));
      const out = [];
      for (let i = 0; i < n; i++) out.push(args.map(a => a[i]));
      return out;
    });
    G.sorted = makeNative(([arr], kw, line) => {
      if (!Array.isArray(arr)) throw new SandboxRuntimeError("sorted(): ожидается список", line);
      const cp = arr.slice();
      if (kw && kw.key) {
        const keyed = cp.map(item => ({ item, k: callValue(kw.key, [item], Object.create(null), line) }));
        keyed.sort((a, b) => (a.k > b.k ? 1 : a.k < b.k ? -1 : 0));
        if (kw.reverse) keyed.reverse();
        return keyed.map(x => x.item);
      }
      cp.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));
      if (kw.reverse) cp.reverse();
      return cp;
    });
    G.print = makeNative((args) => fnPrint(...args));

    // Прямой доступ к функциям SDK, кванторам и математике без обязательного импорта (удобно для визуальных блоков!)
    Object.assign(G, {
      plot: scsSimMod.plot,
      kpi: scsSimMod.kpi,
      show: scsSimMod.show,
      check: scsSimMod.check,
      show_set: scsSimMod.show_set,
      bar: scsSimMod.bar,
      plot_series: scsSimMod.plot_series,
      plot_func: scsSimMod.plot_func,
      table_row: scsSimMod.table_row,
      heading: scsSimMod.heading,
      emit_frame: scsSimMod.emit_frame,
      clear_scene: scsSimMod.clear_scene,
      draw_point: scsSimMod.draw_point,
      draw_line: scsSimMod.draw_line,
      draw_circle: scsSimMod.draw_circle,
      draw_rect: scsSimMod.draw_rect,
      draw_text: scsSimMod.draw_text,
      commit_frame: scsSimMod.commit_frame,
      get_upstream: scsSimMod.get_upstream,
      Grid: scsSimMod.Grid,
      Agent: scsSimMod.Agent,
      ConsumerClass: scsSimMod.ConsumerClass,
      Firm: scsSimMod.Firm,
      Activity: scsSimMod.Activity,
      generate_classes: scsSimMod.generate_classes,
      optimize: optimizeMod,
      quantors: quantorsMod,
      Q: quantorsMod,
      interval: fnInterval,
      neg: quantorsMod.neg,
      conj: quantorsMod.conj,
      disj: quantorsMod.disj,
      impl: quantorsMod.impl,
      equiv: quantorsMod.equiv,
      xor: quantorsMod.xor,
      nand: quantorsMod.nand,
      nor: quantorsMod.nor,
      nimpl: quantorsMod.nimpl,
      conv_impl: quantorsMod.conv_impl,
      big_and: quantorsMod.big_and,
      big_or: quantorsMod.big_or,
      deduce: quantorsMod.deduce,
      ite: quantorsMod.ite,
      cases: quantorsMod.cases,
      modus_ponens: quantorsMod.modus_ponens,
      modus_tollens: quantorsMod.modus_tollens,
      assert_rule: quantorsMod.assert_rule,
      forall: quantorsMod.forall,
      exists: quantorsMod.exists,
      not_exists: quantorsMod.not_exists,
      exists_unique: quantorsMod.exists_unique,
      at_most_one: quantorsMod.at_most_one,
      forall_impl: quantorsMod.forall_impl,
      exists_and: quantorsMod.exists_and,
      iota: quantorsMod.iota,
      hilbert_eps: quantorsMod.hilbert_eps,
      hilbert_epsilon: quantorsMod.hilbert_eps,
      epsilon: quantorsMod.hilbert_eps,
      eps: quantorsMod.hilbert_eps,
      "ε": quantorsMod.hilbert_eps,
      forall2: quantorsMod.forall2,
      forall_exists: quantorsMod.forall_exists,
      count_where: quantorsMod.count_where,
      at_least: quantorsMod.at_least,
      at_most: quantorsMod.at_most,
      exactly: quantorsMod.exactly,
      between_count: quantorsMod.between_count,
      most: quantorsMod.most,
      majority: quantorsMod.majority,
      parity_mod: quantorsMod.parity_mod,
      hartig: quantorsMod.hartig,
      more_than: quantorsMod.more_than,
      prod: quantorsMod.prod,
      subset_pred: quantorsMod.subset_pred,
      disjoint_pred: quantorsMod.disjoint_pred,
      map_set: quantorsMod.map_set,
      set_union: quantorsMod.set_union,
      set_inter: quantorsMod.set_inter,
      set_diff: quantorsMod.set_diff,
      math_set: quantorsMod.math_set,
      universe: quantorsMod.universe,
      finite_set: quantorsMod.finite_set,
      math_interval: quantorsMod.math_interval,
      set_builder: quantorsMod.set_builder,
      is_in: quantorsMod.is_in,
      not_in: quantorsMod.not_in,
      is_subset: quantorsMod.is_subset,
      set_eq: quantorsMod.set_eq,
      set_complement: quantorsMod.set_complement,
      set_symdiff: quantorsMod.set_symdiff,
      cartesian: quantorsMod.cartesian,
      powerset: quantorsMod.powerset,
      cardinality: quantorsMod.cardinality,
      R: global.SCSQuantors?.universe ? global.SCSQuantors.universe("R") : null,
      "ℝ": global.SCSQuantors?.universe ? global.SCSQuantors.universe("R") : null,
      R_pos: global.SCSQuantors?.universe ? global.SCSQuantors.universe("R+") : null,
      "ℝ⁺": global.SCSQuantors?.universe ? global.SCSQuantors.universe("R+") : null,
      Z: global.SCSQuantors?.universe ? global.SCSQuantors.universe("Z") : null,
      "ℤ": global.SCSQuantors?.universe ? global.SCSQuantors.universe("Z") : null,
      N: global.SCSQuantors?.universe ? global.SCSQuantors.universe("N") : null,
      "ℕ": global.SCSQuantors?.universe ? global.SCSQuantors.universe("N") : null,
      N0: global.SCSQuantors?.universe ? global.SCSQuantors.universe("N0") : null,
      "ℕ₀": global.SCSQuantors?.universe ? global.SCSQuantors.universe("N0") : null,
      Q_num: global.SCSQuantors?.universe ? global.SCSQuantors.universe("Q") : null,
      "ℚ": global.SCSQuantors?.universe ? global.SCSQuantors.universe("Q") : null,
      EMPTY: global.SCSQuantors?.universe ? global.SCSQuantors.universe("empty") : null,
      "∅": global.SCSQuantors?.universe ? global.SCSQuantors.universe("empty") : null,
      "π": Math.PI,
      "∞": Infinity,
      oo: Infinity,
      expect: quantorsMod.expect,
      variance: quantorsMod.variance,
      stddev: quantorsMod.stddev,
      quantile: quantorsMod.quantile,
      prob: quantorsMod.prob,
      cond_prob: quantorsMod.cond_prob,
      entropy: quantorsMod.entropy,
      sample: quantorsMod.sample,
      almost_all: quantorsMod.almost_all,
      argmax: quantorsMod.argmax,
      argmin: quantorsMod.argmin,
      max_of: quantorsMod.max_of,
      min_of: quantorsMod.min_of,
      best_response: quantorsMod.best_response,
      pareto: quantorsMod.pareto,
      is_monotone: quantorsMod.is_monotone,
      integrate: quantorsMod.integrate,
      fix: quantorsMod.fix,
      globally: quantorsMod.globally,
      eventually: quantorsMod.eventually,
      until: quantorsMod.until,
      weak_until: quantorsMod.weak_until,
      release: quantorsMod.release,
      eventually_always: quantorsMod.eventually_always,
      always_eventually: quantorsMod.always_eventually,
      neighbors: quantorsMod.neighbors,
      nearest: quantorsMod.nearest,
      ball: quantorsMod.ball,
      diameter: quantorsMod.diameter,
      grad: quantorsMod.grad,
      laplacian: quantorsMod.laplacian,
      math: mathMod,
      random: randomMod,
      sin: mathMod.sin,
      cos: mathMod.cos,
      tan: mathMod.tan,
      sqrt: mathMod.sqrt,
      exp: mathMod.exp,
      log: mathMod.log,
      pi: Math.PI,
      e: Math.E,
      uniform: randomMod.uniform,
      randint: randomMod.randint,
      gauss: randomMod.gauss,
      mean: statsMod.mean,
      clamp: npMod.clip
    });

    function lookup(scope, name, line) {
      let cur = scope;
      while (cur) {
        if (Object.prototype.hasOwnProperty.call(cur.vars, name)) return cur.vars[name];
        cur = cur.parent;
      }
      // Неопределённая одиночная буква — символьная константа, а не ошибка
      if (isConstantLetter(name)) return makeSymbolic(name, 5);
      throw new SandboxRuntimeError(`Переменная «${name}» не определена (строка ${line})`, line);
    }

    function assignTarget(scope, target, value, line) {
      if (target.type === "Name") {
        scope.vars[target.id] = value;
        return;
      }
      if (target.type === "Tuple") {
        if (!Array.isArray(value) || value.length !== target.items.length) {
          throw new SandboxRuntimeError(`Нельзя распаковать ${target.items.length} знач. (строка ${line})`, line);
        }
        target.items.forEach((t, i) => assignTarget(scope, t, value[i], line));
        return;
      }
      if (target.type === "Index") {
        const obj = evalExpr(target.obj, scope);
        const key = evalExpr(target.index, scope);
        if (Array.isArray(obj)) {
          let i = Math.trunc(Number(key));
          if (i < 0) i += obj.length;
          if (i < 0 || i >= obj.length) throw new SandboxRuntimeError(`Индекс ${key} вне границ списка`, line);
          obj[i] = value;
          return;
        }
        if (obj && obj.__scsDict) {
          obj.map[String(key)] = value;
          return;
        }
        throw new SandboxRuntimeError(`Нельзя присвоить по индексу в строке ${line}`, line);
      }
      if (target.type === "Attr") {
        if (FORBIDDEN_ATTRS.has(target.attr) || target.attr.startsWith("__")) {
          throw new SandboxRuntimeError(`Атрибут «.${target.attr}» запрещён`, line);
        }
        const obj = evalExpr(target.obj, scope);
        if (obj && typeof obj === "object" && (obj.__scsType || obj.__scsDict)) {
          if (obj.__scsDict) obj.map[target.attr] = value;
          else obj[target.attr] = value;
          return;
        }
        throw new SandboxRuntimeError(`Нельзя задать атрибут «.${target.attr}»`, line);
      }
      throw new SandboxRuntimeError(`Недопустимая цель присваивания (строка ${line})`, line);
    }

    function applyBinOp(op, a, b, line) {
      if (isSymbolic(a) || isSymbolic(b)) {
        switch (op) {
          case "+": return symAddLocal(a, b);
          case "-": return symSubLocal(a, b);
          case "*": return symMulLocal(a, b);
          case "/": return symDivLocal(a, b);
          case "//": return makeSymbolic(`(${symOperand(a)} // ${symOperand(b)})`, 5);
          case "%": return makeSymbolic(`(${symOperand(a)} % ${symOperand(b)})`, 5);
          case "**": return symPowLocal(a, b);
          case "impl": return makeSymbolic(`(${symOperand(a)} ⇒ ${symOperand(b)})`, 5);
          case "conv_impl": return makeSymbolic(`(${symOperand(a)} ← ${symOperand(b)})`, 5);
          case "equiv": return makeSymbolic(`(${symOperand(a)} ↔ ${symOperand(b)})`, 5);
          default: throw new SandboxRuntimeError(`Оператор ${op} не поддерживает символьные константы`, line);
        }
      }
      switch (op) {
        case "+":
          if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
          if (typeof a === "string" || typeof b === "string") return formatValue(a) + formatValue(b);
          return Number(a) + Number(b);
        case "-": return Number(a) - Number(b);
        case "*":
          if (typeof a === "string" && typeof b === "number") return a.repeat(Math.max(0, Math.min(2000, Math.trunc(b))));
          if (Array.isArray(a) && typeof b === "number") {
            const cnt = Math.max(0, Math.min(5000, Math.trunc(b)));
            const out = [];
            for (let i = 0; i < cnt; i++) out.push(...a);
            return out;
          }
          return Number(a) * Number(b);
        case "/":
          if (Number(b) === 0) throw new SandboxRuntimeError(`Деление на ноль (строка ${line})`, line);
          return Number(a) / Number(b);
        case "//":
          if (Number(b) === 0) throw new SandboxRuntimeError(`Целочисленное деление на ноль (строка ${line})`, line);
          return Math.floor(Number(a) / Number(b));
        case "%":
          if (Number(b) === 0) throw new SandboxRuntimeError(`Остаток от деления на ноль (строка ${line})`, line);
          return ((Number(a) % Number(b)) + Number(b)) % Number(b);
        case "**": return Math.pow(Number(a), Number(b));
        case "impl": return !isTruthy(a) || isTruthy(b);
        case "conv_impl": return isTruthy(a) || !isTruthy(b);
        case "equiv": return isTruthy(a) === isTruthy(b);
        default: throw new SandboxRuntimeError(`Неизвестный оператор ${op}`, line);
      }
    }

    function getAttrSafe(obj, attr, line) {
      if (FORBIDDEN_ATTRS.has(attr) || attr.startsWith("__")) {
        throw new SandboxRuntimeError(`Доступ к «.${attr}» запрещён песочницей`, line);
      }
      if (obj === null || obj === undefined) {
        throw new SandboxRuntimeError(`Нельзя обратиться к «.${attr}» у None (строка ${line})`, line);
      }
      if (Array.isArray(obj)) {
        if (attr === "append") return makeNative(([v]) => { if (obj.length >= 25000) throw new SandboxRuntimeError("Превышен размер списка (25 000)"); obj.push(v); return null; });
        if (attr === "extend") return makeNative(([arr]) => { if (Array.isArray(arr)) obj.push(...arr.slice(0, 25000 - obj.length)); return null; });
        if (attr === "pop") return makeNative(([i]) => i === undefined ? obj.pop() : obj.splice(Math.trunc(Number(i)), 1)[0]);
        if (attr === "clear") return makeNative(() => { obj.length = 0; return null; });
        if (attr === "copy") return makeNative(() => obj.slice());
        if (attr === "reverse") return makeNative(() => { obj.reverse(); return null; });
        if (attr === "sort") return makeNative((_, kw) => { obj.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)); if (kw.reverse) obj.reverse(); return null; });
        throw new SandboxRuntimeError(`У списка нет метода «.${attr}»`, line);
      }
      if (typeof obj === "string") {
        if (attr === "lower") return makeNative(() => obj.toLowerCase());
        if (attr === "upper") return makeNative(() => obj.toUpperCase());
        if (attr === "strip") return makeNative(() => obj.trim());
        if (attr === "split") return makeNative(([sep]) => sep === undefined ? obj.trim().split(/\s+/) : obj.split(String(sep)));
        if (attr === "join") return makeNative(([arr]) => Array.isArray(arr) ? arr.map(formatValue).join(obj) : "");
        if (attr === "replace") return makeNative(([a, b]) => obj.split(String(a)).join(String(b)));
        throw new SandboxRuntimeError(`У строки нет метода «.${attr}»`, line);
      }
      if (typeof obj === "object") {
        if (obj.__scsDict) {
          if (attr === "get") return makeNative(([k, d = null]) => Object.prototype.hasOwnProperty.call(obj.map, String(k)) ? obj.map[String(k)] : d);
          if (attr === "keys") return makeNative(() => Object.keys(obj.map));
          if (attr === "values") return makeNative(() => Object.values(obj.map));
          if (attr === "items") return makeNative(() => Object.entries(obj.map));
          if (Object.prototype.hasOwnProperty.call(obj.map, attr)) return obj.map[attr];
          return null;
        }
        if (Object.prototype.hasOwnProperty.call(obj, attr)) {
          const val = obj[attr];
          if (typeof val === "function") return makeNative((a) => val(...a));
          return val;
        }
      }
      throw new SandboxRuntimeError(`Атрибут «.${attr}» не найден (строка ${line})`, line);
    }

    function callValue(callee, args, kwargs, line, callerScope = null) {
      if (!callee) throw new SandboxRuntimeError(`Попытка вызвать None как функцию (строка ${line})`, line);
      if (callee.__scsNative) {
        try { return callee.fn(args, kwargs, line, callerScope || globalScope); }
        catch (err) {
          if (err instanceof SandboxRuntimeError) throw err;
          throw new SandboxRuntimeError(err.message || String(err), line);
        }
      }
      if (callee.__scsFunc) {
        if (callDepth > 48) throw new SandboxRuntimeError(`Превышена глубина рекурсии (48) в функции ${callee.name}`, line);
        callDepth++;
        const fnScope = { vars: Object.create(null), parent: callee.closure };
        callee.params.forEach((p, i) => {
          if (i < args.length) fnScope.vars[p.name] = args[i];
          else if (Object.prototype.hasOwnProperty.call(kwargs, p.name)) fnScope.vars[p.name] = kwargs[p.name];
          else if (p.defaultValue) fnScope.vars[p.name] = evalExpr(p.defaultValue, callee.closure);
          else throw new SandboxRuntimeError(`Функция ${callee.name}() требует аргумент «${p.name}»`, line);
        });
        try {
          if (callee.exprBody) return evalExpr(callee.exprBody, fnScope);
          const sig = execBlock(callee.body, fnScope);
          if (sig instanceof ReturnSignal) return sig.value;
          return null;
        } finally {
          callDepth--;
        }
      }
      throw new SandboxRuntimeError(`Объект не является функцией (строка ${line})`, line);
    }

    function evalFString(template, scope, line) {
      let out = "";
      let i = 0;
      while (i < template.length) {
        if (template[i] === "{" && template[i + 1] === "{") { out += "{"; i += 2; continue; }
        if (template[i] === "}" && template[i + 1] === "}") { out += "}"; i += 2; continue; }
        if (template[i] === "{") {
          let depth = 1, j = i + 1;
          while (j < template.length && depth > 0) {
            if (template[j] === "{") depth++;
            else if (template[j] === "}") depth--;
            j++;
          }
          const inner = template.slice(i + 1, j - 1);
          const colonIdx = inner.lastIndexOf(":");
          let exprStr = inner, fmt = "";
          if (colonIdx > 0 && /^\.\d+f$|^\d*d$/.test(inner.slice(colonIdx + 1).trim())) {
            exprStr = inner.slice(0, colonIdx);
            fmt = inner.slice(colonIdx + 1).trim();
          }
          const subAst = parseCode(exprStr);
          const subNode = subAst.body[0]?.expr;
          const val = subNode ? evalExpr(subNode, scope) : "";
          if (fmt && fmt.endsWith("f") && typeof val === "number") {
            const dec = Number(fmt.slice(1, -1)) || 2;
            out += val.toFixed(dec);
          } else {
            out += formatValue(val);
          }
          i = j;
          continue;
        }
        out += template[i++];
      }
      return out;
    }

    function evalExpr(node, scope) {
      tick(node.line);
      switch (node.type) {
        case "Literal": return node.value;
        case "Lambda":
          return {
            __scsFunc: true,
            name: "<lambda>",
            params: node.params,
            exprBody: node.body,
            body: null,
            closure: scope
          };
        case "FString": return evalFString(node.template, scope, node.line);
        case "Name": return lookup(scope, node.id, node.line);
        case "Tuple":
        case "List": return node.items.map(it => evalExpr(it, scope));
        case "Dict": return makeDict(node.entries.map(e => [formatValue(evalExpr(e.key, scope)), evalExpr(e.value, scope)]));
        case "ListComp": {
          const rawIter = evalExpr(node.iter, scope);
          const iter = (rawIter && rawIter.__scsType === "MathSet") ? rawIter.toArray() : rawIter;
          if (!Array.isArray(iter)) throw new SandboxRuntimeError("Генератор списка требует итерируемый объект", node.line);
          const out = [];
          const lcScope = { vars: Object.create(null), parent: scope };
          for (const item of iter) {
            tick(node.line);
            lcScope.vars[node.target] = item;
            if (!node.cond || isTruthy(evalExpr(node.cond, lcScope))) {
              out.push(evalExpr(node.expr, lcScope));
            }
          }
          return out;
        }
        case "UnaryOp": {
          const v = evalExpr(node.arg, scope);
          if (node.op === "-") return isSymbolic(v) ? symNegLocal(v) : -Number(v);
          if (node.op === "+") return isSymbolic(v) ? v : +Number(v);
          if (node.op === "not") return !isTruthy(v);
          return v;
        }
        case "BinOp": {
          const a = evalExpr(node.left, scope);
          const b = evalExpr(node.right, scope);
          return applyBinOp(node.op, a, b, node.line);
        }
        case "BoolOp": {
          const a = evalExpr(node.left, scope);
          if (node.op === "and") return isTruthy(a) ? evalExpr(node.right, scope) : a;
          return isTruthy(a) ? a : evalExpr(node.right, scope);
        }
        case "Ternary":
          return isTruthy(evalExpr(node.test, scope)) ? evalExpr(node.body, scope) : evalExpr(node.orelse, scope);
        case "Compare": {
          let left = evalExpr(node.left, scope);
          const SQcmp = global.SCSQuantors;
          const equalVals = (a, b) => {
            if (a === b) return true;
            if (isSymbolic(a) || isSymbolic(b)) {
              if (isSymbolic(a) && isSymbolic(b)) return a.expr === b.expr;
              return false;
            }
            if (Array.isArray(a) && Array.isArray(b)) {
              return a.length === b.length && a.every((v, idx) => equalVals(v, b[idx]));
            }
            if (a && b && a.__scsType === "MathSet" && b.__scsType === "MathSet" && SQcmp && typeof SQcmp.set_eq === "function") {
              return SQcmp.set_eq(a, b);
            }
            return false;
          };
          for (let i = 0; i < node.ops.length; i++) {
            const right = evalExpr(node.comparators[i], scope);
            const op = node.ops[i];
            let ok = false;
            if (op === "==") ok = equalVals(left, right);
            else if (op === "!=") ok = !equalVals(left, right);
            else if (op === "≈") ok = approxEqual(left, right);
            else if (op === "<") ok = left < right;
            else if (op === "<=") ok = left <= right;
            else if (op === ">") ok = left > right;
            else if (op === ">=") ok = left >= right;
            else if (op === "is") ok = left === right;
            else if (op === "is not") ok = left !== right;
            else if (op === "⊆" || op === "⊇") {
              const A = op === "⊆" ? left : right;
              const B = op === "⊆" ? right : left;
              if (SQcmp && typeof SQcmp.is_subset === "function") ok = SQcmp.is_subset(A, B);
              else if (Array.isArray(A) && Array.isArray(B)) ok = A.every(v => B.some(w => equalVals(v, w)));
            }
            else if (op === "in" || op === "not in") {
              let found = false;
              if (Array.isArray(right)) found = right.some(v => equalVals(v, left));
              else if (right && right.__scsType === "MathSet") found = right.has(left);
              else if (typeof right === "string") found = right.includes(String(left));
              else if (right && right.__scsDict) found = Object.prototype.hasOwnProperty.call(right.map, String(left));
              ok = op === "in" ? found : !found;
            }
            if (!ok) return false;
            left = right;
          }
          return true;
        }
        case "Attr": return getAttrSafe(evalExpr(node.obj, scope), node.attr, node.line);
        case "Index": {
          const obj = evalExpr(node.obj, scope);
          const key = evalExpr(node.index, scope);
          if (Array.isArray(obj) || typeof obj === "string") {
            let i = Math.trunc(Number(key));
            if (i < 0) i += obj.length;
            if (i < 0 || i >= obj.length) throw new SandboxRuntimeError(`Индекс ${key} вне границ (строка ${node.line})`, node.line);
            return obj[i];
          }
          if (obj && obj.__scsDict) {
            const k = String(key);
            if (!Object.prototype.hasOwnProperty.call(obj.map, k)) throw new SandboxRuntimeError(`Ключ "${k}" не найден в словаре`, node.line);
            return obj.map[k];
          }
          throw new SandboxRuntimeError(`Объект не поддерживает индексацию (строка ${node.line})`, node.line);
        }
        case "Slice": {
          const obj = evalExpr(node.obj, scope);
          if (!Array.isArray(obj) && typeof obj !== "string") throw new SandboxRuntimeError("Срез поддерживается только для списков и строк", node.line);
          const len = obj.length;
          let st = node.start ? Math.trunc(Number(evalExpr(node.start, scope))) : 0;
          let en = node.stop ? Math.trunc(Number(evalExpr(node.stop, scope))) : len;
          if (st < 0) st = Math.max(0, len + st);
          if (en < 0) en = Math.max(0, len + en);
          return obj.slice(st, en);
        }
        case "Call": {
          const callee = evalExpr(node.callee, scope);
          const args = node.args.map(a => evalExpr(a, scope));
          const kwargs = Object.create(null);
          for (const kw of node.kwargs) kwargs[kw.key] = evalExpr(kw.value, scope);
          return callValue(callee, args, kwargs, node.line, scope);
        }
        default:
          throw new SandboxRuntimeError(`Неподдерживаемое выражение ${node.type}`, node.line);
      }
    }

    function execBlock(stmts, scope) {
      for (const stmt of stmts) {
        tick(stmt.line);
        const sig = execStmt(stmt, scope);
        if (sig) return sig;
      }
      return null;
    }

    function execStmt(node, scope) {
      switch (node.type) {
        case "Pass": return null;
        case "Break": return new BreakSignal();
        case "Continue": return new ContinueSignal();
        case "Return": return new ReturnSignal(node.value ? evalExpr(node.value, scope) : null);
        case "Import":
          for (const item of node.names) {
            const root = item.module.split(".")[0];
            scope.vars[item.alias] = MODULES[root];
          }
          return null;
        case "ImportFrom": {
          const root = node.module.split(".")[0];
          const mod = MODULES[root];
          for (const item of node.names) {
            if (item.name === "*") {
              for (const k of Object.keys(mod)) if (!k.startsWith("__")) scope.vars[k] = mod[k];
            } else if (Object.prototype.hasOwnProperty.call(mod, item.name)) {
              scope.vars[item.alias] = mod[item.name];
            }
          }
          return null;
        }
        case "ExprStmt":
          evalExpr(node.expr, scope);
          return null;
        case "Assign": {
          const val = evalExpr(node.value, scope);
          assignTarget(scope, node.target, val, node.line);
          return null;
        }
        case "AugAssign": {
          const cur = evalExpr(node.target, scope);
          const rhs = evalExpr(node.value, scope);
          const next = applyBinOp(node.op, cur, rhs, node.line);
          assignTarget(scope, node.target, next, node.line);
          return null;
        }
        case "If": {
          if (isTruthy(evalExpr(node.test, scope))) return execBlock(node.body, scope);
          for (const el of node.elifs) {
            if (isTruthy(evalExpr(el.test, scope))) return execBlock(el.body, scope);
          }
          if (node.orelse.length) return execBlock(node.orelse, scope);
          return null;
        }
        case "For": {
          const rawIter = evalExpr(node.iter, scope);
          const iter = (rawIter && rawIter.__scsType === "MathSet") ? rawIter.toArray() : rawIter;
          if (!Array.isArray(iter) && typeof iter !== "string") {
            throw new SandboxRuntimeError(`Цикл for требует список, множество или range(...) (строка ${node.line})`, node.line);
          }
          for (const item of iter) {
            tick(node.line);
            if (node.targets.length === 1) {
              scope.vars[node.targets[0]] = item;
            } else if (Array.isArray(item) && item.length === node.targets.length) {
              node.targets.forEach((tn, idx) => { scope.vars[tn] = item[idx]; });
            } else {
              throw new SandboxRuntimeError(`Нельзя распаковать элемент цикла (строка ${node.line})`, node.line);
            }
            const sig = execBlock(node.body, scope);
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            if (sig instanceof ReturnSignal) return sig;
          }
          return null;
        }
        case "While": {
          while (isTruthy(evalExpr(node.test, scope))) {
            tick(node.line);
            const sig = execBlock(node.body, scope);
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            if (sig instanceof ReturnSignal) return sig;
          }
          return null;
        }
        case "Def": {
          scope.vars[node.name] = {
            __scsFunc: true,
            name: node.name,
            params: node.params,
            body: node.body,
            closure: scope
          };
          return null;
        }
        default:
          return null;
      }
    }

    try {
      execBlock(val.ast.body, globalScope);
      // Если определена функция simulate(params) и она не была вызвана — вызываем её автоматически
      if (globalScope.vars.simulate && globalScope.vars.simulate.__scsFunc && !econResult && !gridFrames.length && !sceneFrames.length && !Object.keys(series).length && !logs.length) {
        const paramsObj = Object.create(null);
        paramsObj.__scsType = "Params";
        paramsObj.get_upstream = () => fnGetUpstream();
        callValue(globalScope.vars.simulate, [paramsObj], Object.create(null), 1);
      }
      // Если пользователь рисовал точки/линии без commit_frame(), фиксируем итоговую сцену
      if (sceneCurrent.length > 0 && sceneFrames.length < DEGRADATION.maxVisualSceneFrames) {
        sceneFrames.push(sceneCurrent.slice());
        sceneCurrent = [];
      }
    } catch (err) {
      const elapsedMs = Number((performance.now() - t0).toFixed(1));
      const line = err.line || 1;
      const msg = err.message || String(err);
      return {
        status: "error",
        error: msg,
        errorLine: line,
        errors: [{ line, msg }],
        warnings: val.warnings,
        render_mode: "text_only",
        primaryVisual: "text",
        elapsedMs,
        opsUsed: ops,
        series,
        kpis: Array.from(kpiMap.entries()).map(([label, value]) => ({ label, value })),
        logs: [...logs, `Ошибка выполнения (стр. ${line}): ${msg}`],
        sceneFrames,
        gridFrames,
        gridWidth,
        gridHeight,
        econData: econResult?.econData || null,
        econModel,
        asciiFinal: "",
        summaryText: `ОШИБКА ВЫПОЛНЕНИЯ В ПЕСОЧНИЦЕ (строка ${line}):\n${msg}\n\nВыполнено операций до остановки: ${ops.toLocaleString("ru-RU")} (${elapsedMs} мс)`,
        finalGrid: gridFrames.length ? gridFrames[gridFrames.length - 1] : null,
        stats: { stepsRun: 0, elapsedMs, finalActive: 0, finalDensityPct: 0, peakStep: 0, peakValue: 0, clustersCount: 0 }
      };
    }

    const elapsedMs = Number((performance.now() - t0).toFixed(1));
    const seriesNames = Object.keys(series);

    // Автоматические KPI, если пользователь выводил серии графиков, но не добавил kpi()
    if (!kpiMap.size && seriesNames.length) {
      seriesNames.slice(0, 4).forEach(sn => {
        const pts = series[sn];
        if (pts.length) {
          const last = pts[pts.length - 1].y;
          kpiMap.set(sn, Number.isInteger(last) ? String(last) : last.toFixed(2));
        }
      });
    }
    if (!kpiMap.size && gridFrames.length) {
      const lastG = gridFrames[gridFrames.length - 1];
      let act = 0;
      for (let i = 0; i < lastG.length; i++) if (lastG[i] > 0.25) act++;
      kpiMap.set("Кадров", String(gridFrames.length));
      kpiMap.set("Активных клеток", String(act));
      kpiMap.set("Заполнение", `${((act / lastG.length) * 100).toFixed(1)}%`);
    }
    if (!kpiMap.size && sceneFrames.length) {
      kpiMap.set("Кадров 2D", String(sceneFrames.length));
      kpiMap.set("Объектов", String(sceneFrames[sceneFrames.length - 1].length));
    }

    const kpis = Array.from(kpiMap.entries()).map(([label, value]) => ({ label, value }));

    // Определяем главный режим визуализации
    let primaryVisual = "text";
    if (econResult) primaryVisual = "econ";
    else if (gridFrames.length) primaryVisual = "grid";
    else if (sceneFrames.length) primaryVisual = "scene";
    else if (seriesNames.length) primaryVisual = "chart";
    else if (bars.length) primaryVisual = "bars";
    else if (logs.length || kpis.length) primaryVisual = "text";
    else primaryVisual = "empty";

    const renderMode = degradedReason ? "text_only" : "visual";

    // Текстовая сводка и ASCII-снимок
    const summaryLines = [];
    if (econResult) {
      summaryLines.push(econResult.summaryText);
      if (logs.length) {
        summaryLines.push("");
        summaryLines.push("КОНСОЛЬНЫЙ ВЫВОД:");
        summaryLines.push(...logs.slice(0, 60));
      }
    } else {
      summaryLines.push("================================================================");
      summaryLines.push(`  ОТЧЁТ СИМУЛЯЦИИ (БЕЗОПАСНАЯ ПЕСОЧНИЦА): ${simName}`);
      summaryLines.push("================================================================");
      summaryLines.push(`Статус:         Успешно · Операций: ${ops.toLocaleString("ru-RU")} · Время: ${elapsedMs} мс`);
      summaryLines.push(`Режим вывода:   ${renderMode}${degradedReason ? " (автодеградация)" : ""}`);
      if (upstreamOutput) summaryLines.push(`Входная связь:  ← «${upstreamOutput.name}»`);
      if (degradedReason) summaryLines.push(`Предупреждение: ${degradedReason}`);
      if (kpis.length) {
        summaryLines.push("");
        summaryLines.push("КЛЮЧЕВЫЕ МЕТРИКИ (KPI):");
        kpis.forEach(k => summaryLines.push(`  • ${k.label}: ${k.value}`));
      }
      if (seriesNames.length) {
        summaryLines.push("");
        summaryLines.push("СВОДКА ПО ГРАФИКАМ (SERIES):");
        for (const sn of seriesNames) {
          const pts = series[sn];
          if (!pts.length) continue;
          const ys = pts.map(p => p.y);
          const minY = Math.min(...ys), maxY = Math.max(...ys);
          const firstY = ys[0], lastY = ys[ys.length - 1];
          summaryLines.push(`  • ${sn} (${pts.length} тчк): старт=${firstY.toFixed(3)} → финал=${lastY.toFixed(3)} | min=${minY.toFixed(3)}, max=${maxY.toFixed(3)}`);
        }
      }
      if (sceneFrames.length) {
        summaryLines.push("");
        summaryLines.push(`2D-СЦЕНА: ${sceneFrames.length} кадров, объектов в финальном кадре: ${sceneFrames[sceneFrames.length - 1].length}`);
      }
      if (gridFrames.length) {
        summaryLines.push("");
        summaryLines.push(`2D-СЕТКА: ${gridWidth}×${gridHeight}, кадров: ${gridFrames.length}`);
      }
      if (bars.length) {
        summaryLines.push("");
        summaryLines.push("СТОЛБЧАТАЯ ДИАГРАММА (BARS):");
        bars.forEach(b => summaryLines.push(`  • ${b.label}: ${formatValue(b.value)}`));
      }
      if (logs.length) {
        summaryLines.push("");
        summaryLines.push(`КОНСОЛЬНЫЙ ЛОГ (${logs.length} стр.):`);
        summaryLines.push(...logs.slice(0, 120));
        if (logs.length > 120) summaryLines.push(`... ещё ${logs.length - 120} стр.`);
      }
      if (!kpis.length && !seriesNames.length && !bars.length && !sceneFrames.length && !gridFrames.length && !logs.length) {
        summaryLines.push("");
        summaryLines.push("Код выполнен успешно, но не вызваны функции вывода (show, check, plot, plot_func, bar, kpi или print).");
      }
    }

    let asciiFinal = "";
    if (gridFrames.length && E && typeof E.frameToAscii === "function") {
      asciiFinal = E.frameToAscii(gridFrames[gridFrames.length - 1], gridWidth, gridHeight, gridKind);
    } else if (econResult) {
      asciiFinal = econResult.asciiFinal;
    } else if (seriesNames.length) {
      asciiFinal = renderSeriesAscii(series);
    } else if (logs.length) {
      asciiFinal = logs.slice(0, 80).join("\n");
    } else {
      asciiFinal = "(Нет ASCII-кадра для данного запуска)";
    }

    return {
      status: "ok",
      empty: false,
      name: simName,
      render_mode: renderMode,
      warning: degradedReason,
      warnings: val.warnings,
      primaryVisual,
      elapsedMs,
      opsUsed: ops,
      series,
      bars,
      kpis,
      logs,
      sceneFrames,
      gridFrames,
      gridWidth,
      gridHeight,
      gridKind,
      econData: econResult?.econData || null,
      econModel,
      asciiFinal,
      summaryText: summaryLines.join("\n"),
      finalGrid: gridFrames.length ? gridFrames[gridFrames.length - 1] : (econResult?.finalGrid || null),
      stats: {
        stepsRun: Math.max(gridFrames.length, sceneFrames.length, seriesNames.length ? series[seriesNames[0]].length : 0, econResult?.stats?.stepsRun || 0),
        elapsedMs,
        opsUsed: ops,
        finalActive: econResult?.stats?.finalActive || 0,
        finalDensityPct: econResult?.stats?.finalDensityPct || 0,
        peakStep: 0,
        peakValue: econResult?.stats?.peakValue || 0,
        clustersCount: econResult?.stats?.clustersCount || 0
      }
    };
  }

  function renderSeriesAscii(series) {
    const names = Object.keys(series);
    if (!names.length) return "";
    const first = series[names[0]];
    if (!first.length) return "";
    const W = 54, H = 14;
    const ys = first.map(p => p.y);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const span = Math.max(1e-6, maxY - minY);
    const grid = Array.from({ length: H }, () => Array(W).fill(" "));
    for (let x = 0; x < W; x++) {
      const idx = Math.min(ys.length - 1, Math.floor((x / Math.max(1, W - 1)) * (ys.length - 1)));
      const row = H - 1 - Math.round(((ys[idx] - minY) / span) * (H - 1));
      grid[Math.max(0, Math.min(H - 1, row))][x] = "█";
    }
    return `ASCII-график «${names[0]}» (min=${minY.toFixed(2)}, max=${maxY.toFixed(2)}):\n` +
      grid.map(r => "│" + r.join("")).join("\n") + "\n└" + "─".repeat(W);
  }

  global.SCSSimsSandbox = {
    ALLOWED_IMPORTS: Array.from(ALLOWED_IMPORTS),
    parseCode,
    validateCode,
    runCode
  };
})(window);
