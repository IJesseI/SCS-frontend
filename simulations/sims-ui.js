/* SCS Platform — Контроллер Студии симуляций (Блоки ↔ Код Python ↔ AI, 3 парадигмы, умная деградация text_only, цепочки) */
(function (global) {
  const E = global.SCSSimsEngine;
  const S = global.SCSSimsStudio;
  const STORAGE_KEY = "scs-simulations-workspace-v2";

  let sims = [];
  let activeSimId = null;
  let outputs = new Map();
  let outputMode = "animation"; // "animation" | "text" | "split"
  let visualStyle = "canvas";   // "canvas" | "ascii"
  let studioMode = "blocks";    // "blocks" | "code" | "ai"
  let reportTab = "summary";    // "summary" | "ascii" | "json"
  let forceVisualForId = new Set();

  let currentFrameIdx = 0;
  let playing = false;
  let playTimer = null;
  let fps = 12;
  let toastTimer = null;
  let simCounter = 1;
  let aiHistory = [];

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2700);
  }

  function makeId(prefix = "sim") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function getModelMeta(modelId) {
    return E.MODELS.find(m => m.id === modelId) || E.MODELS[0];
  }

  function getActiveSim() {
    return sims.find(s => s.id === activeSimId) || sims[0] || null;
  }

  function getSimById(id) {
    return sims.find(s => s.id === id) || null;
  }

  function createDefaultSim(overrides = {}) {
    const idx = simCounter++;
    const model = overrides.model || "life";
    const meta = getModelMeta(model);
    const sim = {
      id: overrides.id || makeId("sim"),
      name: overrides.name || `${meta.name} #${idx}`,
      model,
      paradigm: overrides.paradigm || meta.paradigm || "step",
      width: overrides.width || 44,
      height: overrides.height || 30,
      steps: overrides.steps || (model === "clusters" ? 3 : 120),
      params: {
        // step: life / forest / diffusion / clusters
        rule: "B3/S23",
        pattern: "glider-gun",
        density: 28,
        seed: 42 + idx,
        wrap: true,
        treeDensity: 64,
        spreadChance: 86,
        regrowChance: 0,
        igniteMode: "left",
        diffRate: 18,
        decayRate: 1,
        minClusterSize: 4,
        // econ: hotelling / salop / thunen
        marketSize: 1000,
        quadratic: false,
        generatedClassCount: 0,
        genTMin: 0.5,
        genTMax: 6.5,
        marginalCost: 10,
        fixedCost: 125,
        valuation: 30,
        fixedN: "",
        maxDist: 12,
        consumers: [
          { name: "Экономные", share: 0.6, transport_cost: 1.0, valuation: 50 },
          { name: "Торопящиеся", share: 0.4, transport_cost: 4.5, valuation: 50 }
        ],
        firms: [
          { name: "A", pos: 0.2, cost: 10, fixedPrice: "" },
          { name: "B", pos: 0.8, cost: 10, fixedPrice: "" }
        ],
        activities: [
          { name: "Овощи и молоко", Y: 12, p: 15, c: 5, f: 2.4 },
          { name: "Зерновые", Y: 8, p: 14, c: 5, f: 1.0 },
          { name: "Животноводство", Y: 4, p: 18, c: 7, f: 0.45 }
        ],
        ...(overrides.params || {})
      },
      inputSource: {
        mode: "preset",
        sourceSimId: "",
        framePick: "final",
        frameStep: 0,
        mapping: "grid",
        ...(overrides.inputSource || {})
      },
      customStartGrid: overrides.customStartGrid || null,
      customCodeLines: Array.isArray(overrides.customCodeLines) ? [...overrides.customCodeLines] : [],
      pythonCode: overrides.pythonCode || ""
    };
    if (!sim.pythonCode) sim.pythonCode = S.transpileToPython(sim, sims);
    return sim;
  }

  function syncBlocksToCode(sim) {
    if (!sim) return;
    sim.pythonCode = S.transpileToPython(sim, sims);
    if (sim.id === activeSimId) renderCodeEditor();
  }

  function saveWorkspace() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2,
        activeSimId,
        outputMode,
        visualStyle,
        studioMode,
        fps,
        simCounter,
        sims
      }));
    } catch {}
  }

  function loadWorkspace() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (raw && Array.isArray(raw.sims) && raw.sims.length) {
        sims = raw.sims.map(s => createDefaultSim(s));
        activeSimId = sims.some(s => s.id === raw.activeSimId) ? raw.activeSimId : sims[0].id;
        if (["animation", "text", "split"].includes(raw.outputMode)) outputMode = raw.outputMode;
        if (["canvas", "ascii"].includes(raw.visualStyle)) visualStyle = raw.visualStyle;
        if (["blocks", "code", "ai"].includes(raw.studioMode)) studioMode = raw.studioMode;
        if (Number.isFinite(Number(raw.fps))) fps = Math.max(1, Math.min(30, Number(raw.fps)));
        simCounter = Math.max(sims.length + 1, Number(raw.simCounter) || sims.length + 1);
        return;
      }
    } catch {}

    // По умолчанию стартует стандартная «Игра в жизнь»
    const starter = createDefaultSim({
      name: "Игра в жизнь #1",
      model: "life",
      paradigm: "step",
      width: 44, height: 30, steps: 120,
      params: { pattern: "glider-gun", rule: "B3/S23", wrap: true, density: 28, seed: 42 }
    });
    sims = [starter];
    activeSimId = starter.id;
  }

  /* === Расчёт симуляций и цепочек === */
  function computeWithUpstream(sim, visited = new Set()) {
    if (!sim || visited.has(sim.id)) return null;
    visited.add(sim.id);

    let upstreamOut = null;
    if (sim.inputSource?.mode === "chain" && sim.inputSource.sourceSimId) {
      const parent = getSimById(sim.inputSource.sourceSimId);
      if (parent) {
        upstreamOut = outputs.get(parent.id) || computeWithUpstream(parent, visited);
      }
    }
    const result = E.runSimulationLocal(sim, upstreamOut);
    outputs.set(sim.id, result);
    return result;
  }

  function runActiveSimulation(opts = {}) {
    stopPlayback();
    const sim = getActiveSim();
    if (!sim) return null;

    const val = S.validateSimulation(sim, sim.pythonCode);
    renderValidationBar(val);
    if (!val.valid) {
      if (!opts.silent) showToast(`Запуск остановлен: ${val.errors[0]}`);
      return null;
    }

    forceVisualForId.delete(sim.id);
    const res = computeWithUpstream(sim);

    const ordered = E.topologicalOrder(sims);
    let downstreamUpdated = 0;
    for (const s of ordered) {
      if (s.id !== sim.id && s.inputSource?.mode === "chain" && s.inputSource.sourceSimId) {
        const upOut = outputs.get(s.inputSource.sourceSimId);
        if (upOut && outputs.has(s.id)) {
          outputs.set(s.id, E.runSimulationLocal(s, upOut));
          downstreamUpdated++;
        }
      }
    }

    currentFrameIdx = outputMode === "text" ? Math.max(0, (res?.frames?.length || 1) - 1) : 0;
    renderAll();

    if (!opts.silent) {
      if (res.render_mode === "text_only") {
        showToast(`Умная деградация: выполнен текстовый расчёт (${res.stats.elapsedMs} мс)`);
      } else {
        const extra = downstreamUpdated > 0 ? ` · цепочка: +${downstreamUpdated}` : "";
        showToast(`Рассчитано: ${sim.name} (${res.stats.elapsedMs} мс${extra})`);
      }
    }
    return res;
  }

  function runEntireChain() {
    stopPlayback();
    const ordered = E.topologicalOrder(sims);
    for (const sim of ordered) {
      const val = S.validateSimulation(sim, sim.pythonCode);
      if (!val.valid) continue;
      let upstreamOut = null;
      if (sim.inputSource?.mode === "chain" && sim.inputSource.sourceSimId) {
        upstreamOut = outputs.get(sim.inputSource.sourceSimId) || null;
      }
      outputs.set(sim.id, E.runSimulationLocal(sim, upstreamOut));
    }
    currentFrameIdx = 0;
    renderAll();
    showToast(`Цепочка выполнена: ${ordered.length} симуляц.`);
  }

  /* === Воспроизведение анимации (для парадигмы step) === */
  function startPlayback() {
    const out = outputs.get(activeSimId);
    if (!out || out.frames.length <= 1) return;
    if (currentFrameIdx >= out.frames.length - 1) currentFrameIdx = 0;
    playing = true;
    updatePlayButton();
    clearInterval(playTimer);
    playTimer = setInterval(() => {
      const curOut = outputs.get(activeSimId);
      if (!curOut || !curOut.frames.length) { stopPlayback(); return; }
      if (currentFrameIdx < curOut.frames.length - 1) {
        currentFrameIdx++;
        renderCurrentFrameOnly();
      } else {
        stopPlayback();
      }
    }, Math.max(25, Math.round(1000 / Math.max(1, fps))));
  }

  function stopPlayback() {
    playing = false;
    clearInterval(playTimer);
    playTimer = null;
    updatePlayButton();
  }

  function togglePlayback() {
    if (playing) stopPlayback();
    else startPlayback();
  }

  function updatePlayButton() {
    const btn = document.getElementById("btn-play-pause");
    if (btn) btn.textContent = playing ? "⏸ Пауза" : "▶ Пуск";
  }

  /* =====================================================================
     ВИЗУАЛИЗАЦИЯ НА CANVAS (Хотеллинг, Салоп, Тюнен + Step-автоматы)
     ===================================================================== */
  const SERIES_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#38bdf8", "#a855f7"];

  function renderHotellingCanvas(canvas, out) {
    const d = out.econData;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vp = document.getElementById("viewport-box");
    const W = Math.max(460, Math.min(780, (vp?.clientWidth || 620) - 28));
    const H = Math.max(330, Math.min(460, (vp?.clientHeight || 400) - 28));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    ctx.fillStyle = "#080d18";
    ctx.fillRect(0, 0, W, H);

    // 1. Верхняя часть: Линейный город [0; 1] и зоны спроса фирм
    const padX = 42, lineY = 86, barH = 34;
    const lineW = W - padX * 2;

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 12px Inter, sans-serif";
    ctx.fillText(`Линейный город [0; 1] · Классов потребителей: ${d.numClasses.toLocaleString("ru-RU")} · ${d.quadratic ? "t·(x−a)²" : "t·|x−a|"}`, padX, 28);

    const prof = d.ownerProfile || [];
    const segW = lineW / Math.max(1, prof.length);
    for (let i = 0; i < prof.length; i++) {
      const own = prof[i];
      ctx.fillStyle = own >= 0 ? SERIES_COLORS[own % SERIES_COLORS.length] : "#1e293b";
      ctx.globalAlpha = own >= 0 ? 0.38 : 0.4;
      ctx.fillRect(padX + i * segW, lineY - barH / 2, segW + 0.6, barH);
    }
    ctx.globalAlpha = 1;

    // Ось [0; 1]
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, lineY);
    ctx.lineTo(padX + lineW, lineY);
    ctx.stroke();

    ctx.fillStyle = "#64748b";
    ctx.font = "10.5px JetBrains Mono, monospace";
    ctx.fillText("0.0", padX - 8, lineY + 42);
    ctx.fillText("0.5", padX + lineW / 2 - 10, lineY + 42);
    ctx.fillText("1.0", padX + lineW - 14, lineY + 42);

    // Маркеры фирм
    d.firms.forEach((f, idx) => {
      const fx = padX + f.pos * lineW;
      const col = SERIES_COLORS[idx % SERIES_COLORS.length];
      ctx.beginPath();
      ctx.arc(fx, lineY, 10, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 11px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${f.name} (p*=${f.price})`, fx, lineY - 24);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "10.5px JetBrains Mono, monospace";
      ctx.fillText(`x=${f.pos.toFixed(2)}`, fx, lineY + 26);
    });
    ctx.textAlign = "left";

    // 2. Нижняя часть: Сравнение долей рынка и прибылей фирм
    const chartTop = 166;
    const chartH = H - chartTop - 36;
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 12px Inter, sans-serif";
    ctx.fillText("Равновесные доли рынка (%) и прибыль π* по фирмам", padX, chartTop - 10);

    const maxProfit = Math.max(1, ...d.firms.map(f => f.profit));
    const slotW = lineW / Math.max(1, d.firms.length);
    const barW = Math.min(54, slotW * 0.28);

    d.firms.forEach((f, idx) => {
      const col = SERIES_COLORS[idx % SERIES_COLORS.length];
      const cx = padX + slotW * idx + slotW / 2;

      // Столбец доли рынка
      const hShare = Math.max(4, (f.sharePct / 100) * (chartH - 24));
      ctx.fillStyle = col;
      ctx.fillRect(cx - barW - 4, chartTop + chartH - hShare, barW, hShare);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 11px JetBrains Mono, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${f.sharePct.toFixed(1)}%`, cx - barW / 2 - 4, chartTop + chartH - hShare - 5);

      // Столбец прибыли
      const hProf = Math.max(4, (Math.max(0, f.profit) / maxProfit) * (chartH - 24));
      ctx.fillStyle = "rgba(56, 189, 248, 0.72)";
      ctx.fillRect(cx + 4, chartTop + chartH - hProf, barW, hProf);
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText(`π=${Math.round(f.profit)}`, cx + barW / 2 + 4, chartTop + chartH - hProf - 5);

      ctx.fillStyle = "#f1f5f9";
      ctx.font = "600 11.5px Inter, sans-serif";
      ctx.fillText(`Фирма ${f.name}`, cx, chartTop + chartH + 18);
    });
    ctx.textAlign = "left";
  }

  function renderSalopCanvas(canvas, out) {
    const d = out.econData;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vp = document.getElementById("viewport-box");
    const W = Math.max(480, Math.min(780, (vp?.clientWidth || 620) - 28));
    const H = Math.max(320, Math.min(440, (vp?.clientHeight || 390) - 28));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    ctx.fillStyle = "#080d18";
    ctx.fillRect(0, 0, W, H);

    // Левая половина: Круговой город
    const cx = W * 0.27, cy = H * 0.52;
    const rad = Math.min(W * 0.19, H * 0.34);

    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 4;
    ctx.stroke();

    // Покупатели на окружности
    for (let i = 0; i < 24; i++) {
      const a = (2 * Math.PI * i) / 24;
      ctx.beginPath();
      ctx.arc(cx + rad * Math.cos(a), cy + rad * Math.sin(a), 2.5, 0, Math.PI * 2);
      ctx.fillStyle = "#64748b";
      ctx.fill();
    }

    // Фирмы
    for (let i = 0; i < d.N; i++) {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / d.N;
      const fx = cx + rad * Math.cos(a), fy = cy + rad * Math.sin(a);
      ctx.beginPath();
      ctx.arc(fx, fy, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#6366f1";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "700 14px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`N* = ${d.N}`, cx, cy - 4);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText(`p* = ${d.pStar}`, cx, cy + 16);
    ctx.textAlign = "left";

    // Правая половина: график прибыли π(N) и цены p*(N)
    const gx = W * 0.52, gy = 48, gw = W * 0.43, gh = H - 94;
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 12px Inter, sans-serif";
    ctx.fillText("Зависимость прибыли π(N) от числа фирм", gx, 28);

    const profits = d.curve.map(pt => pt.profit);
    const minP = Math.min(-50, ...profits);
    const maxP = Math.max(50, ...profits);
    const yMap = (val) => gy + gh - ((val - minP) / Math.max(1, maxP - minP)) * gh;
    const xMap = (i) => gx + (i / Math.max(1, d.curve.length - 1)) * gw;

    // Нулевая линия π = 0 (свободный вход)
    const y0 = yMap(0);
    ctx.strokeStyle = "rgba(34, 197, 94, 0.65)";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(gx, y0);
    ctx.lineTo(gx + gw, y0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#4ade80";
    ctx.font = "10.5px JetBrains Mono, monospace";
    ctx.fillText("π = 0 (вход)", gx + gw - 74, y0 - 5);

    ctx.beginPath();
    d.curve.forEach((pt, i) => {
      const px = xMap(i), py = yMap(pt.profit);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    d.curve.forEach((pt, i) => {
      const px = xMap(i), py = yMap(pt.profit);
      const isEq = pt.n === d.N;
      ctx.beginPath();
      ctx.arc(px, py, isEq ? 6 : 3, 0, Math.PI * 2);
      ctx.fillStyle = isEq ? "#f59e0b" : "#38bdf8";
      ctx.fill();
      if (isEq || i === 0 || i === d.curve.length - 1) {
        ctx.fillStyle = isEq ? "#fbbf24" : "#94a3b8";
        ctx.font = "10.5px JetBrains Mono, monospace";
        ctx.fillText(`N=${pt.n}`, px - 10, gy + gh + 16);
      }
    });
  }

  function renderThunenCanvas(canvas, out) {
    const d = out.econData;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vp = document.getElementById("viewport-box");
    const W = Math.max(480, Math.min(780, (vp?.clientWidth || 620) - 28));
    const H = Math.max(320, Math.min(440, (vp?.clientHeight || 390) - 28));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    ctx.fillStyle = "#080d18";
    ctx.fillRect(0, 0, W, H);

    // Левая половина: концентрические кольца Тюнена
    const cx = W * 0.25, cy = H * 0.52;
    const maxR = Math.min(W * 0.20, H * 0.36);

    [...d.zones].reverse().forEach((z) => {
      const rr = (z.to / d.maxDist) * maxR;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(6, rr), 0, Math.PI * 2);
      ctx.fillStyle = SERIES_COLORS[z.activityIdx % SERIES_COLORS.length];
      ctx.globalAlpha = 0.42;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Концентрические кольца", cx, 28);
    ctx.textAlign = "left";

    // Правая половина: кривые ренты R_i(m)
    const gx = W * 0.51, gy = 48, gw = W * 0.44, gh = H - 96;
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 12px Inter, sans-serif";
    ctx.fillText("Функции земельной ренты R(m)", gx, 28);

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx, gy + gh);
    ctx.lineTo(gx + gw, gy + gh);
    ctx.stroke();

    const maxR0 = Math.max(10, d.maxRent0 * 1.08);
    d.activities.forEach((a, idx) => {
      const col = SERIES_COLORS[idx % SERIES_COLORS.length];
      const yStart = gy + gh - (Math.max(0, a.r0) / maxR0) * gh;
      const mEnd = Math.min(d.maxDist, a.zeroAt);
      const xEnd = gx + (mEnd / d.maxDist) * gw;
      const rAtEnd = Math.max(0, a.r0 - a.slope * mEnd);
      const yEnd = gy + gh - (rAtEnd / maxR0) * gh;

      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx, yStart);
      ctx.lineTo(xEnd, yEnd);
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.font = "600 11px Inter, sans-serif";
      ctx.fillText(a.name, gx + 10, gy + 14 + idx * 16);
    });

    ctx.fillStyle = "#94a3b8";
    ctx.font = "10.5px JetBrains Mono, monospace";
    ctx.fillText("0", gx - 4, gy + gh + 16);
    ctx.fillText(`${d.maxDist} км`, gx + gw - 34, gy + gh + 16);
  }

  function heatmapColor(v) {
    const t = Math.max(0, Math.min(1, v));
    if (t < 0.04) return "#0b1120";
    if (t < 0.35) {
      const k = (t - 0.04) / 0.31;
      return `rgb(${Math.round(15 + k * 45)}, ${Math.round(35 + k * 95)}, ${Math.round(115 + k * 125)})`;
    }
    if (t < 0.7) {
      const k = (t - 0.35) / 0.35;
      return `rgb(${Math.round(60 + k * 185)}, ${Math.round(130 + k * 85)}, ${Math.round(240 - k * 165)})`;
    }
    const k = (t - 0.7) / 0.3;
    return `rgb(${Math.round(245 + k * 10)}, ${Math.round(215 + k * 40)}, ${Math.round(75 + k * 160)})`;
  }

  function renderStepCanvas(canvas, out, frameIdx) {
    const grid = out.frames[frameIdx] || out.finalGrid;
    const prevGrid = frameIdx > 0 ? out.frames[frameIdx - 1] : null;
    const w = out.width, h = out.height;

    const vp = document.getElementById("viewport-box");
    const maxW = Math.max(300, (vp?.clientWidth || 600) - 28);
    const maxH = Math.max(210, (vp?.clientHeight || 390) - 28);
    const cellSize = Math.max(4, Math.min(20, Math.floor(Math.min(maxW / w, maxH / h))));

    const cw = w * cellSize, ch = h * cellSize;
    canvas.width = cw;
    canvas.height = ch;
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, cw, ch);

    const pad = cellSize >= 7 ? 1 : 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const v = grid[idx] || 0;
        let fill = null;
        if (out.model === "life") {
          if (v > 0.5) fill = (prevGrid && (prevGrid[idx] || 0) <= 0.5) ? "#38bdf8" : "#818cf8";
        } else if (out.model === "forest") {
          if (v === 2) fill = "#f97316";
          else if (v === 1) fill = "#22c55e";
        } else if (out.model === "diffusion") {
          if (v > 0.03) fill = heatmapColor(v);
        } else {
          if (v > 0) fill = SERIES_COLORS[(Math.round(v) - 1) % SERIES_COLORS.length];
        }
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fillRect(x * cellSize + pad, y * cellSize + pad, cellSize - pad, cellSize - pad);
        }
      }
    }

    if (cellSize >= 8) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.09)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x++) { ctx.moveTo(x * cellSize + 0.5, 0); ctx.lineTo(x * cellSize + 0.5, ch); }
      for (let y = 0; y <= h; y++) { ctx.moveTo(0, y * cellSize + 0.5); ctx.lineTo(cw, y * cellSize + 0.5); }
      ctx.stroke();
    }
  }

  function renderSparkline(out, activeStep) {
    const canvas = document.getElementById("sim-chart-canvas");
    if (!canvas || !out || !out.metricSeries?.length) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(220, canvas.clientWidth || 520);
    const cssH = 68;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const series = out.metricSeries;
    const maxV = Math.max(1, ...series);
    const minV = Math.min(0, ...series);
    const span = Math.max(1e-6, maxV - minV);
    const padL = 6, padR = 6, padT = 8, padB = 8;
    const plotW = cssW - padL - padR, plotH = cssH - padT - padB;

    ctx.beginPath();
    for (let i = 0; i < series.length; i++) {
      const px = padL + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
      const py = padT + plotH - ((series[i] - minV) / span) * plotH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "#818cf8";
    ctx.lineWidth = 2;
    ctx.stroke();

    if (out.paradigm === "step") {
      const curX = padL + (series.length <= 1 ? 0 : (activeStep / (series.length - 1)) * plotW);
      ctx.beginPath();
      ctx.moveTo(curX, padT - 2);
      ctx.lineTo(curX, padT + plotH + 2);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const meta = getModelMeta(out.model);
    const titleEl = document.getElementById("sparkline-title");
    const metaEl = document.getElementById("sparkline-meta");
    if (titleEl) {
      titleEl.textContent = out.model === "hotelling" ? "Сходимость итераций Нэша (Σ прибыль)"
        : (out.model === "salop" ? "Кривая цен p*(N)" : (out.model === "thunen" ? "Рента R(0) по видам" : `Динамика: ${meta.metricLabel}`));
    }
    if (metaEl) metaEl.textContent = `Пик: ${out.stats.peakValue} · Расчёт: ${out.stats.elapsedMs} мс`;
  }

  function renderCurrentFrameOnly() {
    const out = outputs.get(activeSimId);
    if (!out) return;
    const isStep = out.paradigm === "step";
    const maxIdx = Math.max(0, out.frames.length - 1);
    currentFrameIdx = Math.max(0, Math.min(maxIdx, currentFrameIdx));

    document.getElementById("player-bar")?.classList.toggle("hidden", !isStep);
    document.getElementById("timeline-row")?.classList.toggle("hidden", !isStep);

    const readout = document.getElementById("step-readout");
    const scrubber = document.getElementById("frame-scrubber");
    if (readout) readout.textContent = `Шаг ${currentFrameIdx} / ${maxIdx}`;
    if (scrubber) { scrubber.max = String(maxIdx); scrubber.value = String(currentFrameIdx); }

    const canvas = document.getElementById("sim-canvas");
    const ascii = document.getElementById("sim-ascii");
    const hint = document.getElementById("viewport-hint");

    if (isStep && visualStyle === "ascii") {
      canvas?.classList.add("hidden");
      ascii?.classList.remove("hidden");
      hint?.classList.add("hidden");
      if (ascii) ascii.textContent = E.frameToAscii(out.frames[currentFrameIdx], out.width, out.height, out.model);
    } else {
      canvas?.classList.remove("hidden");
      ascii?.classList.add("hidden");
      canvas?.classList.toggle("is-drawable", isStep);
      hint?.classList.toggle("hidden", !isStep);

      if (out.model === "hotelling") renderHotellingCanvas(canvas, out);
      else if (out.model === "salop") renderSalopCanvas(canvas, out);
      else if (out.model === "thunen") renderThunenCanvas(canvas, out);
      else renderStepCanvas(canvas, out, currentFrameIdx);
    }

    const kpiRow = document.getElementById("sim-kpi-row");
    if (kpiRow) {
      if (out.model === "hotelling") {
        const ed = out.econData;
        kpiRow.innerHTML = `
          <div class="kpi-card"><div class="kpi-lbl">Средняя цена p*</div><div class="kpi-val">${out.stats.avgPrice}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Классов / Фирм</div><div class="kpi-val">${ed.numClasses.toLocaleString("ru-RU")} / ${ed.firms.length}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Σ Прибыль</div><div class="kpi-val">${out.stats.peakValue}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Сходимость</div><div class="kpi-val">${out.stats.stepsRun} ит. <span class="muted">${out.stats.elapsedMs}мс</span></div></div>
        `;
      } else if (out.model === "salop") {
        const ed = out.econData;
        kpiRow.innerHTML = `
          <div class="kpi-card"><div class="kpi-lbl">Число фирм N*</div><div class="kpi-val">${ed.N} <span class="muted">(${ed.freeEntryN})</span></div></div>
          <div class="kpi-card"><div class="kpi-lbl">Цена p*</div><div class="kpi-val">${ed.pStar}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Спрос Dᵢ</div><div class="kpi-val">${ed.demandPerFirm}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Прибыль π</div><div class="kpi-val">${ed.profitPerFirm}</div></div>
        `;
      } else if (out.model === "thunen") {
        const ed = out.econData;
        kpiRow.innerHTML = `
          <div class="kpi-card"><div class="kpi-lbl">Колец (зон)</div><div class="kpi-val">${ed.zones.length}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Макс. R(0)</div><div class="kpi-val">${ed.maxRent0}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Макс. радиус</div><div class="kpi-val">${ed.outerRadius} км</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Время</div><div class="kpi-val">${out.stats.elapsedMs} мс</div></div>
        `;
      } else {
        const meta = getModelMeta(out.model);
        const curVal = out.metricSeries[currentFrameIdx] ?? 0;
        const densPct = out.model === "diffusion" ? `${curVal}%` : `${((curVal / out.stats.totalCells) * 100).toFixed(1)}%`;
        kpiRow.innerHTML = `
          <div class="kpi-card"><div class="kpi-lbl">${esc(meta.metricLabel)}</div><div class="kpi-val">${curVal}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Заполнение</div><div class="kpi-val">${densPct}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Пик</div><div class="kpi-val">${out.stats.peakValue} <span class="muted">(#${out.stats.peakStep})</span></div></div>
          <div class="kpi-card"><div class="kpi-lbl">Сетка / Время</div><div class="kpi-val">${out.width}×${out.height} <span class="muted">${out.stats.elapsedMs}мс</span></div></div>
        `;
      }
    }
    renderSparkline(out, currentFrameIdx);
  }

  /* === Панель текстового итога и JSON-выхода === */
  function buildCompactJsonOutput(out) {
    return JSON.stringify({
      simulationId: out.simulationId,
      name: out.name,
      model: out.model,
      paradigm: out.paradigm,
      render_mode: out.render_mode,
      warning: out.warning,
      upstream: out.upstreamRef,
      stats: out.stats,
      econData: out.econData ? {
        ...out.econData,
        ownerProfile: undefined
      } : undefined
    }, null, 2);
  }

  function renderReportPanel() {
    const out = outputs.get(activeSimId);
    const kpiGrid = document.getElementById("report-kpi-grid");
    const pre = document.getElementById("sim-report-pre");
    if (!out || !pre) return;

    document.querySelectorAll("#report-tab-switch .seg-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.repTab === reportTab);
    });

    if (kpiGrid) {
      if (out.model === "hotelling") {
        kpiGrid.innerHTML = `
          <div class="kpi-card"><div class="kpi-lbl">Классов</div><div class="kpi-val">${out.econData.numClasses.toLocaleString("ru-RU")}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Средн. цена p*</div><div class="kpi-val">${out.stats.avgPrice}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Σ Прибыль</div><div class="kpi-val">${out.stats.peakValue}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Режим</div><div class="kpi-val">${out.render_mode}</div></div>
        `;
      } else if (out.model === "salop") {
        kpiGrid.innerHTML = `
          <div class="kpi-card"><div class="kpi-lbl">Фирм N*</div><div class="kpi-val">${out.econData.N}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Цена p*</div><div class="kpi-val">${out.econData.pStar}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Спрос Dᵢ</div><div class="kpi-val">${out.econData.demandPerFirm}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Прибыль π</div><div class="kpi-val">${out.econData.profitPerFirm}</div></div>
        `;
      } else if (out.model === "thunen") {
        kpiGrid.innerHTML = `
          <div class="kpi-card"><div class="kpi-lbl">Колец</div><div class="kpi-val">${out.econData.zones.length}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Макс. R(0)</div><div class="kpi-val">${out.econData.maxRent0}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Радиус</div><div class="kpi-val">${out.econData.outerRadius} км</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Время</div><div class="kpi-val">${out.stats.elapsedMs} мс</div></div>
        `;
      } else {
        kpiGrid.innerHTML = `
          <div class="kpi-card"><div class="kpi-lbl">Шагов</div><div class="kpi-val">${out.stats.stepsRun}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Итог. активных</div><div class="kpi-val">${out.stats.finalActive} (${out.stats.finalDensityPct}%)</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Пик (#${out.stats.peakStep})</div><div class="kpi-val">${out.stats.peakValue}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Кластеров</div><div class="kpi-val">${out.stats.clustersCount}</div></div>
        `;
      }
    }

    if (reportTab === "ascii") pre.textContent = out.asciiFinal;
    else if (reportTab === "json") pre.textContent = buildCompactJsonOutput(out);
    else pre.textContent = out.summaryText;
  }

  /* === Вкладки, левая колонка и цепочка === */
  function renderTabsAndSidebar() {
    const strip = document.getElementById("sim-tabs-strip");
    const listEl = document.getElementById("sim-list");
    const countEl = document.getElementById("sims-count-title");
    if (countEl) countEl.textContent = `Симуляции (${sims.length})`;

    if (strip) {
      strip.innerHTML = sims.map(s => {
        const linked = s.inputSource?.mode === "chain" && s.inputSource.sourceSimId;
        return `
          <button type="button" class="sim-tab ${s.id === activeSimId ? "active" : ""}" data-tab-sim="${esc(s.id)}">
            ${linked ? `<span class="sim-tab-chain-dot" title="Вход из другой симуляции"></span>` : ""}
            <span>${esc(s.name)}</span>
            ${sims.length > 1 ? `<span class="sim-tab-close" data-close-sim="${esc(s.id)}" title="Удалить">×</span>` : ""}
          </button>
        `;
      }).join("") + `<button type="button" class="sim-tab-add" id="btn-tab-add-sim" title="Новая симуляция">+</button>`;

      strip.querySelectorAll("[data-tab-sim]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          const closeId = e.target.closest("[data-close-sim]")?.dataset?.closeSim;
          if (closeId) { e.stopPropagation(); deleteSimulation(closeId); return; }
          selectSimulation(btn.dataset.tabSim);
        });
      });
      strip.querySelector("#btn-tab-add-sim")?.addEventListener("click", () => addNewSimulation());
    }

    if (listEl) {
      listEl.innerHTML = sims.map(s => {
        const meta = getModelMeta(s.model);
        const out = outputs.get(s.id);
        const upSim = s.inputSource?.mode === "chain" && s.inputSource.sourceSimId ? getSimById(s.inputSource.sourceSimId) : null;
        return `
          <div class="sim-card ${s.id === activeSimId ? "active" : ""}" data-card-sim="${esc(s.id)}">
            <div class="sim-card-top">
              <span class="sim-card-name">${esc(s.name)}</span>
              <div class="sim-card-actions">
                <button type="button" class="mini-icon-btn" data-sim-dup="${esc(s.id)}" title="Дублировать">⧉</button>
                ${sims.length > 1 ? `<button type="button" class="mini-icon-btn danger" data-sim-del="${esc(s.id)}" title="Удалить">×</button>` : ""}
              </div>
            </div>
            <div class="sim-card-meta">
              <span>${esc(meta.shortName)} · ${esc(s.paradigm || meta.paradigm)}</span>
              <span>${out ? `${out.stats.elapsedMs}мс` : "—"}</span>
            </div>
            ${out?.render_mode === "text_only" ? `<div class="sim-card-warn">text_only (масштаб)</div>` : ""}
            ${upSim ? `<div class="sim-card-link">← ${esc(upSim.name)}</div>` : ""}
          </div>
        `;
      }).join("");

      listEl.querySelectorAll("[data-card-sim]").forEach(card => {
        card.addEventListener("click", (e) => {
          const dupId = e.target.closest("[data-sim-dup]")?.dataset?.simDup;
          const delId = e.target.closest("[data-sim-del]")?.dataset?.simDel;
          if (dupId) { e.stopPropagation(); duplicateSimulation(dupId); return; }
          if (delId) { e.stopPropagation(); deleteSimulation(delId); return; }
          selectSimulation(card.dataset.cardSim);
        });
      });
    }

    renderPipelineBox();
  }

  function renderPipelineBox() {
    const box = document.getElementById("pipeline-box");
    if (!box) return;
    const links = sims.filter(s => s.inputSource?.mode === "chain" && s.inputSource.sourceSimId && getSimById(s.inputSource.sourceSimId));
    if (!links.length) {
      box.innerHTML = `<div class="pipe-empty">Пока нет связанных симуляций. Выберите вывод другой симуляции в блоке <b>«Входная цепочка»</b> или нажмите <b>«+ Вход для новой →»</b>.</div>`;
      return;
    }

    const childrenMap = new Map();
    const hasParent = new Set();
    for (const s of links) {
      const pid = s.inputSource.sourceSimId;
      hasParent.add(s.id);
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid).push(s);
    }
    const roots = sims.filter(s => !hasParent.has(s.id) && childrenMap.has(s.id));
    const chains = [];
    const walk = (node, path) => {
      const next = [...path, node];
      const kids = childrenMap.get(node.id) || [];
      if (!kids.length) chains.push(next);
      else kids.forEach(k => walk(k, next));
    };
    roots.forEach(r => walk(r, []));

    box.innerHTML = chains.map(chain => `
      <div class="pipe-chain-row">
        ${chain.map((node, idx) =>
          `${idx > 0 ? `<span class="pipe-arrow">→</span>` : ""}<button type="button" class="pipe-node ${node.id === activeSimId ? "active" : ""}" data-pipe-sim="${esc(node.id)}">${esc(node.name)}</button>`
        ).join("")}
      </div>
    `).join("");
    box.querySelectorAll("[data-pipe-sim]").forEach(b => b.addEventListener("click", () => selectSimulation(b.dataset.pipeSim)));
  }

  /* =====================================================================
     ПРАВАЯ СТУДИЯ: ВИЗУАЛЬНЫЕ БЛОКИ (SCRATCH-СТИЛЬ) ↔ КОД PYTHON ↔ AI
     ===================================================================== */
  function renderBlocksEditor() {
    const body = document.getElementById("sim-inspector-body");
    const sim = getActiveSim();
    if (!body || !sim) return;

    const p = sim.params || {};
    const src = sim.inputSource || { mode: "preset", sourceSimId: "", framePick: "final", frameStep: 0, mapping: "grid" };
    const eligibleSources = sims.filter(other => other.id !== sim.id && !E.wouldCreateCycle(sims, sim.id, other.id));
    const selectedUp = src.mode === "chain" && src.sourceSimId ? getSimById(src.sourceSimId) : null;
    const selectedUpOut = selectedUp ? outputs.get(selectedUp.id) : null;

    let entitiesHtml = "";

    if (sim.model === "hotelling" || sim.model === "salop") {
      const consumers = p.consumers || [];
      const sumShare = consumers.reduce((a, c) => a + (Number(c.share) || 0), 0);
      const shareOk = Math.abs(sumShare - 1) <= 0.015;
      const genCount = Number(p.generatedClassCount) || 0;

      entitiesHtml += `
        <div class="sblock kind-consumers">
          <div class="sblock-head">
            <span class="sblock-title">Классы потребителей (ConsumerClass)</span>
            ${!genCount ? `<span class="share-pill ${shareOk ? "" : "is-warn"}">Σ=${sumShare.toFixed(2)} ${shareOk ? "✓" : "≠1"}</span>` : `<span class="share-pill is-warn">${genCount.toLocaleString("ru-RU")} кл.</span>`}
          </div>
          ${sim.model === "hotelling" ? `
            <label class="insp-field">
              <span>Масштабная генерация когорт (0 = ручной список, &gt;80 = авто text_only)</span>
              <input type="number" id="blk-gen-classes" class="insp-input" min="0" max="10000" step="100" value="${genCount}" />
            </label>
          ` : ""}
          ${!genCount ? consumers.map((c, idx) => `
            <div class="entity-row">
              <div class="entity-row-head">
                <input type="text" class="insp-input" data-cons-idx="${idx}" data-cons-key="name" value="${esc(c.name)}" placeholder="Название класса" />
                ${consumers.length > 1 ? `<button type="button" class="mini-icon-btn danger" data-cons-del="${idx}" title="Удалить класс">×</button>` : ""}
              </div>
              <div class="entity-grid-3">
                <label class="insp-field"><span>Доля</span><input type="number" step="0.05" min="0" max="1" class="insp-input" data-cons-idx="${idx}" data-cons-key="share" value="${Number(c.share)}" /></label>
                <label class="insp-field"><span>Тариф t</span><input type="number" step="0.1" min="0.1" class="insp-input" data-cons-idx="${idx}" data-cons-key="transport_cost" value="${Number(c.transport_cost)}" /></label>
                <label class="insp-field"><span>Ценн. V</span><input type="number" step="1" min="1" class="insp-input" data-cons-idx="${idx}" data-cons-key="valuation" value="${Number(c.valuation ?? 50)}" /></label>
              </div>
            </div>
          `).join("") + `<button type="button" class="flat-btn sm" id="blk-add-consumer">+ Добавить класс потребителей</button>` : ""}
        </div>
      `;
    }

    if (sim.model === "hotelling") {
      const firms = p.firms || [];
      entitiesHtml += `
        <div class="sblock kind-firms">
          <div class="sblock-head">
            <span class="sblock-title">Фирмы на рынке (Firm)</span>
            <button type="button" class="flat-btn xs" id="blk-add-firm">+ Фирма</button>
          </div>
          ${firms.map((f, idx) => `
            <div class="entity-row">
              <div class="entity-row-head">
                <input type="text" class="insp-input" data-firm-idx="${idx}" data-firm-key="name" value="${esc(f.name)}" placeholder="Имя фирмы" />
                ${firms.length > 2 ? `<button type="button" class="mini-icon-btn danger" data-firm-del="${idx}" title="Удалить фирму">×</button>` : ""}
              </div>
              <div class="entity-grid-3">
                <label class="insp-field"><span>Поз. [0..1]</span><input type="number" step="0.05" min="0" max="1" class="insp-input" data-firm-idx="${idx}" data-firm-key="pos" value="${Number(f.pos)}" /></label>
                <label class="insp-field"><span>Изд. c</span><input type="number" step="0.5" min="0" class="insp-input" data-firm-idx="${idx}" data-firm-key="cost" value="${Number(f.cost)}" /></label>
                <label class="insp-field"><span>Фикс. p</span><input type="number" step="0.5" class="insp-input" data-firm-idx="${idx}" data-firm-key="fixedPrice" value="${f.fixedPrice ?? ""}" placeholder="авто" /></label>
              </div>
            </div>
          `).join("")}
        </div>
      `;
    }

    if (sim.model === "thunen") {
      const acts = p.activities || [];
      entitiesHtml += `
        <div class="sblock kind-firms">
          <div class="sblock-head">
            <span class="sblock-title">Виды хозяйства (Activity)</span>
            <button type="button" class="flat-btn xs" id="blk-add-act">+ Культура</button>
          </div>
          ${acts.map((a, idx) => `
            <div class="entity-row">
              <div class="entity-row-head">
                <input type="text" class="insp-input" data-act-idx="${idx}" data-act-key="name" value="${esc(a.name)}" />
                ${acts.length > 1 ? `<button type="button" class="mini-icon-btn danger" data-act-del="${idx}">×</button>` : ""}
              </div>
              <div class="entity-grid-4">
                <label class="insp-field"><span>Y</span><input type="number" step="0.5" class="insp-input" data-act-idx="${idx}" data-act-key="Y" value="${Number(a.Y)}" /></label>
                <label class="insp-field"><span>p</span><input type="number" step="0.5" class="insp-input" data-act-idx="${idx}" data-act-key="p" value="${Number(a.p)}" /></label>
                <label class="insp-field"><span>c</span><input type="number" step="0.5" class="insp-input" data-act-idx="${idx}" data-act-key="c" value="${Number(a.c)}" /></label>
                <label class="insp-field"><span>f</span><input type="number" step="0.1" class="insp-input" data-act-idx="${idx}" data-act-key="f" value="${Number(a.f)}" /></label>
              </div>
            </div>
          `).join("")}
        </div>
      `;
    }

    // Блок решателя / специфичных параметров
    let solverHtml = "";
    if (sim.model === "hotelling") {
      solverHtml = `
        <div class="insp-grid-2">
          <label class="insp-field"><span>Объём рынка L</span><input type="number" id="inp-market-size" class="insp-input" min="10" value="${Number(p.marketSize ?? 1000)}" /></label>
          <label class="insp-check" style="margin-top:16px;"><input type="checkbox" id="inp-quadratic" ${p.quadratic ? "checked" : ""} /> Квадратич. t·(x−a)²</label>
        </div>
      `;
    } else if (sim.model === "salop") {
      solverHtml = `
        <div class="insp-grid-2">
          <label class="insp-field"><span>Покупателей L</span><input type="number" id="inp-market-size" class="insp-input" min="10" value="${Number(p.marketSize ?? 1000)}" /></label>
          <label class="insp-field"><span>Издержки c</span><input type="number" id="inp-mcost" class="insp-input" min="0" value="${Number(p.marginalCost ?? 10)}" /></label>
          <label class="insp-field"><span>Вход F</span><input type="number" id="inp-fcost" class="insp-input" min="1" value="${Number(p.fixedCost ?? 125)}" /></label>
          <label class="insp-field"><span>Ценность V</span><input type="number" id="inp-val" class="insp-input" min="1" value="${Number(p.valuation ?? 30)}" /></label>
        </div>
        <label class="insp-field"><span>Фикс. число фирм N (пусто = свободный вход N*)</span><input type="number" id="inp-fixed-n" class="insp-input" min="2" max="50" value="${p.fixedN ?? ""}" placeholder="Авто (свободный вход)" /></label>
      `;
    } else if (sim.model === "thunen") {
      solverHtml = `
        <label class="insp-field"><span>Максимальное расстояние m (км)</span><input type="number" id="inp-max-dist" class="insp-input" min="2" max="100" value="${Number(p.maxDist ?? 12)}" /></label>
      `;
    } else {
      // Дискретные модели (step)
      let extraStep = "";
      if (sim.model === "life") {
        extraStep = `
          <label class="insp-field"><span>Правило B/S</span>
            <select id="inp-life-rule-preset" class="insp-select">
              ${E.LIFE_RULES.map(r => `<option value="${esc(r.id)}" ${(p.rule || "B3/S23") === r.id ? "selected" : ""}>${esc(r.label)}</option>`).join("")}
            </select>
          </label>
          <div class="insp-grid-2">
            <label class="insp-field"><span>Код правила</span><input type="text" id="inp-life-rule" class="insp-input" value="${esc(p.rule || "B3/S23")}" /></label>
            <label class="insp-field"><span>Паттерн</span>
              <select id="inp-life-pattern" class="insp-select">
                ${E.LIFE_PATTERNS.map(pt => `<option value="${esc(pt.id)}" ${(p.pattern || "glider-gun") === pt.id ? "selected" : ""}>${esc(pt.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          ${p.pattern === "random" ? `
            <div class="insp-grid-2">
              <label class="insp-field"><span>Плотность %</span><input type="number" id="inp-density" class="insp-input" min="2" max="95" value="${Number(p.density ?? 28)}" /></label>
              <label class="insp-field"><span>Seed</span><input type="number" id="inp-seed" class="insp-input" value="${Number(p.seed ?? 42)}" /></label>
            </div>
          ` : ""}
          <label class="insp-check"><input type="checkbox" id="inp-wrap" ${p.wrap !== false ? "checked" : ""} /> Тороидальные границы</label>
        `;
      } else if (sim.model === "forest") {
        extraStep = `
          <div class="insp-grid-2">
            <label class="insp-field"><span>Возгор. %</span><input type="number" id="inp-spread" class="insp-input" min="10" max="100" value="${Number(p.spreadChance ?? 86)}" /></label>
            <label class="insp-field"><span>Плотность %</span><input type="number" id="inp-tree-dens" class="insp-input" min="5" max="95" value="${Number(p.treeDensity ?? 64)}" /></label>
          </div>
        `;
      } else if (sim.model === "diffusion") {
        extraStep = `
          <div class="insp-grid-2">
            <label class="insp-field"><span>Диффузия %</span><input type="number" id="inp-diff-rate" class="insp-input" min="2" max="24" value="${Number(p.diffRate ?? 18)}" /></label>
            <label class="insp-field"><span>Затухание %</span><input type="number" id="inp-decay-rate" class="insp-input" min="0" max="10" value="${Number(p.decayRate ?? 1)}" /></label>
          </div>
        `;
      } else {
        extraStep = `<label class="insp-field"><span>Мин. размер кластера</span><input type="number" id="inp-min-cluster" class="insp-input" min="1" max="50" value="${Number(p.minClusterSize ?? 4)}" /></label>`;
      }

      solverHtml = `
        <div class="entity-grid-3">
          <label class="insp-field"><span>Ширина</span><input type="number" id="inp-width" class="insp-input" min="10" max="100" value="${sim.width}" /></label>
          <label class="insp-field"><span>Высота</span><input type="number" id="inp-height" class="insp-input" min="10" max="80" value="${sim.height}" /></label>
          <label class="insp-field"><span>Шагов</span><input type="number" id="inp-steps" class="insp-input" min="1" max="400" value="${sim.steps}" /></label>
        </div>
        ${extraStep}
      `;
    }

    const customCodeHtml = (sim.customCodeLines && sim.customCodeLines.length) ? `
      <div class="sblock kind-custom">
        <div class="sblock-head">
          <span class="sblock-title">Кастомный код Python (${sim.customCodeLines.length} стр.)</span>
          <button type="button" class="flat-btn xs" id="blk-open-code">Править код</button>
        </div>
        <pre style="font-family:'JetBrains Mono',monospace;font-size:11px;white-space:pre-wrap;color:var(--warn);">${esc(sim.customCodeLines.join("\n"))}</pre>
      </div>
    ` : "";

    body.innerHTML = `
      <div class="sblock kind-model">
        <div class="sblock-head">
          <span class="sblock-title">Модель и парадигма</span>
          <button type="button" class="flat-btn xs accent-outline" id="blk-open-tpls">📚 Шаблоны</button>
        </div>
        <label class="insp-field">
          <span>Модель симуляции</span>
          <select id="inp-model" class="insp-select">
            ${E.MODELS.map(m => `<option value="${esc(m.id)}" ${sim.model === m.id ? "selected" : ""}>${esc(m.name)} (${esc(m.badge)})</option>`).join("")}
          </select>
        </label>
        <div class="insp-note">${esc(getModelMeta(sim.model).desc)}</div>
      </div>

      ${entitiesHtml}

      <div class="sblock kind-solver">
        <div class="sblock-head">
          <span class="sblock-title">Решатель (${esc(sim.paradigm || getModelMeta(sim.model).paradigm)})</span>
        </div>
        ${solverHtml}
      </div>

      <div class="sblock kind-chain">
        <div class="sblock-head">
          <span class="sblock-title">Входная цепочка (Вывод → Вход)</span>
        </div>
        <label class="insp-field">
          <span>Источник данных</span>
          <select id="inp-source-mode" class="insp-select">
            <option value="preset" ${src.mode !== "chain" ? "selected" : ""}>Собственные блоки / паттерн</option>
            <option value="chain" ${src.mode === "chain" ? "selected" : ""} ${eligibleSources.length ? "" : "disabled"}>Из вывода другой симуляции...</option>
          </select>
        </label>
        ${src.mode === "chain" && eligibleSources.length ? `
          <label class="insp-field">
            <span>Симуляция-источник</span>
            <select id="inp-source-sim" class="insp-select">
              <option value="">— Выберите —</option>
              ${eligibleSources.map(o => `<option value="${esc(o.id)}" ${src.sourceSimId === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}
            </select>
          </label>
          <div class="insp-grid-2">
            <label class="insp-field"><span>Кадр</span>
              <select id="inp-frame-pick" class="insp-select">
                <option value="final" ${(src.framePick || "final") === "final" ? "selected" : ""}>Финальный</option>
                <option value="peak" ${src.framePick === "peak" ? "selected" : ""}>Пик</option>
              </select>
            </label>
            <label class="insp-field"><span>Перенос</span>
              <select id="inp-mapping" class="insp-select">
                <option value="grid" ${(src.mapping || "grid") === "grid" ? "selected" : ""}>Матрица / параметры</option>
                <option value="density" ${src.mapping === "density" ? "selected" : ""}>Плотность / тариф</option>
                <option value="invert" ${src.mapping === "invert" ? "selected" : ""}>Инверсия (NOT)</option>
                <option value="or" ${src.mapping === "or" ? "selected" : ""}>Наложение (OR)</option>
              </select>
            </label>
          </div>
          ${selectedUp ? `<div class="chain-preview-box">Подключено: <strong>${esc(selectedUp.name)}</strong>${selectedUpOut ? ` (${selectedUpOut.stats.elapsedMs}мс)` : ""}</div>` : ""}
        ` : ""}
        <button type="button" class="flat-btn sm accent-outline" id="inp-spawn-downstream">+ Передать вывод в новую симуляцию →</button>
      </div>

      ${customCodeHtml}
    `;

    // Общий помощник: мутация блоков → транспиляция в Python → сохранение → расчёт
    const commitBlockEdit = (mutator, autoRun = true) => {
      mutator();
      syncBlocksToCode(sim);
      saveWorkspace();
      if (autoRun) runActiveSimulation({ silent: true });
      else renderAll();
    };

    body.querySelector("#blk-open-tpls")?.addEventListener("click", openTemplatesModal);
    body.querySelector("#blk-open-code")?.addEventListener("click", () => switchStudioMode("code"));

    body.querySelector("#inp-model")?.addEventListener("change", (e) => {
      const m = e.target.value;
      const meta = getModelMeta(m);
      commitBlockEdit(() => {
        sim.model = m;
        sim.paradigm = meta.paradigm;
        sim.customStartGrid = null;
        sim.customCodeLines = [];
        if (m === "clusters") sim.steps = 3;
        else if (meta.paradigm === "step" && sim.steps < 20) sim.steps = 120;
      });
    });

    // Редактирование ConsumerClass
    body.querySelector("#blk-gen-classes")?.addEventListener("change", (e) => {
      commitBlockEdit(() => { sim.params.generatedClassCount = Math.max(0, Math.min(10000, Math.round(Number(e.target.value) || 0))); });
    });
    body.querySelectorAll("[data-cons-idx]").forEach(inp => {
      inp.addEventListener("change", () => {
        const idx = Number(inp.dataset.consIdx), key = inp.dataset.consKey;
        commitBlockEdit(() => {
          if (!sim.params.consumers[idx]) return;
          sim.params.consumers[idx][key] = key === "name" ? inp.value : Number(inp.value);
        });
      });
    });
    body.querySelectorAll("[data-cons-del]").forEach(btn => {
      btn.addEventListener("click", () => commitBlockEdit(() => sim.params.consumers.splice(Number(btn.dataset.consDel), 1)));
    });
    body.querySelector("#blk-add-consumer")?.addEventListener("click", () => {
      commitBlockEdit(() => {
        sim.params.consumers.push({ name: `Класс #${sim.params.consumers.length + 1}`, share: 0.2, transport_cost: 2.5, valuation: 50 });
      });
    });

    // Редактирование Firm
    body.querySelectorAll("[data-firm-idx]").forEach(inp => {
      inp.addEventListener("change", () => {
        const idx = Number(inp.dataset.firmIdx), key = inp.dataset.firmKey;
        commitBlockEdit(() => {
          if (!sim.params.firms[idx]) return;
          if (key === "name") sim.params.firms[idx][key] = inp.value;
          else if (key === "fixedPrice") sim.params.firms[idx][key] = inp.value === "" ? "" : Number(inp.value);
          else sim.params.firms[idx][key] = Number(inp.value);
        });
      });
    });
    body.querySelectorAll("[data-firm-del]").forEach(btn => {
      btn.addEventListener("click", () => commitBlockEdit(() => sim.params.firms.splice(Number(btn.dataset.firmDel), 1)));
    });
    body.querySelector("#blk-add-firm")?.addEventListener("click", () => {
      commitBlockEdit(() => {
        const letter = String.fromCharCode(65 + (sim.params.firms.length % 26));
        sim.params.firms.push({ name: letter, pos: 0.5, cost: 10, fixedPrice: "" });
      });
    });

    // Редактирование Activity (Тюнен)
    body.querySelectorAll("[data-act-idx]").forEach(inp => {
      inp.addEventListener("change", () => {
        const idx = Number(inp.dataset.actIdx), key = inp.dataset.actKey;
        commitBlockEdit(() => {
          if (!sim.params.activities[idx]) return;
          sim.params.activities[idx][key] = key === "name" ? inp.value : Number(inp.value);
        });
      });
    });
    body.querySelectorAll("[data-act-del]").forEach(btn => {
      btn.addEventListener("click", () => commitBlockEdit(() => sim.params.activities.splice(Number(btn.dataset.actDel), 1)));
    });
    body.querySelector("#blk-add-act")?.addEventListener("click", () => {
      commitBlockEdit(() => sim.params.activities.push({ name: `Культура #${sim.params.activities.length + 1}`, Y: 6, p: 15, c: 6, f: 0.8 }));
    });

    // Решатель и параметры
    body.querySelector("#inp-market-size")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.marketSize = Math.max(10, Number(e.target.value) || 1000); }));
    body.querySelector("#inp-quadratic")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.quadratic = Boolean(e.target.checked); }));
    body.querySelector("#inp-mcost")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.marginalCost = Math.max(0, Number(e.target.value) || 0); }));
    body.querySelector("#inp-fcost")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.fixedCost = Math.max(1, Number(e.target.value) || 1); }));
    body.querySelector("#inp-val")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.valuation = Math.max(1, Number(e.target.value) || 30); }));
    body.querySelector("#inp-fixed-n")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.fixedN = e.target.value === "" ? "" : Math.max(2, Number(e.target.value)); }));
    body.querySelector("#inp-max-dist")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.maxDist = Math.max(2, Number(e.target.value) || 12); }));

    body.querySelector("#inp-width")?.addEventListener("change", e => commitBlockEdit(() => { sim.width = Math.max(10, Math.min(100, Number(e.target.value) || 44)); sim.customStartGrid = null; }));
    body.querySelector("#inp-height")?.addEventListener("change", e => commitBlockEdit(() => { sim.height = Math.max(10, Math.min(80, Number(e.target.value) || 30)); sim.customStartGrid = null; }));
    body.querySelector("#inp-steps")?.addEventListener("change", e => commitBlockEdit(() => { sim.steps = Math.max(1, Math.min(400, Number(e.target.value) || 120)); }));
    body.querySelector("#inp-life-rule-preset")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.rule = e.target.value; }));
    body.querySelector("#inp-life-rule")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.rule = (e.target.value || "B3/S23").trim().toUpperCase(); }));
    body.querySelector("#inp-life-pattern")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.pattern = e.target.value; sim.customStartGrid = null; }));
    body.querySelector("#inp-density")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.density = Number(e.target.value) || 28; sim.customStartGrid = null; }));
    body.querySelector("#inp-seed")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.seed = Number(e.target.value) || 42; sim.customStartGrid = null; }));
    body.querySelector("#inp-wrap")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.wrap = Boolean(e.target.checked); }));
    body.querySelector("#inp-spread")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.spreadChance = Number(e.target.value) || 86; }));
    body.querySelector("#inp-tree-dens")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.treeDensity = Number(e.target.value) || 64; sim.customStartGrid = null; }));
    body.querySelector("#inp-diff-rate")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.diffRate = Number(e.target.value) || 18; }));
    body.querySelector("#inp-decay-rate")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.decayRate = Number(e.target.value) || 1; }));
    body.querySelector("#inp-min-cluster")?.addEventListener("change", e => commitBlockEdit(() => { sim.params.minClusterSize = Number(e.target.value) || 4; }));

    // Цепочка
    body.querySelector("#inp-source-mode")?.addEventListener("change", (e) => {
      commitBlockEdit(() => {
        sim.inputSource.mode = e.target.value;
        if (e.target.value === "chain") {
          sim.customStartGrid = null;
          if (!sim.inputSource.sourceSimId && eligibleSources.length) sim.inputSource.sourceSimId = eligibleSources[eligibleSources.length - 1].id;
        }
      });
    });
    body.querySelector("#inp-source-sim")?.addEventListener("change", (e) => {
      if (e.target.value && E.wouldCreateCycle(sims, sim.id, e.target.value)) return showToast("Циклическая связь запрещена");
      commitBlockEdit(() => { sim.inputSource.sourceSimId = e.target.value; sim.customStartGrid = null; });
    });
    body.querySelector("#inp-frame-pick")?.addEventListener("change", e => commitBlockEdit(() => { sim.inputSource.framePick = e.target.value; }));
    body.querySelector("#inp-mapping")?.addEventListener("change", e => commitBlockEdit(() => { sim.inputSource.mapping = e.target.value; }));
    body.querySelector("#inp-spawn-downstream")?.addEventListener("click", () => createChainedSimulationFromActive());
  }

  /* === Кодовый редактор Python + номера строк + обратный мост в Блоки === */
  function updateCodeGutter() {
    const ta = document.getElementById("sim-code-editor");
    const gutter = document.getElementById("code-gutter");
    if (!ta || !gutter) return;
    const count = Math.max(1, ta.value.split("\n").length);
    let nums = "";
    for (let i = 1; i <= count; i++) nums += `${i}\n`;
    gutter.textContent = nums;
    gutter.scrollTop = ta.scrollTop;
  }

  function renderCodeEditor() {
    const sim = getActiveSim();
    const ta = document.getElementById("sim-code-editor");
    if (!sim || !ta) return;
    if (document.activeElement !== ta) {
      ta.value = sim.pythonCode || S.transpileToPython(sim, sims);
    }
    updateCodeGutter();
  }

  function applyPythonCodeToActiveSim(codeStr, opts = {}) {
    const sim = getActiveSim();
    if (!sim) return false;
    sim.pythonCode = String(codeStr || "");
    const patch = S.parsePythonToSimPatch(sim.pythonCode);
    if (patch.model) sim.model = patch.model;
    if (patch.paradigm) sim.paradigm = patch.paradigm;
    if (patch.width) sim.width = patch.width;
    if (patch.height) sim.height = patch.height;
    if (patch.steps) sim.steps = patch.steps;
    if (patch.params && Object.keys(patch.params).length) {
      sim.params = { ...sim.params, ...patch.params };
    }
    sim.customCodeLines = patch.customCodeLines || [];
    sim.customStartGrid = null;
    saveWorkspace();

    const val = S.validateSimulation(sim, sim.pythonCode);
    renderValidationBar(val);
    if (!opts.skipRun && val.valid) {
      runActiveSimulation({ silent: Boolean(opts.silent) });
    } else {
      renderAll();
    }
    return val.valid;
  }

  function renderValidationBar(valOverride = null) {
    const bar = document.getElementById("studio-validation-bar");
    const sim = getActiveSim();
    if (!bar || !sim) return;
    const val = valOverride || S.validateSimulation(sim, sim.pythonCode);

    bar.classList.remove("is-ok", "is-warn", "is-err");
    if (val.errors.length) {
      bar.classList.add("is-err");
      bar.innerHTML = val.errors.map(e => `<div>✖ ${esc(e)}</div>`).join("") +
        `<div class="val-row"><span>Исправьте перед запуском</span><button type="button" class="flat-btn xs" id="val-ai-fix">✨ Исправить с AI</button></div>`;
    } else if (val.warnings.length) {
      bar.classList.add("is-warn");
      bar.innerHTML = val.warnings.map(w => `<div>⚠ ${esc(w)}</div>`).join("") +
        `<div class="val-row"><span>Можно запускать</span><button type="button" class="flat-btn xs" id="val-ai-fix">✨ Оптимизировать с AI</button></div>`;
    } else {
      bar.classList.add("is-ok");
      bar.innerHTML = `<div>✓ Валидация пройдена · scs_sim (${esc(sim.paradigm || getModelMeta(sim.model).paradigm)}) готов к запуску</div>`;
    }

    bar.querySelector("#val-ai-fix")?.addEventListener("click", () => {
      switchStudioMode("ai");
      const issues = [...val.errors, ...val.warnings].join("; ");
      sendAiPrompt(`Исправь или оптимизируй текущую симуляцию по замечаниям: ${issues}`);
    });
  }

  function switchStudioMode(mode) {
    studioMode = mode;
    document.querySelectorAll("#studio-mode-switch .seg-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.studioMode === mode);
    });
    document.getElementById("studio-pane-blocks")?.classList.toggle("hidden", mode !== "blocks");
    document.getElementById("studio-pane-code")?.classList.toggle("hidden", mode !== "code");
    document.getElementById("studio-pane-ai")?.classList.toggle("hidden", mode !== "ai");
    if (mode === "code") renderCodeEditor();
    if (mode === "blocks") renderBlocksEditor();
    saveWorkspace();
  }

  /* === AI-ассистент Gemini === */
  async function sendAiPrompt(promptText) {
    const list = document.getElementById("sim-ai-messages");
    const input = document.getElementById("sim-ai-input");
    const sendBtn = document.getElementById("sim-ai-send");
    const sim = getActiveSim();
    const text = String(promptText || "").trim();
    if (!text || !list || !sim) return;

    const uDiv = document.createElement("div");
    uDiv.className = "ai-msg user";
    uDiv.textContent = text;
    list.appendChild(uDiv);

    const aDiv = document.createElement("div");
    aDiv.className = "ai-msg assistant";
    aDiv.textContent = "Генерирую код scs_sim...";
    list.appendChild(aDiv);
    list.scrollTop = list.scrollHeight;

    if (input) { input.value = ""; input.disabled = true; }
    if (sendBtn) sendBtn.disabled = true;

    try {
      const val = S.validateSimulation(sim, sim.pythonCode);
      const { reply } = await S.askAiAssistant(text, sim.pythonCode || S.transpileToPython(sim, sims), val, aiHistory);
      const extracted = S.extractPythonCodeBlock(reply);

      aDiv.innerHTML = esc(reply)
        .replace(/```(?:python|py)?\n?([\s\S]*?)```/gi, (_, code) => `<pre>${code}</pre>`)
        .replace(/\n/g, "<br>");

      if (extracted) {
        const acts = document.createElement("div");
        acts.className = "ai-msg-actions";
        const btnApply = document.createElement("button");
        btnApply.type = "button";
        btnApply.className = "flat-btn sm primary";
        btnApply.textContent = "✓ Применить код → Блоки и запустить";
        btnApply.addEventListener("click", () => {
          const ta = document.getElementById("sim-code-editor");
          if (ta) ta.value = extracted;
          applyPythonCodeToActiveSim(extracted, { skipRun: false });
          switchStudioMode("blocks");
          showToast("Код AI применён, блоки собраны, симуляция запущена");
        });
        acts.appendChild(btnApply);
        aDiv.appendChild(acts);
      }

      aiHistory.push({ role: "user", text });
      aiHistory.push({ role: "model", text: reply });
    } catch (err) {
      aDiv.textContent = `Не удалось связаться с AI: ${err.message}`;
    } finally {
      if (input) { input.disabled = false; input.focus(); }
      if (sendBtn) sendBtn.disabled = false;
      list.scrollTop = list.scrollHeight;
    }
  }

  /* === Библиотека шаблонов === */
  function openTemplatesModal() {
    const grid = document.getElementById("templates-grid");
    if (grid) {
      grid.innerHTML = S.TEMPLATES.map(t => `
        <button type="button" class="tpl-card" data-tpl-id="${esc(t.id)}">
          <div class="tpl-card-head">
            <span class="tpl-card-title">${esc(t.title)}</span>
            <span class="tpl-card-badge">${esc(t.badge)}</span>
          </div>
          <div class="tpl-card-desc">${esc(t.desc)}</div>
        </button>
      `).join("");
      grid.querySelectorAll("[data-tpl-id]").forEach(btn => {
        btn.addEventListener("click", () => {
          applyTemplate(btn.dataset.tplId);
          document.getElementById("templates-modal")?.classList.add("hidden");
        });
      });
    }
    document.getElementById("templates-modal")?.classList.remove("hidden");
  }

  function applyTemplate(tplId) {
    const tpl = S.TEMPLATES.find(t => t.id === tplId);
    if (!tpl) return;
    stopPlayback();

    if (tpl.isChainPreset) {
      const s1 = createDefaultSim({
        name: "Игра в жизнь (цепочка)",
        model: "life", paradigm: "step", width: 44, height: 30, steps: 90,
        params: { pattern: "glider-gun", rule: "B3/S23" }
      });
      const s2 = createDefaultSim({
        name: "Диффузия ← Жизнь",
        model: "diffusion", paradigm: "step", width: 44, height: 30, steps: 45,
        inputSource: { mode: "chain", sourceSimId: s1.id, framePick: "final", mapping: "grid" }
      });
      const s3 = createDefaultSim({
        name: "Кластеры ← Диффузия",
        model: "clusters", paradigm: "step", width: 44, height: 30, steps: 3,
        inputSource: { mode: "chain", sourceSimId: s2.id, framePick: "final", mapping: "grid" }
      });
      sims.push(s1, s2, s3);
      sims.forEach(s => { s.pythonCode = S.transpileToPython(s, sims); });
      activeSimId = s2.id;
      saveWorkspace();
      runEntireChain();
      showToast("Создана 3-звенная цепочка симуляций");
      return;
    }

    const sim = createDefaultSim(JSON.parse(JSON.stringify(tpl.config)));
    sims.push(sim);
    activeSimId = sim.id;
    saveWorkspace();
    runActiveSimulation({ silent: false });
  }

  /* === CRUD симуляций === */
  function selectSimulation(id) {
    if (!sims.some(s => s.id === id)) return;
    stopPlayback();
    activeSimId = id;
    if (!outputs.has(id)) computeWithUpstream(getSimById(id));
    currentFrameIdx = 0;
    saveWorkspace();
    renderAll();
  }

  function addNewSimulation(overrides = {}) {
    stopPlayback();
    const sim = createDefaultSim(overrides);
    sims.push(sim);
    activeSimId = sim.id;
    computeWithUpstream(sim);
    currentFrameIdx = 0;
    saveWorkspace();
    renderAll();
    showToast(`Создана симуляция «${sim.name}»`);
    return sim;
  }

  function createChainedSimulationFromActive() {
    const parent = getActiveSim();
    if (!parent) return;
    if (!outputs.has(parent.id)) computeWithUpstream(parent);
    const suggestedModel = parent.model === "life" ? "diffusion"
      : (parent.model === "diffusion" ? "clusters"
      : (parent.model === "hotelling" ? "salop" : "hotelling"));
    const nextMeta = getModelMeta(suggestedModel);
    addNewSimulation({
      name: `${nextMeta.shortName} ← ${parent.name}`,
      model: suggestedModel,
      paradigm: nextMeta.paradigm,
      width: parent.width,
      height: parent.height,
      steps: suggestedModel === "clusters" ? 3 : 60,
      inputSource: {
        mode: "chain",
        sourceSimId: parent.id,
        framePick: "final",
        frameStep: 0,
        mapping: "grid"
      }
    });
    showToast(`Вывод «${parent.name}» подключён на вход новой симуляции`);
  }

  function duplicateSimulation(id) {
    const src = getSimById(id);
    if (!src) return;
    const copy = createDefaultSim({
      ...JSON.parse(JSON.stringify(src)),
      id: makeId("sim"),
      name: `${src.name} (копия)`
    });
    sims.push(copy);
    activeSimId = copy.id;
    computeWithUpstream(copy);
    saveWorkspace();
    renderAll();
  }

  function deleteSimulation(id) {
    if (sims.length <= 1) return showToast("Должна остаться хотя бы одна симуляция");
    stopPlayback();
    sims = sims.filter(s => s.id !== id);
    outputs.delete(id);
    sims.forEach(s => {
      if (s.inputSource?.sourceSimId === id) {
        s.inputSource.mode = "preset";
        s.inputSource.sourceSimId = "";
        syncBlocksToCode(s);
      }
    });
    if (activeSimId === id) activeSimId = sims[0].id;
    saveWorkspace();
    renderAll();
  }

  /* === Умная деградация и режимы отображения === */
  function applyViewModes() {
    const sim = getActiveSim();
    const out = outputs.get(activeSimId);
    const isDegraded = Boolean(out && out.render_mode === "text_only" && !forceVisualForId.has(activeSimId));
    const effectiveMode = isDegraded ? "text" : outputMode;

    const banner = document.getElementById("degradation-banner");
    const bannerTxt = document.getElementById("degradation-text");
    if (banner && bannerTxt) {
      if (isDegraded && out?.warning) {
        bannerTxt.textContent = `⚠ ${out.warning}`;
        banner.classList.remove("hidden");
      } else {
        banner.classList.add("hidden");
      }
    }

    const splitEl = document.getElementById("sim-stage-split");
    const animPane = document.getElementById("sim-anim-pane");
    const reportPane = document.getElementById("sim-report-pane");
    const visSwitch = document.getElementById("visual-style-switch");

    document.querySelectorAll("#output-mode-switch .seg-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.outMode === effectiveMode);
    });
    document.querySelectorAll("#visual-style-switch .seg-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.visStyle === visualStyle);
    });

    const isStep = (out?.paradigm || sim?.paradigm || "step") === "step";
    visSwitch?.classList.toggle("hidden", effectiveMode === "text" || !isStep);

    if (effectiveMode === "text") {
      stopPlayback();
      animPane?.classList.add("hidden");
      reportPane?.classList.remove("hidden");
      splitEl?.classList.remove("is-split");
    } else if (effectiveMode === "split") {
      animPane?.classList.remove("hidden");
      reportPane?.classList.remove("hidden");
      splitEl?.classList.add("is-split");
    } else {
      animPane?.classList.remove("hidden");
      reportPane?.classList.add("hidden");
      splitEl?.classList.remove("is-split");
    }
    return effectiveMode;
  }

  function renderToolbarHeader() {
    const sim = getActiveSim();
    if (!sim) return;
    const nameInp = document.getElementById("sim-name-input");
    if (nameInp && document.activeElement !== nameInp) nameInp.value = sim.name || "";
    const meta = getModelMeta(sim.model);
    const modelBadge = document.getElementById("sim-model-badge");
    const paraBadge = document.getElementById("sim-paradigm-badge");
    if (modelBadge) modelBadge.textContent = meta.name;
    if (paraBadge) paraBadge.textContent = sim.paradigm || meta.paradigm;

    const linkBadge = document.getElementById("sim-link-badge");
    const upSim = sim.inputSource?.mode === "chain" && sim.inputSource.sourceSimId ? getSimById(sim.inputSource.sourceSimId) : null;
    if (linkBadge) {
      if (upSim) { linkBadge.textContent = `← ${upSim.name}`; linkBadge.classList.remove("hidden"); }
      else linkBadge.classList.add("hidden");
    }
  }

  function renderAll() {
    const effectiveMode = applyViewModes();
    renderTabsAndSidebar();
    renderToolbarHeader();
    renderBlocksEditor();
    renderCodeEditor();
    renderValidationBar();
    if (effectiveMode !== "text") renderCurrentFrameOnly();
    if (effectiveMode !== "animation") renderReportPanel();
  }

  /* === Рисование мышью на Canvas (только для step-моделей) === */
  function bindCanvasDrawing() {
    const canvas = document.getElementById("sim-canvas");
    if (!canvas) return;
    let painting = false;
    let paintVal = 1;

    const getCellAtEvent = (e) => {
      const sim = getActiveSim();
      const out = outputs.get(activeSimId);
      if (!sim || !out || out.paradigm !== "step") return null;
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor(((e.clientX - rect.left) / rect.width) * out.width);
      const y = Math.floor(((e.clientY - rect.top) / rect.height) * out.height);
      if (x < 0 || x >= out.width || y < 0 || y >= out.height) return null;
      return { x, y, idx: y * out.width + x, sim, out };
    };

    const ensureEditableGrid = (sim, out) => {
      if (!Array.isArray(sim.customStartGrid) || sim.customStartGrid.length !== sim.width * sim.height) {
        sim.customStartGrid = Array.from(out.frames[currentFrameIdx] || out.frames[0]);
      }
      if (sim.inputSource.mode === "chain") sim.inputSource.mode = "preset";
    };

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const hit = getCellAtEvent(e);
      if (!hit) return;
      stopPlayback();
      ensureEditableGrid(hit.sim, hit.out);
      const curV = hit.sim.customStartGrid[hit.idx] || 0;
      paintVal = curV > 0.25 ? 0 : (hit.sim.model === "forest" ? 2 : 1);
      hit.sim.customStartGrid[hit.idx] = paintVal;
      hit.out.frames[0][hit.idx] = paintVal;
      currentFrameIdx = 0;
      painting = true;
      renderStepCanvas(canvas, hit.out, 0);
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!painting) return;
      const hit = getCellAtEvent(e);
      if (!hit || hit.sim.customStartGrid[hit.idx] === paintVal) return;
      hit.sim.customStartGrid[hit.idx] = paintVal;
      hit.out.frames[0][hit.idx] = paintVal;
      renderStepCanvas(canvas, hit.out, 0);
    });

    window.addEventListener("pointerup", () => {
      if (!painting) return;
      painting = false;
      saveWorkspace();
      runActiveSimulation({ silent: true });
    });
  }

  function downloadText(content, filename, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 300);
  }

  function init() {
    document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light");
    loadWorkspace();

    const fpsSlider = document.getElementById("fps-slider");
    const fpsVal = document.getElementById("fps-val");
    if (fpsSlider) fpsSlider.value = String(fps);
    if (fpsVal) fpsVal.textContent = String(fps);

    const pyPre = document.getElementById("python-contract-code");
    if (pyPre) pyPre.textContent = E.PYTHON_CONTRACT_SNIPPET;

    // Шапка
    document.getElementById("btn-open-templates")?.addEventListener("click", openTemplatesModal);
    document.getElementById("btn-run-active")?.addEventListener("click", () => runActiveSimulation({ silent: false }));
    document.getElementById("btn-run-chain")?.addEventListener("click", () => runEntireChain());
    document.getElementById("btn-add-sim")?.addEventListener("click", () => addNewSimulation());
    document.getElementById("btn-theme-toggle")?.addEventListener("click", () => {
      const nextLight = !document.body.classList.contains("light");
      document.body.classList.toggle("light", nextLight);
      localStorage.setItem("scs-theme", nextLight ? "light" : "dark");
    });
    document.getElementById("btn-python-contract")?.addEventListener("click", () => document.getElementById("python-modal")?.classList.remove("hidden"));
    document.getElementById("btn-copy-python")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(E.PYTHON_CONTRACT_SNIPPET); showToast("Код скопирован"); } catch {}
    });
    document.querySelectorAll("[data-close-modal]").forEach(btn => btn.addEventListener("click", () => document.getElementById(btn.dataset.closeModal)?.classList.add("hidden")));
    document.querySelectorAll(".modal-backdrop").forEach(bd => bd.addEventListener("click", (e) => { if (e.target === bd) bd.classList.add("hidden"); }));

    // Принудительный показ графики при деградации text_only
    document.getElementById("btn-force-visual")?.addEventListener("click", () => {
      forceVisualForId.add(activeSimId);
      renderAll();
    });

    // Экспорт / Импорт проекта
    document.getElementById("btn-export-workspace")?.addEventListener("click", () => {
      downloadText(JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), sims }, null, 2), "scs-simulations.json", "application/json;charset=utf-8");
      showToast("Проект симуляций экспортирован в JSON");
    });
    document.getElementById("btn-import-workspace")?.addEventListener("click", () => document.getElementById("sim-import-input")?.click());
    document.getElementById("sim-import-input")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(String(r.result || "{}"));
          if (!parsed?.sims?.length) return showToast("Файл не содержит список симуляций");
          stopPlayback();
          sims = parsed.sims.map(s => createDefaultSim(s));
          outputs.clear();
          activeSimId = sims[0].id;
          runEntireChain();
          saveWorkspace();
          showToast(`Импортировано симуляций: ${sims.length}`);
        } catch (err) { showToast(`Ошибка импорта: ${err.message}`); }
      };
      r.readAsText(f, "utf-8");
      e.target.value = "";
    });

    // Название симуляции
    document.getElementById("sim-name-input")?.addEventListener("input", (e) => {
      const sim = getActiveSim();
      if (!sim) return;
      sim.name = e.target.value;
      saveWorkspace();
      renderTabsAndSidebar();
    });

    // Переключатели режимов вывода и студии
    document.querySelectorAll("#output-mode-switch .seg-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        outputMode = btn.dataset.outMode;
        if (outputMode !== "text") forceVisualForId.add(activeSimId);
        saveWorkspace();
        renderAll();
      });
    });
    document.querySelectorAll("#visual-style-switch .seg-btn").forEach(btn => {
      btn.addEventListener("click", () => { visualStyle = btn.dataset.visStyle; saveWorkspace(); applyViewModes(); renderCurrentFrameOnly(); });
    });
    document.querySelectorAll("#report-tab-switch .seg-btn").forEach(btn => {
      btn.addEventListener("click", () => { reportTab = btn.dataset.repTab; renderReportPanel(); });
    });
    document.querySelectorAll("#studio-mode-switch .seg-btn").forEach(btn => {
      btn.addEventListener("click", () => switchStudioMode(btn.dataset.studioMode));
    });

    // Редактор Python-кода (живая валидация + Tab + обратный мост → Блоки)
    const codeTa = document.getElementById("sim-code-editor");
    if (codeTa) {
      codeTa.addEventListener("scroll", () => {
        const g = document.getElementById("code-gutter");
        if (g) g.scrollTop = codeTa.scrollTop;
      });
      codeTa.addEventListener("input", () => {
        updateCodeGutter();
        const sim = getActiveSim();
        if (!sim) return;
        sim.pythonCode = codeTa.value;
        const patch = S.parsePythonToSimPatch(codeTa.value);
        const tempSim = { ...sim, ...patch, params: { ...sim.params, ...(patch.params || {}) } };
        renderValidationBar(S.validateSimulation(tempSim, codeTa.value));
      });
      codeTa.addEventListener("keydown", (e) => {
        if (e.key === "Tab") {
          e.preventDefault();
          const s = codeTa.selectionStart, end = codeTa.selectionEnd;
          codeTa.setRangeText("    ", s, end, "end");
          updateCodeGutter();
        }
      });
    }
    document.getElementById("btn-code-to-blocks")?.addEventListener("click", () => {
      if (!codeTa) return;
      applyPythonCodeToActiveSim(codeTa.value, { skipRun: true });
      switchStudioMode("blocks");
      showToast("Python-код разобран в визуальные блоки");
    });
    document.getElementById("btn-code-run")?.addEventListener("click", () => {
      if (!codeTa) return;
      const ok = applyPythonCodeToActiveSim(codeTa.value, { skipRun: false });
      if (ok) showToast("Python-код (scs_sim) выполнен и синхронизирован с блоками");
    });

    // AI-ассистент
    document.querySelectorAll("#ai-quick-prompts [data-ai-prompt]").forEach(btn => {
      btn.addEventListener("click", () => sendAiPrompt(btn.dataset.aiPrompt));
    });
    document.getElementById("sim-ai-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      sendAiPrompt(document.getElementById("sim-ai-input")?.value || "");
    });

    // Плеер анимации
    document.getElementById("btn-play-pause")?.addEventListener("click", togglePlayback);
    document.getElementById("btn-step-prev")?.addEventListener("click", () => { stopPlayback(); currentFrameIdx = Math.max(0, currentFrameIdx - 1); renderCurrentFrameOnly(); });
    document.getElementById("btn-step-next")?.addEventListener("click", () => {
      stopPlayback();
      const out = outputs.get(activeSimId);
      if (out) { currentFrameIdx = Math.min(out.frames.length - 1, currentFrameIdx + 1); renderCurrentFrameOnly(); }
    });
    document.getElementById("btn-step-reset")?.addEventListener("click", () => { stopPlayback(); currentFrameIdx = 0; renderCurrentFrameOnly(); });
    document.getElementById("frame-scrubber")?.addEventListener("input", e => { stopPlayback(); currentFrameIdx = Number(e.target.value) || 0; renderCurrentFrameOnly(); });
    fpsSlider?.addEventListener("input", (e) => {
      fps = Math.max(1, Math.min(30, Number(e.target.value) || 12));
      if (fpsVal) fpsVal.textContent = String(fps);
      saveWorkspace();
      if (playing) startPlayback();
    });
    document.getElementById("btn-clear-grid")?.addEventListener("click", () => {
      const sim = getActiveSim();
      if (!sim || sim.paradigm !== "step") return;
      stopPlayback();
      sim.inputSource.mode = "preset";
      sim.params.pattern = "empty";
      sim.customStartGrid = new Array(sim.width * sim.height).fill(0);
      syncBlocksToCode(sim);
      saveWorkspace();
      runActiveSimulation({ silent: true });
      showToast("Поле очищено — нарисуйте клетки мышью");
    });

    // Отчёт
    document.getElementById("btn-copy-report")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(document.getElementById("sim-report-pre")?.textContent || ""); showToast("Отчёт скопирован"); } catch {}
    });
    document.getElementById("btn-download-txt")?.addEventListener("click", () => {
      const sim = getActiveSim();
      const safe = String(sim?.name || "simulation").replace(/[\\/:*?"<>|]+/g, "_");
      downloadText(document.getElementById("sim-report-pre")?.textContent || "", `${safe}.${reportTab === "json" ? "json" : "txt"}`);
    });
    document.getElementById("btn-create-chained")?.addEventListener("click", () => createChainedSimulationFromActive());

    // Горячие клавиши
    document.addEventListener("keydown", (e) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      const isTyping = tag === "input" || tag === "textarea" || tag === "select";
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (studioMode === "code" && codeTa) applyPythonCodeToActiveSim(codeTa.value, { skipRun: false });
        else runActiveSimulation({ silent: false });
        return;
      }
      if (isTyping) return;
      if (e.code === "Space" && outputMode !== "text") {
        const out = outputs.get(activeSimId);
        if (out?.paradigm === "step") { e.preventDefault(); togglePlayback(); }
      }
    });

    bindCanvasDrawing();
    window.addEventListener("resize", () => {
      if (outputMode !== "text") renderCurrentFrameOnly();
    });

    switchStudioMode(studioMode);
    runEntireChain();
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
