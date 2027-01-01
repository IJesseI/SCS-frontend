/* SCS Platform — Система визуальных блоков, пользовательские блоки, двусторонний мост «Блоки ↔ Python» и AI */
(function (global) {
  "use strict";

  let blockSeq = 1;
  function makeBlockId() {
    return "blk-" + Date.now().toString(36) + "-" + (blockSeq++);
  }

  /* === 1. Категории палитры блоков (кванторы вынесены в отдельное окно) === */
  const CATEGORIES = [
    { id: "vars", label: "Переменные", color: "#ea580c" },
    { id: "control", label: "Циклы / Если", color: "#d97706" },
    { id: "math", label: "Математика", color: "#16a34a" },
    { id: "ready", label: "Готовые", color: "#7c3aed" },
    { id: "tips", label: "Подсказки", color: "#64748b" },
    { id: "scene", label: "2D / Сетка", color: "#2563eb" },
    { id: "econ", label: "Экономика", color: "#9333ea" },
    { id: "output", label: "Вывод", color: "#0891b2" },
    { id: "custom", label: "Мои блоки", color: "#db2777" }
  ];

  const QUANTOR_SUBCATEGORIES = (global.SCSQuantorCatalog && global.SCSQuantorCatalog.SUBCATEGORIES) || [];

  /* === 1b. Парсер параметров для интерактивных блоков и слайдеров === */
  // Формат: "a = 2 [0, 5, 0.1]; b = 1 [0, 8, 0.1]"
  // Допустимы также перечисление через запятую и диапазон без шага: "a=2 [0,5], b=1".
  function splitParamSpecs(text) {
    const s = String(text || "");
    const out = [];
    let cur = "", depth = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "[" || ch === "{" || ch === "(") depth++;
      else if (ch === "]" || ch === "}" || ch === ")") depth = Math.max(0, depth - 1);
      if (depth === 0 && (ch === ";" || ch === "\n" || ch === ",")) {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function parseSimpleParamNumber(raw, fallback = 0) {
    let s = String(raw ?? "").trim().replace(/,/g, ".");
    if (!s) return fallback;
    s = s.replace(/π|pi/gi, String(Math.PI)).replace(/∞/g, "Infinity");
    const n = Number(s);
    return Number.isFinite(n) ? n : fallback;
  }

  function formatParamNumber(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return "0";
    return String(Number(n.toFixed(6)));
  }

  function parseParamSpecs(text) {
    const out = [];
    for (const part of splitParamSpecs(text)) {
      const m = part.match(/^([^\s=]+)\s*=\s*(.*)$/);
      if (!m) continue;
      const name = m[1].trim();
      if (!/^[A-Za-z_$\u0370-\u03FF\u0400-\u04FF][\w$\u0370-\u03FF\u0400-\u04FF]*$/u.test(name)) continue;
      let rest = m[2].trim();
      let valueText = rest;
      let range = null;
      const rm = rest.match(/^(.*?)\s*[\[\{]\s*([^\]\}]+)\s*[\]\}]\s*$/);
      if (rm) {
        valueText = rm[1].trim();
        range = rm[2];
      } else if (rest.includes(":")) {
        const chunks = rest.split(":");
        valueText = chunks[0].trim();
        if (chunks.length >= 3) range = chunks.slice(1).join(",");
      }
      const value = parseSimpleParamNumber(valueText, NaN);
      if (!Number.isFinite(value)) continue;
      let min, max, step;
      if (range) {
        const nums = range.split(/[,:;]+/).map(s => parseSimpleParamNumber(s, NaN)).filter(Number.isFinite);
        min = nums[0];
        max = nums[1];
        step = nums[2];
      }
      const fallbackSpan = Math.max(1, Math.abs(value) || 1);
      if (!Number.isFinite(min)) min = value - fallbackSpan;
      if (!Number.isFinite(max)) max = value + fallbackSpan;
      if (max <= min) max = min + 1;
      min = Math.min(min, value);
      max = Math.max(max, value);
      if (!Number.isFinite(step) || step <= 0) step = Math.max(1e-4, Number(((max - min) / 200).toPrecision(2)));
      out.push({ name, value, min, max, step });
    }
    return out;
  }

  function formatParamSpecs(specs) {
    return (specs || []).map(p => (
      `${p.name}=${formatParamNumber(p.value)} [${formatParamNumber(p.min)}, ${formatParamNumber(p.max)}, ${formatParamNumber(p.step)}]`
    )).join("; ");
  }

  // Дополнительные измерения сверх X, Y, Z: "w = cos(t); v = t"
  // Если имя не указано, используется d4, d5, ... Измерения вычисляются, но не рисуются на графике.
  function splitLevelBy(text, seps) {
    const s = String(text || "");
    const out = [];
    let cur = "", depth = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "[" || ch === "{" || ch === "(") depth++;
      else if (ch === "]" || ch === "}" || ch === ")") depth = Math.max(0, depth - 1);
      if (depth === 0 && seps.includes(ch)) {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function safeIdentName(name, fallback = "x") {
    const s = String(name ?? "").trim();
    return /^[A-Za-z_$\u0370-\u03FF\u0400-\u04FF][\w$\u0370-\u03FF\u0400-\u04FF]*$/u.test(s) ? s : fallback;
  }

  function parseMatrixRows(text) {
    const rows = splitLevelBy(text, [";", "\n"]).map(r => splitLevelBy(r, [","]).filter(Boolean));
    return rows.length ? rows : [["1"]];
  }

  function parseVector(text) {
    const items = splitLevelBy(text, [";", ",", "\n"]).filter(Boolean);
    return items.length ? items : ["0"];
  }

  function rowsToPython(rows) {
    return `[${rows.map(r => `[${r.join(", ")}]`).join(", ")}]`;
  }

  /* === Лёгкая символьная математика для готовых блоков (производная/интеграл) === */
  function sIsNum(s) { return /^-?\d+(?:\.\d+)?$/.test(String(s).trim()); }
  function sNum(n) {
    const x = Number(n);
    return Number.isInteger(x) ? String(x) : String(Number(x.toFixed(10)));
  }
  function sAdd(a, b) {
    if (a === "0") return b;
    if (b === "0") return a;
    if (sIsNum(a) && sIsNum(b)) return sNum(Number(a) + Number(b));
    return `(${a} + ${b})`;
  }
  function sSub(a, b) {
    if (b === "0") return a;
    if (a === "0") return sNeg(b);
    if (sIsNum(a) && sIsNum(b)) return sNum(Number(a) - Number(b));
    return `(${a} - ${b})`;
  }
  function sNeg(a) {
    if (a === "0") return "0";
    if (sIsNum(a)) return sNum(-Number(a));
    return `(-(${a}))`;
  }
  function sMul(a, b) {
    if (a === "0" || b === "0") return "0";
    if (a === "1") return b;
    if (b === "1") return a;
    if (a === "-1") return sNeg(b);
    if (b === "-1") return sNeg(a);
    if (sIsNum(a) && sIsNum(b)) return sNum(Number(a) * Number(b));
    return `(${a} * ${b})`;
  }
  function sDiv(a, b) {
    if (a === "0") return "0";
    if (b === "1") return a;
    if (a === b) return "1";
    if (sIsNum(a) && sIsNum(b) && Number(b) !== 0) return sNum(Number(a) / Number(b));
    return `(${a} / ${b})`;
  }
  function sPow(a, b) {
    if (b === "0") return "1";
    if (b === "1") return a;
    if (a === "1") return "1";
    if (a === "0") return "0";
    if (sIsNum(a) && sIsNum(b)) return sNum(Math.pow(Number(a), Number(b)));
    return `(${a} ** ${b})`;
  }
  function sCall(name, arg) { return `${name}(${arg})`; }

  function astHasVar(node, varName) {
    if (!node || typeof node !== "object") return false;
    if (node.type === "Name") return node.id === varName;
    const keys = ["left", "right", "arg", "operand", "expr", "body", "test", "orelse", "callee", "obj", "index"];
    for (const k of keys) {
      if (node[k] && astHasVar(node[k], varName)) return true;
    }
    if (Array.isArray(node.args) && node.args.some(a => astHasVar(a, varName))) return true;
    if (Array.isArray(node.items) && node.items.some(a => astHasVar(a, varName))) return true;
    if (Array.isArray(node.entries) && node.entries.some(e => astHasVar(e.value, varName))) return true;
    return false;
  }

  function parseExprNodeSafe(exprStr) {
    try {
      const SB = global.SCSSimsSandbox;
      if (!SB || typeof SB.parseCode !== "function") return null;
      const ast = SB.parseCode(exprStr);
      const stmt = (ast.body || []).find(s => s.type === "ExprStmt");
      return stmt ? stmt.expr : null;
    } catch {
      return null;
    }
  }

  function diffAst(node, varName) {
    if (!node) return null;
    const S = (n) => exprToSource(n);
    if (node.type === "Literal") return "0";
    if (node.type === "Name") return node.id === varName ? "1" : "0";
    if (node.type === "UnaryOp") {
      if (node.op === "-") { const d = diffAst(node.arg, varName); return d === null ? null : sNeg(d); }
      if (node.op === "+") return diffAst(node.arg, varName);
      return null;
    }
    if (node.type === "BinOp") {
      const l = node.left, r = node.right;
      const dl = diffAst(l, varName), dr = diffAst(r, varName);
      if (dl === null || dr === null) return null;
      const L = S(l), R = S(r);
      if (node.op === "+") return sAdd(dl, dr);
      if (node.op === "-") return sSub(dl, dr);
      if (node.op === "*") return sAdd(sMul(dl, R), sMul(L, dr));
      if (node.op === "/") return sDiv(sSub(sMul(dl, R), sMul(L, dr)), sPow(R, "2"));
      if (node.op === "**") {
        const lConst = !astHasVar(l, varName);
        const rConst = !astHasVar(r, varName);
        if (rConst) return sMul(sMul(R, sPow(L, sSub(R, "1"))), dl);
        if (lConst) return sMul(sMul(sPow(L, R), sCall("log", L)), dr);
        const term1 = sDiv(sMul(dr, sCall("log", L)), "1");
        const term2 = sDiv(sMul(R, dl), L);
        return sMul(sPow(L, R), sAdd(term1, term2));
      }
      return null;
    }
    if (node.type === "Call" && node.callee?.type === "Name") {
      const fn = node.callee.id;
      const args = node.args || [];
      const d0 = args[0] ? diffAst(args[0], varName) : null;
      const A = args[0] ? S(args[0]) : "";
      if (d0 === null) return null;
      if (fn === "sin") return sMul(sCall("cos", A), d0);
      if (fn === "cos") return sMul(sNeg(sCall("sin", A)), d0);
      if (fn === "tan") return sDiv(d0, sPow(sCall("cos", A), "2"));
      if (fn === "exp") return sMul(sCall("exp", A), d0);
      if (fn === "log" && args.length === 1) return sDiv(d0, A);
      if (fn === "sqrt") return sDiv(d0, sMul("2", sCall("sqrt", A)));
      if (fn === "pow" && args.length === 2) {
        const B = S(args[1]);
        const db = diffAst(args[1], varName);
        if (db === null) return null;
        if (!astHasVar(args[1], varName)) return sMul(sMul(B, sPow(A, sSub(B, "1"))), d0);
        if (!astHasVar(args[0], varName)) return sMul(sMul(sPow(A, B), sCall("log", A)), db);
        return sMul(sPow(A, B), sAdd(sDiv(sMul(db, sCall("log", A)), "1"), sDiv(sMul(B, d0), A)));
      }
      return null;
    }
    return null;
  }

  function linearCoefAst(node, varName) {
    if (!node) return null;
    if (node.type === "Name" && node.id === varName) return "1";
    if (node.type === "UnaryOp" && node.op === "-") {
      const c = linearCoefAst(node.arg, varName);
      return c === null ? null : sNeg(c);
    }
    if (node.type === "BinOp" && node.op === "*") {
      if (!astHasVar(node.left, varName) && astHasVar(node.right, varName)) {
        const c = linearCoefAst(node.right, varName);
        return c === null ? null : sMul(exprToSource(node.left), c);
      }
      if (astHasVar(node.left, varName) && !astHasVar(node.right, varName)) {
        const c = linearCoefAst(node.left, varName);
        return c === null ? null : sMul(c, exprToSource(node.right));
      }
    }
    return null;
  }

  function integrateAst(node, varName) {
    if (!node) return null;
    const S = (n) => exprToSource(n);
    if (!astHasVar(node, varName)) return sMul(S(node), varName);
    if (node.type === "Name" && node.id === varName) return sDiv(sPow(varName, "2"), "2");
    if (node.type === "UnaryOp" && node.op === "-") {
      const a = integrateAst(node.arg, varName);
      return a === null ? null : sNeg(a);
    }
    if (node.type === "BinOp") {
      const l = node.left, r = node.right;
      if (node.op === "+") {
        const a = integrateAst(l, varName), b = integrateAst(r, varName);
        return a === null || b === null ? null : sAdd(a, b);
      }
      if (node.op === "-") {
        const a = integrateAst(l, varName), b = integrateAst(r, varName);
        return a === null || b === null ? null : sSub(a, b);
      }
      if (node.op === "*") {
        if (!astHasVar(l, varName)) {
          const b = integrateAst(r, varName);
          return b === null ? null : sMul(S(l), b);
        }
        if (!astHasVar(r, varName)) {
          const a = integrateAst(l, varName);
          return a === null ? null : sMul(S(r), a);
        }
        return null;
      }
      if (node.op === "/") {
        if (!astHasVar(r, varName)) {
          const a = integrateAst(l, varName);
          return a === null ? null : sDiv(a, S(r));
        }
        if (l.type === "Literal" && l.value === 1 && r.type === "Name" && r.id === varName) {
          return sCall("log", varName);
        }
        return null;
      }
      if (node.op === "**") {
        if (l.type === "Name" && l.id === varName) {
          const R = S(r);
          if (R === "-1") return sCall("log", varName);
          const next = sAdd(R, "1");
          return sDiv(sPow(varName, next), next);
        }
        if (!astHasVar(l, varName) && !astHasVar(r, varName)) {
          return sMul(S(node), varName);
        }
        if (!astHasVar(l, varName) && r.type === "Name" && r.id === varName) {
          return sDiv(sPow(S(l), varName), sCall("log", S(l)));
        }
        return null;
      }
      return null;
    }
    if (node.type === "Call" && node.callee?.type === "Name" && (node.args || []).length === 1) {
      const fn = node.callee.id;
      const arg = node.args[0];
      const coef = linearCoefAst(arg, varName);
      if (!coef) return null;
      const A = S(arg);
      if (fn === "sin") return sDiv(sNeg(sCall("cos", A)), coef);
      if (fn === "cos") return sDiv(sCall("sin", A), coef);
      if (fn === "exp") return sDiv(sCall("exp", A), coef);
      return null;
    }
    return null;
  }

  function parseExtraDims(text) {
    const out = [];
    let autoIdx = 4;
    for (const part of splitParamSpecs(text)) {
      const raw = part.trim();
      if (!raw) continue;
      const m = raw.match(/^([^\s=]+)\s*=\s*(.+)$/);
      let name, expr;
      if (m) {
        name = m[1].trim();
        expr = m[2].trim();
      } else {
        name = `d${autoIdx++}`;
        expr = raw;
      }
      if (!/^[A-Za-z_$\u0370-\u03FF\u0400-\u04FF][\w$\u0370-\u03FF\u0400-\u04FF]*$/u.test(name)) continue;
      if (!expr) continue;
      out.push({ name, expr });
    }
    return out;
  }

  /* === 2. Каталог встроенных визуальных блоков === */
  // Формат parts: строки (текст) или объекты { f: "fieldName", w: pxWidth, kind?: "text"|"number"|"select"|"color", opts?: [...] }
  const BLOCK_DEFS = {
    // --- Переменные ---
    var_set: {
      cat: "vars", color: "#ea580c", symbol: "x=", title: "Задать переменную",
      desc: "Создаёт или перезаписывает переменную указанным числом, строкой или выражением.",
      example: "Задать x = 10  →  x = 10",
      parts: ["Задать", { f: "name", w: 68 }, "=", { f: "expr", w: 120 }],
      defaults: { name: "x", expr: "10" }
    },
    const_def: {
      cat: "vars", color: "#ea580c", symbol: "const", title: "Определить константу",
      desc: "Задаёт константу с буквенным именем. Если поле значения оставить пустым — константа остаётся символом (просто буквой) и участвует в выражениях символьно. Если значение указано — используется число или выражение.",
      example: "Константа a = (пусто) ⇒ a остаётся буквой;  a = 2.5 ⇒ число",
      parts: ["Константа", { f: "name", w: 48 }, "=", { f: "value", w: 108 }, "(пусто = буква)"],
      defaults: { name: "a", value: "" },
      toPython(f, pad) {
        const name = safeIdentName(f.name, "a");
        const val = String(f.value ?? "").trim();
        if (!val) return `${pad}${name} = Q.symbol(${q(name)})`;
        return `${pad}${name} = ${val}`;
      }
    },
    var_change: {
      cat: "vars", color: "#ea580c", symbol: "+=", title: "Изменить переменную",
      desc: "Прибавляет (или вычитает при отрицательном значении) заданную величину к текущей переменной.",
      example: "Изменить x на 1  →  x += 1",
      parts: ["Изменить", { f: "name", w: 68 }, "на", { f: "delta", w: 100 }],
      defaults: { name: "x", delta: "1" }
    },
    list_create: {
      cat: "vars", color: "#ea580c", symbol: "[ ]", title: "Создать список",
      desc: "Создаёт новый пустой или заполненный список значений для сбора истории или работы с кванторами.",
      example: "Список items = [1, 2, 3]",
      parts: ["Список", { f: "name", w: 72 }, "= [", { f: "items", w: 110 }, "]"],
      defaults: { name: "items", items: "" }
    },
    list_append: {
      cat: "vars", color: "#ea580c", symbol: "+[ ]", title: "Добавить в список",
      desc: "Добавляет новое значение в конец существующего списка (удобно внутри цикла для накопления траектории).",
      example: "В список history добавить val",
      parts: ["В список", { f: "list", w: 72 }, "добавить", { f: "expr", w: 115 }],
      defaults: { list: "items", expr: "x" }
    },
    upstream_get: {
      cat: "vars", color: "#ea580c", symbol: "←", title: "Взять вывод цепочки",
      desc: "Загружает итоговые данные (KPI, последние значения графиков, логи) из предыдущей связанной симуляции.",
      example: "upstream['last']['Спрос']",
      parts: ["Вход из цепочки →", { f: "var", w: 80 }],
      defaults: { var: "upstream" }
    },

    // --- Управление (C-блоки с вложенностью) ---
    repeat_n: {
      cat: "control", color: "#d97706", symbol: "↻N", title: "Повторить N раз",
      desc: "Повторяет вложенные блоки ровно N раз; счётчик шага (0, 1, ..., N−1) доступен в указанной переменной.",
      example: "Повторить 60 раз (шаг t)",
      isContainer: true,
      parts: ["Повторить", { f: "count", w: 64 }, "раз  (шаг", { f: "var", w: 46 }, ")"],
      defaults: { count: "60", var: "t" }
    },
    for_range: {
      cat: "control", color: "#d97706", symbol: "for", title: "Цикл Для от..до",
      desc: "Перебирает целые числа от start до stop (не включая stop) с заданным шагом step.",
      example: "Для i от 0 до 10 шаг 2 → 0, 2, 4, 6, 8",
      isContainer: true,
      parts: ["Для", { f: "var", w: 42 }, "от", { f: "start", w: 48 }, "до", { f: "stop", w: 54 }, "шаг", { f: "step", w: 42 }],
      defaults: { var: "i", start: "0", stop: "100", step: "1" }
    },
    while_cond: {
      cat: "control", color: "#d97706", symbol: "while", title: "Цикл Пока",
      desc: "Повторяет вложенные блоки, пока условие остаётся истинным (песочница защищает от бесконечного цикла).",
      example: "Пока t < 50: t += 1",
      isContainer: true,
      parts: ["Пока", { f: "cond", w: 160 }],
      defaults: { cond: "t < 50" }
    },
    if_block: {
      cat: "control", color: "#d97706", symbol: "if", title: "Если ... то",
      desc: "Выполняет вложенные блоки только тогда, когда условие истинно (True). Удобно использовать после кванторов!",
      example: "Если all_ok то { y = 7 }",
      isContainer: true,
      parts: ["Если", { f: "cond", w: 165 }, "то"],
      defaults: { cond: "x > 0" }
    },
    if_else_block: {
      cat: "control", color: "#d97706", symbol: "if/el", title: "Если ... Иначе",
      desc: "Выполняет первую ветку при истинном условии, иначе — вторую ветку.",
      example: "Если x > 0 то { y = 1 } иначе { y = -1 }",
      isContainer: true,
      hasElse: true,
      parts: ["Если", { f: "cond", w: 160 }, "то"],
      defaults: { cond: "x > 0" }
    },

    // --- Математика ---
    math_calc: {
      cat: "math", color: "#16a34a", symbol: "f(x)", title: "Формула",
      desc: "Вычисляет произвольное математическое выражение (sin, cos, sqrt, exp, log, pi, π, **, abs, round) и записывает в переменную.",
      example: "y = sin(t * 0.2) * 10",
      parts: ["Вычислить", { f: "var", w: 66 }, "=", { f: "formula", w: 170 }],
      defaults: { var: "y", formula: "sin(t * 0.2) * 10" }
    },
    param_eq: {
      cat: "math", color: "#16a34a", symbol: "x,y,z(t)", title: "Параметрическое уравнение (с параметрами)",
      desc: "Строит параметрическую кривую x(t), y(t); поле z(t) добавляет третье измерение (3D-проекция). Параметры задаются в формате: a=2 [0, 5, 0.1]; b=1 [0, 5, 0.1] — для них автоматически появляются слайдеры. Поддерживаются любые выражения от t и параметров: sin, cos, sqrt, ^, π и т.д.",
      example: "x(t)=a*cos(t), y(t)=b*sin(t), z(t)=t, a=2 [0,5,0.1], b=1 [0,5,0.1]",
      hasParamPanel: true,
      parts: [
        "x(t)=", { f: "xExpr", w: 88 },
        "y(t)=", { f: "yExpr", w: 88 },
        "z(t)=", { f: "zExpr", w: 70 }
      ],
      defaults: {
        xExpr: "a * cos(t)",
        yExpr: "b * sin(t)",
        zExpr: "",
        extraDims: "",
        params: "a=2 [0, 5, 0.1]; b=1 [0, 5, 0.1]",
        tMin: "0",
        tMax: "2 * pi",
        steps: "180"
      },
      toPython(f, pad) {
        const specs = parseParamSpecs(f.params);
        const steps = Math.max(2, Math.min(4000, Math.round(Number(f.steps) || 180)));
        const tMin = String(f.tMin ?? "0").trim() || "0";
        const tMax = String(f.tMax ?? "2 * pi").trim() || "2 * pi";
        const xExpr = String(f.xExpr ?? "a * cos(t)").trim() || "a * cos(t)";
        const yExpr = String(f.yExpr ?? "b * sin(t)").trim() || "b * sin(t)";
        const zExpr = String(f.zExpr ?? "").trim();
        const extraDims = parseExtraDims(f.extraDims);
        const has3D = Boolean(zExpr);
        const lines = [];
        for (const p of specs) lines.push(`${pad}${p.name} = ${formatParamNumber(p.value)}`);
        lines.push(`${pad}clear_scene()`);
        if (has3D) {
          lines.push(`${pad}_param_cos = cos(0.55)`);
          lines.push(`${pad}_param_sin = sin(0.55)`);
        }
        lines.push(`${pad}_param_prev_x = None`);
        lines.push(`${pad}_param_prev_y = None`);
        lines.push(`${pad}for _param_i in range(${steps} + 1):`);
        lines.push(`${pad}    t = (${tMin}) + ((${tMax}) - (${tMin})) * _param_i / ${steps}`);
        lines.push(`${pad}    _param_x = ${xExpr}`);
        lines.push(`${pad}    _param_y = ${yExpr}`);
        if (has3D) {
          lines.push(`${pad}    _param_z = ${zExpr}`);
          lines.push(`${pad}    _param_sx = _param_x * _param_cos - _param_y * _param_sin`);
          lines.push(`${pad}    _param_sy = _param_z * 0.85 + (_param_x * _param_sin + _param_y * _param_cos) * 0.35`);
        } else {
          lines.push(`${pad}    _param_sx = _param_x`);
          lines.push(`${pad}    _param_sy = _param_y`);
        }
        // Дополнительные измерения (4-е и далее) вычисляются, но на график не выводятся
        for (const dim of extraDims) {
          lines.push(`${pad}    ${dim.name} = ${dim.expr}`);
        }
        lines.push(`${pad}    if _param_prev_x is not None:`);
        lines.push(`${pad}        draw_line(_param_prev_x, _param_prev_y, _param_sx, _param_sy, "#38bdf8", 2.5)`);
        lines.push(`${pad}    _param_prev_x = _param_sx`);
        lines.push(`${pad}    _param_prev_y = _param_sy`);
        lines.push(`${pad}commit_frame()`);
        return lines;
      }
    },
    var_slider: {
      cat: "math", color: "#16a34a", symbol: "◐", title: "Слайдер переменной",
      desc: "Задаёт или перезаписывает существующую переменную и добавляет под блоком живой слайдер с диапазоном min…max и шагом. Удобно, чтобы менять параметр формулы, графика или квантора без ручного перезапуска.",
      example: "Слайдер x от -5 до 5, шаг 0.1, значение 1",
      hasParamPanel: true,
      parts: ["Слайдер переменной", { f: "name", w: 66 }],
      defaults: { name: "x", value: "1", min: "-5", max: "5", step: "0.1" },
      toPython(f, pad) {
        return `${pad}${f.name || "x"} = ${String(f.value ?? "0").trim() || "0"}`;
      }
    },
    // --- Готовые математические блоки общего вида ---
    ready_derivative: {
      cat: "ready", color: "#7c3aed", symbol: "d/dx", title: "Производная f′(x)",
      desc: "Численная производная выражения по переменной в точке. В поля можно писать числа, буквы, переменные и целые выражения (например, a*x**2 + b*x). Если используются буквы, задайте их через «Задать переменную» или «Слайдер переменной».",
      example: "d/dx от x**3 − 2*x в точке 1.5 ⇒ 4.75",
      parts: ["d/d", { f: "var", w: 34 }, "от", { f: "expr", w: 105 }, "в точке", { f: "at", w: 50 }, "→", { f: "res", w: 54 }],
      defaults: { var: "x", expr: "x**2", at: "1", res: "df" },
      toPython(f, pad) {
        const v = safeIdentName(f.var, "x");
        const expr = String(f.expr ?? "").trim() || `${v} ** 2`;
        const at = String(f.at ?? "0").trim() || "0";
        const res = safeIdentName(f.res, "df");
        const node = parseExprNodeSafe(expr);
        const symDiff = node ? diffAst(node, v) : null;
        if (symDiff) {
          const atRaw = String(f.at ?? "").trim();
          if (!atRaw || atRaw === v) return `${pad}${res} = ${symDiff}`;
          return `${pad}${res} = (lambda ${v}: ${symDiff})(${atRaw})`;
        }
        return `${pad}${res} = Q.derivative(lambda ${v}: ${expr}, ${at})`;
      }
    },
    ready_limit: {
      cat: "ready", color: "#7c3aed", symbol: "lim", title: "Предел f(x)",
      desc: "Численный предел выражения при стремлении переменной к точке слева, справа или с обеих сторон. Значения могут быть буквами и выражениями.",
      example: "lim x→0 sin(x)/x ⇒ 1",
      parts: ["lim", { f: "var", w: 30 }, "→", { f: "at", w: 48 }, "от", { f: "expr", w: 100 }, "→", { f: "res", w: 54 }],
      defaults: { var: "x", at: "0", expr: "sin(x) / x", res: "lim_val" },
      toPython(f, pad) {
        const v = safeIdentName(f.var, "x");
        const expr = String(f.expr ?? "").trim() || v;
        const at = String(f.at ?? "0").trim() || "0";
        const res = safeIdentName(f.res, "lim_val");
        return `${pad}${res} = Q.limit(lambda ${v}: ${expr}, ${at})`;
      }
    },
    ready_integral: {
      cat: "ready", color: "#7c3aed", symbol: "∫", title: "Определённый интеграл ∫ f(x) dx",
      desc: "Вычисляет определённый интеграл выражения по переменной на отрезке [a; b]. Поля принимают числа, буквы и выражения.",
      example: "∫ от 0 до 1 x**2 dx ⇒ 0.3333",
      parts: ["∫ от", { f: "lo", w: 48 }, "до", { f: "hi", w: 48 }, { f: "expr", w: 105 }, "d", { f: "var", w: 32 }, "→", { f: "res", w: 54 }],
      defaults: { lo: "0", hi: "1", expr: "x**2", var: "x", res: "area" },
      toPython(f, pad) {
        const v = safeIdentName(f.var, "x");
        const expr = String(f.expr ?? "").trim() || `${v} ** 2`;
        const lo = String(f.lo ?? "0").trim() || "0";
        const hi = String(f.hi ?? "1").trim() || "1";
        const res = safeIdentName(f.res, "area");
        const node = parseExprNodeSafe(expr);
        const ant = node ? integrateAst(node, v) : null;
        if (ant) {
          return `${pad}${res} = (lambda ${v}: ${ant})(${hi}) - (lambda ${v}: ${ant})(${lo})`;
        }
        return `${pad}${res} = Q.integrate(${lo}, ${hi}, 300, lambda ${v}: ${expr})`;
      }
    },
    ready_matrix: {
      cat: "ready", color: "#7c3aed", symbol: "[A]", title: "Матрица",
      desc: "Создаёт матрицу из строк (строки через ;, элементы через запятую). Элементы могут быть числами, буквами или выражениями.",
      example: "Матрица A = 1, 2; 3, 4  ⇒  [[1, 2], [3, 4]]",
      parts: ["Матрица", { f: "name", w: 52 }, "=", { f: "rows", w: 165 }],
      defaults: { name: "A", rows: "1, 2; 3, 4" },
      toPython(f, pad) {
        const name = safeIdentName(f.name, "A");
        const rows = parseMatrixRows(f.rows);
        return `${pad}${name} = ${rowsToPython(rows)}`;
      }
    },
    ready_matrix_op: {
      cat: "ready", color: "#7c3aed", symbol: "det", title: "Операция с матрицей",
      desc: "Определитель, транспонирование, обратная матрица, ранг, след или произведение матриц. Матрицы можно задать буквенными именами или выражениями.",
      example: "det(A) ⇒ число; A · B ⇒ матрица",
      parts: [
        { f: "op", w: 86, kind: "select", opts: [
          { v: "matrix_det", l: "det(A)" },
          { v: "matrix_transpose", l: "Aᵀ" },
          { v: "matrix_inverse", l: "A⁻¹" },
          { v: "matrix_rank", l: "rank(A)" },
          { v: "matrix_trace", l: "tr(A)" },
          { v: "matrix_mul", l: "A · B" }
        ] },
        "A=", { f: "a", w: 48 }, "B=", { f: "b", w: 48 }, "→", { f: "res", w: 54 }
      ],
      defaults: { op: "matrix_det", a: "A", b: "B", res: "out" },
      toPython(f, pad) {
        const op = ["matrix_det", "matrix_transpose", "matrix_inverse", "matrix_rank", "matrix_trace", "matrix_mul"].includes(f.op) ? f.op : "matrix_det";
        const a = String(f.a ?? "A").trim() || "A";
        const b = String(f.b ?? "B").trim() || "B";
        const res = safeIdentName(f.res, "out");
        return op === "matrix_mul"
          ? `${pad}${res} = Q.matrix_mul(${a}, ${b})`
          : `${pad}${res} = Q.${op}(${a})`;
      }
    },
    ready_system: {
      cat: "ready", color: "#7c3aed", symbol: "A·x=b", title: "Система линейных уравнений A·x = b",
      desc: "Решает систему линейных уравнений. A — матрица коэффициентов (строки через ;), b — вектор правой части (через ; или запятую). Коэффициенты могут быть числами, буквами и выражениями.",
      example: "A = 2, 1; 1, 3; b = 5; 7 ⇒ x = [1.6, 1.8]",
      parts: ["A = [", { f: "A", w: 96 }, "]  b = [", { f: "b", w: 76 }, "] →", { f: "res", w: 54 }],
      defaults: { A: "2, 1; 1, 3", b: "5; 7", res: "sol" },
      toPython(f, pad) {
        const A = parseMatrixRows(f.A);
        const b = parseVector(f.b);
        const res = safeIdentName(f.res, "sol");
        return `${pad}${res} = Q.solve_linear(${rowsToPython(A)}, [${b.join(", ")}])`;
      }
    },
    hint_block: {
      cat: "tips", color: "#64748b", symbol: "#", title: "Блок подсказок",
      desc: "Произвольный текст подсказки или пояснения. Сохраняется в Python-коде как комментарий и не влияет на расчёт. Можно добавить несколько таких блоков.",
      example: "# Здесь будут подсказки...",
      parts: ["Подсказка:", { f: "text", w: 240 }],
      defaults: { text: "Здесь будут подсказки..." },
      toPython(f, pad) {
        const lines = String(f.text ?? "").split(/\r?\n/);
        return lines.map(ln => `${pad}# ${ln}`).join("\n").split("\n");
      }
    },
    rand_uniform: {
      cat: "math", color: "#16a34a", symbol: "U()", title: "Случайное дробное",
      desc: "Генерирует равномерно распределённое дробное число на отрезке [min, max].",
      example: "r = random.uniform(0, 1) ⇒ 0.639",
      parts: ["Случайное", { f: "var", w: 54 }, "от", { f: "min", w: 50 }, "до", { f: "max", w: 50 }],
      defaults: { var: "r", min: "0", max: "1" }
    },
    rand_int: {
      cat: "math", color: "#16a34a", symbol: "Z()", title: "Случайное целое",
      desc: "Генерирует случайное целое число от min до max включительно (например, бросок кубика 1..6).",
      example: "n = random.randint(1, 6) ⇒ 4",
      parts: ["Целое случ.", { f: "var", w: 54 }, "от", { f: "min", w: 48 }, "до", { f: "max", w: 48 }],
      defaults: { var: "n", min: "1", max: "6" }
    },
    rand_seed: {
      cat: "math", color: "#16a34a", symbol: "seed", title: "Фиксировать seed",
      desc: "Фиксирует начальное зерно генератора случайных чисел для 100% воспроизводимости экспериментов.",
      example: "random.seed(42)",
      parts: ["Задать seed генератора =", { f: "seed", w: 64 }],
      defaults: { seed: "42" }
    },

    // --- 2D-сцена и Клеточные сетки ---
    draw_point: {
      cat: "scene", color: "#2563eb", symbol: "•", title: "Точка на 2D-сцене",
      desc: "Рисует цветную точку с радиусом r в координатах (x, y) на 2D-сцене (обычно в диапазоне [0..100]).",
      example: "draw_point(50, 50, '#38bdf8', 5)",
      parts: ["Точка x=", { f: "x", w: 58 }, "y=", { f: "y", w: 58 }, "цвет", { f: "color", w: 68 }, "r=", { f: "r", w: 38 }],
      defaults: { x: "50", y: "50", color: "#38bdf8", r: "5" }
    },
    draw_circle: {
      cat: "scene", color: "#2563eb", symbol: "○", title: "Круг / орбита",
      desc: "Рисует окружность с центром (x, y) и радиусом r на 2D-сцене.",
      example: "draw_circle(50, 50, 25, '#818cf8')",
      parts: ["Круг x=", { f: "x", w: 54 }, "y=", { f: "y", w: 54 }, "r=", { f: "r", w: 44 }, "цвет", { f: "color", w: 68 }],
      defaults: { x: "50", y: "50", r: "25", color: "#818cf8" }
    },
    draw_line: {
      cat: "scene", color: "#2563eb", symbol: "╱", title: "Линия 2D",
      desc: "Проводит отрезок от (x1, y1) до (x2, y2) указанного цвета на 2D-сцене.",
      example: "draw_line(0, 0, 100, 100, '#94a3b8')",
      parts: ["Линия (", { f: "x1", w: 42 }, ",", { f: "y1", w: 42 }, ")→(", { f: "x2", w: 42 }, ",", { f: "y2", w: 42 }, ")", { f: "color", w: 64 }],
      defaults: { x1: "0", y1: "0", x2: "100", y2: "100", color: "#94a3b8" }
    },
    commit_frame: {
      cat: "scene", color: "#2563eb", symbol: "2D", title: "Зафиксировать 2D-кадр",
      desc: "Сохраняет текущие нарисованные фигуры как один кадр 2D-анимации и переходит к следующему.",
      example: "commit_frame() внутри цикла Повторить",
      parts: ["Сохранить кадр 2D-анимации"],
      defaults: {}
    },
    clear_scene: {
      cat: "scene", color: "#2563eb", symbol: "CLR", title: "Очистить 2D-сцену",
      desc: "Очищает 2D-холст перед отрисовкой нового кадра анимации.",
      example: "clear_scene() в начале каждого шага",
      parts: ["Очистить текущую 2D-сцену"],
      defaults: {}
    },
    grid_create: {
      cat: "scene", color: "#2563eb", symbol: "Grid", title: "Создать 2D-сетку",
      desc: "Создаёт двумерное клеточное поле размера W×H с выбранным начальным шаблоном (Пушка Госпера, Лес, Тепло и др.).",
      example: "grid = Grid(44, 30, 'glider-gun')",
      parts: ["Сетка", { f: "var", w: 52 }, "=", { f: "w", w: 42 }, "×", { f: "h", w: 42 }, "шаблон", { f: "pattern", w: 108, kind: "select", opts: [
        { v: "glider-gun", l: "Пушка Госпера" },
        { v: "random", l: "Случайный" },
        { v: "r-pentomino", l: "R-пентамино" },
        { v: "pulsar", l: "Пульсар" },
        { v: "forest", l: "Лес" },
        { v: "center", l: "Центр тепла" },
        { v: "empty", l: "Пустая" }
      ] }],
      defaults: { var: "grid", w: "44", h: "30", pattern: "glider-gun" }
    },
    grid_step_life: {
      cat: "scene", color: "#2563eb", symbol: "B/S", title: "Шаг автомата B/S",
      desc: "Выполняет один шаг клеточного автомата (например, Игра в жизнь Конвея B3/S23).",
      example: "grid.step_life('B3/S23')",
      parts: ["Шаг жизни", { f: "grid", w: 54 }, "правило", { f: "rule", w: 72 }],
      defaults: { grid: "grid", rule: "B3/S23" }
    },
    grid_step_diffuse: {
      cat: "scene", color: "#2563eb", symbol: "Δt", title: "Шаг диффузии",
      desc: "Выполняет шаг 2D-диффузии тепла/концентрации по сетке с коэффициентом скорости rate.",
      example: "grid.step_diffuse(0.22)",
      parts: ["Шаг диффузии", { f: "grid", w: 54 }, "скорость", { f: "rate", w: 54 }],
      defaults: { grid: "grid", rate: "0.22" }
    },
    grid_step_forest: {
      cat: "scene", color: "#2563eb", symbol: "Fire", title: "Шаг лесного пожара",
      desc: "Обновляет сетку модели лесного пожара с вероятностью роста дерева pg и возгорания pf.",
      example: "grid.step_forest(0.015, 0.002)",
      parts: ["Шаг пожара", { f: "grid", w: 54 }, "рост", { f: "pg", w: 52 }, "искра", { f: "pf", w: 52 }],
      defaults: { grid: "grid", pg: "0.015", pf: "0.002" }
    },
    grid_emit: {
      cat: "scene", color: "#2563eb", symbol: "Emit", title: "Записать кадр сетки",
      desc: "Добавляет текущее состояние 2D-сетки в покадровую анимацию результата.",
      example: "emit_frame(grid)",
      parts: ["Записать кадр сетки", { f: "grid", w: 58 }],
      defaults: { grid: "grid" }
    },

    // --- Экономика / Рынки ---
    econ_consumer: {
      cat: "econ", color: "#9333ea", symbol: "Cons", title: "Класс потребителей",
      desc: "Добавляет когорту потребителей с долей рынка share и транспортными издержками t в список consumers.",
      example: "consumers.append(ConsumerClass('Экономные', 0.6, 1.0, 50))",
      parts: ["В", { f: "list", w: 68 }, "+ Класс", { f: "name", w: 86 }, "доля", { f: "share", w: 46 }, "t=", { f: "t", w: 44 }],
      defaults: { list: "consumers", name: "Экономные", share: "0.6", t: "1.0" }
    },
    econ_gen_classes: {
      cat: "econ", color: "#9333ea", symbol: "Gen", title: "Сгенерировать N классов",
      desc: "Создаёт масштабный набор из N когорт потребителей со случайными транспортными издержками в [tmin, tmax].",
      example: "consumers = generate_classes(1500, 0.5, 6.5)",
      parts: ["Сгенерировать", { f: "count", w: 56 }, "классов →", { f: "var", w: 72 }, "t:", { f: "tmin", w: 40 }, "..", { f: "tmax", w: 40 }],
      defaults: { count: "1500", var: "consumers", tmin: "0.5", tmax: "6.5" }
    },
    econ_firm: {
      cat: "econ", color: "#9333ea", symbol: "Firm", title: "Фирма на рынке",
      desc: "Добавляет фирму на отрезок [0; 1] в позиции pos с предельными издержками cost.",
      example: "firms.append(Firm('A', 0.2, 10))",
      parts: ["В", { f: "list", w: 56 }, "+ Фирма", { f: "name", w: 44 }, "x=", { f: "pos", w: 46 }, "c=", { f: "cost", w: 46 }],
      defaults: { list: "firms", name: "A", pos: "0.2", cost: "10" }
    },
    econ_nash: {
      cat: "econ", color: "#9333ea", symbol: "Nash", title: "Равновесие Нэша (Хотеллинг)",
      desc: "Вычисляет равновесные цены, доли рынка и прибыли фирм в линейном городе Хотеллинга.",
      example: "res = optimize.nash_equilibrium(firms, consumers, market_size=1000)",
      parts: [
        "Нэш →", { f: "res", w: 50 },
        "фирмы", { f: "firms", w: 50 },
        "классы", { f: "consumers", w: 62 },
        "L=", { f: "L", w: 50 },
        "изд.", { f: "quadratic", w: 88, kind: "select", opts: [
          { v: "False", l: "Линейные" },
          { v: "True", l: "Квадратич." }
        ] }
      ],
      defaults: { res: "res", firms: "firms", consumers: "consumers", L: "1000", quadratic: "False" }
    },
    econ_salop: {
      cat: "econ", color: "#9333ea", symbol: "Salop", title: "Круговой город Салопа",
      desc: "Рассчитывает равновесное число фирм N*, цену p* и прибыль на окружности при свободном входе.",
      example: "res = optimize.salop_equilibrium(consumers, marginal_cost=10, fixed_cost=125)",
      parts: ["Салоп →", { f: "res", w: 50 }, "классы", { f: "consumers", w: 68 }, "c=", { f: "c", w: 42 }, "F=", { f: "F", w: 46 }],
      defaults: { res: "res", consumers: "consumers", c: "10", F: "125" }
    },
    econ_activity: {
      cat: "econ", color: "#9333ea", symbol: "Crop", title: "Вид хозяйства (Тюнен)",
      desc: "Добавляет сельскохозяйственную культуру с урожайностью Y, ценой p, себестоимостью c и тарифом f.",
      example: "acts.append(Activity('Зерновые', 8, 14, 5, 1.0))",
      parts: ["В", { f: "list", w: 48 }, "+ Культура", { f: "name", w: 78 }, "Y=", { f: "Y", w: 36 }, "p=", { f: "p", w: 36 }, "c=", { f: "c", w: 36 }, "f=", { f: "f", w: 38 }],
      defaults: { list: "acts", name: "Зерновые", Y: "8", p: "14", c: "5", f: "1.0" }
    },
    econ_thunen: {
      cat: "econ", color: "#9333ea", symbol: "Rings", title: "Кольца Тюнена",
      desc: "Строит кривые земельной ренты и концентрические кольца размещения хозяйств вокруг центра.",
      example: "res = optimize.thunen_rings(acts, max_dist=12)",
      parts: ["Кольца Тюнена →", { f: "res", w: 50 }, "культуры", { f: "acts", w: 56 }, "Rmax=", { f: "R", w: 44 }],
      defaults: { res: "res", acts: "acts", R: "12" }
    },

    // --- Кванторы и логические операции подключаются из SCSQuantorCatalog ---
    ...((global.SCSQuantorCatalog && global.SCSQuantorCatalog.BLOCKS) || {}),

    // --- Интуитивные инструменты вывода ---
    out_show: {
      cat: "output", color: "#0891b2", symbol: "Ans", title: "Показать ответ / значение",
      desc: "Самый простой способ вывести любой результат: показывает карточку сверху и сразу пишет строку в отчёт.",
      example: "Показать Ответ y = 7  ⇒  карточка «Ответ y: 7»",
      parts: ["Показать", { f: "label", w: 96 }, "=", { f: "expr", w: 120 }],
      defaults: { label: "Ответ y", expr: "y" }
    },
    out_check: {
      cat: "output", color: "#0891b2", symbol: "Да/Нет", title: "Показать проверку (Да / Нет)",
      desc: "Специально для булевых результатов кванторов и логики: красиво выводит «Да (True)» или «Нет (False)».",
      example: "Проверка «Все x ≥ 0»: all_ok ⇒ Да (True)",
      parts: ["Проверка", { f: "label", w: 105 }, ":", { f: "cond", w: 100 }],
      defaults: { label: "Условие верно", cond: "all_ok" }
    },
    out_show_set: {
      cat: "output", color: "#0891b2", symbol: "{A}", title: "Показать множество",
      desc: "Выводит формулу множества, его мощность |A| (число, ℵ₀ или 𝔠) и первые примеры элементов.",
      example: "Показать множество A  ⇒  {x ∈ ℝ | x >= π} | 𝔠",
      parts: ["Показать множество", { f: "label", w: 72 }, ":", { f: "domain", w: 80 }],
      defaults: { label: "A", domain: "A" }
    },
    out_plot_fn: {
      cat: "output", color: "#0891b2", symbol: "f(x)", title: "График функции y = f(x)",
      desc: "Строит плавный график функции f(x) на отрезке [a, b] одним блоком — цикл писать не нужно!",
      example: "График f(x) = sin(x) на [0, 10]",
      parts: ["График", { f: "name", w: 66 }, "f(", { f: "x", w: 26 }, ")=", { f: "expr", w: 98 }, "на [", { f: "lo", w: 36 }, ",", { f: "hi", w: 36 }, "]"],
      defaults: { name: "f(x)", x: "x", expr: "x**2", lo: "0", hi: "10" }
    },
    out_plot_series: {
      cat: "output", color: "#0891b2", symbol: "▁▃▆", title: "График по списку / множеству",
      desc: "Строит график сразу по всему готовому списку или множеству чисел без цикла.",
      example: "График по списку history",
      parts: ["График по списку", { f: "name", w: 86 }, "из", { f: "data", w: 82 }],
      defaults: { name: "Значения", data: "history" }
    },
    out_bar: {
      cat: "output", color: "#0891b2", symbol: "▌█", title: "Столбец диаграммы (сравнение)",
      desc: "Добавляет столбец на столбчатую диаграмму — удобно сравнивать итоговые величины между собой.",
      example: "Столбец «Итог y» = y  ⇒  столбчатый график",
      parts: ["Столбец", { f: "label", w: 96 }, "=", { f: "expr", w: 105 }],
      defaults: { label: "Показатель", expr: "y" }
    },
    out_plot: {
      cat: "output", color: "#0891b2", symbol: "•—•", title: "Точка на график (в цикле)",
      desc: "Добавляет одну точку к кривой графика — ставьте внутрь цикла «Повторить N раз», чтобы рисовать динамику по шагам.",
      example: "В цикле: График «Рост» значение = x",
      parts: ["Точка графика", { f: "series", w: 90 }, "=", { f: "expr", w: 112 }],
      defaults: { series: "Показатель", expr: "x" }
    },
    out_kpi: {
      cat: "output", color: "#0891b2", symbol: "KPI", title: "Карточка показателя (KPI)",
      desc: "Выводит компактную числовую или текстовую карточку под графиком.",
      example: "Метрика KPI «Итог» = round(y, 2)",
      parts: ["Карточка", { f: "label", w: 96 }, "=", { f: "expr", w: 112 }],
      defaults: { label: "Итог", expr: "y" }
    },
    out_table_row: {
      cat: "output", color: "#0891b2", symbol: "Tbl", title: "Строка таблицы в отчёте",
      desc: "Выводит аккуратную строку таблицы из двух значений в текстовый отчёт/лог.",
      example: "Таблица: «Шаг 1» | x | y",
      parts: ["Таблица", { f: "label", w: 80 }, ":", { f: "v1", w: 68 }, "|", { f: "v2", w: 68 }],
      defaults: { label: "Строка", v1: "x", v2: "y" }
    },
    out_heading: {
      cat: "output", color: "#0891b2", symbol: "H1", title: "Заголовок в отчёте",
      desc: "Добавляет заметный текстовый заголовок-разделитель в отчёт и консольный лог.",
      example: "Заголовок «Итоги проверки»",
      parts: ["Заголовок отчёта", { f: "title", w: 170 }],
      defaults: { title: "Результаты" }
    },
    out_print: {
      cat: "output", color: "#0891b2", symbol: "Log", title: "Напечатать в лог",
      desc: "Выводит произвольный текст, переменную или f-строку в консоль результата.",
      example: "Печать в лог  y  или  f'y = {y}'",
      parts: ["Печать в лог", { f: "expr", w: 180 }],
      defaults: { expr: "y" }
    },
    custom_code: {
      cat: "output", color: "#475569", symbol: "Py", title: "Своя строка Python",
      desc: "Позволяет вставить любую произвольную строку безопасного кода Python прямо между блоками.",
      example: "y = x * 2 + 1",
      parts: ["Python:", { f: "code", w: 235 }],
      defaults: { code: "# свой код Python" }
    }
  };

  function createBlock(type, overrides = {}, children = null, elseChildren = null, customDefs = []) {
    const def = BLOCK_DEFS[type] || customDefs.find(c => c.id === type);
    if (!def) {
      return { id: makeBlockId(), type: "custom_code", fields: { code: String(overrides.code || "") } };
    }
    const fields = { ...(def.defaults || {}), ...(overrides || {}) };
    const node = { id: makeBlockId(), type, fields };
    if (def.isContainer) node.children = Array.isArray(children) ? children : [];
    if (def.hasElse) node.elseChildren = Array.isArray(elseChildren) ? elseChildren : [];
    return node;
  }

  function cloneBlockDeep(blk) {
    const copy = {
      id: makeBlockId(),
      type: blk.type,
      fields: { ...(blk.fields || {}) }
    };
    if (blk.collapsed) copy.collapsed = true;
    if (Array.isArray(blk.children)) copy.children = blk.children.map(cloneBlockDeep);
    if (Array.isArray(blk.elseChildren)) copy.elseChildren = blk.elseChildren.map(cloneBlockDeep);
    return copy;
  }

  /* === 3. Генератор чистого Python из дерева блоков (Блоки → Python) === */
  function q(s) {
    return `"${String(s ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }

  function blockToLines(blk, indent, customDefs) {
    const pad = " ".repeat(indent);
    const f = blk.fields || {};
    const lines = [];

    // Пользовательский блок («Мои блоки»)
    const cDef = customDefs.find(d => d.id === blk.type);
    if (cDef) {
      let code = String(cDef.template || "pass");
      for (const pName of (cDef.params || [])) {
        code = code.split(`{${pName}}`).join(String(f[pName] ?? "0"));
      }
      for (const ln of code.split("\n")) lines.push(pad + ln);
    } else {
    switch (blk.type) {
      case "var_set":
        lines.push(`${pad}${f.name || "x"} = ${f.expr || "0"}`);
        break;
      case "var_change":
        lines.push(`${pad}${f.name || "x"} += ${f.delta || "1"}`);
        break;
      case "list_create":
        lines.push(`${pad}${f.name || "items"} = [${f.items || ""}]`);
        break;
      case "list_append":
        lines.push(`${pad}${f.list || "items"}.append(${f.expr || "0"})`);
        break;
      case "upstream_get":
        lines.push(`${pad}${f.var || "upstream"} = get_upstream()`);
        break;

      case "repeat_n":
        lines.push(`${pad}for ${f.var || "t"} in range(${f.count || "10"}):`);
        if (blk.children?.length) {
          blk.children.forEach(ch => lines.push(...blockToLines(ch, indent + 4, customDefs)));
        } else {
          lines.push(`${pad}    pass`);
        }
        break;
      case "for_range": {
        const st = String(f.step ?? "1").trim();
        const stepPart = (st && st !== "1") ? `, ${st}` : "";
        lines.push(`${pad}for ${f.var || "i"} in range(${f.start || "0"}, ${f.stop || "10"}${stepPart}):`);
        if (blk.children?.length) {
          blk.children.forEach(ch => lines.push(...blockToLines(ch, indent + 4, customDefs)));
        } else {
          lines.push(`${pad}    pass`);
        }
        break;
      }
      case "while_cond":
        lines.push(`${pad}while ${f.cond || "False"}:`);
        if (blk.children?.length) {
          blk.children.forEach(ch => lines.push(...blockToLines(ch, indent + 4, customDefs)));
        } else {
          lines.push(`${pad}    pass`);
        }
        break;
      case "if_block":
        lines.push(`${pad}if ${f.cond || "True"}:`);
        if (blk.children?.length) {
          blk.children.forEach(ch => lines.push(...blockToLines(ch, indent + 4, customDefs)));
        } else {
          lines.push(`${pad}    pass`);
        }
        break;
      case "if_else_block":
        lines.push(`${pad}if ${f.cond || "True"}:`);
        if (blk.children?.length) {
          blk.children.forEach(ch => lines.push(...blockToLines(ch, indent + 4, customDefs)));
        } else {
          lines.push(`${pad}    pass`);
        }
        lines.push(`${pad}else:`);
        if (blk.elseChildren?.length) {
          blk.elseChildren.forEach(ch => lines.push(...blockToLines(ch, indent + 4, customDefs)));
        } else {
          lines.push(`${pad}    pass`);
        }
        break;

      case "math_calc":
        lines.push(`${pad}${f.var || "y"} = ${f.formula || "0"}`);
        break;
      case "rand_uniform":
        lines.push(`${pad}${f.var || "r"} = random.uniform(${f.min || "0"}, ${f.max || "1"})`);
        break;
      case "rand_int":
        lines.push(`${pad}${f.var || "n"} = random.randint(${f.min || "1"}, ${f.max || "6"})`);
        break;
      case "rand_seed":
        lines.push(`${pad}random.seed(${f.seed || "42"})`);
        break;

      case "draw_point":
        lines.push(`${pad}draw_point(${f.x || "50"}, ${f.y || "50"}, ${q(f.color || "#38bdf8")}, ${f.r || "5"})`);
        break;
      case "draw_circle":
        lines.push(`${pad}draw_circle(${f.x || "50"}, ${f.y || "50"}, ${f.r || "20"}, ${q(f.color || "#818cf8")})`);
        break;
      case "draw_line":
        lines.push(`${pad}draw_line(${f.x1 || "0"}, ${f.y1 || "0"}, ${f.x2 || "100"}, ${f.y2 || "100"}, ${q(f.color || "#94a3b8")})`);
        break;
      case "commit_frame":
        lines.push(`${pad}commit_frame()`);
        break;
      case "clear_scene":
        lines.push(`${pad}clear_scene()`);
        break;
      case "grid_create":
        lines.push(`${pad}${f.var || "grid"} = Grid(${f.w || "44"}, ${f.h || "30"}, ${q(f.pattern || "empty")})`);
        break;
      case "grid_step_life":
        lines.push(`${pad}${f.grid || "grid"}.step_life(${q(f.rule || "B3/S23")})`);
        break;
      case "grid_step_diffuse":
        lines.push(`${pad}${f.grid || "grid"}.step_diffuse(${f.rate || "0.22"})`);
        break;
      case "grid_step_forest":
        lines.push(`${pad}${f.grid || "grid"}.step_forest(${f.pg || "0.015"}, ${f.pf || "0.002"})`);
        break;
      case "grid_emit":
        lines.push(`${pad}emit_frame(${f.grid || "grid"})`);
        break;

      case "econ_consumer":
        lines.push(`${pad}${f.list || "consumers"}.append(ConsumerClass(${q(f.name || "Класс")}, ${f.share || "0.5"}, ${f.t || "1.0"}, 50))`);
        break;
      case "econ_gen_classes":
        lines.push(`${pad}${f.var || "consumers"} = generate_classes(${f.count || "1500"}, ${f.tmin || "0.5"}, ${f.tmax || "6.5"})`);
        break;
      case "econ_firm":
        lines.push(`${pad}${f.list || "firms"}.append(Firm(${q(f.name || "A")}, ${f.pos || "0.2"}, ${f.cost || "10"}))`);
        break;
      case "econ_nash": {
        const isQuad = String(f.quadratic) === "True" || f.quadratic === true;
        lines.push(`${pad}${f.res || "res"} = optimize.nash_equilibrium(${f.firms || "firms"}, ${f.consumers || "consumers"}, market_size=${f.L || "1000"}, quadratic=${isQuad ? "True" : "False"})`);
        break;
      }
      case "econ_salop":
        lines.push(`${pad}${f.res || "res"} = optimize.salop_equilibrium(${f.consumers || "consumers"}, marginal_cost=${f.c || "10"}, fixed_cost=${f.F || "125"})`);
        break;
      case "econ_activity":
        lines.push(`${pad}${f.list || "acts"}.append(Activity(${q(f.name || "Зерновые")}, ${f.Y || "8"}, ${f.p || "14"}, ${f.c || "5"}, ${f.f || "1.0"}))`);
        break;
      case "econ_thunen":
        lines.push(`${pad}${f.res || "res"} = optimize.thunen_rings(${f.acts || "acts"}, max_dist=${f.R || "12"})`);
        break;

      case "out_show":
        lines.push(`${pad}show(${q(f.label || "Ответ")}, ${f.expr || "y"})`);
        break;
      case "out_check":
        lines.push(`${pad}check(${q(f.label || "Условие верно")}, ${f.cond || "all_ok"})`);
        break;
      case "out_show_set":
        lines.push(`${pad}show_set(${q(f.label || "A")}, ${f.domain || "A"})`);
        break;
      case "out_plot_fn":
        lines.push(`${pad}plot_func(${q(f.name || "f(x)")}, lambda ${f.x || "x"}: ${f.expr || "x"}, ${f.lo || "0"}, ${f.hi || "10"})`);
        break;
      case "out_plot_series":
        lines.push(`${pad}plot_series(${q(f.name || "Значения")}, ${f.data || "history"})`);
        break;
      case "out_bar":
        lines.push(`${pad}bar(${q(f.label || "Показатель")}, ${f.expr || "0"})`);
        break;
      case "out_table_row":
        lines.push(`${pad}table_row(${q(f.label || "Строка")}, ${f.v1 || "x"}, ${f.v2 || "y"})`);
        break;
      case "out_heading":
        lines.push(`${pad}heading(${q(f.title || "Результаты")})`);
        break;
      case "out_plot":
        lines.push(`${pad}plot(${q(f.series || "Серия")}, ${f.expr || "0"})`);
        break;
      case "out_kpi":
        lines.push(`${pad}kpi(${q(f.label || "KPI")}, ${f.expr || "0"})`);
        break;
      case "out_print":
        lines.push(`${pad}print(${f.expr || '""'})`);
        break;
      case "custom_code":
        lines.push(`${pad}${f.code || "pass"}`);
        break;
      default: {
        const bDef = BLOCK_DEFS[blk.type];
        if (bDef && typeof bDef.toPython === "function") {
          const out = bDef.toPython(f, pad, q, blk, indent, customDefs, blockToLines);
          if (Array.isArray(out)) lines.push(...out);
          else lines.push(out);
        } else {
          lines.push(`${pad}${f.code || "pass"}`);
        }
        break;
      }
    }
    }

    // Любой блок может содержать вложенные блоки: для C-контейнеров они уже
    // обработаны внутри switch выше, для остальных выполняются после родителя.
    const defForNest = BLOCK_DEFS[blk.type];
    const handledContainer = (
      blk.type === "repeat_n" || blk.type === "for_range" || blk.type === "while_cond" ||
      blk.type === "if_block" || blk.type === "if_else_block" ||
      Boolean(defForNest && defForNest.isContainer) || Boolean(cDef && cDef.isContainer)
    );
    if (!handledContainer && Array.isArray(blk.children) && blk.children.length) {
      for (const ch of blk.children) {
        lines.push(...blockToLines(ch, indent, customDefs));
      }
    }
    return lines;
  }

  function blocksToPython(blocks, customDefs = []) {
    if (!Array.isArray(blocks) || !blocks.length) return "";
    const out = [];
    for (const blk of blocks) {
      out.push(...blockToLines(blk, 0, customDefs));
    }
    return out.join("\n");
  }

  // Возвращает Python-выражение блока (правую часть его единственного присваивания)
  // или null, если блок нельзя использовать как выражение (цикл, вывод, несколько строк и т.п.).
  function blockToExpression(blk, customDefs = []) {
    if (!blk) return null;
    if ((Array.isArray(blk.children) && blk.children.length) ||
        (Array.isArray(blk.elseChildren) && blk.elseChildren.length)) {
      return null;
    }
    const clone = { ...blk, fields: { ...(blk.fields || {}) }, children: [], elseChildren: [] };
    let lines;
    try {
      lines = blockToLines(clone, 0, customDefs);
    } catch {
      return null;
    }
    if (!Array.isArray(lines) || lines.length !== 1) return null;
    const line = String(lines[0]).trim();
    const m = line.match(/^[A-Za-z_$\u0370-\u03FF\u0400-\u04FF][\w$\u0370-\u03FF\u0400-\u04FF]*\s*=\s*(?!=)(.+)$/);
    return m ? m[1].trim() : null;
  }

  /* === 4. Обратный мост: Python AST → Дерево блоков (Python → Блоки) === */
  function exprPrec(node) {
    if (!node) return 100;
    switch (node.type) {
      case "Lambda": return 0;
      case "Ternary": return 1;
      case "BoolOp": return node.op === "or" ? 2 : 3;
      case "UnaryOp": return node.op === "not" ? 4 : 8;
      case "Compare": return 5;
      case "BinOp":
        if (node.op === "+" || node.op === "-") return 6;
        if (node.op === "*" || node.op === "/" || node.op === "//" || node.op === "%") return 7;
        if (node.op === "**") return 9;
        return 6;
      default: return 10;
    }
  }

  function wrapExpr(node, parentPrec, strict = false) {
    const s = exprToSource(node);
    const p = exprPrec(node);
    return (strict ? p <= parentPrec : p < parentPrec) ? `(${s})` : s;
  }

  function exprToSource(node) {
    if (!node) return "";
    switch (node.type) {
      case "Literal":
        if (typeof node.value === "string") return q(node.value);
        if (typeof node.value === "boolean") return node.value ? "True" : "False";
        if (node.value === null) return "None";
        return String(node.value);
      case "Lambda": {
        const ps = (node.params || []).map(p => p.defaultValue ? `${p.name}=${exprToSource(p.defaultValue)}` : p.name).join(", ");
        return `lambda ${ps}: ${exprToSource(node.body)}`;
      }
      case "ListComp":
        return `[${exprToSource(node.expr)} for ${node.target} in ${exprToSource(node.iter)}${node.cond ? ` if ${exprToSource(node.cond)}` : ""}]`;
      case "FString": return `f"${node.template}"`;
      case "Name": return node.id;
      case "UnaryOp": {
        const p = exprPrec(node);
        return node.op === "not"
          ? `not ${wrapExpr(node.arg, p)}`
          : `${node.op}${wrapExpr(node.arg, p)}`;
      }
      case "BinOp": {
        const p = exprPrec(node);
        const leftStrict = node.op === "**";
        const rightStrict = node.op === "-" || node.op === "/" || node.op === "//" || node.op === "%";
        return `${wrapExpr(node.left, p, leftStrict)} ${node.op} ${wrapExpr(node.right, p, rightStrict)}`;
      }
      case "BoolOp": {
        const p = exprPrec(node);
        return `${wrapExpr(node.left, p)} ${node.op} ${wrapExpr(node.right, p)}`;
      }
      case "Compare": {
        let s = wrapExpr(node.left, 5, true);
        node.ops.forEach((op, i) => { s += ` ${op} ${wrapExpr(node.comparators[i], 5, true)}`; });
        return s;
      }
      case "Ternary": return `${wrapExpr(node.body, 2)} if ${wrapExpr(node.test, 2)} else ${wrapExpr(node.orelse, 1)}`;
      case "List": return `[${node.items.map(exprToSource).join(", ")}]`;
      case "Tuple": return node.items.map(exprToSource).join(", ");
      case "Dict": return `{${node.entries.map(e => `${exprToSource(e.key)}: ${exprToSource(e.value)}`).join(", ")}}`;
      case "Attr": return `${exprToSource(node.obj)}.${node.attr}`;
      case "Index": return `${exprToSource(node.obj)}[${exprToSource(node.index)}]`;
      case "Slice":
        return `${exprToSource(node.obj)}[${node.start ? exprToSource(node.start) : ""}:${node.stop ? exprToSource(node.stop) : ""}${node.step ? `:${exprToSource(node.step)}` : ""}]`;
      case "Call": {
        const args = node.args.map(exprToSource);
        const kw = (node.kwargs || []).map(k => `${k.key}=${exprToSource(k.value)}`);
        return `${exprToSource(node.callee)}(${[...args, ...kw].join(", ")})`;
      }
      default: return "";
    }
  }

  function strVal(node, fallback = "") {
    if (!node) return fallback;
    if (node.type === "Literal" && typeof node.value === "string") return node.value;
    return exprToSource(node) || fallback;
  }

  function getKwOrArg(call, idx, key, fallback = "") {
    const kw = (call.kwargs || []).find(k => k.key === key);
    if (kw) return kw.value;
    return call.args[idx] || null;
  }

  function stmtToBlock(stmt) {
    if (!stmt || stmt.type === "Pass") return null;

    if (stmt.type === "For" && stmt.targets.length === 1 && stmt.iter?.type === "Call" && stmt.iter.callee?.type === "Name" && stmt.iter.callee.id === "range") {
      const args = stmt.iter.args;
      const children = stmt.body.map(stmtToBlock).filter(Boolean);
      if (args.length === 1) {
        return createBlock("repeat_n", { var: stmt.targets[0], count: exprToSource(args[0]) }, children);
      }
      return createBlock("for_range", {
        var: stmt.targets[0],
        start: exprToSource(args[0]),
        stop: exprToSource(args[1]),
        step: args[2] ? exprToSource(args[2]) : "1"
      }, children);
    }

    if (stmt.type === "While") {
      const children = stmt.body.map(stmtToBlock).filter(Boolean);
      return createBlock("while_cond", { cond: exprToSource(stmt.test) }, children);
    }

    if (stmt.type === "If" && (!stmt.elifs || !stmt.elifs.length)) {
      const children = stmt.body.map(stmtToBlock).filter(Boolean);
      if (stmt.orelse?.length) {
        const elseChildren = stmt.orelse.map(stmtToBlock).filter(Boolean);
        return createBlock("if_else_block", { cond: exprToSource(stmt.test) }, children, elseChildren);
      }
      return createBlock("if_block", { cond: exprToSource(stmt.test) }, children);
    }

    if (stmt.type === "AugAssign" && stmt.target?.type === "Name" && stmt.op === "+") {
      return createBlock("var_change", { name: stmt.target.id, delta: exprToSource(stmt.value) });
    }

    if (stmt.type === "Assign" && stmt.target?.type === "Name") {
      const varName = stmt.target.id;
      const v = stmt.value;
      if (v.type === "List") {
        return createBlock("list_create", { name: varName, items: v.items.map(exprToSource).join(", ") });
      }
      if (v.type === "Call") {
        const callee = exprToSource(v.callee);
        if (callee === "get_upstream") return createBlock("upstream_get", { var: varName });
        if (callee === "random.uniform" || callee === "uniform") {
          return createBlock("rand_uniform", { var: varName, min: exprToSource(v.args[0]) || "0", max: exprToSource(v.args[1]) || "1" });
        }
        if (callee === "random.randint" || callee === "randint") {
          return createBlock("rand_int", { var: varName, min: exprToSource(v.args[0]) || "1", max: exprToSource(v.args[1]) || "6" });
        }
        if (callee === "Grid") {
          return createBlock("grid_create", {
            var: varName,
            w: exprToSource(getKwOrArg(v, 0, "w")) || "44",
            h: exprToSource(getKwOrArg(v, 1, "h")) || "30",
            pattern: strVal(getKwOrArg(v, 2, "pattern"), "empty")
          });
        }
        if (callee === "generate_classes") {
          return createBlock("econ_gen_classes", {
            var: varName,
            count: exprToSource(getKwOrArg(v, 0, "count")) || "1500",
            tmin: exprToSource(getKwOrArg(v, 1, "t_min")) || "0.5",
            tmax: exprToSource(getKwOrArg(v, 2, "t_max")) || "6.5"
          });
        }
        if (callee === "optimize.nash_equilibrium") {
          const quadNode = getKwOrArg(v, 3, "quadratic");
          const quadVal = quadNode && ((quadNode.type === "Literal" && quadNode.value === true) || exprToSource(quadNode) === "True") ? "True" : "False";
          return createBlock("econ_nash", {
            res: varName,
            firms: exprToSource(getKwOrArg(v, 0, "firms")) || "firms",
            consumers: exprToSource(getKwOrArg(v, 1, "consumers")) || "consumers",
            L: exprToSource(getKwOrArg(v, 2, "market_size")) || "1000",
            quadratic: quadVal
          });
        }
        if (callee === "optimize.salop_equilibrium") {
          return createBlock("econ_salop", {
            res: varName,
            consumers: exprToSource(getKwOrArg(v, 0, "consumers")) || "consumers",
            c: exprToSource(getKwOrArg(v, 2, "marginal_cost")) || "10",
            F: exprToSource(getKwOrArg(v, 3, "fixed_cost")) || "125"
          });
        }
        if (callee === "optimize.thunen_rings") {
          return createBlock("econ_thunen", {
            res: varName,
            acts: exprToSource(getKwOrArg(v, 0, "activities")) || "acts",
            R: exprToSource(getKwOrArg(v, 1, "max_dist")) || "12"
          });
        }
      }
      if (global.SCSQuantorCatalog && typeof global.SCSQuantorCatalog.fromAst === "function") {
        const qBlk = global.SCSQuantorCatalog.fromAst(v, varName, { exprToSource, strVal, getKwOrArg, createBlock });
        if (qBlk) return qBlk;
      }
      const exprStr = exprToSource(v);
      const isFormula = /[+\-*/]|sin|cos|sqrt|exp|log/.test(exprStr) && !/^-?\d+(\.\d+)?$/.test(exprStr);
      return createBlock(isFormula ? "math_calc" : "var_set", isFormula ? { var: varName, formula: exprStr } : { name: varName, expr: exprStr });
    }

    if (stmt.type === "ExprStmt" && stmt.expr?.type === "Call") {
      const c = stmt.expr;
      const callee = exprToSource(c.callee);
      if (callee === "show") return createBlock("out_show", { label: strVal(c.args[0], "Ответ"), expr: exprToSource(c.args[1]) || "y" });
      if (callee === "check") return createBlock("out_check", { label: strVal(c.args[0], "Условие верно"), cond: exprToSource(c.args[1]) || "all_ok" });
      if (callee === "show_set") return createBlock("out_show_set", { label: strVal(c.args[0], "A"), domain: exprToSource(c.args[1]) || "A" });
      if (callee === "plot_func" && c.args[1]?.type === "Lambda") {
        return createBlock("out_plot_fn", {
          name: strVal(c.args[0], "f(x)"),
          x: c.args[1].params?.[0]?.name || "x",
          expr: exprToSource(c.args[1].body) || "x",
          lo: exprToSource(c.args[2]) || "0",
          hi: exprToSource(c.args[3]) || "10"
        });
      }
      if (callee === "plot_series") return createBlock("out_plot_series", { name: strVal(c.args[0], "Значения"), data: exprToSource(c.args[1]) || "history" });
      if (callee === "bar") return createBlock("out_bar", { label: strVal(c.args[0], "Показатель"), expr: exprToSource(c.args[1]) || "0" });
      if (callee === "table_row") return createBlock("out_table_row", { label: strVal(c.args[0], "Строка"), v1: exprToSource(c.args[1]) || "x", v2: exprToSource(c.args[2]) || "y" });
      if (callee === "heading") return createBlock("out_heading", { title: strVal(c.args[0], "Результаты") });
      if (callee === "plot") return createBlock("out_plot", { series: strVal(c.args[0], "Серия"), expr: exprToSource(c.args[1]) || "0" });
      if (callee === "kpi") return createBlock("out_kpi", { label: strVal(c.args[0], "KPI"), expr: exprToSource(c.args[1]) || "0" });
      if (callee === "print") return createBlock("out_print", { expr: c.args.map(exprToSource).join(", ") });
      if (callee === "commit_frame") return createBlock("commit_frame");
      if (callee === "clear_scene") return createBlock("clear_scene");
      if (callee === "random.seed") return createBlock("rand_seed", { seed: exprToSource(c.args[0]) || "42" });
      if (callee === "emit_frame") return createBlock("grid_emit", { grid: exprToSource(c.args[0]) || "grid" });
      if (callee === "draw_point") {
        return createBlock("draw_point", {
          x: exprToSource(getKwOrArg(c, 0, "x")) || "50",
          y: exprToSource(getKwOrArg(c, 1, "y")) || "50",
          color: strVal(getKwOrArg(c, 2, "color"), "#38bdf8"),
          r: exprToSource(getKwOrArg(c, 3, "r")) || "5"
        });
      }
      if (callee === "draw_circle") {
        return createBlock("draw_circle", {
          x: exprToSource(getKwOrArg(c, 0, "x")) || "50",
          y: exprToSource(getKwOrArg(c, 1, "y")) || "50",
          r: exprToSource(getKwOrArg(c, 2, "r")) || "20",
          color: strVal(getKwOrArg(c, 3, "color"), "#818cf8")
        });
      }
      if (callee === "draw_line") {
        return createBlock("draw_line", {
          x1: exprToSource(c.args[0]) || "0",
          y1: exprToSource(c.args[1]) || "0",
          x2: exprToSource(c.args[2]) || "100",
          y2: exprToSource(c.args[3]) || "100",
          color: strVal(c.args[4], "#94a3b8")
        });
      }
      if (c.callee?.type === "Attr" && c.callee.obj?.type === "Name") {
        const objName = c.callee.obj.id;
        const m = c.callee.attr;
        if (m === "step_life") return createBlock("grid_step_life", { grid: objName, rule: strVal(c.args[0], "B3/S23") });
        if (m === "step_diffuse") return createBlock("grid_step_diffuse", { grid: objName, rate: exprToSource(c.args[0]) || "0.22" });
        if (m === "step_forest") return createBlock("grid_step_forest", { grid: objName, pg: exprToSource(c.args[0]) || "0.015", pf: exprToSource(c.args[1]) || "0.002" });
        if (m === "append" && c.args[0]?.type === "Call") {
          const inner = c.args[0];
          const ic = exprToSource(inner.callee);
          if (ic === "ConsumerClass") {
            return createBlock("econ_consumer", {
              list: objName,
              name: strVal(getKwOrArg(inner, 0, "name"), "Класс"),
              share: exprToSource(getKwOrArg(inner, 1, "share")) || "0.5",
              t: exprToSource(getKwOrArg(inner, 2, "transport_cost")) || "1.0"
            });
          }
          if (ic === "Firm") {
            return createBlock("econ_firm", {
              list: objName,
              name: strVal(getKwOrArg(inner, 0, "name"), "A"),
              pos: exprToSource(getKwOrArg(inner, 1, "pos")) || "0.2",
              cost: exprToSource(getKwOrArg(inner, 2, "cost")) || "10"
            });
          }
          if (ic === "Activity") {
            return createBlock("econ_activity", {
              list: objName,
              name: strVal(getKwOrArg(inner, 0, "name"), "Зерновые"),
              Y: exprToSource(getKwOrArg(inner, 1, "Y")) || "8",
              p: exprToSource(getKwOrArg(inner, 2, "p")) || "14",
              c: exprToSource(getKwOrArg(inner, 3, "c")) || "5",
              f: exprToSource(getKwOrArg(inner, 4, "f")) || "1.0"
            });
          }
        }
        if (m === "append") {
          return createBlock("list_append", { list: objName, expr: exprToSource(c.args[0]) || "0" });
        }
      }
    }

    // Честный фолбэк для любых произвольных конструкций (def, импорты, генераторы списков и т.д.)
    if (stmt.rawLine) {
      return createBlock("custom_code", { code: stmt.rawLine });
    }
    return null;
  }

  function pythonToBlocks(code) {
    const trimmed = String(code || "").trim();
    if (!trimmed) return { ok: true, blocks: [] };
    try {
      const ast = global.SCSSimsSandbox.parseCode(code);
      const blocks = [];
      for (const stmt of ast.body) {
        if (stmt.type === "Import" || stmt.type === "ImportFrom") continue;
        const b = stmtToBlock(stmt);
        if (b) blocks.push(b);
      }
      return { ok: true, blocks };
    } catch (err) {
      return { ok: false, error: err.message, line: err.line || 1, blocks: [] };
    }
  }

  /* === 5. Библиотека шаблонов (все шаблоны — настоящие визуальные блоки, которые можно менять!) === */
  const TEMPLATES = [
    {
      id: "tpl-empty",
      title: "Пустой слайд (с нуля)",
      badge: "0 блоков",
      desc: "Чистый холст без готовых моделей — перетащите любые блоки из палитры или напишите свой код Python.",
      buildBlocks: () => []
    },
    {
      id: "tpl-lotka",
      title: "Хищник — Жертва (Лотка–Вольтерра)",
      badge: "Экология · График",
      desc: "Динамика популяций зайцев и волков, собранная из обычных блоков переменных, формул и цикла Повторить.",
      buildBlocks: () => [
        createBlock("var_set", { name: "prey", expr: "40" }),
        createBlock("var_set", { name: "pred", expr: "9" }),
        createBlock("var_set", { name: "dt", expr: "0.08" }),
        createBlock("repeat_n", { count: "180", var: "t" }, [
          createBlock("math_calc", { var: "d_prey", formula: "(0.9 * prey - 0.04 * prey * pred) * dt" }),
          createBlock("math_calc", { var: "d_pred", formula: "(0.015 * prey * pred - 0.6 * pred) * dt" }),
          createBlock("var_change", { name: "prey", delta: "d_prey" }),
          createBlock("var_change", { name: "pred", delta: "d_pred" }),
          createBlock("out_plot", { series: "Жертвы (зайцы)", expr: "prey" }),
          createBlock("out_plot", { series: "Хищники (волки)", expr: "pred" })
        ]),
        createBlock("out_kpi", { label: "Жертвы (финал)", expr: "round(prey, 1)" }),
        createBlock("out_kpi", { label: "Хищники (финал)", expr: "round(pred, 1)" })
      ]
    },
    {
      id: "tpl-sir",
      title: "Эпидемия SIR (S, I, R)",
      badge: "Биология · 3 кривые",
      desc: "Классическая модель распространения инфекции: восприимчивые S, инфицированные I и выздоровевшие R.",
      buildBlocks: () => [
        createBlock("var_set", { name: "S", expr: "990" }),
        createBlock("var_set", { name: "I", expr: "10" }),
        createBlock("var_set", { name: "R", expr: "0" }),
        createBlock("var_set", { name: "peak_I", expr: "0" }),
        createBlock("repeat_n", { count: "120", var: "day" }, [
          createBlock("math_calc", { var: "new_inf", formula: "0.35 * S * I / 1000" }),
          createBlock("math_calc", { var: "new_rec", formula: "0.10 * I" }),
          createBlock("var_change", { name: "S", delta: "-new_inf" }),
          createBlock("var_change", { name: "I", delta: "new_inf - new_rec" }),
          createBlock("var_change", { name: "R", delta: "new_rec" }),
          createBlock("if_block", { cond: "I > peak_I" }, [
            createBlock("var_set", { name: "peak_I", expr: "I" })
          ]),
          createBlock("out_plot", { series: "Здоровые (S)", expr: "S" }),
          createBlock("out_plot", { series: "Заражённые (I)", expr: "I" }),
          createBlock("out_plot", { series: "Выздоровевшие (R)", expr: "R" })
        ]),
        createBlock("out_kpi", { label: "Пик заражённых", expr: "round(peak_I, 1)" }),
        createBlock("out_kpi", { label: "Переболело (R)", expr: "round(R, 1)" })
      ]
    },
    {
      id: "tpl-montecarlo",
      title: "Метод Монте-Карло (расчёт π)",
      badge: "2D-сцена · Вероятность",
      desc: "Бросаем случайные точки в квадрат, проверяем условие x²+y² ≤ 1 в блоке Если/Иначе и оцениваем число π.",
      buildBlocks: () => [
        createBlock("rand_seed", { seed: "42" }),
        createBlock("var_set", { name: "inside", expr: "0" }),
        createBlock("var_set", { name: "total", expr: "0" }),
        createBlock("draw_circle", { x: "0", y: "0", r: "100", color: "#6366f1" }),
        createBlock("repeat_n", { count: "500", var: "i" }, [
          createBlock("rand_uniform", { var: "x", min: "0", max: "1" }),
          createBlock("rand_uniform", { var: "y", min: "0", max: "1" }),
          createBlock("var_change", { name: "total", delta: "1" }),
          createBlock("if_else_block", { cond: "x * x + y * y <= 1" }, [
            createBlock("var_change", { name: "inside", delta: "1" }),
            createBlock("draw_point", { x: "x * 100", y: "y * 100", color: "#22c55e", r: "2.5" })
          ], [
            createBlock("draw_point", { x: "x * 100", y: "y * 100", color: "#f97316", r: "2.5" })
          ]),
          createBlock("if_block", { cond: "i % 10 == 0" }, [
            createBlock("out_plot", { series: "Оценка π", expr: "4 * inside / total" })
          ])
        ]),
        createBlock("commit_frame"),
        createBlock("out_kpi", { label: "Оценка π", expr: "round(4 * inside / total, 4)" }),
        createBlock("out_kpi", { label: "Точек в круге", expr: "inside" }),
        createBlock("out_kpi", { label: "Всего точек", expr: "total" })
      ]
    },
    {
      id: "tpl-physics",
      title: "Прыгающий мяч (физика 2D)",
      badge: "2D-анимация · Физика",
      desc: "Бросок тела под углом с гравитацией и упругими отскоками от пола — покадровая 2D-анимация и график высоты.",
      buildBlocks: () => [
        createBlock("var_set", { name: "x", expr: "8" }),
        createBlock("var_set", { name: "y", expr: "20" }),
        createBlock("var_set", { name: "vx", expr: "1.6" }),
        createBlock("var_set", { name: "vy", expr: "6.2" }),
        createBlock("var_set", { name: "bounces", expr: "0" }),
        createBlock("repeat_n", { count: "70", var: "t" }, [
          createBlock("var_change", { name: "vy", delta: "-0.32" }),
          createBlock("var_change", { name: "x", delta: "vx" }),
          createBlock("var_change", { name: "y", delta: "vy" }),
          createBlock("if_block", { cond: "y < 4" }, [
            createBlock("var_set", { name: "y", expr: "4" }),
            createBlock("math_calc", { var: "vy", formula: "-vy * 0.78" }),
            createBlock("var_change", { name: "bounces", delta: "1" })
          ]),
          createBlock("if_block", { cond: "x > 96" }, [
            createBlock("math_calc", { var: "vx", formula: "-vx" })
          ]),
          createBlock("clear_scene"),
          createBlock("draw_line", { x1: "0", y1: "2", x2: "100", y2: "2", color: "#475569" }),
          createBlock("draw_point", { x: "x", y: "y", color: "#38bdf8", r: "7" }),
          createBlock("commit_frame"),
          createBlock("out_plot", { series: "Высота Y", expr: "y" })
        ]),
        createBlock("out_kpi", { label: "Отскоков", expr: "bounces" }),
        createBlock("out_kpi", { label: "Дальность X", expr: "round(x, 1)" })
      ]
    },
    {
      id: "tpl-life",
      title: "Игра в жизнь (Пушка Госпера)",
      badge: "2D-сетка · Автомат",
      desc: "Клеточный автомат Конвея (B3/S23), собранный из 4 визуальных блоков: Grid + Повторить + step_life + emit_frame.",
      buildBlocks: () => [
        createBlock("grid_create", { var: "grid", w: "44", h: "30", pattern: "glider-gun" }),
        createBlock("grid_emit", { grid: "grid" }),
        createBlock("repeat_n", { count: "90", var: "t" }, [
          createBlock("grid_step_life", { grid: "grid", rule: "B3/S23" }),
          createBlock("grid_emit", { grid: "grid" }),
          createBlock("out_plot", { series: "Живых клеток", expr: "grid.count_active()" })
        ]),
        createBlock("out_kpi", { label: "Живых в финале", expr: "grid.count_active()" }),
        createBlock("out_kpi", { label: "Заполнение %", expr: "grid.density()" })
      ]
    },
    {
      id: "tpl-hotelling",
      title: "Модель Хотеллинга (2 класса)",
      badge: "Экономика · Нэш",
      desc: "Две фирмы (A и B) и два класса потребителей («Экономные» 60%, «Торопящиеся» 40%) на отрезке [0; 1].",
      buildBlocks: () => [
        createBlock("list_create", { name: "consumers", items: "" }),
        createBlock("econ_consumer", { list: "consumers", name: "Экономные", share: "0.6", t: "1.0" }),
        createBlock("econ_consumer", { list: "consumers", name: "Торопящиеся", share: "0.4", t: "4.5" }),
        createBlock("list_create", { name: "firms", items: "" }),
        createBlock("econ_firm", { list: "firms", name: "A", pos: "0.2", cost: "10" }),
        createBlock("econ_firm", { list: "firms", name: "B", pos: "0.8", cost: "10" }),
        createBlock("econ_nash", { res: "res", firms: "firms", consumers: "consumers", L: "1000" })
      ]
    },
    {
      id: "tpl-scale",
      title: "Масштаб: 1 500 классов (text_only)",
      badge: "Автодеградация",
      desc: "Генерирует 1 500 когорт потребителей и автоматически переключается в безопасный текстовый режим.",
      buildBlocks: () => [
        createBlock("econ_gen_classes", { count: "1500", var: "consumers", tmin: "0.5", tmax: "6.5" }),
        createBlock("list_create", { name: "firms", items: "" }),
        createBlock("econ_firm", { list: "firms", name: "A", pos: "0.22", cost: "10" }),
        createBlock("econ_firm", { list: "firms", name: "B", pos: "0.78", cost: "11" }),
        createBlock("econ_nash", { res: "res", firms: "firms", consumers: "consumers", L: "10000" })
      ]
    },
    {
      id: "tpl-quantors",
      title: "Язык кванторов (∀, ∃, Most, argmax, Fix, G, F)",
      badge: "Кванторы · Анализ",
      desc: "Стохастическая траектория и проверка инвариантов (G, F, Most, E), оптимизация argmax на интервале и неподвижная точка Fix(T).",
      buildBlocks: () => [
        createBlock("rand_seed", { seed: "42" }),
        createBlock("list_create", { name: "history", items: "" }),
        createBlock("var_set", { name: "val", expr: "10" }),
        createBlock("repeat_n", { count: "40", var: "t" }, [
          createBlock("rand_uniform", { var: "shock", min: "-1.2", max: "1.6" }),
          createBlock("math_calc", { var: "val", formula: "max(0, val + shock)" }),
          createBlock("list_append", { list: "history", expr: "val" }),
          createBlock("out_plot", { series: "Траектория", expr: "val" })
        ]),
        createBlock("q_globally", { x: "v", traj: "history", cond: "v >= 0", res: "safe" }),
        createBlock("q_finally", { x: "v", traj: "history", cond: "v > 15", res: "reached" }),
        createBlock("q_conj", { p: "safe", q: "reached", res: "spec_ok" }),
        createBlock("q_most", { x: "v", domain: "history", thr: "0.5", cond: "v >= 10", res: "majority_up" }),
        createBlock("q_expect", { expr: "v", x: "v", domain: "history", res: "avg_v" }),
        createBlock("q_interval", { lo: "0", hi: "10", steps: "64", res: "dom" }),
        createBlock("q_argmax", { x: "x", domain: "dom", expr: "-(x - 3.7)**2 + 12", res: "x_opt" }),
        createBlock("q_fix", { init: "1.0", x: "x", op: "0.5 * (x + 2 / x)", res: "sqrt2" }),
        createBlock("out_kpi", { label: "G ∧ F", expr: "spec_ok" }),
        createBlock("out_kpi", { label: "Most (≥10)", expr: "majority_up" }),
        createBlock("out_kpi", { label: "E[v] среднее", expr: "round(avg_v, 2)" }),
        createBlock("out_kpi", { label: "argmax x*", expr: "round(x_opt, 3)" }),
        createBlock("out_kpi", { label: "Fix (√2)", expr: "round(sqrt2, 5)" }),
        createBlock("out_print", { expr: 'f"G={safe}, F={reached}, G∧F={spec_ok}, Most(>=10)={majority_up}, E={avg_v:.2f}, x*={x_opt:.3f}, Fix={sqrt2:.5f}"' })
      ]
    },
    {
      id: "tpl-math-sets",
      title: "Произвольные множества и кванторы (A = {x | x ≥ π})",
      badge: "Множества · Кванторы",
      desc: "Задание бесконечного множества A = {x | x >= π}, проверка ∀x∈A, следствие (all_ok ⇒ y = 7), пересечение A ∩ B и понятный вывод результатов.",
      buildBlocks: () => [
        createBlock("q_set_notation", { spec: "{x | x >= π}", res: "A" }),
        createBlock("q_set_notation", { spec: "{x ∈ ℤ | x >= 1 and x <= 6}", res: "B" }),
        createBlock("q_set_inter", { a: "A", b: "B", res: "C" }),
        createBlock("q_forall", { x: "x", domain: "A", cond: "x >= 0", res: "all_ok" }),
        createBlock("q_deduce", { cond: "all_ok", res: "y", val: "7" }),
        createBlock("q_argmin", { x: "x", domain: "A", expr: "(x - 2)**2", res: "min_A" }),
        createBlock("out_show_set", { label: "A", domain: "A" }),
        createBlock("out_show_set", { label: "A ∩ B", domain: "C" }),
        createBlock("out_check", { label: "∀x ∈ A: x ≥ 0", cond: "all_ok" }),
        createBlock("out_show", { label: "Следствие y", expr: "y" }),
        createBlock("out_show", { label: "argmin (x-2)²", expr: "round(min_A, 5)" })
      ]
    },
    {
      id: "tpl-chain",
      title: "Цепочка: Спрос → Выручка (A → B)",
      badge: "Цепочка (2 звена)",
      desc: "Две связанные симуляции: вторая забирает итоговые данные из первой через блок get_upstream().",
      isChainPreset: true,
      buildBlocks: () => []
    }
  ];

  /* === 6. AI-ассистент (генерация ЛЮБОЙ симуляции на безопасном Python scs_sim) === */
  const AI_SYSTEM_PROMPT = `Ты — AI-ассистент Студии симуляций SCS Platform (визуальный конструктор блоков + язык кванторов + безопасный Python).
Пользователь может описать ЛЮБУЮ симуляцию: физику, экологию, эпидемии, экономику, финансы, вероятности, клеточные автоматы, орбиты, очереди и т.д.
Верни чистый, готовый к запуску код Python в одном блоке \`\`\`python ... \`\`\`.

Доступные встроенные функции безопасной песочницы (импорты не обязательны, разрешены только math, random, statistics, numpy, scs_sim, quantors):
- plot("Название кривой", значение) — строит график по шагам (можно вызывать для нескольких серий). Третий аргумент plot("...", y, x) задаёт реальную (недискретную) координату X.
- show("Название", значение) — выводит значение в карточку KPI и в лог/отчёт (блок «Вывод»).
- kpi("Название метрики", значение) — карточка итоговой метрики.
- print(...) — текстовый лог.
- clear_scene(), draw_point(x, y, "#color", r), draw_line(x1, y1, x2, y2, "#color"), draw_circle(x, y, r, "#color"), commit_frame() — покадровая 2D-анимация в координатах [0..100].
- g = Grid(44, 30, "glider-gun"|"random"|"forest"|"center"|"empty"); g.step_life("B3/S23"); g.step_diffuse(0.22); g.step_forest(0.015, 0.002); emit_frame(g).
- ConsumerClass(name, share, transport_cost, valuation=50), Firm(name, pos, cost), generate_classes(count, t_min, t_max), optimize.nash_equilibrium(firms, consumers, market_size=1000), optimize.salop_equilibrium(...), optimize.thunen_rings(...).
- Язык кванторов, множеств и логики Q (quantors, 88 операторов): произвольные множества A = Q.math_set("{x | x >= π}") (поддерживает {x | P(x)}, {x ∈ ℤ | P(x)}, [π, ∞), {1, 2, 3}, ∅), Q.set_builder(ℝ, lambda x: ...), Q.universe("R"|"R+"|"Z"|"N"|"N0"|"Q"|"empty"), Q.math_interval(lo, hi, lo_closed, hi_closed), Q.is_in, Q.not_in, Q.is_subset, Q.set_eq, Q.set_complement, Q.set_symdiff, Q.cartesian, Q.powerset, Q.cardinality; предзаданы универсумы ℝ, ℝ⁺, ℤ, ℕ, ℕ₀, ℚ, ∅ и константы π, ∞ (oo), а также Unicode-операторы ≥, ≤, ≠, ∧, ∨, ¬, ∈, ∉; логика Q.neg, Q.conj, Q.disj, Q.impl, Q.equiv, Q.xor, Q.nand, Q.nor, Q.nimpl, Q.conv_impl, Q.big_and, Q.big_or; классические Q.forall, Q.exists, Q.not_exists, Q.exists_unique, Q.at_most_one, Q.forall_impl, Q.exists_and, Q.iota, Q.hilbert_eps (алиасы Q.epsilon, Q.eps, Q.hilbert_epsilon, ε), Q.forall2, Q.forall_exists; кардинальные Q.count_where, Q.at_least, Q.at_most, Q.exactly, Q.between_count, Q.most, Q.majority, Q.parity_mod, Q.hartig, Q.more_than; множества Q.filter, Q.sum, Q.prod, Q.subset_pred, Q.disjoint_pred, Q.map_set, Q.set_union, Q.set_inter, Q.set_diff; вероятность Q.prob, Q.cond_prob, Q.almost_all, Q.expect, Q.variance, Q.stddev, Q.quantile, Q.entropy, Q.sample; оптимизация interval(lo, hi, steps), Q.argmax, Q.argmin, Q.max_of, Q.min_of, Q.best_response, Q.fix(...)["state"], Q.pareto, Q.is_monotone, Q.integrate; темпоральные Q.globally, Q.eventually, Q.next, Q.until, Q.weak_until, Q.release, Q.eventually_always, Q.always_eventually; пространственные Q.neighbors, Q.nearest, Q.ball, Q.grad, Q.laplacian, Q.diameter.
- get_upstream() — получить данные из связанной симуляции.
- Математика: sin, cos, sqrt, exp, log, pi, random.uniform(a, b), random.randint(a, b), random.gauss(mu, s), abs, min, max, round, sum, len, all, any, lambda.
- В формулах и условиях блоков можно писать математические операторы: = (равно), ≠, ≈ (приближённое равенство), ≥, ≤, >, <, +, −, ×, ÷, ^ (степень), ∧, ∨, ¬, ∈, ∉, ⇒ (импликация), ←, ↔, ⊆, ⊇ — песочница нормализует их в Python.

ВАЖНО:
- НЕ используй запрещённые импорты (os, sys, subprocess, open, eval, exec).
- Держи циклы в пределах до 1 000–3 000 итераций, чтобы расчёт шёл мгновенно.
- Пиши простой и чистый код без лишних классов, чтобы его можно было сразу разобрать в визуальные блоки!`;

  function extractPythonCodeBlock(text) {
    const str = String(text || "");
    const labeled = [...str.matchAll(/```[ \t]*(?:python|py|python3)\b[ \t]*\r?\n?([\s\S]*?)```/gi)];
    if (labeled.length) return labeled[labeled.length - 1][1].trim();
    const fences = [...str.matchAll(/```[ \t]*\r?\n?([\s\S]*?)```/g)];
    for (let i = fences.length - 1; i >= 0; i--) {
      const code = fences[i][1].trim();
      if (/^\s*(?:import\s|from\s|def\s|for\s|while\s|if\s|[A-Za-z_]\w*\s*=)/m.test(code)) return code;
    }
    return null;
  }

  // Офлайн-заготовка на случай недоступности AI-сервера (например, ошибка 500)
  function buildOfflineSimulationFallback(userMessage) {
    const q = String(userMessage || "").toLowerCase();
    const pickTemplate = (id) => {
      try {
        const tpl = TEMPLATES.find(t => t.id === id);
        if (!tpl || typeof tpl.buildBlocks !== "function") return null;
        return blocksToPython(tpl.buildBlocks(), []);
      } catch { return null; }
    };
    if (/очеред|клиент|магазин|касс/.test(q)) {
      return [
        'import random',
        'random.seed(42)',
        'queue = 0',
        'total_served = 0',
        'for minute in range(120):',
        '    arrivals = random.randint(0, 3)',
        '    queue += arrivals',
        '    if queue > 0:',
        '        queue -= 1',
        '        total_served += 1',
        '    plot("Длина очереди", queue)',
        'show("Обслужено клиентов", total_served)',
        'show("Очередь в конце", queue)'
      ].join("\n");
    }
    if (/орбит|планет|гравитац|космос/.test(q)) {
      return [
        'clear_scene()',
        'x = 60.0',
        'y = 50.0',
        'vx = 0.0',
        'vy = 2.2',
        'dt = 0.05',
        'for step in range(360):',
        '    r2 = (x - 50.0) ** 2 + (y - 50.0) ** 2',
        '    r = max(4.0, r2 ** 0.5)',
        '    ax = -1200.0 * (x - 50.0) / (r ** 3)',
        '    ay = -1200.0 * (y - 50.0) / (r ** 3)',
        '    vx += ax * dt',
        '    vy += ay * dt',
        '    x += vx * dt',
        '    y += vy * dt',
        '    draw_point(x, y, "#38bdf8", 4)',
        '    commit_frame()'
      ].join("\n");
    }
    if (/эпидем|sir|зараж|болезн/.test(q)) return pickTemplate("tpl-sir");
    if (/хищник|жертв|лотк|вольтерр/.test(q)) return pickTemplate("tpl-lotka");
    if (/монте|карло|вероятн|случайн/.test(q)) return pickTemplate("tpl-montecarlo");
    if (/мяч|физик|брос|полет|траектор/.test(q)) return pickTemplate("tpl-physics");
    if (/жизнь|клеточ|автомат|life/.test(q)) return pickTemplate("tpl-life");
    if (/хотелл|эконом|фирм|рынок/.test(q)) return pickTemplate("tpl-hotelling");
    if (/квантор|forall|exists|argmax|фикс/.test(q)) return pickTemplate("tpl-quantors");
    if (/множеств|set|интервал/.test(q)) return pickTemplate("tpl-math-sets");
    // Универсальная безопасная офлайн-заготовка
    return [
      'x = 1.0',
      'for step in range(40):',
      '    x = x * 1.06 + 0.2',
      '    plot("Рост", x)',
      'show("Итог", round(x, 3))'
    ].join("\n");
  }

  async function askAiAssistant(userMessage, currentCode, validationErrors) {
    if (!global.SCSAiChat || typeof global.SCSAiChat.ask !== "function") {
      throw new Error("Модуль AI-чата (shared/ai-chat.js) не подключён.");
    }
    const errText = (validationErrors || []).map(e => `Строка ${e.line}: ${e.msg}`).join("\n");
    const context = [
      currentCode?.trim() ? `ТЕКУЩИЙ КОД СИМУЛЯЦИИ:\n\`\`\`python\n${currentCode}\n\`\`\`` : "ХОЛСТ ПОКА ПУСТ.",
      errText ? `ОШИБКИ ВАЛИДАТОРА:\n${errText}` : ""
    ].filter(Boolean).join("\n\n");

    try {
      const { reply } = await global.SCSAiChat.ask({
        message: `${AI_SYSTEM_PROMPT}\n\nЗАПРОС ПОЛЬЗОВАТЕЛЯ:\n${userMessage}\n\nНАПОМИНАНИЕ: верни один блок \`\`\`python ... \`\`\` с кодом только для безопасной песочницы SCS (math, random, statistics, numpy, scs_sim, quantors). Не используй matplotlib, scipy, sympy, файлы, os/sys и внешние библиотеки. Игру в жизнь делай через Grid(w, h, pattern).`,
        context,
        history: [],
        contextLimit: 20000
      });
      const code = extractPythonCodeBlock(reply);
      if (code) {
        let codeValid = true;
        let codeErr = "";
        try {
          if (global.SCSSimsSandbox && typeof global.SCSSimsSandbox.validateCode === "function") {
            const val = global.SCSSimsSandbox.validateCode(code);
            codeValid = Boolean(val.ok);
            codeErr = val.errors && val.errors[0] ? val.errors[0].msg : "";
          }
        } catch {}
        const hasUnsupportedLib = /\b(?:matplotlib|scipy|sympy|turtle|tkinter|cv2|PIL|pandas|seaborn|plotly)\b/i.test(code);
        if (!codeValid || hasUnsupportedLib) {
          const fallbackCode = buildOfflineSimulationFallback(userMessage);
          if (fallbackCode) {
            return {
              reply: `AI вернул код, несовместимый с песочницей симуляций${codeErr ? ` (${codeErr})` : ""}. Использована встроенная офлайн-заготовка — её можно отредактировать в блоках.`,
              code: fallbackCode
            };
          }
        }
        return { reply, code };
      }
      // Если модель ответила текстом без блока кода — тоже даём рабочую заготовку
      const fallbackCode = buildOfflineSimulationFallback(userMessage);
      if (fallbackCode) {
        return {
          reply: `AI не вернул блок кода. Использована встроенная офлайн-заготовка — её можно отредактировать в блоках.`,
          code: fallbackCode
        };
      }
      return { reply, code: null };
    } catch (err) {
      const fallbackCode = buildOfflineSimulationFallback(userMessage);
      if (fallbackCode) {
        return {
          reply: `AI-сервер временно недоступен (${err.message || err}). Использована встроенная офлайн-заготовка — её можно отредактировать в блоках или запустить как есть.`,
          code: fallbackCode
        };
      }
      throw err;
    }
  }

  global.SCSSimsBlocks = {
    CATEGORIES,
    QUANTOR_SUBCATEGORIES,
    BLOCK_DEFS,
    TEMPLATES,
    makeBlockId,
    createBlock,
    cloneBlockDeep,
    parseParamSpecs,
    parseExtraDims,
    parseMatrixRows,
    parseVector,
    rowsToPython,
    formatParamSpecs,
    formatParamNumber,
    blocksToPython,
    blockToExpression,
    pythonToBlocks,
    extractPythonCodeBlock,
    askAiAssistant
  };
})(window);
