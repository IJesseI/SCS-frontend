/* SCS Platform — Студия симуляций: Двусторонний мост «Блоки ↔ Python (scs_sim)», живая валидация, Библиотека шаблонов и AI-ассистент */
(function (global) {
  const E = global.SCSSimsEngine;

  /* === 1. Библиотека готовых шаблонов (пресетов) === */
  const TEMPLATES = [
    {
      id: "tpl-life-gun",
      title: "Игра в жизнь (Пушка Госпера)",
      badge: "step · Стандарт",
      category: "Автоматы",
      desc: "Классический клеточный автомат Конвея (B3/S23) с бесконечной генерацией планёров.",
      config: {
        name: "Игра в жизнь #1",
        model: "life",
        paradigm: "step",
        width: 44, height: 30, steps: 120,
        params: { rule: "B3/S23", pattern: "glider-gun", density: 28, seed: 42, wrap: true }
      }
    },
    {
      id: "tpl-hotelling-2",
      title: "Модель Хотеллинга (2 класса потребителей)",
      badge: "run_classes · Нэш",
      category: "Экономика",
      desc: "Две фирмы (A и B) на отрезке [0; 1] и два класса потребителей: «Экономные» (60%, t=1.0) и «Торопящиеся» (40%, t=4.5).",
      config: {
        name: "Хотеллинг (2 класса)",
        model: "hotelling",
        paradigm: "run_classes",
        params: {
          marketSize: 1000,
          quadratic: false,
          generatedClassCount: 0,
          consumers: [
            { name: "Экономные", share: 0.6, transport_cost: 1.0, valuation: 50 },
            { name: "Торопящиеся", share: 0.4, transport_cost: 4.5, valuation: 50 }
          ],
          firms: [
            { name: "A", pos: 0.2, cost: 10 },
            { name: "B", pos: 0.8, cost: 10 }
          ]
        }
      }
    },
    {
      id: "tpl-hotelling-3",
      title: "Хотеллинг: 3 фирмы и асимметрия издержек",
      badge: "run_classes · 3 фирмы",
      category: "Экономика",
      desc: "Три конкурирующие фирмы с разными позициями и себестоимостью. Показывает сжатие центральной фирмы.",
      config: {
        name: "Хотеллинг (3 фирмы)",
        model: "hotelling",
        paradigm: "run_classes",
        params: {
          marketSize: 1200,
          quadratic: true,
          generatedClassCount: 0,
          consumers: [
            { name: "Массовый спрос", share: 0.55, transport_cost: 2.0, valuation: 55 },
            { name: "Локальные", share: 0.30, transport_cost: 5.5, valuation: 60 },
            { name: "Мобильные", share: 0.15, transport_cost: 0.7, valuation: 48 }
          ],
          firms: [
            { name: "A", pos: 0.15, cost: 10 },
            { name: "B", pos: 0.50, cost: 9 },
            { name: "C", pos: 0.85, cost: 11 }
          ]
        }
      }
    },
    {
      id: "tpl-hotelling-scale",
      title: "Масштаб: 1 500 классов (авто text_only)",
      badge: "text_only · Стресс-тест",
      category: "Экономика",
      desc: "Демонстрация умной деградации: 1 500 когорт потребителей считаются за миллисекунды и автоматически выводятся в текстовую сводку.",
      config: {
        name: "Хотеллинг (1 500 классов)",
        model: "hotelling",
        paradigm: "run_classes",
        params: {
          marketSize: 10000,
          quadratic: false,
          generatedClassCount: 1500,
          genTMin: 0.5,
          genTMax: 6.5,
          seed: 42,
          consumers: [{ name: "Когорта", share: 1.0, transport_cost: 2.5, valuation: 55 }],
          firms: [
            { name: "A", pos: 0.22, cost: 10 },
            { name: "B", pos: 0.78, cost: 11 }
          ]
        }
      }
    },
    {
      id: "tpl-salop",
      title: "Круговой город Салопа (свободный вход)",
      badge: "solve · Окружность",
      category: "Экономика",
      desc: "Равновесное число фирм N* = √(t·L/F), цена p* = c + t/N и график чувствительности прибыли к входу.",
      config: {
        name: "Круговой город Салопа",
        model: "salop",
        paradigm: "solve",
        params: {
          marketSize: 1000,
          marginalCost: 10,
          fixedCost: 125,
          valuation: 30,
          fixedN: "",
          consumers: [
            { name: "Горожане", share: 0.7, transport_cost: 1.8, valuation: 30 },
            { name: "Пригород", share: 0.3, transport_cost: 3.2, valuation: 30 }
          ]
        }
      }
    },
    {
      id: "tpl-thunen",
      title: "Государство Тюнена (концентрические кольца)",
      badge: "solve · Рента",
      category: "Экономика",
      desc: "Функции земельной ренты R(m) = Y(p−c) − Y·f·m для трёх видов хозяйства, границы переключения и карта колец.",
      config: {
        name: "Кольца Тюнена",
        model: "thunen",
        paradigm: "solve",
        params: {
          maxDist: 12,
          activities: [
            { name: "Овощи и молоко", Y: 12, p: 15, c: 5, f: 2.4 },
            { name: "Зерновые", Y: 8, p: 14, c: 5, f: 1.0 },
            { name: "Животноводство", Y: 4, p: 18, c: 7, f: 0.45 }
          ]
        }
      }
    },
    {
      id: "tpl-chain-3",
      title: "Цепочка: Игра в жизнь → Диффузия → Кластеры",
      badge: "Цепочка (3 звена)",
      category: "Цепочки",
      desc: "Готовый конвейер из 3 связанных симуляций: вывод каждой автоматически подаётся на вход следующей.",
      isChainPreset: true
    }
  ];

  /* === 2. Генерация чистого Python-кода scs_sim из модели/блоков (Блоки → Python) === */
  function pyStr(s) {
    return `"${String(s ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }

  function transpileToPython(sim, allSims = []) {
    const p = sim.params || {};
    const lines = [];
    const customLines = Array.isArray(sim.customCodeLines) && sim.customCodeLines.length ? sim.customCodeLines : [];
    const upSim = sim.inputSource?.mode === "chain" && sim.inputSource.sourceSimId
      ? allSims.find(s => s.id === sim.inputSource.sourceSimId)
      : null;

    if (sim.model === "hotelling") {
      lines.push("from scs_sim import ConsumerClass, Firm, generate_classes, optimize");
      lines.push("");
      lines.push("def simulate(params):");
      if (Number(p.generatedClassCount) > 0) {
        lines.push(`    # Масштабный когортный расчёт (${p.generatedClassCount} классов)`);
        lines.push(`    consumers = generate_classes(count=${Number(p.generatedClassCount)}, t_min=${Number(p.genTMin ?? 0.5)}, t_max=${Number(p.genTMax ?? 6.5)}, seed=${Number(p.seed ?? 42)})`);
      } else {
        lines.push("    consumers = [");
        for (const c of (p.consumers || [])) {
          lines.push(`        ConsumerClass(name=${pyStr(c.name)}, share=${Number(c.share)}, transport_cost=${Number(c.transport_cost)}, valuation=${Number(c.valuation ?? 50)}),`);
        }
        lines.push("    ]");
      }
      lines.push("    firms = [");
      for (const f of (p.firms || [])) {
        const fp = f.fixedPrice !== undefined && f.fixedPrice !== "" && f.fixedPrice !== null ? `, fixed_price=${Number(f.fixedPrice)}` : "";
        lines.push(`        Firm(name=${pyStr(f.name)}, pos=${Number(f.pos)}, cost=${Number(f.cost)}${fp}),`);
      }
      lines.push("    ]");
      if (upSim) {
        lines.push(`    # Входная связь из симуляции: ${upSim.name}`);
        lines.push(`    upstream = params.get_upstream(${pyStr(upSim.name)}, mapping=${pyStr(sim.inputSource.mapping || "grid")})`);
      }
      for (const cl of customLines) lines.push(`    ${cl}`);
      lines.push(`    result = optimize.nash_equilibrium(firms, consumers, market_size=${Number(p.marketSize ?? 1000)}, quadratic=${p.quadratic ? "True" : "False"})`);
      lines.push("    return result");
      return lines.join("\n");
    }

    if (sim.model === "salop") {
      lines.push("from scs_sim import ConsumerClass, optimize");
      lines.push("");
      lines.push("def simulate(params):");
      lines.push("    consumers = [");
      for (const c of (p.consumers || [])) {
        lines.push(`        ConsumerClass(name=${pyStr(c.name)}, share=${Number(c.share)}, transport_cost=${Number(c.transport_cost)}, valuation=${Number(c.valuation ?? 30)}),`);
      }
      lines.push("    ]");
      if (upSim) {
        lines.push(`    upstream = params.get_upstream(${pyStr(upSim.name)}, mapping=${pyStr(sim.inputSource.mapping || "grid")})`);
      }
      for (const cl of customLines) lines.push(`    ${cl}`);
      const fnArg = p.fixedN ? `, fixed_n=${Number(p.fixedN)}` : "";
      lines.push(`    result = optimize.salop_equilibrium(consumers, market_size=${Number(p.marketSize ?? 1000)}, cost=${Number(p.marginalCost ?? 10)}, fixed_cost=${Number(p.fixedCost ?? 125)}, valuation=${Number(p.valuation ?? 30)}${fnArg})`);
      lines.push("    return result");
      return lines.join("\n");
    }

    if (sim.model === "thunen") {
      lines.push("from scs_sim import Activity, optimize");
      lines.push("");
      lines.push("def simulate(params):");
      lines.push("    activities = [");
      for (const a of (p.activities || [])) {
        lines.push(`        Activity(name=${pyStr(a.name)}, Y=${Number(a.Y)}, p=${Number(a.p)}, c=${Number(a.c)}, f=${Number(a.f)}),`);
      }
      lines.push("    ]");
      if (upSim) {
        lines.push(`    upstream = params.get_upstream(${pyStr(upSim.name)}, mapping=${pyStr(sim.inputSource.mapping || "grid")})`);
      }
      for (const cl of customLines) lines.push(`    ${cl}`);
      lines.push(`    result = optimize.thunen_rent(activities, max_dist=${Number(p.maxDist ?? 12)})`);
      lines.push("    return result");
      return lines.join("\n");
    }

    // Дискретные модели (step): Игра в жизнь, Лесной пожар, Диффузия, Кластеры
    const clsName = sim.model === "forest" ? "ForestFire"
      : (sim.model === "diffusion" ? "Diffusion2D"
      : (sim.model === "clusters" ? "ClusterAnalyzer" : "GameOfLife"));

    lines.push(`from scs_sim import ${clsName}`);
    lines.push("");
    lines.push("def simulate(params):");
    if (sim.model === "life") {
      lines.push(`    model = GameOfLife(width=${sim.width}, height=${sim.height}, rule=${pyStr(p.rule || "B3/S23")}, pattern=${pyStr(p.pattern || "glider-gun")}, density=${Number(p.density ?? 28)}, wrap=${p.wrap !== false ? "True" : "False"}, seed=${Number(p.seed ?? 42)})`);
    } else if (sim.model === "forest") {
      lines.push(`    model = ForestFire(width=${sim.width}, height=${sim.height}, tree_density=${Number(p.treeDensity ?? 64)}, spread=${Number(p.spreadChance ?? 86)}, regrow=${Number(p.regrowChance ?? 0)}, ignite=${pyStr(p.igniteMode || "left")}, seed=${Number(p.seed ?? 42)})`);
    } else if (sim.model === "diffusion") {
      lines.push(`    model = Diffusion2D(width=${sim.width}, height=${sim.height}, rate=${Number(p.diffRate ?? 18)}, decay=${Number(p.decayRate ?? 1)})`);
    } else {
      lines.push(`    model = ClusterAnalyzer(width=${sim.width}, height=${sim.height}, min_cluster_size=${Number(p.minClusterSize ?? 4)})`);
    }
    if (upSim) {
      lines.push(`    model.load_from_upstream(${pyStr(upSim.name)}, frame=${pyStr(sim.inputSource.framePick || "final")}, mapping=${pyStr(sim.inputSource.mapping || "grid")})`);
    }
    for (const cl of customLines) lines.push(`    ${cl}`);
    lines.push(`    return model.run(steps=${sim.steps})`);
    return lines.join("\n");
  }

  /* === 3. Обратный разбор (Python → Блоки) с честным сохранением кастомного кода === */
  function parseKwargs(argStr) {
    const out = {};
    const rx = /([a-zA-Z_]\w*)\s*=\s*("([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|True|False|-?\d+(?:\.\d+)?)/g;
    let m;
    while ((m = rx.exec(argStr)) !== null) {
      const k = m[1];
      const raw = m[2];
      if (m[3] !== undefined) out[k] = m[3];
      else if (m[4] !== undefined) out[k] = m[4];
      else if (raw === "True") out[k] = true;
      else if (raw === "False") out[k] = false;
      else out[k] = Number(raw);
    }
    return out;
  }

  function parsePythonToSimPatch(code) {
    const src = String(code || "");
    const patch = { params: {}, customCodeLines: [] };

    // Определяем модель по вызовам scs_sim
    if (/optimize\.nash_equilibrium\s*\(/.test(src)) {
      patch.model = "hotelling";
      patch.paradigm = "run_classes";
    } else if (/optimize\.salop_equilibrium\s*\(/.test(src)) {
      patch.model = "salop";
      patch.paradigm = "solve";
    } else if (/optimize\.thunen_rent\s*\(/.test(src)) {
      patch.model = "thunen";
      patch.paradigm = "solve";
    } else if (/ForestFire\s*\(/.test(src)) {
      patch.model = "forest";
      patch.paradigm = "step";
    } else if (/Diffusion2D\s*\(/.test(src)) {
      patch.model = "diffusion";
      patch.paradigm = "step";
    } else if (/ClusterAnalyzer\s*\(/.test(src)) {
      patch.model = "clusters";
      patch.paradigm = "step";
    } else if (/GameOfLife\s*\(/.test(src)) {
      patch.model = "life";
      patch.paradigm = "step";
    }

    // Парсим ConsumerClass(...)
    const consumers = [];
    const cRx = /ConsumerClass\s*\(([^)]*)\)/g;
    let m;
    while ((m = cRx.exec(src)) !== null) {
      const kw = parseKwargs(m[1]);
      consumers.push({
        name: String(kw.name || `Класс #${consumers.length + 1}`),
        share: kw.share !== undefined ? Number(kw.share) : 0.5,
        transport_cost: kw.transport_cost !== undefined ? Number(kw.transport_cost) : 1.0,
        valuation: kw.valuation !== undefined ? Number(kw.valuation) : 50
      });
    }
    if (consumers.length) patch.params.consumers = consumers;

    // Парсим generate_classes(...)
    const genM = src.match(/generate_classes\s*\(([^)]*)\)/);
    if (genM) {
      const kw = parseKwargs(genM[1]);
      patch.params.generatedClassCount = Number(kw.count ?? 1500);
      if (kw.t_min !== undefined) patch.params.genTMin = Number(kw.t_min);
      if (kw.t_max !== undefined) patch.params.genTMax = Number(kw.t_max);
      if (kw.seed !== undefined) patch.params.seed = Number(kw.seed);
    } else if (consumers.length) {
      patch.params.generatedClassCount = 0;
    }

    // Парсим Firm(...)
    const firms = [];
    const fRx = /Firm\s*\(([^)]*)\)/g;
    while ((m = fRx.exec(src)) !== null) {
      const kw = parseKwargs(m[1]);
      firms.push({
        name: String(kw.name || String.fromCharCode(65 + firms.length)),
        pos: kw.pos !== undefined ? Number(kw.pos) : 0.5,
        cost: kw.cost !== undefined ? Number(kw.cost) : 10,
        fixedPrice: kw.fixed_price !== undefined ? Number(kw.fixed_price) : ""
      });
    }
    if (firms.length) patch.params.firms = firms;

    // Парсим Activity(...) для Тюнена
    const activities = [];
    const aRx = /Activity\s*\(([^)]*)\)/g;
    while ((m = aRx.exec(src)) !== null) {
      const kw = parseKwargs(m[1]);
      activities.push({
        name: String(kw.name || `Культура #${activities.length + 1}`),
        Y: kw.Y !== undefined ? Number(kw.Y) : 8,
        p: kw.p !== undefined ? Number(kw.p) : 14,
        c: kw.c !== undefined ? Number(kw.c) : 5,
        f: kw.f !== undefined ? Number(kw.f) : 1.0
      });
    }
    if (activities.length) patch.params.activities = activities;

    // Параметры решателей
    const nashM = src.match(/optimize\.nash_equilibrium\s*\(([^)]*)\)/);
    if (nashM) {
      const kw = parseKwargs(nashM[1]);
      if (kw.market_size !== undefined) patch.params.marketSize = Number(kw.market_size);
      if (kw.quadratic !== undefined) patch.params.quadratic = Boolean(kw.quadratic);
    }
    const salopM = src.match(/optimize\.salop_equilibrium\s*\(([^)]*)\)/);
    if (salopM) {
      const kw = parseKwargs(salopM[1]);
      if (kw.market_size !== undefined) patch.params.marketSize = Number(kw.market_size);
      if (kw.cost !== undefined) patch.params.marginalCost = Number(kw.cost);
      if (kw.fixed_cost !== undefined) patch.params.fixedCost = Number(kw.fixed_cost);
      if (kw.valuation !== undefined) patch.params.valuation = Number(kw.valuation);
      patch.params.fixedN = kw.fixed_n !== undefined ? Number(kw.fixed_n) : "";
    }
    const thunenM = src.match(/optimize\.thunen_rent\s*\(([^)]*)\)/);
    if (thunenM) {
      const kw = parseKwargs(thunenM[1]);
      if (kw.max_dist !== undefined) patch.params.maxDist = Number(kw.max_dist);
    }

    // Параметры дискретных моделей
    const stepCtorM = src.match(/(GameOfLife|ForestFire|Diffusion2D|ClusterAnalyzer)\s*\(([^)]*)\)/);
    if (stepCtorM) {
      const kw = parseKwargs(stepCtorM[2]);
      if (kw.width !== undefined) patch.width = Math.max(10, Math.min(100, Number(kw.width)));
      if (kw.height !== undefined) patch.height = Math.max(10, Math.min(80, Number(kw.height)));
      if (kw.rule !== undefined) patch.params.rule = String(kw.rule);
      if (kw.pattern !== undefined) patch.params.pattern = String(kw.pattern);
      if (kw.density !== undefined) patch.params.density = Number(kw.density);
      if (kw.wrap !== undefined) patch.params.wrap = Boolean(kw.wrap);
      if (kw.seed !== undefined) patch.params.seed = Number(kw.seed);
      if (kw.tree_density !== undefined) patch.params.treeDensity = Number(kw.tree_density);
      if (kw.spread !== undefined) patch.params.spreadChance = Number(kw.spread);
      if (kw.regrow !== undefined) patch.params.regrowChance = Number(kw.regrow);
      if (kw.ignite !== undefined) patch.params.igniteMode = String(kw.ignite);
      if (kw.rate !== undefined) patch.params.diffRate = Number(kw.rate);
      if (kw.decay !== undefined) patch.params.decayRate = Number(kw.decay);
      if (kw.min_cluster_size !== undefined) patch.params.minClusterSize = Number(kw.min_cluster_size);
    }
    const runM = src.match(/\.run\s*\(\s*steps\s*=\s*(\d+)/);
    if (runM) patch.steps = Math.max(1, Math.min(400, Number(runM[1])));

    // Выделяем «Кастомный код» — строки внутри simulate(), не относящиеся к стандартным блокам
    const knownLineRx = /^(from\s+scs_sim|import\s+|def\s+simulate|consumers\s*=|firms\s*=|activities\s*=|ConsumerClass\(|Firm\(|Activity\(|generate_classes\(|upstream\s*=|result\s*=|model\s*=|model\.load_from_upstream|return\s+|\s*\]\s*$|\s*#|$)/;
    for (const rawLine of src.split("\n")) {
      const trimmed = rawLine.trim();
      if (!trimmed || knownLineRx.test(trimmed)) continue;
      patch.customCodeLines.push(trimmed);
    }

    return patch;
  }

  /* === 4. Живая пре-ран валидация (ошибки + предупреждения + безопасность песочницы) === */
  function validateSimulation(sim, codeStr) {
    const errors = [];
    const warnings = [];
    const code = String(codeStr ?? sim.pythonCode ?? "");
    const p = sim.params || {};

    // 1. Проверка безопасности (как на будущем AST-фильтре песочницы)
    const forbiddenImports = code.match(/\b(?:import|from)\s+(os|sys|subprocess|socket|http|urllib|requests|shutil|pathlib|ctypes|pickle)\b/g);
    if (forbiddenImports) {
      errors.push(`Запрещённый системный импорт в песочнице: ${forbiddenImports.join(", ")} (разрешены scs_sim, math, numpy, scipy, sympy).`);
    }
    const forbiddenCalls = code.match(/\b(eval|exec|open|__import__|__subclasses__|__globals__|compile)\b/g);
    if (forbiddenCalls) {
      errors.push(`Запрещённая небезопасная конструкция: ${Array.from(new Set(forbiddenCalls)).join(", ")}.`);
    }
    if (code.trim() && !/\bdef\s+simulate\s*\(/.test(code)) {
      warnings.push("Не найдена точка входа def simulate(params): — при запуске на Python-сервере она обязательна.");
    }

    // 2. Валидация доменных ограничений до запуска
    if (sim.model === "hotelling") {
      const firms = p.firms || [];
      if (firms.length < 2) errors.push("В модели Хотеллинга должно быть минимум 2 фирмы.");
      firms.forEach((f, idx) => {
        if (!Number.isFinite(Number(f.pos)) || Number(f.pos) < 0 || Number(f.pos) > 1) {
          errors.push(`Позиция фирмы «${f.name || idx + 1}» должна быть в интервале [0; 1].`);
        }
        if (!Number.isFinite(Number(f.cost)) || Number(f.cost) < 0) {
          errors.push(`У фирмы «${f.name || idx + 1}» не заданы корректные издержки (cost ≥ 0).`);
        }
      });
      if (!Number(p.generatedClassCount)) {
        const cons = p.consumers || [];
        if (!cons.length) errors.push("Добавьте хотя бы один класс потребителей (ConsumerClass).");
        const sumShare = cons.reduce((a, c) => a + (Number(c.share) || 0), 0);
        if (cons.length && Math.abs(sumShare - 1) > 0.015) {
          warnings.push(`Сумма долей классов потребителей равна ${sumShare.toFixed(2)} (рекомендуется 1.00 — при расчёте доли будут нормированы).`);
        }
      } else if (Number(p.generatedClassCount) > E.DEGRADATION_THRESHOLDS.maxVisualClasses) {
        warnings.push(`Задано ${Number(p.generatedClassCount).toLocaleString("ru-RU")} классов — сработает умная деградация вывода (text_only).`);
      }
    } else if (sim.model === "salop") {
      if (Number(p.fixedCost) <= 0) errors.push("Постоянные издержки входа F должны быть > 0.");
      if (Number(p.valuation) <= Number(p.marginalCost)) warnings.push("Ценность товара V ≤ предельных издержек c — рынок не сможет открыться.");
    } else if (sim.model === "thunen") {
      if (!(p.activities || []).length) errors.push("Добавьте хотя бы один вид деятельности (Activity).");
    } else if (sim.model === "life") {
      if (!/^B[0-8]*\/S[0-8]*$/i.test(String(p.rule || "B3/S23").trim())) {
        errors.push(`Некорректный формат правила «${p.rule}» (нужен формат B3/S23).`);
      }
    }

    // Проверка на потенциально медленные ручные циклы в кастомном коде (подсказка оптимизации!)
    if (/for\s+\w+\s+in\s+range\(\s*(\d{4,})\s*\)/.test(code)) {
      warnings.push("Обнаружен большой цикл range(N) в коде — AI-ассистент может переписать его через ConsumerClass / NumPy в 50× быстрее.");
    }

    return { errors, warnings, valid: errors.length === 0 };
  }

  /* === 5. Системный промпт и парсер ответов AI-ассистента (Gemini) === */
  const AI_SDK_SYSTEM_CONTEXT = `Ты AI-архитектор симуляций на платформе SCS Platform.
Ты пишешь компактный Python-код ТОЛЬКО на базе SDK scs_sim (без os/sys/open/eval/exec).
Всегда возвращай готовый код в одном блоке \`\`\`python ... \`\`\`, чтобы редактор мог автоматически собрать из него визуальные блоки!

Доступные классы и функции scs_sim:
1. Модель Хотеллинга (парадигма run_classes):
   from scs_sim import ConsumerClass, Firm, generate_classes, optimize
   def simulate(params):
       consumers = [
           ConsumerClass(name="Экономные", share=0.6, transport_cost=1.0, valuation=50),
           ConsumerClass(name="Торопящиеся", share=0.4, transport_cost=4.5, valuation=50),
       ]
       firms = [Firm(name="A", pos=0.2, cost=10), Firm(name="B", pos=0.8, cost=10)]
       result = optimize.nash_equilibrium(firms, consumers, market_size=1000, quadratic=False)
       return result
   (Для масштабного числа классов используй: consumers = generate_classes(count=1500, t_min=0.5, t_max=6.5, seed=42))

2. Круговой город Салопа (парадигма solve):
   from scs_sim import ConsumerClass, optimize
   def simulate(params):
       consumers = [ConsumerClass(name="Горожане", share=1.0, transport_cost=2.0, valuation=30)]
       result = optimize.salop_equilibrium(consumers, market_size=1000, cost=10, fixed_cost=125, valuation=30)
       return result

3. Изолированное государство Тюнена (парадигма solve):
   from scs_sim import Activity, optimize
   def simulate(params):
       activities = [Activity(name="Овощи", Y=12, p=15, c=5, f=2.4), Activity(name="Зерно", Y=8, p=14, c=5, f=1.0)]
       result = optimize.thunen_rent(activities, max_dist=12)
       return result

4. Дискретные модели (парадигма step):
   GameOfLife(width=44, height=30, rule="B3/S23", pattern="glider-gun", density=28, wrap=True, seed=42).run(steps=120)
   ForestFire(width=44, height=30, tree_density=64, spread=86, regrow=0, ignite="left", seed=42).run(steps=120)
   Diffusion2D(width=44, height=30, rate=18, decay=1).run(steps=80)
   ClusterAnalyzer(width=44, height=30, min_cluster_size=4).run(steps=3)

Важно: сумма долей share в ConsumerClass должна равняться 1.0. Позиции pos фирм — от 0.0 до 1.0. Отвечай кратко на русском и сразу давай рабочий блок \`\`\`python.`;

  function extractPythonCodeBlock(replyText) {
    const m = String(replyText || "").match(/```(?:python|py)?\s*([\s\S]*?)```/i);
    return m ? m[1].trim() : null;
  }

  async function askAiAssistant(userPrompt, currentCode, validation, history) {
    if (!global.SCSAiChat || typeof global.SCSAiChat.ask !== "function") {
      throw new Error("Модуль AI-чата не подключён");
    }
    const issues = [...(validation?.errors || []), ...(validation?.warnings || [])];
    const context = `${AI_SDK_SYSTEM_CONTEXT}\n\nТекущий код пользователя:\n\`\`\`python\n${currentCode}\n\`\`\`${issues.length ? `\nТекущие замечания валидатора:\n- ${issues.join("\n- ")}` : ""}`;
    return global.SCSAiChat.ask({
      message: userPrompt,
      context,
      history,
      contextLimit: 12000
    });
  }

  global.SCSSimsStudio = {
    TEMPLATES,
    transpileToPython,
    parsePythonToSimPatch,
    validateSimulation,
    extractPythonCodeBlock,
    askAiAssistant
  };
})(window);
