/* SCS Platform — Интерфейс страницы симуляций (несколько симуляций, цепочки Вывод → Вход, Анимация Canvas/ASCII, Текстовый итог) */
(function (global) {
  const E = global.SCSSimsEngine;
  const STORAGE_KEY = "scs-simulations-workspace-v1";

  let sims = [];
  let activeSimId = null;
  let outputs = new Map(); // simId -> run output (with frames)
  let outputMode = "animation"; // "animation" | "text" | "split"
  let visualStyle = "canvas";   // "canvas" | "ascii"
  let reportTab = "summary";    // "summary" | "ascii" | "json"

  let currentFrameIdx = 0;
  let playing = false;
  let playTimer = null;
  let fps = 12;
  let toastTimer = null;
  let simCounter = 1;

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
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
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
    return {
      id: makeId("sim"),
      name: overrides.name || `${meta.name} #${idx}`,
      model,
      width: overrides.width || 44,
      height: overrides.height || 30,
      steps: overrides.steps || (model === "clusters" ? 3 : 120),
      params: {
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
        ...(overrides.params || {})
      },
      inputSource: {
        mode: "preset", // "preset" | "chain"
        sourceSimId: "",
        framePick: "final", // "final" | "peak" | "custom"
        frameStep: 0,
        mapping: "grid", // "grid" | "density" | "invert" | "or" | "xor"
        ...(overrides.inputSource || {})
      },
      customStartGrid: overrides.customStartGrid || null
    };
  }

  function saveWorkspace() {
    try {
      const payload = {
        version: 1,
        activeSimId,
        outputMode,
        visualStyle,
        fps,
        simCounter,
        sims: sims.map(s => ({
          ...s,
          // Не засоряем localStorage огромными кастомными сетками, если они пусты
          customStartGrid: Array.isArray(s.customStartGrid) ? s.customStartGrid : null
        }))
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }

  function loadWorkspace() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (raw && Array.isArray(raw.sims) && raw.sims.length) {
        sims = raw.sims.map(s => createDefaultSim({
          ...s,
          params: s.params || {},
          inputSource: s.inputSource || {}
        }));
        // Сохраняем оригинальные ID (для связей в цепочках!)
        raw.sims.forEach((orig, i) => {
          if (orig.id) sims[i].id = orig.id;
          if (orig.name) sims[i].name = orig.name;
        });
        activeSimId = sims.some(s => s.id === raw.activeSimId) ? raw.activeSimId : sims[0].id;
        if (["animation", "text", "split"].includes(raw.outputMode)) outputMode = raw.outputMode;
        if (["canvas", "ascii"].includes(raw.visualStyle)) visualStyle = raw.visualStyle;
        if (Number.isFinite(Number(raw.fps))) fps = Math.max(1, Math.min(30, Number(raw.fps)));
        simCounter = Math.max(sims.length + 1, Number(raw.simCounter) || sims.length + 1);
        return;
      }
    } catch {}

    // Стартовая конфигурация по умолчанию — Игра в жизнь
    const starter = createDefaultSim({
      name: "Игра в жизнь #1",
      model: "life",
      width: 44,
      height: 30,
      steps: 120,
      params: { pattern: "glider-gun", rule: "B3/S23", wrap: true, density: 28, seed: 42 }
    });
    sims = [starter];
    activeSimId = starter.id;
  }

  /* === Запуск одной симуляции (с автоподтягиванием входа) или всей цепочки === */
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

    // Если активная симуляция зависит от другой, убеждаемся, что родитель уже рассчитан
    const res = computeWithUpstream(sim);
    // Пересчитываем зависимые вниз по цепочке, чтобы их данные тоже были актуальны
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
      const extra = downstreamUpdated > 0 ? ` · обновлено звеньев цепочки: ${downstreamUpdated}` : "";
      showToast(`Рассчитано: ${sim.name} (${res.stats.stepsRun} шагов за ${res.stats.elapsedMs} мс${extra})`);
    }
    if (opts.autoPlay && outputMode !== "text" && res && res.frames.length > 1) {
      startPlayback();
    }
    return res;
  }

  function runEntireChain() {
    stopPlayback();
    const ordered = E.topologicalOrder(sims);
    let totalSteps = 0;
    for (const sim of ordered) {
      let upstreamOut = null;
      if (sim.inputSource?.mode === "chain" && sim.inputSource.sourceSimId) {
        upstreamOut = outputs.get(sim.inputSource.sourceSimId) || null;
      }
      const res = E.runSimulationLocal(sim, upstreamOut);
      outputs.set(sim.id, res);
      totalSteps += res.stats.stepsRun;
    }
    const activeOut = outputs.get(activeSimId);
    currentFrameIdx = outputMode === "text" ? Math.max(0, (activeOut?.frames?.length || 1) - 1) : 0;
    renderAll();
    showToast(`Цепочка выполнена: ${ordered.length} симуляц., всего ${totalSteps} шагов`);
  }

  /* === Воспроизведение анимации === */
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
    if (!btn) return;
    btn.textContent = playing ? "⏸ Пауза" : "▶ Пуск";
  }

  /* === Отрисовка кадра на Canvas 2D и в ASCII-консоли === */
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

  const CLUSTER_PALETTE = [
    "#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#fb7185",
    "#60a5fa", "#f472b6", "#2dd4bf", "#facc15", "#c084fc"
  ];

  function renderFrameCanvas(out, frameIdx) {
    const canvas = document.getElementById("sim-canvas");
    if (!canvas || !out) return;
    const grid = out.frames[frameIdx] || out.finalGrid;
    const prevGrid = frameIdx > 0 ? out.frames[frameIdx - 1] : null;
    const w = out.width;
    const h = out.height;

    const vp = document.getElementById("viewport-box");
    const maxW = Math.max(320, (vp?.clientWidth || 640) - 34);
    const maxH = Math.max(220, (vp?.clientHeight || 420) - 34);
    const cellSize = Math.max(4, Math.min(22, Math.floor(Math.min(maxW / w, maxH / h))));

    const cw = w * cellSize;
    const ch = h * cellSize;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    canvas.dataset.cellSize = String(cellSize);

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
          if (v > 0.5) {
            const isNew = prevGrid && (prevGrid[idx] || 0) <= 0.5;
            fill = isNew ? "#38bdf8" : "#818cf8";
          }
        } else if (out.model === "forest") {
          if (v === 2) fill = "#f97316";
          else if (v === 1) fill = "#22c55e";
        } else if (out.model === "diffusion") {
          if (v > 0.03) fill = heatmapColor(v);
        } else {
          if (v > 0) fill = CLUSTER_PALETTE[(Math.round(v) - 1) % CLUSTER_PALETTE.length];
        }
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fillRect(x * cellSize + pad, y * cellSize + pad, cellSize - pad, cellSize - pad);
        }
      }
    }

    // Тонкая сетка, если клетки достаточно крупные
    if (cellSize >= 8) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.09)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x++) {
        ctx.moveTo(x * cellSize + 0.5, 0);
        ctx.lineTo(x * cellSize + 0.5, ch);
      }
      for (let y = 0; y <= h; y++) {
        ctx.moveTo(0, y * cellSize + 0.5);
        ctx.lineTo(cw, y * cellSize + 0.5);
      }
      ctx.stroke();
    }
  }

  function renderSparkline(out, activeStep) {
    const canvas = document.getElementById("sim-chart-canvas");
    if (!canvas || !out || !out.metricSeries?.length) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(240, canvas.clientWidth || 560);
    const cssH = 76;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, cssW, cssH);
    const series = out.metricSeries;
    const maxV = Math.max(1, ...series);
    const padL = 6, padR = 6, padT = 8, padB = 10;
    const plotW = cssW - padL - padR;
    const plotH = cssH - padT - padB;

    // Заливка под кривой
    ctx.beginPath();
    for (let i = 0; i < series.length; i++) {
      const px = padL + (series.length === 1 ? 0 : (i / (series.length - 1)) * plotW);
      const py = padT + plotH - (series[i] / maxV) * plotH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "#818cf8";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.lineTo(padL, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = "rgba(99, 102, 241, 0.16)";
    ctx.fill();

    // Линия текущего кадра
    const curX = padL + (series.length <= 1 ? 0 : (activeStep / (series.length - 1)) * plotW);
    ctx.beginPath();
    ctx.moveTo(curX, padT - 2);
    ctx.lineTo(curX, padT + plotH + 2);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const meta = getModelMeta(out.model);
    const titleEl = document.getElementById("sparkline-title");
    const metaEl = document.getElementById("sparkline-meta");
    if (titleEl) titleEl.textContent = `Динамика: ${meta.metricLabel}`;
    if (metaEl) metaEl.textContent = `Шаг ${activeStep}: ${series[activeStep] ?? 0} · Пик: ${out.stats.peakValue} (шаг ${out.stats.peakStep})`;
  }

  function renderCurrentFrameOnly() {
    const out = outputs.get(activeSimId);
    if (!out) return;
    const maxIdx = Math.max(0, out.frames.length - 1);
    currentFrameIdx = Math.max(0, Math.min(maxIdx, currentFrameIdx));

    const readout = document.getElementById("step-readout");
    const scrubber = document.getElementById("frame-scrubber");
    if (readout) readout.textContent = `Шаг ${currentFrameIdx} / ${maxIdx}`;
    if (scrubber) {
      scrubber.max = String(maxIdx);
      scrubber.value = String(currentFrameIdx);
    }

    const canvas = document.getElementById("sim-canvas");
    const ascii = document.getElementById("sim-ascii");
    const hint = document.getElementById("viewport-hint");
    if (visualStyle === "ascii") {
      canvas?.classList.add("hidden");
      ascii?.classList.remove("hidden");
      hint?.classList.add("hidden");
      if (ascii) ascii.textContent = E.frameToAscii(out.frames[currentFrameIdx], out.width, out.height, out.model);
    } else {
      canvas?.classList.remove("hidden");
      ascii?.classList.add("hidden");
      hint?.classList.remove("hidden");
      renderFrameCanvas(out, currentFrameIdx);
    }

    const curVal = out.metricSeries[currentFrameIdx] ?? 0;
    const curSec = out.secondarySeries[currentFrameIdx] ?? 0;
    const densPct = out.model === "diffusion"
      ? `${curVal}%`
      : `${((curVal / out.stats.totalCells) * 100).toFixed(1)}%`;

    const kpiRow = document.getElementById("sim-kpi-row");
    if (kpiRow) {
      const meta = getModelMeta(out.model);
      kpiRow.innerHTML = `
        <div class="kpi-card"><div class="kpi-lbl">${esc(meta.metricLabel)}</div><div class="kpi-val">${curVal}</div></div>
        <div class="kpi-card"><div class="kpi-lbl">${out.model === "forest" ? "Очагов огня" : "Заполнение"}</div><div class="kpi-val">${out.model === "forest" ? curSec : densPct}</div></div>
        <div class="kpi-card"><div class="kpi-lbl">Пик</div><div class="kpi-val">${out.stats.peakValue} <span class="muted">(#${out.stats.peakStep})</span></div></div>
        <div class="kpi-card"><div class="kpi-lbl">Сетка / Время</div><div class="kpi-val">${out.width}×${out.height} <span class="muted">${out.stats.elapsedMs}мс</span></div></div>
      `;
    }
    renderSparkline(out, currentFrameIdx);
  }

  /* === Панель текстового итога === */
  function buildCompactJsonOutput(out) {
    return JSON.stringify({
      simulationId: out.simulationId,
      name: out.name,
      model: out.model,
      width: out.width,
      height: out.height,
      upstream: out.upstreamRef,
      stats: out.stats,
      metricSeriesSample: out.metricSeries.filter((_, i, a) => i === 0 || i === a.length - 1 || i % Math.max(1, Math.floor(a.length / 12)) === 0),
      asciiFinalPreview: out.asciiFinal.split("\n").slice(0, 12)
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
      kpiGrid.innerHTML = `
        <div class="kpi-card"><div class="kpi-lbl">Шагов</div><div class="kpi-val">${out.stats.stepsRun}</div></div>
        <div class="kpi-card"><div class="kpi-lbl">Итог. активных</div><div class="kpi-val">${out.stats.finalActive} (${out.stats.finalDensityPct}%)</div></div>
        <div class="kpi-card"><div class="kpi-lbl">Пик (шаг #${out.stats.peakStep})</div><div class="kpi-val">${out.stats.peakValue}</div></div>
        <div class="kpi-card"><div class="kpi-lbl">Кластеров</div><div class="kpi-val">${out.stats.clustersCount}</div></div>
      `;
    }

    if (reportTab === "ascii") {
      pre.textContent = `Финальный кадр (шаг ${out.stats.stepsRun}, ${out.width}×${out.height}):\n\n${out.asciiFinal}`;
    } else if (reportTab === "json") {
      pre.textContent = buildCompactJsonOutput(out);
    } else {
      pre.textContent = out.summaryText;
    }
  }

  /* === Вкладки, левая панель и граф цепочки === */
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
            ${linked ? `<span class="sim-tab-chain-dot" title="Получает вход из другой симуляции"></span>` : ""}
            <span>${esc(s.name)}</span>
            ${sims.length > 1 ? `<span class="sim-tab-close" data-close-sim="${esc(s.id)}" title="Удалить симуляцию">×</span>` : ""}
          </button>
        `;
      }).join("") + `<button type="button" class="sim-tab-add" id="btn-tab-add-sim" title="Создать новую симуляцию">+</button>`;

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
              <span>${esc(meta.shortName)} · ${s.width}×${s.height}</span>
              <span>${out ? `${out.stats.stepsRun} ш.` : "не запущена"}</span>
            </div>
            ${upSim ? `<div class="sim-card-link">← Вход из: ${esc(upSim.name)}</div>` : ""}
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
      box.innerHTML = `<div class="pipe-empty">Пока нет связанных симуляций. Создайте вторую симуляцию и выберите в «Входные данные» вывод первой (или нажмите <b>«+ Использовать как вход →»</b>).</div>`;
      return;
    }

    // Строим цепочки от корней к листьям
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
      const nextPath = [...path, node];
      const kids = childrenMap.get(node.id) || [];
      if (!kids.length) chains.push(nextPath);
      else kids.forEach(k => walk(k, nextPath));
    };
    roots.forEach(r => walk(r, []));

    box.innerHTML = chains.map(chain => `
      <div class="pipe-chain-row">
        ${chain.map((node, idx) =>
          `${idx > 0 ? `<span class="pipe-arrow">→</span>` : ""}<button type="button" class="pipe-node ${node.id === activeSimId ? "active" : ""}" data-pipe-sim="${esc(node.id)}">${esc(node.name)}</button>`
        ).join("")}
      </div>
    `).join("");

    box.querySelectorAll("[data-pipe-sim]").forEach(b => {
      b.addEventListener("click", () => selectSimulation(b.dataset.pipeSim));
    });
  }

  /* === Правая панель параметров и настройки входа из другой симуляции === */
  function renderInspector() {
    const body = document.getElementById("sim-inspector-body");
    const sim = getActiveSim();
    if (!body || !sim) return;

    const p = sim.params || {};
    const src = sim.inputSource || { mode: "preset", sourceSimId: "", framePick: "final", frameStep: 0, mapping: "grid" };
    const eligibleSources = sims.filter(other => other.id !== sim.id && !E.wouldCreateCycle(sims, sim.id, other.id));
    const selectedUp = src.mode === "chain" && src.sourceSimId ? getSimById(src.sourceSimId) : null;
    const selectedUpOut = selectedUp ? outputs.get(selectedUp.id) : null;

    let modelSpecificHtml = "";
    if (sim.model === "life") {
      const isCustomRule = !E.LIFE_RULES.some(r => r.id === (p.rule || "B3/S23"));
      modelSpecificHtml = `
        <label class="insp-field">
          <span>Правило автомата (B/S)</span>
          <select id="inp-life-rule-preset" class="insp-select">
            ${E.LIFE_RULES.map(r => `<option value="${esc(r.id)}" ${(p.rule || "B3/S23") === r.id ? "selected" : ""}>${esc(r.label)}</option>`).join("")}
            ${isCustomRule ? `<option value="${esc(p.rule)}" selected>Своё (${esc(p.rule)})</option>` : ""}
          </select>
        </label>
        <label class="insp-field">
          <span>Код правила (например B3/S23)</span>
          <input type="text" id="inp-life-rule" class="insp-input" value="${esc(p.rule || "B3/S23")}" />
        </label>
        ${src.mode !== "chain" ? `
          <label class="insp-field">
            <span>Начальный паттерн</span>
            <select id="inp-life-pattern" class="insp-select">
              ${E.LIFE_PATTERNS.map(pt => `<option value="${esc(pt.id)}" ${(p.pattern || "glider-gun") === pt.id ? "selected" : ""}>${esc(pt.label)}</option>`).join("")}
            </select>
          </label>
          ${(p.pattern === "random") ? `
            <div class="insp-grid-2">
              <label class="insp-field"><span>Плотность (%)</span><input type="number" id="inp-density" class="insp-input" min="2" max="95" value="${Number(p.density ?? 28)}" /></label>
              <label class="insp-field"><span>Seed</span><input type="number" id="inp-seed" class="insp-input" value="${Number(p.seed ?? 42)}" /></label>
            </div>
          ` : ""}
        ` : ""}
        <label class="insp-check">
          <input type="checkbox" id="inp-wrap" ${p.wrap !== false ? "checked" : ""} /> Тороидальные границы (замкнутое поле)
        </label>
      `;
    } else if (sim.model === "forest") {
      modelSpecificHtml = `
        <div class="insp-grid-2">
          <label class="insp-field"><span>Шанс возгор. (%)</span><input type="number" id="inp-spread" class="insp-input" min="10" max="100" value="${Number(p.spreadChance ?? 86)}" /></label>
          <label class="insp-field"><span>Восстановл. (%)</span><input type="number" id="inp-regrow" class="insp-input" min="0" max="20" value="${Number(p.regrowChance ?? 0)}" /></label>
        </div>
        ${src.mode !== "chain" ? `
          <div class="insp-grid-2">
            <label class="insp-field"><span>Плотность леса (%)</span><input type="number" id="inp-tree-dens" class="insp-input" min="5" max="95" value="${Number(p.treeDensity ?? 64)}" /></label>
            <label class="insp-field"><span>Seed</span><input type="number" id="inp-seed" class="insp-input" value="${Number(p.seed ?? 42)}" /></label>
          </div>
        ` : ""}
        <label class="insp-field">
          <span>Откуда поджигать</span>
          <select id="inp-ignite" class="insp-select">
            <option value="left" ${(p.igniteMode || "left") === "left" ? "selected" : ""}>Левый край поля</option>
            <option value="center" ${p.igniteMode === "center" ? "selected" : ""}>Очаг в центре</option>
          </select>
        </label>
      `;
    } else if (sim.model === "diffusion") {
      modelSpecificHtml = `
        <div class="insp-grid-2">
          <label class="insp-field"><span>Скорость дифф. (%)</span><input type="number" id="inp-diff-rate" class="insp-input" min="2" max="24" value="${Number(p.diffRate ?? 18)}" /></label>
          <label class="insp-field"><span>Затухание (%)</span><input type="number" id="inp-decay-rate" class="insp-input" min="0" max="10" value="${Number(p.decayRate ?? 1)}" /></label>
        </div>
      `;
    } else if (sim.model === "clusters") {
      modelSpecificHtml = `
        <label class="insp-field">
          <span>Мин. размер кластера (фильтр шума)</span>
          <input type="number" id="inp-min-cluster" class="insp-input" min="1" max="50" value="${Number(p.minClusterSize ?? 4)}" />
        </label>
        <div class="insp-note">Выделяет связные группы клеток в выходном поле предыдущей симуляции и удаляет кластеры меньше указанного размера.</div>
      `;
    }

    body.innerHTML = `
      <div class="insp-section">
        <div class="insp-sec-title">Модель и сетка</div>
        <label class="insp-field">
          <span>Тип симуляции</span>
          <select id="inp-model" class="insp-select">
            ${E.MODELS.map(m => `<option value="${esc(m.id)}" ${sim.model === m.id ? "selected" : ""}>${esc(m.name)} (${esc(m.badge)})</option>`).join("")}
          </select>
        </label>
        <div class="insp-note">${esc(getModelMeta(sim.model).desc)}</div>
        <div class="insp-grid-2">
          <label class="insp-field"><span>Ширина</span><input type="number" id="inp-width" class="insp-input" min="10" max="100" value="${sim.width}" /></label>
          <label class="insp-field"><span>Высота</span><input type="number" id="inp-height" class="insp-input" min="10" max="80" value="${sim.height}" /></label>
        </div>
        <label class="insp-field">
          <span>Количество шагов</span>
          <input type="number" id="inp-steps" class="insp-input" min="1" max="400" value="${sim.steps}" />
        </label>
      </div>

      <div class="insp-section chain-section">
        <div class="insp-sec-title">Входные данные (Цепочка)</div>
        <label class="insp-field">
          <span>Источник начального состояния</span>
          <select id="inp-source-mode" class="insp-select">
            <option value="preset" ${src.mode !== "chain" ? "selected" : ""}>Собственный паттерн / вручную</option>
            <option value="chain" ${src.mode === "chain" ? "selected" : ""} ${eligibleSources.length ? "" : "disabled"}>Из вывода другой симуляции...</option>
          </select>
        </label>
        ${!eligibleSources.length ? `<div class="insp-note">Создайте ещё одну симуляцию («+ Новая»), чтобы подавать её вывод сюда на вход.</div>` : ""}

        ${src.mode === "chain" && eligibleSources.length ? `
          <label class="insp-field">
            <span>Симуляция-источник (вывод)</span>
            <select id="inp-source-sim" class="insp-select">
              <option value="">— Выберите симуляцию —</option>
              ${eligibleSources.map(o => `<option value="${esc(o.id)}" ${src.sourceSimId === o.id ? "selected" : ""}>${esc(o.name)} (${esc(getModelMeta(o.model).shortName)})</option>`).join("")}
            </select>
          </label>
          <div class="insp-grid-2">
            <label class="insp-field">
              <span>Какой кадр взять</span>
              <select id="inp-frame-pick" class="insp-select">
                <option value="final" ${(src.framePick || "final") === "final" ? "selected" : ""}>Финальный</option>
                <option value="peak" ${src.framePick === "peak" ? "selected" : ""}>Пик активности</option>
                <option value="custom" ${src.framePick === "custom" ? "selected" : ""}>Шаг №...</option>
              </select>
            </label>
            <label class="insp-field">
              <span>Режим переноса</span>
              <select id="inp-mapping" class="insp-select">
                <option value="grid" ${(src.mapping || "grid") === "grid" ? "selected" : ""}>Матрица клеток</option>
                <option value="density" ${src.mapping === "density" ? "selected" : ""}>Плотность (%)</option>
                <option value="invert" ${src.mapping === "invert" ? "selected" : ""}>Инверсия (NOT)</option>
                <option value="or" ${src.mapping === "or" ? "selected" : ""}>Наложение (OR)</option>
                <option value="xor" ${src.mapping === "xor" ? "selected" : ""}>Разность (XOR)</option>
              </select>
            </label>
          </div>
          ${src.framePick === "custom" ? `
            <label class="insp-field"><span>Номер шага источника</span><input type="number" id="inp-frame-step" class="insp-input" min="0" max="400" value="${Number(src.frameStep || 0)}" /></label>
          ` : ""}
          ${selectedUp ? `
            <div class="chain-preview-box">
              Подключено: <strong>${esc(selectedUp.name)}</strong><br/>
              ${selectedUpOut
                ? `Выход: ${selectedUpOut.width}×${selectedUpOut.height}, активных ${selectedUpOut.stats.finalActive} (${selectedUpOut.stats.finalDensityPct}%)`
                : "Источник будет рассчитан автоматически при запуске"}
            </div>
          ` : ""}
        ` : ""}

        <button type="button" class="flat-btn sm accent-outline" id="inp-spawn-downstream" title="Создать новую симуляцию и подключить вывод текущей к её входу">+ Передать вывод в новую симуляцию →</button>
      </div>

      <div class="insp-section">
        <div class="insp-sec-title">Параметры модели</div>
        ${modelSpecificHtml}
        <button type="button" class="flat-btn primary" id="inp-apply-run" style="margin-top:4px;">▶ Пересчитать симуляцию</button>
      </div>
    `;

    // Привязка обработчиков инспектора
    const updateAndRun = (mutator, autoRun = true) => {
      mutator();
      saveWorkspace();
      if (autoRun) runActiveSimulation({ silent: true });
      else renderAll();
    };

    body.querySelector("#inp-model")?.addEventListener("change", (e) => {
      const nextModel = e.target.value;
      updateAndRun(() => {
        sim.model = nextModel;
        sim.customStartGrid = null;
        if (nextModel === "clusters") sim.steps = 3;
        else if (sim.steps < 20) sim.steps = 120;
      });
    });
    body.querySelector("#inp-width")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.width = Math.max(10, Math.min(100, Number(e.target.value) || 44)); sim.customStartGrid = null; });
    });
    body.querySelector("#inp-height")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.height = Math.max(10, Math.min(80, Number(e.target.value) || 30)); sim.customStartGrid = null; });
    });
    body.querySelector("#inp-steps")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.steps = Math.max(1, Math.min(400, Number(e.target.value) || 120)); });
    });

    body.querySelector("#inp-source-mode")?.addEventListener("change", (e) => {
      const mode = e.target.value;
      updateAndRun(() => {
        sim.inputSource.mode = mode;
        if (mode === "chain") {
          sim.customStartGrid = null;
          if (!sim.inputSource.sourceSimId && eligibleSources.length) {
            sim.inputSource.sourceSimId = eligibleSources[eligibleSources.length - 1].id;
          }
        }
      });
    });
    body.querySelector("#inp-source-sim")?.addEventListener("change", (e) => {
      const targetId = e.target.value;
      if (targetId && E.wouldCreateCycle(sims, sim.id, targetId)) {
        showToast("Нельзя создать циклическую зависимость между симуляциями");
        renderInspector();
        return;
      }
      updateAndRun(() => { sim.inputSource.sourceSimId = targetId; sim.customStartGrid = null; });
    });
    body.querySelector("#inp-frame-pick")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.inputSource.framePick = e.target.value; });
    });
    body.querySelector("#inp-frame-step")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.inputSource.frameStep = Math.max(0, Number(e.target.value) || 0); });
    });
    body.querySelector("#inp-mapping")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.inputSource.mapping = e.target.value; });
    });

    body.querySelector("#inp-life-rule-preset")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.rule = e.target.value; });
    });
    body.querySelector("#inp-life-rule")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.rule = (e.target.value || "B3/S23").trim().toUpperCase(); });
    });
    body.querySelector("#inp-life-pattern")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.pattern = e.target.value; sim.customStartGrid = null; });
    });
    body.querySelector("#inp-density")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.density = Math.max(2, Math.min(95, Number(e.target.value) || 28)); sim.customStartGrid = null; });
    });
    body.querySelector("#inp-seed")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.seed = Number(e.target.value) || 42; sim.customStartGrid = null; });
    });
    body.querySelector("#inp-wrap")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.wrap = Boolean(e.target.checked); });
    });

    body.querySelector("#inp-spread")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.spreadChance = Math.max(10, Math.min(100, Number(e.target.value) || 86)); });
    });
    body.querySelector("#inp-regrow")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.regrowChance = Math.max(0, Math.min(20, Number(e.target.value) || 0)); });
    });
    body.querySelector("#inp-tree-dens")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.treeDensity = Math.max(5, Math.min(95, Number(e.target.value) || 64)); sim.customStartGrid = null; });
    });
    body.querySelector("#inp-ignite")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.igniteMode = e.target.value; });
    });
    body.querySelector("#inp-diff-rate")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.diffRate = Math.max(2, Math.min(24, Number(e.target.value) || 18)); });
    });
    body.querySelector("#inp-decay-rate")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.decayRate = Math.max(0, Math.min(10, Number(e.target.value) || 1)); });
    });
    body.querySelector("#inp-min-cluster")?.addEventListener("change", (e) => {
      updateAndRun(() => { sim.params.minClusterSize = Math.max(1, Math.min(50, Number(e.target.value) || 4)); });
    });

    body.querySelector("#inp-apply-run")?.addEventListener("click", () => runActiveSimulation({ autoPlay: false }));
    body.querySelector("#inp-spawn-downstream")?.addEventListener("click", () => createChainedSimulationFromActive());
  }

  /* === CRUD нескольких симуляций === */
  function selectSimulation(id) {
    if (!sims.some(s => s.id === id)) return;
    stopPlayback();
    activeSimId = id;
    if (!outputs.has(id)) computeWithUpstream(getSimById(id));
    const out = outputs.get(id);
    currentFrameIdx = outputMode === "text" ? Math.max(0, (out?.frames?.length || 1) - 1) : 0;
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
    const suggestedModel = parent.model === "life" ? "diffusion" : (parent.model === "diffusion" ? "clusters" : "life");
    const nextMeta = getModelMeta(suggestedModel);
    addNewSimulation({
      name: `${nextMeta.shortName} ← ${parent.name}`,
      model: suggestedModel,
      width: parent.width,
      height: parent.height,
      steps: suggestedModel === "clusters" ? 3 : 80,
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
      name: `${src.name} (копия)`
    });
    sims.push(copy);
    activeSimId = copy.id;
    computeWithUpstream(copy);
    saveWorkspace();
    renderAll();
    showToast(`Создана копия «${copy.name}»`);
  }

  function deleteSimulation(id) {
    if (sims.length <= 1) return showToast("Должна остаться хотя бы одна симуляция");
    const target = getSimById(id);
    if (!target) return;
    stopPlayback();
    sims = sims.filter(s => s.id !== id);
    outputs.delete(id);
    // Отвязываем симуляции, которые ссылались на удалённую
    sims.forEach(s => {
      if (s.inputSource?.sourceSimId === id) {
        s.inputSource.mode = "preset";
        s.inputSource.sourceSimId = "";
      }
    });
    if (activeSimId === id) activeSimId = sims[0].id;
    saveWorkspace();
    renderAll();
    showToast(`Удалена симуляция «${target.name}»`);
  }

  /* === Режимы отображения (Анимация / Текстовый итог / Оба) === */
  function applyViewModes() {
    const splitEl = document.getElementById("sim-stage-split");
    const animPane = document.getElementById("sim-anim-pane");
    const reportPane = document.getElementById("sim-report-pane");
    const visSwitch = document.getElementById("visual-style-switch");

    document.querySelectorAll("#output-mode-switch .seg-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.outMode === outputMode);
    });
    document.querySelectorAll("#visual-style-switch .seg-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.visStyle === visualStyle);
    });

    if (outputMode === "text") {
      stopPlayback();
      animPane?.classList.add("hidden");
      reportPane?.classList.remove("hidden");
      splitEl?.classList.remove("is-split");
      visSwitch?.classList.add("hidden");
    } else if (outputMode === "split") {
      animPane?.classList.remove("hidden");
      reportPane?.classList.remove("hidden");
      splitEl?.classList.add("is-split");
      visSwitch?.classList.remove("hidden");
    } else {
      animPane?.classList.remove("hidden");
      reportPane?.classList.add("hidden");
      splitEl?.classList.remove("is-split");
      visSwitch?.classList.remove("hidden");
    }
  }

  function renderToolbarHeader() {
    const sim = getActiveSim();
    if (!sim) return;
    const nameInp = document.getElementById("sim-name-input");
    if (nameInp && document.activeElement !== nameInp) nameInp.value = sim.name || "";
    const modelBadge = document.getElementById("sim-model-badge");
    if (modelBadge) modelBadge.textContent = getModelMeta(sim.model).name;

    const linkBadge = document.getElementById("sim-link-badge");
    const upSim = sim.inputSource?.mode === "chain" && sim.inputSource.sourceSimId ? getSimById(sim.inputSource.sourceSimId) : null;
    if (linkBadge) {
      if (upSim) {
        linkBadge.textContent = `← Вход из: ${upSim.name}`;
        linkBadge.classList.remove("hidden");
      } else {
        linkBadge.classList.add("hidden");
      }
    }
  }

  function renderAll() {
    applyViewModes();
    renderTabsAndSidebar();
    renderToolbarHeader();
    renderInspector();
    if (outputMode !== "text") renderCurrentFrameOnly();
    if (outputMode !== "animation") renderReportPanel();
  }

  /* === Интерактивное рисование клеток мышью на Canvas === */
  function bindCanvasDrawing() {
    const canvas = document.getElementById("sim-canvas");
    if (!canvas) return;
    let painting = false;
    let paintVal = 1;

    const getCellAtEvent = (e) => {
      const sim = getActiveSim();
      const out = outputs.get(activeSimId);
      if (!sim || !out) return null;
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor(((e.clientX - rect.left) / rect.width) * out.width);
      const y = Math.floor(((e.clientY - rect.top) / rect.height) * out.height);
      if (x < 0 || x >= out.width || y < 0 || y >= out.height) return null;
      return { x, y, idx: y * out.width + x, sim, out };
    };

    const ensureEditableGrid = (sim, out) => {
      if (!Array.isArray(sim.customStartGrid) || sim.customStartGrid.length !== sim.width * sim.height) {
        const curFrame = out.frames[currentFrameIdx] || out.frames[0];
        sim.customStartGrid = Array.from(curFrame);
      }
      if (sim.inputSource.mode === "chain") {
        sim.inputSource.mode = "preset";
      }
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
      renderFrameCanvas(hit.out, 0);
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!painting) return;
      const hit = getCellAtEvent(e);
      if (!hit) return;
      if (hit.sim.customStartGrid[hit.idx] === paintVal) return;
      hit.sim.customStartGrid[hit.idx] = paintVal;
      hit.out.frames[0][hit.idx] = paintVal;
      renderFrameCanvas(hit.out, 0);
    });

    const finishPaint = () => {
      if (!painting) return;
      painting = false;
      saveWorkspace();
      runActiveSimulation({ silent: true });
    };
    window.addEventListener("pointerup", finishPaint);
  }

  /* === Экспорт / Импорт проекта симуляций === */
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

    // Заполняем модалку с Python-контрактом
    const pyPre = document.getElementById("python-contract-code");
    if (pyPre) pyPre.textContent = E.PYTHON_CONTRACT_SNIPPET;

    // Кнопки шапки
    document.getElementById("btn-run-active")?.addEventListener("click", () => runActiveSimulation({ autoPlay: false }));
    document.getElementById("btn-run-chain")?.addEventListener("click", () => runEntireChain());
    document.getElementById("btn-add-sim")?.addEventListener("click", () => addNewSimulation());

    document.getElementById("btn-theme-toggle")?.addEventListener("click", () => {
      const nextLight = !document.body.classList.contains("light");
      document.body.classList.toggle("light", nextLight);
      localStorage.setItem("scs-theme", nextLight ? "light" : "dark");
    });

    document.getElementById("btn-python-contract")?.addEventListener("click", () => {
      document.getElementById("python-modal")?.classList.remove("hidden");
    });
    document.getElementById("btn-copy-python")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(E.PYTHON_CONTRACT_SNIPPET);
        showToast("Python-код скопирован в буфер обмена");
      } catch {
        showToast("Не удалось скопировать автоматически");
      }
    });
    document.querySelectorAll("[data-close-modal]").forEach(btn => {
      btn.addEventListener("click", () => document.getElementById(btn.dataset.closeModal)?.classList.add("hidden"));
    });
    document.querySelectorAll(".modal-backdrop").forEach(bd => {
      bd.addEventListener("click", (e) => { if (e.target === bd) bd.classList.add("hidden"); });
    });

    // Экспорт / Импорт JSON всего рабочего пространства
    document.getElementById("btn-export-workspace")?.addEventListener("click", () => {
      const payload = { version: 1, exportedAt: new Date().toISOString(), sims };
      downloadText(JSON.stringify(payload, null, 2), "scs-simulations.json", "application/json;charset=utf-8");
      showToast("Проект симуляций экспортирован в JSON");
    });
    document.getElementById("btn-import-workspace")?.addEventListener("click", () => {
      document.getElementById("sim-import-input")?.click();
    });
    document.getElementById("sim-import-input")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(String(r.result || "{}"));
          if (!parsed || !Array.isArray(parsed.sims) || !parsed.sims.length) {
            return showToast("Файл не содержит список симуляций");
          }
          stopPlayback();
          sims = parsed.sims.map(s => {
            const norm = createDefaultSim(s);
            if (s.id) norm.id = s.id;
            if (s.name) norm.name = s.name;
            return norm;
          });
          outputs.clear();
          activeSimId = sims[0].id;
          runEntireChain();
          saveWorkspace();
          showToast(`Импортировано симуляций: ${sims.length}`);
        } catch (err) {
          showToast(`Ошибка импорта JSON: ${err.message}`);
        }
      };
      r.readAsText(f, "utf-8");
      e.target.value = "";
    });

    // Название текущей симуляции
    document.getElementById("sim-name-input")?.addEventListener("input", (e) => {
      const sim = getActiveSim();
      if (!sim) return;
      sim.name = e.target.value;
      saveWorkspace();
      renderTabsAndSidebar();
    });

    // Переключатель режима: Анимация / Текстовый итог / Оба
    document.querySelectorAll("#output-mode-switch .seg-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        outputMode = btn.dataset.outMode;
        saveWorkspace();
        renderAll();
      });
    });

    // Переключатель вида поля: Canvas / ASCII Консоль
    document.querySelectorAll("#visual-style-switch .seg-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        visualStyle = btn.dataset.visStyle;
        saveWorkspace();
        applyViewModes();
        renderCurrentFrameOnly();
      });
    });

    // Переключатель вкладок текстового итога
    document.querySelectorAll("#report-tab-switch .seg-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        reportTab = btn.dataset.repTab;
        renderReportPanel();
      });
    });

    // Кнопки плеера анимации
    document.getElementById("btn-play-pause")?.addEventListener("click", togglePlayback);
    document.getElementById("btn-step-prev")?.addEventListener("click", () => {
      stopPlayback();
      currentFrameIdx = Math.max(0, currentFrameIdx - 1);
      renderCurrentFrameOnly();
    });
    document.getElementById("btn-step-next")?.addEventListener("click", () => {
      stopPlayback();
      const out = outputs.get(activeSimId);
      if (!out) return;
      currentFrameIdx = Math.min(out.frames.length - 1, currentFrameIdx + 1);
      renderCurrentFrameOnly();
    });
    document.getElementById("btn-step-reset")?.addEventListener("click", () => {
      stopPlayback();
      currentFrameIdx = 0;
      renderCurrentFrameOnly();
    });
    document.getElementById("frame-scrubber")?.addEventListener("input", (e) => {
      stopPlayback();
      currentFrameIdx = Number(e.target.value) || 0;
      renderCurrentFrameOnly();
    });
    fpsSlider?.addEventListener("input", (e) => {
      fps = Math.max(1, Math.min(30, Number(e.target.value) || 12));
      if (fpsVal) fpsVal.textContent = String(fps);
      saveWorkspace();
      if (playing) startPlayback();
    });
    document.getElementById("btn-clear-grid")?.addEventListener("click", () => {
      const sim = getActiveSim();
      if (!sim) return;
      stopPlayback();
      sim.inputSource.mode = "preset";
      sim.params.pattern = "empty";
      sim.customStartGrid = new Array(sim.width * sim.height).fill(0);
      saveWorkspace();
      runActiveSimulation({ silent: true });
      showToast("Поле очищено — нарисуйте клетки мышью и нажмите «▶ Запустить»");
    });

    // Кнопки отчёта
    document.getElementById("btn-copy-report")?.addEventListener("click", async () => {
      const text = document.getElementById("sim-report-pre")?.textContent || "";
      try {
        await navigator.clipboard.writeText(text);
        showToast("Отчёт скопирован в буфер обмена");
      } catch {
        showToast("Не удалось скопировать отчёт");
      }
    });
    document.getElementById("btn-download-txt")?.addEventListener("click", () => {
      const sim = getActiveSim();
      const text = document.getElementById("sim-report-pre")?.textContent || "";
      const safe = String(sim?.name || "simulation").replace(/[\\/:*?"<>|]+/g, "_");
      const ext = reportTab === "json" ? "json" : "txt";
      downloadText(text, `${safe}.${ext}`);
      showToast(`Сохранён файл ${safe}.${ext}`);
    });
    document.getElementById("btn-create-chained")?.addEventListener("click", () => createChainedSimulationFromActive());

    // Горячие клавиши
    document.addEventListener("keydown", (e) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      const isTyping = tag === "input" || tag === "textarea" || tag === "select";
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        runActiveSimulation({ autoPlay: false });
        return;
      }
      if (isTyping) return;
      if (e.code === "Space" && outputMode !== "text") {
        e.preventDefault();
        togglePlayback();
      } else if (e.key === "ArrowRight" && outputMode !== "text") {
        stopPlayback();
        const out = outputs.get(activeSimId);
        if (out) { currentFrameIdx = Math.min(out.frames.length - 1, currentFrameIdx + 1); renderCurrentFrameOnly(); }
      } else if (e.key === "ArrowLeft" && outputMode !== "text") {
        stopPlayback();
        currentFrameIdx = Math.max(0, currentFrameIdx - 1);
        renderCurrentFrameOnly();
      }
    });

    bindCanvasDrawing();
    window.addEventListener("resize", () => {
      if (outputMode !== "text") renderCurrentFrameOnly();
    });

    // Первичный расчёт всех симуляций по топологии (в т.ч. стандартной Игры в жизнь)
    runEntireChain();
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
