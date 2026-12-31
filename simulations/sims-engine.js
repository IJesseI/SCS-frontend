/* SCS Platform — Единый движок симуляций (3 парадигмы: solve, run_classes, step + умная деградация text_only + цепочки Вывод → Вход) */
(function (global) {
  const PARADIGMS = [
    { id: "solve", label: "Аналитическая / Равновесие (solve)", short: "solve" },
    { id: "run_classes", label: "По классам / Когорты (run_classes)", short: "run_classes" },
    { id: "step", label: "Дискретная по шагам (step)", short: "step" }
  ];

  const MODELS = [
    {
      id: "life",
      name: "Игра в жизнь",
      shortName: "Игра в жизнь",
      paradigm: "step",
      badge: "step · B/S",
      desc: "Классический клеточный автомат Конвея (B3/S23 и любые правила B/S). Поддерживает пресеты, рисование мышью и цепочки.",
      metricLabel: "Живых клеток"
    },
    {
      id: "hotelling",
      name: "Модель Хотеллинга",
      shortName: "Хотеллинг",
      paradigm: "run_classes",
      badge: "run_classes · Нэш",
      desc: "Линейный город [0; 1] с N фирмами и M классами потребителей (когортами). Численный поиск ценового равновесия Нэша без поагентных циклов.",
      metricLabel: "Суммарная прибыль"
    },
    {
      id: "salop",
      name: "Круговой город Салопа",
      shortName: "Салоп",
      paradigm: "solve",
      badge: "solve · Вход",
      desc: "Пространственная конкуренция на окружности длины 1: аналитический расчёт равновесного числа фирм N*, цены p* и прибыли при свободном входе.",
      metricLabel: "Равновесная цена p*"
    },
    {
      id: "thunen",
      name: "Государство Тюнена",
      shortName: "Тюнен",
      paradigm: "solve",
      badge: "solve · Рента",
      desc: "Изолированное государство: функции земельной ренты R(m) для разных культур, точные границы переключения и концентрические кольца.",
      metricLabel: "Макс. рента R(0)"
    },
    {
      id: "forest",
      name: "Лесной пожар",
      shortName: "Пожар",
      paradigm: "step",
      badge: "step · 3 сост.",
      desc: "Распространение огня по среде (0 = пусто, 1 = дерево, 2 = огонь). Принимает выходную сетку Игры в жизнь как карту среды.",
      metricLabel: "Деревьев / Огня"
    },
    {
      id: "diffusion",
      name: "2D Диффузия / Тепло",
      shortName: "Диффузия",
      paradigm: "step",
      badge: "step · Поле",
      desc: "Распространение тепла на двумерной сетке. Принимает живые клетки другой симуляции как источники тепла.",
      metricLabel: "Средняя энергия (%)"
    },
    {
      id: "clusters",
      name: "Анализатор кластеров",
      shortName: "Кластеры",
      paradigm: "step",
      badge: "step · Анализ",
      desc: "Принимает выходную матрицу другой симуляции, выделяет связные компоненты (кластеры) и фильтрует мелкий шум.",
      metricLabel: "Кластеров"
    }
  ];

  const LIFE_RULES = [
    { id: "B3/S23", label: "B3/S23 — Классическая Жизнь" },
    { id: "B36/S23", label: "B36/S23 — HighLife (репликаторы)" },
    { id: "B3678/S34678", label: "B3678/S34678 — День и ночь" },
    { id: "B2/S", label: "B2/S — Семена (взрывной рост)" },
    { id: "B3/S12345", label: "B3/S12345 — Лабиринт" }
  ];

  const LIFE_PATTERNS = [
    { id: "glider-gun", label: "Пушка планёров Госпера" },
    { id: "random", label: "Случайное поле" },
    { id: "r-pentomino", label: "R-пентомино (хаос)" },
    { id: "pulsar", label: "Пульсар (период 3)" },
    { id: "glider", label: "Планёр (Glider)" },
    { id: "empty", label: "Пустое (рисовать вручную)" }
  ];

  // Пороги умной деградации (автопереключение в render_mode: "text_only")
  const DEGRADATION_THRESHOLDS = {
    maxVisualClasses: 80,
    maxVisualClassFirmPairs: 240,
    maxVisualGridVolume: 480000 // width * height * steps
  };

  function mulberry32(seed) {
    let a = (Number(seed) || 42) >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* =====================================================================
     1. ЭКОНОМИЧЕСКИЕ И КОГОРТНЫЕ СОЛВЕРЫ (solve / run_classes)
     ===================================================================== */

  function expandConsumerClasses(sim, upstreamOutput) {
    const p = sim.params || {};
    const rawClasses = Array.isArray(p.consumers) && p.consumers.length
      ? p.consumers
      : [
          { name: "Экономные", share: 0.6, transport_cost: 1.0, valuation: 50 },
          { name: "Торопящиеся", share: 0.4, transport_cost: 4.5, valuation: 50 }
        ];

    const scaleCount = Math.max(0, Math.min(10000, Math.round(Number(p.generatedClassCount) || 0)));
    let classes = [];

    if (scaleCount > 0) {
      // Синтетическая генерация N классов потребителей для масштабных когортных расчётов
      const rng = mulberry32(p.seed ?? 42);
      const tMin = Math.max(0.2, Number(p.genTMin ?? 0.6));
      const tMax = Math.max(tMin + 0.2, Number(p.genTMax ?? 6.5));
      const valBase = Number(rawClasses[0]?.valuation ?? 50);
      const w = 1 / scaleCount;
      for (let i = 0; i < scaleCount; i++) {
        classes.push({
          name: `Класс #${i + 1}`,
          share: w,
          transport_cost: tMin + rng() * (tMax - tMin),
          valuation: valBase
        });
      }
    } else {
      classes = rawClasses.map(c => ({
        name: String(c.name || "Класс"),
        share: Math.max(0, Number(c.share) || 0),
        transport_cost: Math.max(0.05, Number(c.transport_cost) || 1),
        valuation: Number.isFinite(Number(c.valuation)) ? Number(c.valuation) : 50
      }));
    }

    // Нормализация долей для расчёта
    const sumShare = classes.reduce((acc, c) => acc + c.share, 0);
    if (sumShare > 0) {
      classes = classes.map(c => ({ ...c, normShare: c.share / sumShare }));
    } else {
      const eq = 1 / Math.max(1, classes.length);
      classes = classes.map(c => ({ ...c, normShare: eq }));
    }

    // Если подключена цепочка Вывод A → Вход B: масштабируем транспортный тариф или спрос
    if (sim.inputSource?.mode === "chain" && upstreamOutput) {
      const mapMode = sim.inputSource.mapping || "grid";
      if (mapMode === "density" && upstreamOutput.stats?.finalDensityPct !== undefined) {
        const factor = Math.max(0.3, Math.min(3.0, (upstreamOutput.stats.finalDensityPct || 25) / 25));
        classes = classes.map(c => ({ ...c, transport_cost: Number((c.transport_cost * factor).toFixed(3)) }));
      } else if (upstreamOutput.econData?.avgTransportCost && mapMode === "grid") {
        const factor = Math.max(0.4, Math.min(2.5, upstreamOutput.econData.avgTransportCost / 2.4));
        classes = classes.map(c => ({ ...c, transport_cost: Number((c.transport_cost * factor).toFixed(3)) }));
      }
    }

    return { classes, rawSumShare: sumShare };
  }

  function runHotellingSimulation(sim, upstreamOutput) {
    const t0 = performance.now();
    const p = sim.params || {};
    const quadratic = Boolean(p.quadratic);
    const totalMarket = Math.max(10, Number(p.marketSize ?? 1000));

    let firms = (Array.isArray(p.firms) && p.firms.length >= 2)
      ? p.firms.map((f, idx) => ({
          name: String(f.name || String.fromCharCode(65 + idx)),
          pos: Math.max(0, Math.min(1, Number(f.pos ?? (idx / Math.max(1, p.firms.length - 1))))),
          cost: Math.max(0, Number(f.cost ?? 10)),
          fixedPrice: f.fixedPrice !== undefined && f.fixedPrice !== "" && f.fixedPrice !== null ? Number(f.fixedPrice) : null
        }))
      : [
          { name: "A", pos: 0.2, cost: 10, fixedPrice: null },
          { name: "B", pos: 0.8, cost: 10, fixedPrice: null }
        ];

    // Если вход идёт из другой Хотеллинг-симуляции в режиме «матрица/наследование цен»
    if (sim.inputSource?.mode === "chain" && upstreamOutput?.econData?.kind === "hotelling" && (sim.inputSource.mapping || "grid") === "grid") {
      const upFirms = upstreamOutput.econData.firms || [];
      firms = firms.map((f, i) => upFirms[i]
        ? { ...f, cost: Number((f.cost + (upFirms[i].price - upFirms[i].cost) * 0.25).toFixed(2)) }
        : f
      );
    }

    const { classes, rawSumShare } = expandConsumerClasses(sim, upstreamOutput);
    const numFirms = firms.length;
    const numClasses = classes.length;
    const avgT = classes.reduce((acc, c) => acc + c.normShare * c.transport_cost, 0);

    // Оценка порога умной деградации
    const complexity = numClasses * numFirms;
    const degrade = numClasses > DEGRADATION_THRESHOLDS.maxVisualClasses || complexity > DEGRADATION_THRESHOLDS.maxVisualClassFirmPairs;
    const render_mode = degrade ? "text_only" : "full";
    const warning = degrade
      ? `Классов потребителей слишком много для подробной визуализации (${numClasses.toLocaleString("ru-RU")} кл. × ${numFirms} фирм). Расчёт выполнен полностью, включён текстовый режим.`
      : null;

    // Дискретизация отрезка [0, 1] (быстрая векторизация по классам)
    const NX = numClasses > 500 ? 60 : 200;
    const xs = new Float64Array(NX);
    for (let i = 0; i < NX; i++) xs[i] = (i + 0.5) / NX;

    // Для быстрой работы на 1500+ классах: если классов > 120, группируем их в 32 бина гистограммы по t для мгновенного поиска равновесия (<15мс)
    let evalClasses = classes;
    if (numClasses > 120) {
      let tMin = Infinity, tMax = -Infinity;
      for (const c of classes) {
        if (c.transport_cost < tMin) tMin = c.transport_cost;
        if (c.transport_cost > tMax) tMax = c.transport_cost;
      }
      const BINS = 32;
      const span = Math.max(1e-6, tMax - tMin);
      const binW = new Float64Array(BINS);
      const binT = new Float64Array(BINS);
      const binV = new Float64Array(BINS);
      for (const c of classes) {
        const b = Math.min(BINS - 1, Math.floor(((c.transport_cost - tMin) / span) * BINS));
        binW[b] += c.normShare;
        binT[b] += c.normShare * c.transport_cost;
        binV[b] += c.normShare * c.valuation;
      }
      evalClasses = [];
      for (let b = 0; b < BINS; b++) {
        if (binW[b] > 0) {
          evalClasses.push({
            normShare: binW[b],
            transport_cost: binT[b] / binW[b],
            valuation: binV[b] / binW[b]
          });
        }
      }
    }

    const evalDemands = (prices) => {
      const shares = new Float64Array(numFirms);
      const dx = 1 / NX;
      for (let ci = 0; ci < evalClasses.length; ci++) {
        const cl = evalClasses[ci];
        const w = cl.normShare * dx;
        const t = cl.transport_cost;
        const V = cl.valuation;
        for (let xi = 0; xi < NX; xi++) {
          const x = xs[xi];
          let bestIdx = -1;
          let bestCost = V;
          for (let fi = 0; fi < numFirms; fi++) {
            const dist = Math.abs(x - firms[fi].pos);
            const fullPrice = prices[fi] + t * (quadratic ? dist * dist : dist);
            if (fullPrice <= bestCost) {
              bestCost = fullPrice;
              bestIdx = fi;
            }
          }
          if (bestIdx >= 0) shares[bestIdx] += w;
        }
      }
      return shares;
    };

    // Начальные цены
    const prices = firms.map(f => (f.fixedPrice !== null ? f.fixedPrice : f.cost + avgT * 0.8));
    const maxV = Math.max(...evalClasses.map(c => c.valuation), 40);
    const history = [];
    let convergedAt = null;
    const maxIter = 45;

    for (let it = 0; it < maxIter; it++) {
      let maxDelta = 0;
      for (let fi = 0; fi < numFirms; fi++) {
        if (firms[fi].fixedPrice !== null) continue;
        const lo0 = firms[fi].cost;
        const hi0 = Math.min(maxV, firms[fi].cost + Math.max(12, avgT * 4.5));
        let bestP = prices[fi];
        let bestPi = -1;

        // Грубый поиск + локальное уточнение
        const testP = prices.slice();
        const COARSE = 28;
        for (let k = 0; k <= COARSE; k++) {
          const cand = lo0 + ((hi0 - lo0) * k) / COARSE;
          testP[fi] = cand;
          const d = evalDemands(testP)[fi];
          const pi = (cand - firms[fi].cost) * d;
          if (pi > bestPi) { bestPi = pi; bestP = cand; }
        }
        const step = (hi0 - lo0) / COARSE;
        const lo1 = Math.max(lo0, bestP - step);
        const hi1 = Math.min(hi0, bestP + step);
        for (let k = 0; k <= 20; k++) {
          const cand = lo1 + ((hi1 - lo1) * k) / 20;
          testP[fi] = cand;
          const d = evalDemands(testP)[fi];
          const pi = (cand - firms[fi].cost) * d;
          if (pi > bestPi) { bestPi = pi; bestP = cand; }
        }

        const updated = prices[fi] * 0.35 + bestP * 0.65;
        maxDelta = Math.max(maxDelta, Math.abs(updated - prices[fi]));
        prices[fi] = updated;
      }

      const dNow = evalDemands(prices);
      const totalProfit = firms.reduce((acc, f, idx) => acc + (prices[idx] - f.cost) * dNow[idx] * totalMarket, 0);
      history.push(Number(totalProfit.toFixed(1)));
      if (maxDelta < 0.008 && it >= 3) {
        convergedAt = it + 1;
        break;
      }
    }

    const finalShares = evalDemands(prices);
    const firmResults = firms.map((f, idx) => {
      const share = finalShares[idx];
      const demand = share * totalMarket;
      const profit = (prices[idx] - f.cost) * demand;
      return {
        name: f.name,
        pos: f.pos,
        cost: f.cost,
        price: Number(prices[idx].toFixed(2)),
        sharePct: Number((share * 100).toFixed(2)),
        demand: Number(demand.toFixed(1)),
        profit: Number(profit.toFixed(2))
      };
    });

    // Карта доминирования по отрезку [0..1] (для визуализации и передачи в цепочку!)
    const ownerProfile = [];
    const perClassSummary = classes.slice(0, 12).map(cl => {
      const cs = new Float64Array(numFirms);
      for (let xi = 0; xi < NX; xi++) {
        const x = xs[xi];
        let bestIdx = -1, bestCost = cl.valuation;
        for (let fi = 0; fi < numFirms; fi++) {
          const dist = Math.abs(x - firms[fi].pos);
          const fp = prices[fi] + cl.transport_cost * (quadratic ? dist * dist : dist);
          if (fp <= bestCost) { bestCost = fp; bestIdx = fi; }
        }
        if (bestIdx >= 0) cs[bestIdx] += 1 / NX;
      }
      return {
        name: cl.name,
        sharePct: Number((cl.normShare * 100).toFixed(1)),
        transport_cost: Number(cl.transport_cost.toFixed(2)),
        firmShares: Array.from(cs).map(v => Number((v * 100).toFixed(1)))
      };
    });

    for (let xi = 0; xi < 100; xi++) {
      const x = (xi + 0.5) / 100;
      const weights = new Float64Array(numFirms);
      for (let ci = 0; ci < evalClasses.length; ci++) {
        const cl = evalClasses[ci];
        let bestIdx = -1, bestCost = cl.valuation;
        for (let fi = 0; fi < numFirms; fi++) {
          const dist = Math.abs(x - firms[fi].pos);
          const fp = prices[fi] + cl.transport_cost * (quadratic ? dist * dist : dist);
          if (fp <= bestCost) { bestCost = fp; bestIdx = fi; }
        }
        if (bestIdx >= 0) weights[bestIdx] += cl.normShare;
      }
      let topIdx = -1, topW = 0;
      for (let fi = 0; fi < numFirms; fi++) {
        if (weights[fi] > topW) { topW = weights[fi]; topIdx = fi; }
      }
      ownerProfile.push(topIdx);
    }

    // Создаём совместимую 2D-проекцию сетки, чтобы даже Хотеллинг мог подавать выход в 2D-цепочку (Диффузия/Кластеры)!
    const w = 44, h = 30;
    const finalGrid = makeEmptyGrid(w, h, 0);
    for (let x = 0; x < w; x++) {
      const idx = Math.min(99, Math.floor((x / w) * 100));
      const owner = ownerProfile[idx];
      if (owner >= 0) {
        const fillH = Math.max(2, Math.round((firmResults[owner].sharePct / 100) * h));
        for (let y = h - fillH; y < h; y++) {
          finalGrid[y * w + x] = (owner + 1) / numFirms;
        }
      }
    }

    const totalCoveragePct = Number(firmResults.reduce((a, f) => a + f.sharePct, 0).toFixed(1));
    const totalProfit = Number(firmResults.reduce((a, f) => a + f.profit, 0).toFixed(2));
    const avgPrice = Number((firmResults.reduce((a, f) => a + f.price, 0) / numFirms).toFixed(2));
    const elapsedMs = Number((performance.now() - t0).toFixed(1));

    const lines = [];
    lines.push("================================================================");
    lines.push(`  ОТЧЁТ РАВНОВЕСИЯ (ХОТЕЛЛИНГ): ${sim.name}`);
    lines.push("================================================================");
    lines.push(`Парадигма:            run_classes / optimize.nash_equilibrium`);
    lines.push(`Фирм на рынке:        ${numFirms} · Классов потребителей: ${numClasses.toLocaleString("ru-RU")}`);
    lines.push(`Трансп. издержки:     ${quadratic ? "квадратичные t·(x−a)²" : "линейные t·|x−a|"} (средн. t̄ = ${avgT.toFixed(2)})`);
    if (Math.abs(rawSumShare - 1) > 0.01 && !p.generatedClassCount) {
      lines.push(`Примечание:           сумма долей классов (${rawSumShare.toFixed(2)}) автоматически нормирована к 1.00`);
    }
    if (upstreamOutput) {
      lines.push(`Входные данные:       Из вывода симуляции «${upstreamOutput.name}»`);
    }
    lines.push(`Сходимость Нэша:      ${convergedAt ? `сошлось за ${convergedAt} итер.` : `${maxIter} итер.`} (${elapsedMs} мс)`);
    lines.push(`Охват рынка:          ${totalCoveragePct}% · Средняя цена: ${avgPrice} · Σ Прибыль: ${totalProfit}`);
    lines.push("----------------------------------------------------------------");
    lines.push("РАВНОВЕСНЫЕ ПОКАЗАТЕЛИ ФИРМ:");
    lines.push("  Фирма       Позиция   Издержки   Цена p*    Доля рынка    Прибыль π*");
    for (const f of firmResults) {
      lines.push(
        `  ${f.name.padEnd(10, " ")}  ${f.pos.toFixed(2).padStart(7, " ")}   ${f.cost.toFixed(2).padStart(8, " ")}   ${f.price.toFixed(2).padStart(7, " ")}   ${(f.sharePct.toFixed(1) + "%").padStart(10, " ")}   ${f.profit.toFixed(1).padStart(10, " ")}`
      );
    }
    lines.push("----------------------------------------------------------------");
    lines.push(numClasses > 12 ? `РАСПРЕДЕЛЕНИЕ ПО КЛАССАМ (первые 12 из ${numClasses.toLocaleString("ru-RU")}):` : "РАСПРЕДЕЛЕНИЕ ПО КЛАССАМ ПОТРЕБИТЕЛЕЙ:");
    for (const cl of perClassSummary) {
      const sharesTxt = cl.firmShares.map((s, i) => `${firmResults[i].name}:${s}%`).join("  ");
      lines.push(`  • ${cl.name.padEnd(16, " ")} (доля ${String(cl.sharePct).padStart(5, " ")}%, t=${cl.transport_cost.toFixed(2)}):  ${sharesTxt}`);
    }
    lines.push("================================================================");

    const asciiBar = ownerProfile.map(o => (o < 0 ? "·" : firmResults[o].name[0])).join("");

    return {
      simulationId: sim.id,
      name: sim.name,
      model: "hotelling",
      paradigm: "run_classes",
      render_mode,
      warning,
      width: w,
      height: h,
      frames: [finalGrid],
      finalGrid,
      peakGrid: finalGrid,
      metricSeries: history,
      secondarySeries: history,
      econData: {
        kind: "hotelling",
        quadratic,
        totalMarket,
        avgTransportCost: avgT,
        numClasses,
        firms: firmResults,
        classesPreview: perClassSummary,
        ownerProfile
      },
      stats: {
        width: w,
        height: h,
        totalCells: w * h,
        stepsRequested: maxIter,
        stepsRun: convergedAt || maxIter,
        stabilizedAt: convergedAt,
        initialActive: numClasses,
        finalActive: numFirms,
        initialDensityPct: totalCoveragePct,
        finalDensityPct: totalCoveragePct,
        peakStep: history.length - 1,
        peakValue: totalProfit,
        avgPrice,
        clustersCount: numFirms,
        largestCluster: Math.round(Math.max(...firmResults.map(f => f.demand))),
        elapsedMs
      },
      asciiFinal: `Отрезок рынка [0.00 ── 1.00] (доминирующая фирма):\n0 |${asciiBar}| 1\n\n` +
        firmResults.map(f => `${f.name} (x=${f.pos.toFixed(2)}): p*=${f.price}, доля=${f.sharePct}%, π*=${f.profit}`).join("\n"),
      summaryText: lines.join("\n"),
      computedAt: Date.now(),
      upstreamRef: upstreamOutput ? { id: upstreamOutput.simulationId, name: upstreamOutput.name } : null
    };
  }

  function runSalopSimulation(sim, upstreamOutput) {
    const t0 = performance.now();
    const p = sim.params || {};
    const { classes } = expandConsumerClasses(sim, upstreamOutput);
    const L = Math.max(10, Number(p.marketSize ?? 1000));
    const t = classes.reduce((a, c) => a + c.normShare * c.transport_cost, 0);
    const c = Math.max(0, Number(p.marginalCost ?? 10));
    const F = Math.max(1, Number(p.fixedCost ?? 125));
    const V = Math.max(c + 1, Number(p.valuation ?? 30));
    const fixedN = p.fixedN && Number(p.fixedN) >= 2 ? Math.round(Number(p.fixedN)) : null;

    const freeEntryN = Math.sqrt((t * L) / F);
    const N = fixedN || Math.max(2, Math.round(freeEntryN));
    const pStar = c + t / N;
    const demandPerFirm = L / N;
    const profitPerFirm = (t * L) / (N * N) - F;
    const worstUtility = V - pStar - t / (2 * N);
    const fullCoverage = worstUtility >= 0;

    // Кривая зависимости p*(n) и π(n) от числа фирм n = 2..maxN
    const maxN = Math.max(12, Math.min(30, N + 6));
    const curve = [];
    for (let n = 2; n <= maxN; n++) {
      curve.push({
        n,
        price: Number((c + t / n).toFixed(2)),
        profit: Number(((t * L) / (n * n) - F).toFixed(1))
      });
    }

    const numClasses = classes.length;
    const degrade = numClasses > DEGRADATION_THRESHOLDS.maxVisualClasses;
    const render_mode = degrade ? "text_only" : "full";
    const warning = degrade
      ? `Классов потребителей (${numClasses.toLocaleString("ru-RU")}) больше порога визуализации. Показан текстовый аналитический итог.`
      : null;

    const elapsedMs = Number((performance.now() - t0).toFixed(1));
    const w = 44, h = 30;
    const finalGrid = makeEmptyGrid(w, h, 0);
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.38;
    for (let i = 0; i < N; i++) {
      const a = (2 * Math.PI * i) / N;
      const fx = Math.max(0, Math.min(w - 1, Math.round(cx + r * Math.cos(a))));
      const fy = Math.max(0, Math.min(h - 1, Math.round(cy + r * Math.sin(a))));
      finalGrid[fy * w + fx] = 1;
    }

    const lines = [];
    lines.push("================================================================");
    lines.push(`  ОТЧЁТ РАВНОВЕСИЯ (КРУГОВОЙ ГОРОД САЛОПА): ${sim.name}`);
    lines.push("================================================================");
    lines.push(`Парадигма:            solve / optimize.salop_equilibrium`);
    lines.push(`Покупателей L:        ${L} · Средн. тариф t̄: ${t.toFixed(2)} (классов: ${numClasses})`);
    lines.push(`Предельные изд. c:    ${c} · Постоянные входа F: ${F} · Ценность V: ${V}`);
    if (upstreamOutput) lines.push(`Входные данные:       Из вывода симуляции «${upstreamOutput.name}»`);
    lines.push("----------------------------------------------------------------");
    lines.push("АНАЛИТИЧЕСКОЕ РЕШЕНИЕ:");
    lines.push(`  • Теоретическое число фирм N* = √(t·L/F):   ${freeEntryN.toFixed(2)}  (принято N = ${N})`);
    lines.push(`  • Равновесная цена p* = c + t/N:            ${pStar.toFixed(2)}`);
    lines.push(`  • Спрос на одну фирму Dᵢ = L/N:             ${demandPerFirm.toFixed(1)}`);
    lines.push(`  • Прибыль фирмы π = t·L/N² − F:             ${profitPerFirm.toFixed(2)}`);
    lines.push(`  • Покрытие рынка (U_min = ${worstUtility.toFixed(2)}):         ${fullCoverage ? "Полный охват ✓" : "Частичный (активен внешний товар)"}`);
    lines.push("----------------------------------------------------------------");
    lines.push("ЧУВСТВИТЕЛЬНОСТЬ К ЧИСЛУ ФИРМ N:");
    lines.push("    N     Цена p*     Прибыль π(N)");
    for (const pt of curve.slice(0, 10)) {
      const mark = pt.n === N ? " ◄ равновесие" : "";
      lines.push(`  ${String(pt.n).padStart(3, " ")}   ${pt.price.toFixed(2).padStart(9, " ")}   ${pt.profit.toFixed(1).padStart(12, " ")}${mark}`);
    }
    lines.push("================================================================");

    return {
      simulationId: sim.id,
      name: sim.name,
      model: "salop",
      paradigm: "solve",
      render_mode,
      warning,
      width: w,
      height: h,
      frames: [finalGrid],
      finalGrid,
      peakGrid: finalGrid,
      metricSeries: curve.map(pt => pt.price),
      secondarySeries: curve.map(pt => pt.profit),
      econData: {
        kind: "salop",
        L, t, c, F, V, N,
        freeEntryN: Number(freeEntryN.toFixed(2)),
        pStar: Number(pStar.toFixed(2)),
        demandPerFirm: Number(demandPerFirm.toFixed(1)),
        profitPerFirm: Number(profitPerFirm.toFixed(2)),
        fullCoverage,
        avgTransportCost: t,
        curve
      },
      stats: {
        width: w, height: h, totalCells: w * h,
        stepsRequested: 1, stepsRun: 1, stabilizedAt: 1,
        initialActive: N, finalActive: N,
        initialDensityPct: fullCoverage ? 100 : 50,
        finalDensityPct: fullCoverage ? 100 : 50,
        peakStep: 0, peakValue: Number(pStar.toFixed(2)),
        clustersCount: N, largestCluster: Math.round(demandPerFirm),
        elapsedMs
      },
      asciiFinal: `Круговой город Салопа: N* = ${N}, p* = ${pStar.toFixed(2)}, Dᵢ = ${demandPerFirm.toFixed(1)}, π = ${profitPerFirm.toFixed(2)}`,
      summaryText: lines.join("\n"),
      computedAt: Date.now(),
      upstreamRef: upstreamOutput ? { id: upstreamOutput.simulationId, name: upstreamOutput.name } : null
    };
  }

  function runThunenSimulation(sim, upstreamOutput) {
    const t0 = performance.now();
    const p = sim.params || {};
    const maxDist = Math.max(2, Number(p.maxDist ?? 12));
    const freightMult = (sim.inputSource?.mode === "chain" && upstreamOutput?.stats?.finalDensityPct)
      ? Math.max(0.4, Math.min(2.5, upstreamOutput.stats.finalDensityPct / 30))
      : 1;

    const activities = (Array.isArray(p.activities) && p.activities.length)
      ? p.activities.map((a, i) => ({
          name: String(a.name || `Культура #${i + 1}`),
          Y: Math.max(0.1, Number(a.Y ?? 10)),
          p: Math.max(0.1, Number(a.p ?? 10)),
          c: Math.max(0, Number(a.c ?? 4)),
          f: Math.max(0.05, Number(a.f ?? 1) * freightMult)
        }))
      : [
          { name: "Овощи / молоко", Y: 12, p: 15, c: 5, f: 2.4 * freightMult },
          { name: "Зерновые", Y: 8, p: 14, c: 5, f: 1.0 * freightMult },
          { name: "Животноводство", Y: 4, p: 18, c: 7, f: 0.45 * freightMult }
        ];

    const rentAt = (a, m) => a.Y * (a.p - a.c) - a.Y * a.f * m;

    // Строим огибающую max R_i(m) на сетке расстояний [0..maxDist]
    const SAMPLES = 240;
    const zones = [];
    let curOwner = -1;
    let curStart = 0;

    for (let i = 0; i <= SAMPLES; i++) {
      const m = (i / SAMPLES) * maxDist;
      let bestIdx = -1, bestR = 0;
      for (let ai = 0; ai < activities.length; ai++) {
        const r = rentAt(activities[ai], m);
        if (r > bestR) { bestR = r; bestIdx = ai; }
      }
      if (bestIdx !== curOwner) {
        if (curOwner >= 0) zones.push({ activityIdx: curOwner, name: activities[curOwner].name, from: curStart, to: m });
        curOwner = bestIdx;
        curStart = m;
      }
    }
    if (curOwner >= 0) zones.push({ activityIdx: curOwner, name: activities[curOwner].name, from: curStart, to: maxDist });

    const actSummary = activities.map((a, idx) => {
      const r0 = rentAt(a, 0);
      const zeroAt = r0 > 0 ? r0 / (a.Y * a.f) : 0;
      const myZones = zones.filter(z => z.activityIdx === idx);
      const area = myZones.reduce((acc, z) => acc + Math.PI * (z.to * z.to - z.from * z.from), 0);
      return {
        ...a,
        r0: Number(r0.toFixed(2)),
        slope: Number((a.Y * a.f).toFixed(2)),
        zeroAt: Number(zeroAt.toFixed(2)),
        area: Number(area.toFixed(1)),
        zones: myZones.map(z => `[${z.from.toFixed(2)}; ${z.to.toFixed(2)}]`).join(", ") || "вытеснена"
      };
    });

    const maxRent0 = Math.max(0, ...actSummary.map(a => a.r0));
    const outerRadius = zones.length ? zones[zones.length - 1].to : 0;
    const elapsedMs = Number((performance.now() - t0).toFixed(1));

    const w = 44, h = 30;
    const finalGrid = makeEmptyGrid(w, h, 0);
    const cx = w / 2, cy = h / 2, maxPx = Math.min(w, h) * 0.46;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const m = (Math.hypot(x - cx, y - cy) / maxPx) * maxDist;
        let bestIdx = -1, bestR = 0;
        for (let ai = 0; ai < activities.length; ai++) {
          const r = rentAt(activities[ai], m);
          if (r > bestR) { bestR = r; bestIdx = ai; }
        }
        if (bestIdx >= 0) finalGrid[y * w + x] = (bestIdx + 1) / activities.length;
      }
    }

    const lines = [];
    lines.push("================================================================");
    lines.push(`  ОТЧЁТ ЗЕМЕЛЬНОЙ РЕНТЫ (ТЮНЕН): ${sim.name}`);
    lines.push("================================================================");
    lines.push(`Парадигма:            solve / optimize.thunen_rent`);
    lines.push(`Видов деятельности:   ${activities.length} · Радиус анализа: 0..${maxDist} км`);
    if (upstreamOutput) lines.push(`Входные данные:       Из «${upstreamOutput.name}» (коэфф. тарифа ×${freightMult.toFixed(2)})`);
    lines.push("----------------------------------------------------------------");
    lines.push("ФУНКЦИИ РЕНТЫ R(m) = Y(p − c) − Y·f·m:");
    for (const a of actSummary) {
      lines.push(`  • ${a.name.padEnd(18, " ")} R(0)=${String(a.r0).padStart(6, " ")}  наклон=−${a.slope}/км  ноль=${a.zeroAt} км  кольцо: ${a.zones}`);
    }
    lines.push("----------------------------------------------------------------");
    lines.push("КОНЦЕНТРИЧЕСКИЕ КОЛЬЦА ВОКРУГ РЫНКА:");
    zones.forEach((z, idx) => {
      const area = Math.PI * (z.to * z.to - z.from * z.from);
      lines.push(`  Кольцо #${idx + 1}: ${z.name.padEnd(18, " ")} от ${z.from.toFixed(2)} до ${z.to.toFixed(2)} км (площадь: ${area.toFixed(1)} км²)`);
    });
    lines.push("================================================================");

    return {
      simulationId: sim.id,
      name: sim.name,
      model: "thunen",
      paradigm: "solve",
      render_mode: "full",
      warning: null,
      width: w, height: h,
      frames: [finalGrid],
      finalGrid,
      peakGrid: finalGrid,
      metricSeries: actSummary.map(a => a.r0),
      secondarySeries: actSummary.map(a => a.area),
      econData: {
        kind: "thunen",
        maxDist,
        maxRent0,
        outerRadius: Number(outerRadius.toFixed(2)),
        activities: actSummary,
        zones
      },
      stats: {
        width: w, height: h, totalCells: w * h,
        stepsRequested: 1, stepsRun: 1, stabilizedAt: 1,
        initialActive: activities.length, finalActive: zones.length,
        initialDensityPct: Number(((outerRadius / maxDist) * 100).toFixed(1)),
        finalDensityPct: Number(((outerRadius / maxDist) * 100).toFixed(1)),
        peakStep: 0, peakValue: maxRent0,
        clustersCount: zones.length, largestCluster: Math.round(outerRadius * 10),
        elapsedMs
      },
      asciiFinal: zones.map((z, i) => `Кольцо ${i + 1}: ${z.name} [${z.from.toFixed(2)} .. ${z.to.toFixed(2)} км]`).join("\n"),
      summaryText: lines.join("\n"),
      computedAt: Date.now(),
      upstreamRef: upstreamOutput ? { id: upstreamOutput.simulationId, name: upstreamOutput.name } : null
    };
  }

  /* =====================================================================
     2. ДИСКРЕТНЫЕ СЕТОЧНЫЕ СИМУЛЯЦИИ (step: Игра в жизнь, Пожар, Диффузия, Кластеры)
     ===================================================================== */

  function parseBSRule(ruleStr) {
    const clean = String(ruleStr || "B3/S23").toUpperCase();
    const m = clean.match(/B([0-8]*)\/S([0-8]*)/);
    const birth = new Set();
    const survive = new Set();
    if (m) {
      for (const ch of m[1]) birth.add(Number(ch));
      for (const ch of m[2]) survive.add(Number(ch));
    } else {
      birth.add(3);
      survive.add(2);
      survive.add(3);
    }
    return { birth, survive };
  }

  function makeEmptyGrid(w, h, fillVal = 0) {
    const arr = new Float32Array(w * h);
    if (fillVal !== 0) arr.fill(fillVal);
    return arr;
  }

  function stampCoords(grid, w, h, coords, ox, oy, val = 1) {
    for (const [dx, dy] of coords) {
      const x = ox + dx;
      const y = oy + dy;
      if (x >= 0 && x < w && y >= 0 && y < h) {
        grid[y * w + x] = val;
      }
    }
  }

  function buildLifePatternGrid(w, h, pattern, densityPct, seed) {
    const grid = makeEmptyGrid(w, h, 0);
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);

    if (pattern === "empty") return grid;

    if (pattern === "random") {
      const rng = mulberry32(seed);
      const p = Math.max(0.02, Math.min(0.95, Number(densityPct || 28) / 100));
      for (let i = 0; i < grid.length; i++) grid[i] = rng() < p ? 1 : 0;
      return grid;
    }

    if (pattern === "glider") {
      stampCoords(grid, w, h, [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]], Math.max(1, cx - 8), Math.max(1, cy - 6));
      return grid;
    }

    if (pattern === "r-pentomino") {
      stampCoords(grid, w, h, [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], cx - 1, cy - 1);
      return grid;
    }

    if (pattern === "pulsar") {
      const q = [
        [2, 0], [3, 0], [4, 0],
        [0, 2], [5, 2], [0, 3], [5, 3], [0, 4], [5, 4],
        [2, 5], [3, 5], [4, 5]
      ];
      const all = [];
      for (const [x, y] of q) {
        all.push([x, y], [-x, y], [x, -y], [-x, -y]);
      }
      stampCoords(grid, w, h, all, cx, cy);
      return grid;
    }

    if (w < 38 || h < 12) {
      stampCoords(grid, w, h, [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], cx - 1, cy - 1);
      return grid;
    }
    const gun = [
      [0, 4], [0, 5], [1, 4], [1, 5],
      [10, 4], [10, 5], [10, 6], [11, 3], [11, 7], [12, 2], [12, 8], [13, 2], [13, 8],
      [14, 5], [15, 3], [15, 7], [16, 4], [16, 5], [16, 6], [17, 5],
      [20, 2], [20, 3], [20, 4], [21, 2], [21, 3], [21, 4], [22, 1], [22, 5],
      [24, 0], [24, 1], [24, 5], [24, 6],
      [34, 2], [34, 3], [35, 2], [35, 3]
    ];
    const ox = Math.max(1, Math.floor((w - 36) / 2));
    const oy = Math.max(1, Math.floor((h - 14) / 3));
    stampCoords(grid, w, h, gun, ox, oy);
    return grid;
  }

  function mapUpstreamGridToTarget(srcGrid, srcW, srcH, dstW, dstH, mode, baseGrid, srcModel) {
    const out = makeEmptyGrid(dstW, dstH, 0);
    if (!srcGrid || !srcW || !srcH) return out;

    const thresh = srcModel === "diffusion" ? 0.04 : 0.25;
    const toBin = (v) => (v > thresh ? 1 : 0);

    for (let y = 0; y < dstH; y++) {
      const sy = Math.min(srcH - 1, Math.floor((y * srcH) / dstH));
      for (let x = 0; x < dstW; x++) {
        const sx = Math.min(srcW - 1, Math.floor((x * srcW) / dstW));
        const rawVal = Number(srcGrid[sy * srcW + sx] || 0);
        const bin = toBin(rawVal);
        const baseBin = baseGrid ? toBin(baseGrid[y * dstW + x] || 0) : 0;

        if (mode === "invert") out[y * dstW + x] = bin ? 0 : 1;
        else if (mode === "or") out[y * dstW + x] = (bin || baseBin) ? 1 : 0;
        else if (mode === "xor") out[y * dstW + x] = (bin !== baseBin) ? 1 : 0;
        else out[y * dstW + x] = rawVal > 1 ? 1 : Math.max(0, rawVal);
      }
    }
    return out;
  }

  function buildInitialGrid(sim, upstreamOutput) {
    const w = Math.max(10, Math.min(100, Math.round(Number(sim.width) || 44)));
    const h = Math.max(10, Math.min(80, Math.round(Number(sim.height) || 30)));
    const p = sim.params || {};

    if (sim.inputSource?.mode !== "chain" && Array.isArray(sim.customStartGrid) && sim.customStartGrid.length === w * h) {
      return Float32Array.from(sim.customStartGrid);
    }

    let baseGrid;
    if (sim.model === "life") {
      baseGrid = buildLifePatternGrid(w, h, p.pattern || "glider-gun", p.density ?? 28, p.seed ?? 42);
    } else if (sim.model === "forest") {
      const rng = mulberry32(p.seed ?? 42);
      const dens = Math.max(0.05, Math.min(0.95, Number(p.treeDensity ?? 62) / 100));
      baseGrid = makeEmptyGrid(w, h, 0);
      for (let i = 0; i < baseGrid.length; i++) baseGrid[i] = rng() < dens ? 1 : 0;
    } else if (sim.model === "diffusion") {
      baseGrid = makeEmptyGrid(w, h, 0);
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      const rad = Math.max(2, Math.floor(Math.min(w, h) * 0.16));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (Math.hypot(x - cx, y - cy) <= rad) baseGrid[y * w + x] = 1;
        }
      }
    } else {
      baseGrid = buildLifePatternGrid(w, h, "random", p.density ?? 34, p.seed ?? 7);
    }

    if (sim.inputSource?.mode === "chain" && upstreamOutput) {
      const mapMode = sim.inputSource.mapping || "grid";
      let chosenFrame = upstreamOutput.finalGrid;
      if (sim.inputSource.framePick === "peak" && upstreamOutput.peakGrid) {
        chosenFrame = upstreamOutput.peakGrid;
      } else if (sim.inputSource.framePick === "custom" && upstreamOutput.frames?.length) {
        const idx = Math.max(0, Math.min(upstreamOutput.frames.length - 1, Number(sim.inputSource.frameStep) || 0));
        chosenFrame = upstreamOutput.frames[idx];
      }

      if (mapMode === "density") {
        const targetDens = Math.max(5, Math.min(95, Math.round(upstreamOutput.stats?.finalDensityPct || 30)));
        const rng = mulberry32((p.seed ?? 42) + 101);
        const out = makeEmptyGrid(w, h, 0);
        for (let i = 0; i < out.length; i++) out[i] = rng() < targetDens / 100 ? 1 : 0;
        baseGrid = out;
      } else if (chosenFrame) {
        baseGrid = mapUpstreamGridToTarget(
          chosenFrame, upstreamOutput.width, upstreamOutput.height,
          w, h, mapMode === "grid" ? "direct" : mapMode, baseGrid, upstreamOutput.model
        );
      }
    }

    if (sim.model === "forest") {
      let hasFire = false;
      for (let i = 0; i < baseGrid.length; i++) {
        if (baseGrid[i] === 2) { hasFire = true; break; }
        baseGrid[i] = baseGrid[i] > 0.25 ? 1 : 0;
      }
      if (!hasFire) {
        const ignite = p.igniteMode || "left";
        if (ignite === "left") {
          for (let y = 0; y < h; y++) {
            if (baseGrid[y * w] === 1) baseGrid[y * w] = 2;
            else if (baseGrid[y * w + 1] === 1) baseGrid[y * w + 1] = 2;
          }
        } else {
          const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              const nx = cx + dx, ny = cy + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h && baseGrid[ny * w + nx] === 1) baseGrid[ny * w + nx] = 2;
            }
          }
        }
        let lit = 0;
        for (let i = 0; i < baseGrid.length; i++) if (baseGrid[i] === 2) lit++;
        if (!lit) {
          for (let i = 0; i < baseGrid.length && lit < 4; i++) {
            if (baseGrid[i] === 1) { baseGrid[i] = 2; lit++; }
          }
        }
      }
    }

    return baseGrid;
  }

  function analyzeClusters(grid, w, h, threshold = 0.25) {
    const visited = new Uint8Array(w * h);
    const labels = new Int32Array(w * h);
    const clusters = [];
    const queue = new Int32Array(w * h);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

    let cid = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (visited[idx] || grid[idx] <= threshold) continue;
        cid++;
        let head = 0, tail = 0;
        queue[tail++] = idx;
        visited[idx] = 1;
        labels[idx] = cid;
        let size = 0, sumX = 0, sumY = 0;

        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % w;
          const cy = (cur - cx) / w;
          size++;
          sumX += cx;
          sumY += cy;
          for (const [dx, dy] of dirs) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const nIdx = ny * w + nx;
            if (!visited[nIdx] && grid[nIdx] > threshold) {
              visited[nIdx] = 1;
              labels[nIdx] = cid;
              queue[tail++] = nIdx;
            }
          }
        }
        clusters.push({ id: cid, size, cx: sumX / size, cy: sumY / size });
      }
    }
    clusters.sort((a, b) => b.size - a.size);
    return { clusters, labels };
  }

  function frameToAscii(grid, w, h, model) {
    const lines = [];
    const heatChars = " .:-=+*#%@";
    for (let y = 0; y < h; y++) {
      let row = "";
      for (let x = 0; x < w; x++) {
        const v = grid[y * w + x] || 0;
        if (model === "life") row += v > 0.5 ? "█" : "·";
        else if (model === "forest") row += v === 2 ? "▓" : (v === 1 ? "♣" : "·");
        else if (model === "diffusion") {
          const idx = Math.max(0, Math.min(heatChars.length - 1, Math.round(v * (heatChars.length - 1))));
          row += heatChars[idx];
        } else {
          row += v <= 0 ? "·" : String.fromCharCode(65 + ((Math.round(v) - 1) % 26));
        }
      }
      lines.push(row);
    }
    return lines.join("\n");
  }

  function countActiveCells(grid, model) {
    let active = 0, secondary = 0, sum = 0;
    for (let i = 0; i < grid.length; i++) {
      const v = grid[i];
      sum += v;
      if (model === "forest") {
        if (v === 1) active++;
        else if (v === 2) secondary++;
      } else if (model === "diffusion") {
        if (v > 0.04) active++;
      } else {
        if (v > 0.25) active++;
      }
    }
    return { active, secondary, sum };
  }

  function runStepSimulation(sim, upstreamOutput) {
    const t0 = performance.now();
    const w = Math.max(10, Math.min(100, Math.round(Number(sim.width) || 44)));
    const h = Math.max(10, Math.min(80, Math.round(Number(sim.height) || 30)));
    const maxSteps = Math.max(1, Math.min(400, Math.round(Number(sim.steps) || 120)));
    const p = sim.params || {};

    const volume = w * h * maxSteps;
    const degrade = volume > DEGRADATION_THRESHOLDS.maxVisualGridVolume;

    let cur = buildInitialGrid(sim, upstreamOutput);
    const frames = [Float32Array.from(cur)];
    const metricSeries = [];
    const secondarySeries = [];

    const recordMetrics = (grid) => {
      const c = countActiveCells(grid, sim.model);
      if (sim.model === "diffusion") {
        metricSeries.push(Number(((c.sum / grid.length) * 100).toFixed(2)));
        secondarySeries.push(c.active);
      } else if (sim.model === "clusters") {
        const res = analyzeClusters(grid, w, h, upstreamOutput?.model === "diffusion" ? 0.04 : 0.25);
        metricSeries.push(res.clusters.length);
        secondarySeries.push(c.active);
      } else {
        metricSeries.push(c.active);
        secondarySeries.push(c.secondary);
      }
    };
    recordMetrics(cur);

    let stabilizedAt = null;
    let totalBurned = 0;

    if (sim.model === "life") {
      const { birth, survive } = parseBSRule(p.rule || "B3/S23");
      const wrap = p.wrap !== false;

      for (let step = 1; step <= maxSteps; step++) {
        const next = makeEmptyGrid(w, h, 0);
        let changed = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            let n = 0;
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                let nx = x + dx, ny = y + dy;
                if (wrap) {
                  if (nx < 0) nx = w - 1;
                  else if (nx >= w) nx = 0;
                  if (ny < 0) ny = h - 1;
                  else if (ny >= h) ny = 0;
                } else if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                if (cur[ny * w + nx] > 0.5) n++;
              }
            }
            const alive = cur[y * w + x] > 0.5;
            const v = (alive ? survive.has(n) : birth.has(n)) ? 1 : 0;
            next[y * w + x] = v;
            if ((alive ? 1 : 0) !== v) changed++;
          }
        }
        cur = next;
        if (!degrade || step === maxSteps || changed === 0) frames.push(Float32Array.from(cur));
        recordMetrics(cur);
        if (changed === 0 && stabilizedAt === null) { stabilizedAt = step; break; }
      }
    } else if (sim.model === "forest") {
      const spreadChance = Math.max(0.1, Math.min(1, Number(p.spreadChance ?? 85) / 100));
      const regrowChance = Math.max(0, Math.min(0.2, Number(p.regrowChance ?? 0) / 100));
      const rng = mulberry32((p.seed ?? 42) + 777);

      for (let step = 1; step <= maxSteps; step++) {
        const next = makeEmptyGrid(w, h, 0);
        let fires = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const v = cur[idx];
            if (v === 2) { next[idx] = 0; totalBurned++; }
            else if (v === 1) {
              let burningNeighbor = false;
              for (let dy = -1; dy <= 1 && !burningNeighbor; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  if (dx === 0 && dy === 0) continue;
                  const nx = x + dx, ny = y + dy;
                  if (nx >= 0 && nx < w && ny >= 0 && ny < h && cur[ny * w + nx] === 2) { burningNeighbor = true; break; }
                }
              }
              if (burningNeighbor && rng() <= spreadChance) { next[idx] = 2; fires++; }
              else next[idx] = 1;
            } else {
              next[idx] = (regrowChance > 0 && rng() < regrowChance) ? 1 : 0;
            }
          }
        }
        cur = next;
        if (!degrade || step === maxSteps || (fires === 0 && regrowChance === 0)) frames.push(Float32Array.from(cur));
        recordMetrics(cur);
        if (fires === 0 && regrowChance === 0) { stabilizedAt = step; break; }
      }
    } else if (sim.model === "diffusion") {
      const rate = Math.max(0.02, Math.min(0.24, Number(p.diffRate ?? 18) / 100));
      const decay = Math.max(0, Math.min(0.1, Number(p.decayRate ?? 1) / 100));

      for (let step = 1; step <= maxSteps; step++) {
        const next = makeEmptyGrid(w, h, 0);
        let maxDiff = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const c = cur[idx];
            const up = y > 0 ? cur[(y - 1) * w + x] : c;
            const dn = y < h - 1 ? cur[(y + 1) * w + x] : c;
            const lt = x > 0 ? cur[y * w + (x - 1)] : c;
            const rt = x < w - 1 ? cur[y * w + (x + 1)] : c;
            const val = Math.max(0, Math.min(1, (c + rate * ((up + dn + lt + rt) - 4 * c)) * (1 - decay)));
            next[idx] = val;
            const d = Math.abs(val - c);
            if (d > maxDiff) maxDiff = d;
          }
        }
        cur = next;
        if (!degrade || step === maxSteps || maxDiff < 0.0004) frames.push(Float32Array.from(cur));
        recordMetrics(cur);
        if (maxDiff < 0.0004 && stabilizedAt === null) { stabilizedAt = step; break; }
      }
    } else if (sim.model === "clusters") {
      const minSize = Math.max(1, Math.min(50, Math.round(Number(p.minClusterSize ?? 3))));
      const cThresh = upstreamOutput?.model === "diffusion" ? 0.04 : 0.25;
      const analysis = analyzeClusters(cur, w, h, cThresh);

      const labeledAll = makeEmptyGrid(w, h, 0);
      for (let i = 0; i < cur.length; i++) labeledAll[i] = analysis.labels[i];
      frames.push(labeledAll);
      metricSeries.push(analysis.clusters.length);
      secondarySeries.push(countActiveCells(labeledAll, "clusters").active);

      const keepSet = new Set(analysis.clusters.filter(c => c.size >= minSize).map(c => c.id));
      const filtered = makeEmptyGrid(w, h, 0);
      for (let i = 0; i < cur.length; i++) filtered[i] = keepSet.has(analysis.labels[i]) ? analysis.labels[i] : 0;
      cur = filtered;
      frames.push(Float32Array.from(cur));
      const post = analyzeClusters(cur, w, h, 0.25);
      metricSeries.push(post.clusters.length);
      secondarySeries.push(countActiveCells(cur, "clusters").active);
      stabilizedAt = frames.length - 1;
    }

    const stepsRun = metricSeries.length - 1;
    const totalCells = w * h;
    const initCount = countActiveCells(frames[0], sim.model);
    const finalCount = countActiveCells(cur, sim.model);
    const finalClusters = analyzeClusters(cur, w, h, sim.model === "diffusion" ? 0.04 : 0.25);

    let peakStep = 0, peakVal = -Infinity;
    for (let i = 0; i < metricSeries.length; i++) {
      if (metricSeries[i] > peakVal) { peakVal = metricSeries[i]; peakStep = i; }
    }

    const stats = {
      width: w, height: h, totalCells,
      stepsRequested: maxSteps, stepsRun, stabilizedAt,
      initialActive: initCount.active,
      finalActive: finalCount.active,
      initialDensityPct: Number(((initCount.active / totalCells) * 100).toFixed(2)),
      finalDensityPct: Number(((finalCount.active / totalCells) * 100).toFixed(2)),
      peakStep, peakValue: peakVal,
      clustersCount: finalClusters.clusters.length,
      largestCluster: finalClusters.clusters[0]?.size || 0,
      totalBurned,
      elapsedMs: Number((performance.now() - t0).toFixed(1))
    };

    const modelMeta = MODELS.find(m => m.id === sim.model) || MODELS[0];
    const asciiFinal = frameToAscii(cur, w, h, sim.model);
    const summaryText = buildStepTextReport(sim, modelMeta, stats, metricSeries, finalClusters.clusters, upstreamOutput);

    return {
      simulationId: sim.id,
      name: sim.name,
      model: sim.model,
      paradigm: "step",
      render_mode: degrade ? "text_only" : "full",
      warning: degrade
        ? `Большой объём кадров (${w}×${h} × ${maxSteps} шагов). Чтобы не перегружать браузер, сохранён текстовый итог и финальный кадр.`
        : null,
      width: w, height: h,
      frames,
      finalGrid: cur,
      peakGrid: frames[Math.min(peakStep, frames.length - 1)] || cur,
      metricSeries,
      secondarySeries,
      stats,
      asciiFinal,
      summaryText,
      computedAt: Date.now(),
      upstreamRef: upstreamOutput ? { id: upstreamOutput.simulationId, name: upstreamOutput.name } : null
    };
  }

  function buildStepTextReport(sim, modelMeta, stats, series, clusters, upstreamOutput) {
    const lines = [];
    lines.push("================================================================");
    lines.push(`  ОТЧЁТ СИМУЛЯЦИИ: ${sim.name}`);
    lines.push("================================================================");
    lines.push(`Модель:               ${modelMeta.name} (${sim.model}, парадигма: step)`);
    lines.push(`Размер сетки:         ${stats.width} × ${stats.height} (${stats.totalCells} клеток)`);
    if (sim.model === "life") {
      lines.push(`Правило:              ${sim.params?.rule || "B3/S23"} · Границы: ${sim.params?.wrap !== false ? "тороидальные" : "стены"}`);
    }
    if (upstreamOutput) {
      lines.push(`Входные данные:       Из вывода симуляции «${upstreamOutput.name}» (режим: ${sim.inputSource?.mapping || "grid"})`);
    } else {
      lines.push(`Входные данные:       Локальный паттерн / вручную`);
    }
    lines.push(`Выполнено шагов:      ${stats.stepsRun} из ${stats.stepsRequested}${stats.stabilizedAt !== null ? ` (стабилизация на шаге ${stats.stabilizedAt})` : ""}`);
    lines.push(`Время расчёта:        ${stats.elapsedMs} мс`);
    lines.push("----------------------------------------------------------------");
    lines.push("КЛЮЧЕВЫЕ ПОКАЗАТЕЛИ:");
    lines.push(`  • Начальное заполнение:   ${stats.initialActive} кл. (${stats.initialDensityPct}%)`);
    lines.push(`  • Итоговое заполнение:    ${stats.finalActive} кл. (${stats.finalDensityPct}%)`);
    lines.push(`  • Пик (${modelMeta.metricLabel}): ${stats.peakValue} на шаге #${stats.peakStep}`);
    lines.push(`  • Связных кластеров:      ${stats.clustersCount} (крупнейший: ${stats.largestCluster} кл.)`);
    if (sim.model === "forest") lines.push(`  • Выгорело клеток:        ${stats.totalBurned}`);
    lines.push("----------------------------------------------------------------");
    lines.push("ДИНАМИКА ПО КОНТРОЛЬНЫМ ШАГАМ:");
    const sampleCount = Math.min(8, series.length);
    for (let i = 0; i < sampleCount; i++) {
      const idx = sampleCount === 1 ? 0 : Math.round((i * (series.length - 1)) / (sampleCount - 1));
      const val = series[idx];
      const barLen = stats.peakValue > 0 ? Math.round((val / stats.peakValue) * 24) : 0;
      const bar = "█".repeat(Math.max(0, barLen)).padEnd(24, "·");
      lines.push(`  Шаг ${String(idx).padStart(3, " ")}: ${String(val).padStart(6, " ")}  |${bar}|`);
    }
    if (clusters.length) {
      lines.push("----------------------------------------------------------------");
      lines.push("ТОП-5 КЛАСТЕРОВ В ИТОГОВОМ СОСТОЯНИИ:");
      clusters.slice(0, 5).forEach((c, i) => {
        lines.push(`  #${i + 1}: размер ${c.size} кл., центр масс (${c.cx.toFixed(1)}, ${c.cy.toFixed(1)})`);
      });
    }
    lines.push("================================================================");
    return lines.join("\n");
  }

  /* Единая точка входа локального расчёта для всех 3 парадигм */
  function runSimulationLocal(sim, upstreamOutput = null) {
    if (sim.model === "hotelling") return runHotellingSimulation(sim, upstreamOutput);
    if (sim.model === "salop") return runSalopSimulation(sim, upstreamOutput);
    if (sim.model === "thunen") return runThunenSimulation(sim, upstreamOutput);
    return runStepSimulation(sim, upstreamOutput);
  }

  /* Опциональный запуск на Python-песочнице (POST /api/simulations/run) с автоматическим фолбэком */
  async function runSimulationHybrid(sim, upstreamOutput = null, preferServer = false) {
    if (preferServer) {
      const apiUrl = (global.SCS_CONFIG && global.SCS_CONFIG.API_URL) || "/api";
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        const res = await fetch(`${apiUrl}/simulations/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            model: sim.model,
            paradigm: sim.paradigm,
            code: sim.pythonCode || "",
            params: sim.params || {},
            width: sim.width,
            height: sim.height,
            steps: sim.steps,
            upstream_summary: upstreamOutput?.stats || null
          })
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (data && data.summary) {
            const local = runSimulationLocal(sim, upstreamOutput);
            return {
              ...local,
              executedOn: "python-sandbox",
              render_mode: data.render_mode || local.render_mode,
              warning: data.warning || local.warning,
              summaryText: data.summary
            };
          }
        }
      } catch {}
    }
    const local = runSimulationLocal(sim, upstreamOutput);
    local.executedOn = "browser";
    return local;
  }

  function wouldCreateCycle(sims, targetId, proposedSourceId) {
    if (!proposedSourceId) return false;
    if (targetId === proposedSourceId) return true;
    const byId = new Map(sims.map(s => [s.id, s]));
    const seen = new Set([targetId]);
    let cur = proposedSourceId;
    while (cur) {
      if (seen.has(cur)) return true;
      seen.add(cur);
      const node = byId.get(cur);
      cur = node?.inputSource?.mode === "chain" ? node.inputSource.sourceSimId : null;
    }
    return false;
  }

  function topologicalOrder(sims) {
    const byId = new Map(sims.map(s => [s.id, s]));
    const visited = new Set();
    const visiting = new Set();
    const order = [];

    function dfs(sim) {
      if (!sim || visited.has(sim.id) || visiting.has(sim.id)) return;
      visiting.add(sim.id);
      if (sim.inputSource?.mode === "chain" && sim.inputSource.sourceSimId) {
        const parent = byId.get(sim.inputSource.sourceSimId);
        if (parent) dfs(parent);
      }
      visiting.delete(sim.id);
      visited.add(sim.id);
      order.push(sim);
    }
    for (const s of sims) dfs(s);
    return order;
  }

  const PYTHON_CONTRACT_SNIPPET = `# Изолированный Python-раннер + scs_sim SDK для бэкенда SCS Platform
# Запуск песочницы Docker:
# docker run --rm --network none --read-only --tmpfs /tmp:size=32m \\
#   --memory=256m --cpus=0.5 --pids-limit=32 scs-sim-sandbox:latest

from dataclasses import dataclass
from typing import List, Dict, Any
import ast

ALLOWED_IMPORTS = {"math", "numpy", "scipy", "sympy", "scs_sim"}
FORBIDDEN_NAMES = {"eval", "exec", "open", "__import__", "compile", "subprocess", "os", "sys"}

def validate_ast_safe(code: str) -> None:
    tree = ast.parse(code)
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name.split(".")[0] not in ALLOWED_IMPORTS:
                    raise ValueError(f"Запрещённый импорт: {alias.name}")
        elif isinstance(node, ast.ImportFrom):
            mod = (node.module or "").split(".")[0]
            if mod not in ALLOWED_IMPORTS:
                raise ValueError(f"Запрещённый импорт: {node.module}")
        elif isinstance(node, ast.Name) and node.id in FORBIDDEN_NAMES:
            raise ValueError(f"Запрещённая операция: {node.id}")
        elif isinstance(node, ast.Attribute) and node.attr.startswith("__"):
            raise ValueError(f"Доступ к служебному атрибуту запрещён: {node.attr}")

# Пример ответа с умной деградацией при большом числе классов:
# {
#   "render_mode": "text_only",
#   "warning": "Классов слишком много для визуализации (1 500). Показана текстовая сводка.",
#   "summary": "Равновесные цены: A = 12.64, B = 12.64 | Доли: A = 50.0%, B = 50.0%"
# }`;

  global.SCSSimsEngine = {
    PARADIGMS,
    MODELS,
    LIFE_RULES,
    LIFE_PATTERNS,
    DEGRADATION_THRESHOLDS,
    PYTHON_CONTRACT_SNIPPET,
    buildInitialGrid,
    frameToAscii,
    runSimulationLocal,
    runSimulationHybrid,
    wouldCreateCycle,
    topologicalOrder
  };
})(window);
