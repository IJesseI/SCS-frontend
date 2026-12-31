/* SCS Platform — Система Scratch-блоков, пользовательские блоки, двусторонний мост «Блоки ↔ Python» и AI */
(function (global) {
  "use strict";

  let blockSeq = 1;
  function makeBlockId() {
    return "blk-" + Date.now().toString(36) + "-" + (blockSeq++);
  }

  /* === 1. Категории палитры блоков === */
  const CATEGORIES = [
    { id: "vars", label: "Переменные", color: "#ea580c" },
    { id: "control", label: "Циклы / Если", color: "#d97706" },
    { id: "math", label: "Математика", color: "#16a34a" },
    { id: "scene", label: "2D / Сетка", color: "#2563eb" },
    { id: "econ", label: "Экономика", color: "#9333ea" },
    { id: "quantors", label: "Кванторы", color: "#e11d48" },
    { id: "output", label: "Вывод / Код", color: "#0891b2" },
    { id: "custom", label: "Мои блоки", color: "#db2777" }
  ];

  /* === 2. Каталог встроенных Scratch-блоков === */
  // Формат parts: строки (текст) или объекты { f: "fieldName", w: pxWidth, kind?: "text"|"number"|"select"|"color", opts?: [...] }
  const BLOCK_DEFS = {
    // --- Переменные ---
    var_set: {
      cat: "vars", color: "#ea580c", title: "Задать переменную",
      parts: ["Задать", { f: "name", w: 68 }, "=", { f: "expr", w: 120 }],
      defaults: { name: "x", expr: "10" }
    },
    var_change: {
      cat: "vars", color: "#ea580c", title: "Изменить переменную",
      parts: ["Изменить", { f: "name", w: 68 }, "на", { f: "delta", w: 100 }],
      defaults: { name: "x", delta: "1" }
    },
    list_create: {
      cat: "vars", color: "#ea580c", title: "Создать список",
      parts: ["Список", { f: "name", w: 72 }, "= [", { f: "items", w: 110 }, "]"],
      defaults: { name: "items", items: "" }
    },
    list_append: {
      cat: "vars", color: "#ea580c", title: "Добавить в список",
      parts: ["В список", { f: "list", w: 72 }, "добавить", { f: "expr", w: 115 }],
      defaults: { list: "items", expr: "x" }
    },
    upstream_get: {
      cat: "vars", color: "#ea580c", title: "Взять вывод цепочки",
      parts: ["Вход из цепочки →", { f: "var", w: 80 }],
      defaults: { var: "upstream" }
    },

    // --- Управление (C-блоки с вложенностью, как в Scratch!) ---
    repeat_n: {
      cat: "control", color: "#d97706", title: "Повторить N раз",
      isContainer: true,
      parts: ["Повторить", { f: "count", w: 64 }, "раз  (шаг", { f: "var", w: 46 }, ")"],
      defaults: { count: "60", var: "t" }
    },
    for_range: {
      cat: "control", color: "#d97706", title: "Цикл Для от..до",
      isContainer: true,
      parts: ["Для", { f: "var", w: 42 }, "от", { f: "start", w: 48 }, "до", { f: "stop", w: 54 }, "шаг", { f: "step", w: 42 }],
      defaults: { var: "i", start: "0", stop: "100", step: "1" }
    },
    while_cond: {
      cat: "control", color: "#d97706", title: "Цикл Пока",
      isContainer: true,
      parts: ["Пока", { f: "cond", w: 160 }],
      defaults: { cond: "t < 50" }
    },
    if_block: {
      cat: "control", color: "#d97706", title: "Если ... то",
      isContainer: true,
      parts: ["Если", { f: "cond", w: 165 }, "то"],
      defaults: { cond: "x > 0" }
    },
    if_else_block: {
      cat: "control", color: "#d97706", title: "Если ... Иначе",
      isContainer: true,
      hasElse: true,
      parts: ["Если", { f: "cond", w: 160 }, "то"],
      defaults: { cond: "x > 0" }
    },

    // --- Математика ---
    math_calc: {
      cat: "math", color: "#16a34a", title: "Формула",
      parts: ["Вычислить", { f: "var", w: 66 }, "=", { f: "formula", w: 170 }],
      defaults: { var: "y", formula: "sin(t * 0.2) * 10" }
    },
    rand_uniform: {
      cat: "math", color: "#16a34a", title: "Случайное дробное",
      parts: ["Случайное", { f: "var", w: 54 }, "от", { f: "min", w: 50 }, "до", { f: "max", w: 50 }],
      defaults: { var: "r", min: "0", max: "1" }
    },
    rand_int: {
      cat: "math", color: "#16a34a", title: "Случайное целое",
      parts: ["Целое случ.", { f: "var", w: 54 }, "от", { f: "min", w: 48 }, "до", { f: "max", w: 48 }],
      defaults: { var: "n", min: "1", max: "6" }
    },
    rand_seed: {
      cat: "math", color: "#16a34a", title: "Фиксировать seed",
      parts: ["Задать seed генератора =", { f: "seed", w: 64 }],
      defaults: { seed: "42" }
    },

    // --- 2D-сцена и Клеточные сетки ---
    draw_point: {
      cat: "scene", color: "#2563eb", title: "Точка на 2D-сцене",
      parts: ["Точка x=", { f: "x", w: 58 }, "y=", { f: "y", w: 58 }, "цвет", { f: "color", w: 68 }, "r=", { f: "r", w: 38 }],
      defaults: { x: "50", y: "50", color: "#38bdf8", r: "5" }
    },
    draw_circle: {
      cat: "scene", color: "#2563eb", title: "Круг / орбита",
      parts: ["Круг x=", { f: "x", w: 54 }, "y=", { f: "y", w: 54 }, "r=", { f: "r", w: 44 }, "цвет", { f: "color", w: 68 }],
      defaults: { x: "50", y: "50", r: "25", color: "#818cf8" }
    },
    draw_line: {
      cat: "scene", color: "#2563eb", title: "Линия 2D",
      parts: ["Линия (", { f: "x1", w: 42 }, ",", { f: "y1", w: 42 }, ")→(", { f: "x2", w: 42 }, ",", { f: "y2", w: 42 }, ")", { f: "color", w: 64 }],
      defaults: { x1: "0", y1: "0", x2: "100", y2: "100", color: "#94a3b8" }
    },
    commit_frame: {
      cat: "scene", color: "#2563eb", title: "Зафиксировать 2D-кадр",
      parts: ["Сохранить кадр 2D-анимации"],
      defaults: {}
    },
    clear_scene: {
      cat: "scene", color: "#2563eb", title: "Очистить 2D-сцену",
      parts: ["Очистить текущую 2D-сцену"],
      defaults: {}
    },
    grid_create: {
      cat: "scene", color: "#2563eb", title: "Создать 2D-сетку",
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
      cat: "scene", color: "#2563eb", title: "Шаг автомата B/S",
      parts: ["Шаг жизни", { f: "grid", w: 54 }, "правило", { f: "rule", w: 72 }],
      defaults: { grid: "grid", rule: "B3/S23" }
    },
    grid_step_diffuse: {
      cat: "scene", color: "#2563eb", title: "Шаг диффузии",
      parts: ["Шаг диффузии", { f: "grid", w: 54 }, "скорость", { f: "rate", w: 54 }],
      defaults: { grid: "grid", rate: "0.22" }
    },
    grid_step_forest: {
      cat: "scene", color: "#2563eb", title: "Шаг лесного пожара",
      parts: ["Шаг пожара", { f: "grid", w: 54 }, "рост", { f: "pg", w: 52 }, "искра", { f: "pf", w: 52 }],
      defaults: { grid: "grid", pg: "0.015", pf: "0.002" }
    },
    grid_emit: {
      cat: "scene", color: "#2563eb", title: "Записать кадр сетки",
      parts: ["Записать кадр сетки", { f: "grid", w: 58 }],
      defaults: { grid: "grid" }
    },

    // --- Экономика / Рынки ---
    econ_consumer: {
      cat: "econ", color: "#9333ea", title: "Класс потребителей",
      parts: ["В", { f: "list", w: 68 }, "+ Класс", { f: "name", w: 86 }, "доля", { f: "share", w: 46 }, "t=", { f: "t", w: 44 }],
      defaults: { list: "consumers", name: "Экономные", share: "0.6", t: "1.0" }
    },
    econ_gen_classes: {
      cat: "econ", color: "#9333ea", title: "Сгенерировать N классов",
      parts: ["Сгенерировать", { f: "count", w: 56 }, "классов →", { f: "var", w: 72 }, "t:", { f: "tmin", w: 40 }, "..", { f: "tmax", w: 40 }],
      defaults: { count: "1500", var: "consumers", tmin: "0.5", tmax: "6.5" }
    },
    econ_firm: {
      cat: "econ", color: "#9333ea", title: "Фирма на рынке",
      parts: ["В", { f: "list", w: 56 }, "+ Фирма", { f: "name", w: 44 }, "x=", { f: "pos", w: 46 }, "c=", { f: "cost", w: 46 }],
      defaults: { list: "firms", name: "A", pos: "0.2", cost: "10" }
    },
    econ_nash: {
      cat: "econ", color: "#9333ea", title: "Равновесие Нэша (Хотеллинг)",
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
      cat: "econ", color: "#9333ea", title: "Круговой город Салопа",
      parts: ["Салоп →", { f: "res", w: 50 }, "классы", { f: "consumers", w: 68 }, "c=", { f: "c", w: 42 }, "F=", { f: "F", w: 46 }],
      defaults: { res: "res", consumers: "consumers", c: "10", F: "125" }
    },
    econ_activity: {
      cat: "econ", color: "#9333ea", title: "Вид хозяйства (Тюнен)",
      parts: ["В", { f: "list", w: 48 }, "+ Культура", { f: "name", w: 78 }, "Y=", { f: "Y", w: 36 }, "p=", { f: "p", w: 36 }, "c=", { f: "c", w: 36 }, "f=", { f: "f", w: 38 }],
      defaults: { list: "acts", name: "Зерновые", Y: "8", p: "14", c: "5", f: "1.0" }
    },
    econ_thunen: {
      cat: "econ", color: "#9333ea", title: "Кольца Тюнена",
      parts: ["Кольца Тюнена →", { f: "res", w: 50 }, "культуры", { f: "acts", w: 56 }, "Rmax=", { f: "R", w: 44 }],
      defaults: { res: "res", acts: "acts", R: "12" }
    },

    // --- Кванторы (∀, ∃, argmax, Fix, G, F, Most) ---
    q_forall: {
      cat: "quantors", color: "#e11d48", title: "∀ Для всех",
      parts: ["∀ Для всех", { f: "x", w: 38 }, "∈", { f: "domain", w: 68 }, ":", { f: "cond", w: 110 }, "→", { f: "res", w: 50 }],
      defaults: { x: "x", domain: "firms", cond: "x.cost >= 0", res: "ok" }
    },
    q_exists: {
      cat: "quantors", color: "#e11d48", title: "∃ Существует",
      parts: ["∃ Существует", { f: "x", w: 38 }, "∈", { f: "domain", w: 68 }, ":", { f: "cond", w: 110 }, "→", { f: "res", w: 50 }],
      defaults: { x: "x", domain: "firms", cond: "x.cost > 20", res: "found" }
    },
    q_most: {
      cat: "quantors", color: "#e11d48", title: "Most (большинство)",
      parts: ["Most", { f: "x", w: 36 }, "∈", { f: "domain", w: 64 }, "доля ≥", { f: "thr", w: 42 }, ":", { f: "cond", w: 100 }, "→", { f: "res", w: 48 }],
      defaults: { x: "x", domain: "items", thr: "0.5", cond: "x > 0", res: "ok" }
    },
    q_argmax: {
      cat: "quantors", color: "#e11d48", title: "arg max f(x)",
      parts: ["argmax", { f: "x", w: 36 }, "∈", { f: "domain", w: 68 }, "f=", { f: "expr", w: 115 }, "→", { f: "res", w: 52 }],
      defaults: { x: "x", domain: "items", expr: "-(x - 5)**2", res: "x_opt" }
    },
    q_expect: {
      cat: "quantors", color: "#e11d48", title: "E[f(x)] (матожидание)",
      parts: ["E[", { f: "expr", w: 90 }, "]", { f: "x", w: 34 }, "∈", { f: "domain", w: 68 }, "→", { f: "res", w: 52 }],
      defaults: { expr: "x", x: "x", domain: "items", res: "mu" }
    },
    q_fix: {
      cat: "quantors", color: "#e11d48", title: "Fix (неподвижная точка)",
      parts: ["Fix(", { f: "state", w: 56 }, "↦", { f: "op", w: 120 }, ") →", { f: "res", w: 52 }],
      defaults: { state: "x", op: "0.5 * (x + 2 / x)", res: "fp" }
    },
    q_globally: {
      cat: "quantors", color: "#e11d48", title: "G (всегда на траектории)",
      parts: ["G (", { f: "x", w: 34 }, "∈", { f: "traj", w: 64 }, ":", { f: "cond", w: 105 }, ") →", { f: "res", w: 48 }],
      defaults: { x: "v", traj: "history", cond: "v >= 0", res: "inv_ok" }
    },
    q_finally: {
      cat: "quantors", color: "#e11d48", title: "F (в итоге достигается)",
      parts: ["F (", { f: "x", w: 34 }, "∈", { f: "traj", w: 64 }, ":", { f: "cond", w: 105 }, ") →", { f: "res", w: 48 }],
      defaults: { x: "v", traj: "history", cond: "v > 10", res: "reached" }
    },

    // --- Вывод и кастомный код ---
    out_plot: {
      cat: "output", color: "#0891b2", title: "Точка на график",
      parts: ["График", { f: "series", w: 92 }, "значение =", { f: "expr", w: 120 }],
      defaults: { series: "Показатель", expr: "x" }
    },
    out_kpi: {
      cat: "output", color: "#0891b2", title: "Метрика KPI",
      parts: ["Метрика KPI", { f: "label", w: 96 }, "=", { f: "expr", w: 112 }],
      defaults: { label: "Итог", expr: "round(x, 2)" }
    },
    out_print: {
      cat: "output", color: "#0891b2", title: "Напечатать в лог",
      parts: ["Печать в лог", { f: "expr", w: 180 }],
      defaults: { expr: 'f"Шаг {t}: x={x:.2f}"' }
    },
    custom_code: {
      cat: "output", color: "#475569", title: "Своя строка Python",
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
    if (Array.isArray(blk.children)) copy.children = blk.children.map(cloneBlockDeep);
    if (Array.isArray(blk.elseChildren)) copy.elseChildren = blk.elseChildren.map(cloneBlockDeep);
    return copy;
  }

  /* === 3. Генератор чистого Python из дерева Scratch-блоков (Блоки → Python) === */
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
      return lines;
    }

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

      case "q_forall":
        lines.push(`${pad}${f.res || "ok"} = all(${f.cond || "True"} for ${f.x || "x"} in ${f.domain || "items"})`);
        break;
      case "q_exists":
        lines.push(`${pad}${f.res || "found"} = any(${f.cond || "False"} for ${f.x || "x"} in ${f.domain || "items"})`);
        break;
      case "q_most":
        lines.push(`${pad}${f.res || "ok"} = (sum(1 for ${f.x || "x"} in ${f.domain || "items"} if ${f.cond || "True"}) / max(1, len(${f.domain || "items"}))) >= ${f.thr || "0.5"}`);
        break;
      case "q_argmax":
        lines.push(`${pad}${f.res || "x_opt"} = max(${f.domain || "items"}, key=lambda ${f.x || "x"}: ${f.expr || "x"})`);
        break;
      case "q_expect":
        lines.push(`${pad}${f.res || "mu"} = sum(${f.expr || "x"} for ${f.x || "x"} in ${f.domain || "items"}) / max(1, len(${f.domain || "items"}))`);
        break;
      case "q_fix":
        lines.push(`${pad}${f.state || "x"} = ${f.state || "x"} if "${f.state || "x"}" in locals() else 1.0`);
        lines.push(`${pad}for _ in range(50):`);
        lines.push(`${pad}    _nxt = ${f.op || f.state || "x"}`);
        lines.push(`${pad}    if abs(_nxt - ${f.state || "x"}) < 1e-6:`);
        lines.push(`${pad}        break`);
        lines.push(`${pad}    ${f.state || "x"} = _nxt`);
        lines.push(`${pad}${f.res || "fp"} = ${f.state || "x"}`);
        break;
      case "q_globally":
        lines.push(`${pad}${f.res || "inv_ok"} = all(${f.cond || "True"} for ${f.x || "v"} in ${f.traj || "history"})`);
        break;
      case "q_finally":
        lines.push(`${pad}${f.res || "reached"} = any(${f.cond || "True"} for ${f.x || "v"} in ${f.traj || "history"})`);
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
      default:
        lines.push(`${pad}${f.code || "pass"}`);
        break;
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

  /* === 4. Обратный мост: Python AST → Дерево Scratch-блоков (Python → Блоки) === */
  function exprToSource(node) {
    if (!node) return "";
    switch (node.type) {
      case "Literal":
        if (typeof node.value === "string") return q(node.value);
        if (typeof node.value === "boolean") return node.value ? "True" : "False";
        if (node.value === null) return "None";
        return String(node.value);
      case "FString": return `f"${node.template}"`;
      case "Name": return node.id;
      case "UnaryOp": return node.op === "not" ? `not ${exprToSource(node.arg)}` : `${node.op}${exprToSource(node.arg)}`;
      case "BinOp": return `${exprToSource(node.left)} ${node.op} ${exprToSource(node.right)}`;
      case "BoolOp": return `${exprToSource(node.left)} ${node.op} ${exprToSource(node.right)}`;
      case "Compare": {
        let s = exprToSource(node.left);
        node.ops.forEach((op, i) => { s += ` ${op} ${exprToSource(node.comparators[i])}`; });
        return s;
      }
      case "Ternary": return `${exprToSource(node.body)} if ${exprToSource(node.test)} else ${exprToSource(node.orelse)}`;
      case "List": return `[${node.items.map(exprToSource).join(", ")}]`;
      case "Tuple": return node.items.map(exprToSource).join(", ");
      case "Dict": return `{${node.entries.map(e => `${exprToSource(e.key)}: ${exprToSource(e.value)}`).join(", ")}}`;
      case "Attr": return `${exprToSource(node.obj)}.${node.attr}`;
      case "Index": return `${exprToSource(node.obj)}[${exprToSource(node.index)}]`;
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
      const exprStr = exprToSource(v);
      const isFormula = /[+\-*/]|sin|cos|sqrt|exp|log/.test(exprStr) && !/^-?\d+(\.\d+)?$/.test(exprStr);
      return createBlock(isFormula ? "math_calc" : "var_set", isFormula ? { var: varName, formula: exprStr } : { name: varName, expr: exprStr });
    }

    if (stmt.type === "ExprStmt" && stmt.expr?.type === "Call") {
      const c = stmt.expr;
      const callee = exprToSource(c.callee);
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

  /* === 5. Библиотека шаблонов (все шаблоны — НАСТОЯЩИЕ Scratch-блоки, которые можно менять!) === */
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
      desc: "Клеточный автомат Конвея (B3/S23), собранный из 4 Scratch-блоков: Grid + Повторить + step_life + emit_frame.",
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
      id: "tpl-chain",
      title: "Цепочка: Спрос → Выручка (A → B)",
      badge: "Цепочка (2 звена)",
      desc: "Две связанные симуляции: вторая забирает итоговые данные из первой через блок get_upstream().",
      isChainPreset: true,
      buildBlocks: () => []
    }
  ];

  /* === 6. AI-ассистент (генерация ЛЮБОЙ симуляции на безопасном Python scs_sim) === */
  const AI_SYSTEM_PROMPT = `Ты — AI-ассистент Студии симуляций SCS Platform (аналог Scratch + безопасный Python).
Пользователь может описать ЛЮБУЮ симуляцию: физику, экологию, эпидемии, экономику, финансы, вероятности, клеточные автоматы, орбиты, очереди и т.д.
Верни чистый, готовый к запуску код Python в одном блоке \`\`\`python ... \`\`\`.

Доступные встроенные функции безопасной песочницы (импорты не обязательны, разрешены только math, random, statistics, numpy, scs_sim):
- plot("Название кривой", значение) — строит график по шагам (можно вызывать для нескольких серий).
- kpi("Название метрики", значение) — карточка итоговой метрики.
- print(...) — текстовый лог.
- clear_scene(), draw_point(x, y, "#color", r), draw_line(x1, y1, x2, y2, "#color"), draw_circle(x, y, r, "#color"), commit_frame() — покадровая 2D-анимация в координатах [0..100].
- g = Grid(44, 30, "glider-gun"|"random"|"forest"|"center"|"empty"); g.step_life("B3/S23"); g.step_diffuse(0.22); g.step_forest(0.015, 0.002); emit_frame(g).
- ConsumerClass(name, share, transport_cost, valuation=50), Firm(name, pos, cost), generate_classes(count, t_min, t_max), optimize.nash_equilibrium(firms, consumers, market_size=1000), optimize.salop_equilibrium(...), optimize.thunen_rings(...).
- get_upstream() — получить данные из связанной симуляции.
- Математика: sin, cos, sqrt, exp, log, pi, random.uniform(a, b), random.randint(a, b), random.gauss(mu, s), abs, min, max, round, sum, len.

ВАЖНО:
- НЕ используй запрещённые импорты (os, sys, subprocess, open, eval, exec).
- Держи циклы в пределах до 1 000–3 000 итераций, чтобы расчёт шёл мгновенно.
- Пиши простой и чистый код без лишних классов, чтобы его можно было сразу разобрать в Scratch-блоки!`;

  function extractPythonCodeBlock(text) {
    const str = String(text || "");
    const m = str.match(/```(?:python|py)?\s*\n([\s\S]*?)```/i);
    return m ? m[1].trim() : null;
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

    const { reply } = await global.SCSAiChat.ask({
      message: `${AI_SYSTEM_PROMPT}\n\nЗАПРОС ПОЛЬЗОВАТЕЛЯ:\n${userMessage}`,
      context,
      history: [],
      contextLimit: 20000
    });
    return { reply, code: extractPythonCodeBlock(reply) };
  }

  global.SCSSimsBlocks = {
    CATEGORIES,
    BLOCK_DEFS,
    TEMPLATES,
    makeBlockId,
    createBlock,
    cloneBlockDeep,
    blocksToPython,
    pythonToBlocks,
    extractPythonCodeBlock,
    askAiAssistant
  };
})(window);
