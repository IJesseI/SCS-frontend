/* SCS Platform — Движок симуляций (единый контракт BaseSimulation + цепочки Вывод → Вход + ASCII/Canvas/Текстовый итог) */
(function (global) {
  const MODELS = [
    {
      id: "life",
      name: "Игра в жизнь",
      shortName: "Игра в жизнь",
      badge: "B/S Автомат",
      desc: "Классический клеточный автомат Конвея (B3/S23 и любые правила B/S). Поддерживает пресеты, ручное рисование и приём сетки из другой симуляции.",
      metricLabel: "Живых клеток",
      states: 2
    },
    {
      id: "forest",
      name: "Лесной пожар",
      shortName: "Пожар",
      badge: "3 состояния",
      desc: "Модель распространения огня по среде (0 = пусто, 1 = дерево/среда, 2 = огонь). Отлично принимает выходную сетку Игры в жизнь как карту среды.",
      metricLabel: "Деревьев / Огня",
      states: 3
    },
    {
      id: "diffusion",
      name: "2D Диффузия / Тепло",
      shortName: "Диффузия",
      badge: "Непрерывное поле",
      desc: "Распространение тепла/концентрации на двумерной сетке. Принимает живые клетки другой симуляции как начальные источники тепла.",
      metricLabel: "Средняя энергия (%)",
      states: "float"
    },
    {
      id: "clusters",
      name: "Анализатор кластеров",
      shortName: "Кластеры",
      badge: "Анализ вывода",
      desc: "Принимает выходную матрицу любой симуляции, пошагово выделяет связные компоненты (кластеры), фильтрует мелкий шум и выдаёт статистику.",
      metricLabel: "Кластеров",
      states: "clusters"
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

    // Пушка планёров Госпера (требует ~38×11, при малом поле центрируем R-пентомино)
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

  /* Адаптация выходной матрицы симуляции A к размерам входа симуляции B */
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

        if (mode === "invert") {
          out[y * dstW + x] = bin ? 0 : 1;
        } else if (mode === "or") {
          out[y * dstW + x] = (bin || baseBin) ? 1 : 0;
        } else if (mode === "xor") {
          out[y * dstW + x] = (bin !== baseBin) ? 1 : 0;
        } else {
          // direct: сохраняем непрерывное значение (если есть) или бинарное
          out[y * dstW + x] = rawVal > 1 ? 1 : Math.max(0, rawVal);
        }
      }
    }
    return out;
  }

  function buildInitialGrid(sim, upstreamOutput) {
    const w = Math.max(10, Math.min(100, Math.round(Number(sim.width) || 44)));
    const h = Math.max(10, Math.min(80, Math.round(Number(sim.height) || 30)));
    const p = sim.params || {};

    // Если пользователь вручную правил стартовую сетку и источник не цепочка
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
      // clusters: если нет входа, используем случайное поле
      baseGrid = buildLifePatternGrid(w, h, "random", p.density ?? 34, p.seed ?? 7);
    }

    // Применение вывода другой симуляции (цепочка A → B)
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
        // Используем итоговую плотность заполнения симуляции A как параметр плотности B
        const targetDens = Math.max(5, Math.min(95, Math.round(upstreamOutput.stats?.finalDensityPct || 30)));
        const rng = mulberry32((p.seed ?? 42) + 101);
        const out = makeEmptyGrid(w, h, 0);
        for (let i = 0; i < out.length; i++) out[i] = rng() < targetDens / 100 ? 1 : 0;
        baseGrid = out;
      } else if (chosenFrame) {
        baseGrid = mapUpstreamGridToTarget(
          chosenFrame,
          upstreamOutput.width,
          upstreamOutput.height,
          w,
          h,
          mapMode === "grid" ? "direct" : mapMode,
          baseGrid,
          upstreamOutput.model
        );
      }
    }

    // Для лесного пожара — поджигаем очаг (если огня ещё нет)
    if (sim.model === "forest") {
      let hasFire = false;
      for (let i = 0; i < baseGrid.length; i++) {
        if (baseGrid[i] === 2) { hasFire = true; break; }
        if (baseGrid[i] > 0.25) baseGrid[i] = 1;
        else baseGrid[i] = 0;
      }
      if (!hasFire) {
        const ignite = p.igniteMode || "left";
        if (ignite === "left") {
          for (let y = 0; y < h; y++) {
            if (baseGrid[y * w] === 1) baseGrid[y * w] = 2;
            else if (baseGrid[y * w + 1] === 1) baseGrid[y * w + 1] = 2;
          }
          // Если левый край пустой, поджигаем ближайшие деревья
          let lit = 0;
          for (let i = 0; i < baseGrid.length; i++) if (baseGrid[i] === 2) lit++;
          if (!lit) {
            for (let i = 0; i < baseGrid.length && lit < 5; i++) {
              if (baseGrid[i] === 1) { baseGrid[i] = 2; lit++; }
            }
          }
        } else {
          // Очаг в центре
          const cx = Math.floor(w / 2);
          const cy = Math.floor(h / 2);
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              const nx = cx + dx, ny = cy + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h && baseGrid[ny * w + nx] === 1) {
                baseGrid[ny * w + nx] = 2;
              }
            }
          }
          let lit = 0;
          for (let i = 0; i < baseGrid.length; i++) if (baseGrid[i] === 2) lit++;
          if (!lit) {
            for (let i = 0; i < baseGrid.length && lit < 3; i++) {
              if (baseGrid[i] === 1) { baseGrid[i] = 2; lit++; }
            }
          }
        }
      }
    }

    return baseGrid;
  }

  /* Поиск связных компонент (кластеров) для анализатора и статистики */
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
            const nx = cx + dx;
            const ny = cy + dy;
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

  /* Конвертация кадра в консольную ASCII-строку */
  function frameToAscii(grid, w, h, model) {
    const lines = [];
    const heatChars = " .:-=+*#%@";
    for (let y = 0; y < h; y++) {
      let row = "";
      for (let x = 0; x < w; x++) {
        const v = grid[y * w + x] || 0;
        if (model === "life") {
          row += v > 0.5 ? "█" : "·";
        } else if (model === "forest") {
          row += v === 2 ? "▓" : (v === 1 ? "♣" : "·");
        } else if (model === "diffusion") {
          const idx = Math.max(0, Math.min(heatChars.length - 1, Math.round(v * (heatChars.length - 1))));
          row += heatChars[idx];
        } else {
          // clusters: id > 0 -> буква/цифра или блок
          if (v <= 0) row += "·";
          else row += String.fromCharCode(65 + ((Math.round(v) - 1) % 26));
        }
      }
      lines.push(row);
    }
    return lines.join("\n");
  }

  function countActiveCells(grid, model) {
    let active = 0;
    let secondary = 0;
    let sum = 0;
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

  /* Главный расчёт симуляции (локальный детерминированный движок, контракт идентичен Python API) */
  function runSimulationLocal(sim, upstreamOutput = null) {
    const t0 = performance.now();
    const w = Math.max(10, Math.min(100, Math.round(Number(sim.width) || 44)));
    const h = Math.max(10, Math.min(80, Math.round(Number(sim.height) || 30)));
    const maxSteps = Math.max(1, Math.min(400, Math.round(Number(sim.steps) || 120)));
    const p = sim.params || {};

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
        const res = analyzeClusters(grid, w, h, 0.25);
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
                let nx = x + dx;
                let ny = y + dy;
                if (wrap) {
                  if (nx < 0) nx = w - 1;
                  else if (nx >= w) nx = 0;
                  if (ny < 0) ny = h - 1;
                  else if (ny >= h) ny = 0;
                } else if (nx < 0 || nx >= w || ny < 0 || ny >= h) {
                  continue;
                }
                if (cur[ny * w + nx] > 0.5) n++;
              }
            }
            const alive = cur[y * w + x] > 0.5;
            const nextAlive = alive ? survive.has(n) : birth.has(n);
            const v = nextAlive ? 1 : 0;
            next[y * w + x] = v;
            if ((alive ? 1 : 0) !== v) changed++;
          }
        }
        cur = next;
        frames.push(Float32Array.from(cur));
        recordMetrics(cur);
        if (changed === 0 && stabilizedAt === null) {
          stabilizedAt = step;
          break;
        }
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
            if (v === 2) {
              next[idx] = 0;
              totalBurned++;
            } else if (v === 1) {
              let burningNeighbor = false;
              for (let dy = -1; dy <= 1 && !burningNeighbor; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  if (dx === 0 && dy === 0) continue;
                  const nx = x + dx, ny = y + dy;
                  if (nx >= 0 && nx < w && ny >= 0 && ny < h && cur[ny * w + nx] === 2) {
                    burningNeighbor = true;
                    break;
                  }
                }
              }
              if (burningNeighbor && rng() <= spreadChance) {
                next[idx] = 2;
                fires++;
              } else {
                next[idx] = 1;
              }
            } else {
              next[idx] = (regrowChance > 0 && rng() < regrowChance) ? 1 : 0;
            }
          }
        }
        cur = next;
        frames.push(Float32Array.from(cur));
        recordMetrics(cur);
        if (fires === 0 && regrowChance === 0) {
          stabilizedAt = step;
          break;
        }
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
            const lap = (up + dn + lt + rt) - 4 * c;
            const val = Math.max(0, Math.min(1, (c + rate * lap) * (1 - decay)));
            next[idx] = val;
            const d = Math.abs(val - c);
            if (d > maxDiff) maxDiff = d;
          }
        }
        cur = next;
        frames.push(Float32Array.from(cur));
        recordMetrics(cur);
        if (maxDiff < 0.0004 && stabilizedAt === null) {
          stabilizedAt = step;
          break;
        }
      }
    } else if (sim.model === "clusters") {
      // Пошаговая фильтрация: от исходного поля -> разметка кластеров -> отсев мелких (< minSize)
      const minSize = Math.max(1, Math.min(50, Math.round(Number(p.minClusterSize ?? 3))));
      const cThresh = upstreamOutput?.model === "diffusion" ? 0.04 : 0.25;
      const analysis = analyzeClusters(cur, w, h, cThresh);

      // Кадр 1: все кластеры с ID
      const labeledAll = makeEmptyGrid(w, h, 0);
      for (let i = 0; i < cur.length; i++) labeledAll[i] = analysis.labels[i];
      frames.push(labeledAll);
      metricSeries.push(analysis.clusters.length);
      secondarySeries.push(countActiveCells(labeledAll, "clusters").active);

      // Кадр 2..N: пошаговая очистка кластеров размером < minSize
      const keepSet = new Set(analysis.clusters.filter(c => c.size >= minSize).map(c => c.id));
      const filtered = makeEmptyGrid(w, h, 0);
      for (let i = 0; i < cur.length; i++) {
        filtered[i] = keepSet.has(analysis.labels[i]) ? analysis.labels[i] : 0;
      }
      cur = filtered;
      frames.push(Float32Array.from(cur));
      const post = analyzeClusters(cur, w, h, 0.25);
      metricSeries.push(post.clusters.length);
      secondarySeries.push(countActiveCells(cur, "clusters").active);
      stabilizedAt = frames.length - 1;
    }

    const stepsRun = frames.length - 1;
    const totalCells = w * h;
    const initCount = countActiveCells(frames[0], sim.model);
    const finalCount = countActiveCells(cur, sim.model);
    const finalClusters = analyzeClusters(cur, w, h, 0.25);

    let peakStep = 0;
    let peakVal = -Infinity;
    for (let i = 0; i < metricSeries.length; i++) {
      if (metricSeries[i] > peakVal) {
        peakVal = metricSeries[i];
        peakStep = i;
      }
    }

    const finalDensityPct = Number(((finalCount.active / totalCells) * 100).toFixed(2));
    const initDensityPct = Number(((initCount.active / totalCells) * 100).toFixed(2));
    const elapsedMs = Number((performance.now() - t0).toFixed(1));
    const modelMeta = MODELS.find(m => m.id === sim.model) || MODELS[0];

    const stats = {
      width: w,
      height: h,
      totalCells,
      stepsRequested: maxSteps,
      stepsRun,
      stabilizedAt,
      initialActive: initCount.active,
      finalActive: finalCount.active,
      initialDensityPct: initDensityPct,
      finalDensityPct: finalDensityPct,
      peakStep,
      peakValue: peakVal,
      clustersCount: finalClusters.clusters.length,
      largestCluster: finalClusters.clusters[0]?.size || 0,
      totalBurned,
      elapsedMs
    };

    const asciiFinal = frameToAscii(cur, w, h, sim.model);
    const summaryText = buildTextReport(sim, modelMeta, stats, metricSeries, finalClusters.clusters, upstreamOutput);

    return {
      simulationId: sim.id,
      name: sim.name,
      model: sim.model,
      width: w,
      height: h,
      frames,
      finalGrid: cur,
      peakGrid: frames[peakStep] || cur,
      metricSeries,
      secondarySeries,
      stats,
      asciiFinal,
      summaryText,
      computedAt: Date.now(),
      upstreamRef: upstreamOutput ? { id: upstreamOutput.simulationId, name: upstreamOutput.name } : null
    };
  }

  function buildTextReport(sim, modelMeta, stats, series, clusters, upstreamOutput) {
    const lines = [];
    lines.push("================================================================");
    lines.push(`  ОТЧЁТ СИМУЛЯЦИИ: ${sim.name}`);
    lines.push("================================================================");
    lines.push(`Модель:               ${modelMeta.name} (${sim.model})`);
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
    if (sim.model === "forest") {
      lines.push(`  • Выгорело клеток:        ${stats.totalBurned}`);
    }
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

  /* Топологическая сортировка цепочки симуляций + обнаружение циклов */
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
      if (!sim || visited.has(sim.id)) return;
      if (visiting.has(sim.id)) return;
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

  const PYTHON_CONTRACT_SNIPPET = `# FastAPI + NumPy контракт симуляций для бэкенда SCS Platform
# Сохраните как simulations_api.py и подключите router в основном приложении FastAPI

from abc import ABC, abstractmethod
from typing import List, Optional, Dict, Any
import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/simulations", tags=["simulations"])


class SimulationRequest(BaseModel):
    model: str = "life"
    width: int = Field(44, ge=10, le=100)
    height: int = Field(30, ge=10, le=80)
    steps: int = Field(120, ge=1, le=400)
    params: Dict[str, Any] = {}
    initial_grid: Optional[List[float]] = None  # Вывод предыдущей симуляции


class BaseSimulation(ABC):
    def __init__(self, width: int, height: int):
        self.width = width
        self.height = height
        self.grid = np.zeros((height, width), dtype=np.float32)

    @abstractmethod
    def step(self) -> None:
        pass

    def run(self, steps: int):
        frames = [self.grid.copy()]
        for _ in range(steps):
            prev = self.grid.copy()
            self.step()
            frames.append(self.grid.copy())
            if np.array_equal(prev, self.grid):
                break
        return frames


class GameOfLife(BaseSimulation):
    def step(self) -> None:
        g = (self.grid > 0.5).astype(np.uint8)
        neighbors = sum(
            np.roll(np.roll(g, dy, axis=0), dx, axis=1)
            for dy in (-1, 0, 1) for dx in (-1, 0, 1)
            if not (dx == 0 and dy == 0)
        )
        self.grid = (((g == 1) & ((neighbors == 2) | (neighbors == 3))) | ((g == 0) & (neighbors == 3))).astype(np.float32)


@router.post("/run")
def run_simulation(req: SimulationRequest):
    sim = GameOfLife(req.width, req.height)
    if req.initial_grid and len(req.initial_grid) == req.width * req.height:
        sim.grid = np.array(req.initial_grid, dtype=np.float32).reshape((req.height, req.width))
    frames = sim.run(req.steps)
    ascii_final = "\\n".join("".join("█" if c > 0.5 else "·" for c in row) for row in frames[-1])
    return {
        "width": req.width,
        "height": req.height,
        "steps_run": len(frames) - 1,
        "final_grid": frames[-1].flatten().tolist(),
        "ascii_final": ascii_final,
        "frames_count": len(frames),
    }`;

  global.SCSSimsEngine = {
    MODELS,
    LIFE_RULES,
    LIFE_PATTERNS,
    PYTHON_CONTRACT_SNIPPET,
    buildInitialGrid,
    frameToAscii,
    runSimulationLocal,
    wouldCreateCycle,
    topologicalOrder
  };
})(window);
