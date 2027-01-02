/* SCS Platform — Конструктор симуляций (Drag-and-Drop блоки + Кванторы + Живой безопасный Python + Универсальная сцена) */
(function () {
  "use strict";

  const E = window.SCSSimsEngine;
  const SB = window.SCSSimsSandbox;
  const B = window.SCSSimsBlocks;

  const STORAGE_KEY = "scs-simulations-studio-v3";
  const CUSTOM_BLOCKS_KEY = "scs-custom-blocks-v1";
  const THEME_KEY = "scs-theme";
  const SERIES_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#38bdf8", "#a855f7", "#f97316"];

  let sims = [];
  let customBlocks = [];
  let activeSimId = null;
  let activeWorkId = null;
  let activeWorkPrivate = false;
  let activeWorkAccessRole = "owner";
  let activeCategory = "vars";
  let paletteQuery = "";
  let activeQuantorSubcat = "logic";
  let quantorsQuery = "";
  let quantorsWinOpen = false;
  let opsWinOpen = false;
  let opsWinPinned = false;
  let opsWinManuallyClosed = false;
  let lastEditTarget = null;
  let leftTab = "palette";       // "palette" | "quantors" | "chain"
  let centerMode = "blocks";     // "blocks" | "ai"
  let outputMode = "visual";     // "visual" | "text" | "split"
  let visualStyle = "canvas";    // "canvas" | "ascii"
  let continuousValues = true;   // галочка «Недискретные величины» (реальные X на графике), включена по умолчанию
  let reportTab = "summary";     // "summary" | "logs" | "ascii" | "json"
  let expandRight = "none";      // "none" | "code" | "stage"
  let forceVisualForSim = new Set();

  let outputs = new Map();
  let currentFrameIdx = 0;
  let playing = false;
  let playTimer = null;
  let fps = 15;

  // Текущее состояние drag-and-drop (без зависимости от getData в dragover)
  let dragState = null; // { kind: "palette", blockType } | { kind: "canvas", blockId }

  /* === Утилиты === */
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function makeSimId() {
    return "sim-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }

  function createEmptySim(name) {
    return {
      id: makeSimId(),
      name: name || `Пустая симуляция #${sims.length + 1}`,
      blocks: [],
      code: "",
      codeSynced: true,
      inputSource: { mode: "none", sourceSimId: null }
    };
  }

  function getActiveSim() {
    return sims.find(s => s.id === activeSimId) || sims[0] || null;
  }

  function countBlocksTree(list) {
    let n = 0;
    for (const blk of (list || [])) {
      n++;
      if (blk.children) n += countBlocksTree(blk.children);
      if (blk.elseChildren) n += countBlocksTree(blk.elseChildren);
    }
    return n;
  }

  /* === Сохранение / Загрузка === */
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ activeSimId, sims }));
      localStorage.setItem(CUSTOM_BLOCKS_KEY, JSON.stringify(customBlocks));
    } catch {}
    if (window.SCSCollab && window.SCSCollab.isActive()) {
      window.SCSCollab.notifyLocalChange();
    }
  }

  function loadState() {
    try {
      const cb = JSON.parse(localStorage.getItem(CUSTOM_BLOCKS_KEY) || "[]");
      if (Array.isArray(cb)) customBlocks = cb;
    } catch { customBlocks = []; }

    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (raw && Array.isArray(raw.sims) && raw.sims.length) {
        sims = raw.sims.map(s => ({
          id: s.id || makeSimId(),
          name: s.name || "Симуляция",
          blocks: Array.isArray(s.blocks) ? s.blocks : [],
          code: typeof s.code === "string" ? s.code : B.blocksToPython(s.blocks || [], customBlocks),
          codeSynced: s.codeSynced !== false,
          inputSource: s.inputSource || { mode: "none", sourceSimId: null }
        }));
        activeSimId = sims.some(s => s.id === raw.activeSimId) ? raw.activeSimId : sims[0].id;
        return;
      }
    } catch {}

    // СТАРТ ПО УМОЛЧАНИЮ: абсолютно пустой слайд конструктора!
    const fresh = createEmptySim("Пустая симуляция #1");
    sims = [fresh];
    activeSimId = fresh.id;
  }

  /* === Операции над деревом визуальных блоков === */
  function findBlockLocation(list, blockId, parentId = null, prop = "root") {
    if (!Array.isArray(list)) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === blockId) {
        return { list, index: i, block: list[i], parentId, prop };
      }
      if (list[i].children) {
        const res = findBlockLocation(list[i].children, blockId, list[i].id, "children");
        if (res) return res;
      }
      if (list[i].elseChildren) {
        const res = findBlockLocation(list[i].elseChildren, blockId, list[i].id, "elseChildren");
        if (res) return res;
      }
    }
    return null;
  }

  function containsBlockId(node, targetId) {
    if (!node) return false;
    if (node.id === targetId) return true;
    for (const c of (node.children || [])) if (containsBlockId(c, targetId)) return true;
    for (const c of (node.elseChildren || [])) if (containsBlockId(c, targetId)) return true;
    return false;
  }

  function findSlotArray(sim, parentId, prop) {
    if (!parentId || prop === "root") return sim.blocks;
    const loc = findBlockLocation(sim.blocks, parentId);
    if (!loc) return null;
    if (prop === "elseChildren") {
      if (!Array.isArray(loc.block.elseChildren)) loc.block.elseChildren = [];
      return loc.block.elseChildren;
    }
    if (!Array.isArray(loc.block.children)) loc.block.children = [];
    return loc.block.children;
  }

  /* === Живая синхронизация Блоки → Код Python === */
  function syncBlocksToCode(sim, updateEditor = true) {
    if (!sim) return;
    sim.code = B.blocksToPython(sim.blocks, customBlocks);
    sim.codeSynced = true;
    if (updateEditor) renderCodeEditor(sim);
    updateBlockBadges(sim);
    renderValidationBar();
    saveState();
  }

  function updateBlockBadges(sim) {
    const cnt = countBlocksTree(sim?.blocks);
    const badge = document.getElementById("blocks-count-badge");
    if (badge) badge.textContent = `${cnt} ${cnt === 1 ? "блок" : (cnt >= 2 && cnt <= 4 ? "блока" : "блоков")}`;
    const pill = document.getElementById("code-sync-pill");
    if (pill && sim) {
      pill.textContent = sim.codeSynced ? "Синхр." : "Ручной";
      pill.title = sim.codeSynced ? "Код синхронизирован с блоками" : "Код отредактирован вручную — нажмите «← В блоки» для переноса на холст";
      pill.classList.toggle("is-manual", !sim.codeSynced);
    }
  }

  function updateCodeGutter() {
    const ta = document.getElementById("sim-code-editor");
    const gutter = document.getElementById("code-gutter");
    if (!ta || !gutter) return;
    const count = Math.max(1, ta.value.split("\n").length);
    const lines = [];
    for (let i = 1; i <= count; i++) lines.push(String(i));
    gutter.textContent = lines.join("\n");
    gutter.scrollTop = ta.scrollTop;
  }

  function renderCodeEditor(sim) {
    const ta = document.getElementById("sim-code-editor");
    if (!ta || !sim) return;
    if (ta.value !== sim.code) ta.value = sim.code || "";
    updateCodeGutter();
    updateBlockBadges(sim);
  }

  /* === Живая панель валидации безопасности песочницы === */
  function renderValidationBar() {
    const bar = document.getElementById("studio-validation-bar");
    const sim = getActiveSim();
    if (!bar || !sim) return;

    const val = SB.validateCode(sim.code || "");
    bar.classList.remove("is-ok", "is-warn", "is-err");

    if (val.empty) {
      bar.classList.add("is-ok");
      bar.innerHTML = `<div class="val-row"><span>Песочница активна · пустой слайд готов к сборке блоков или вводу кода</span></div>`;
      return;
    }
    if (!val.ok) {
      bar.classList.add("is-err");
      const rows = val.errors.slice(0, 3).map(e => `<div>Ошибка [стр. ${e.line}]: ${esc(e.msg)}</div>`).join("");
      bar.innerHTML = `
        <div class="val-row">
          <div>${rows}</div>
          <button type="button" class="flat-btn xs" id="val-ai-fix">Исправить с AI</button>
        </div>
      `;
      bar.querySelector("#val-ai-fix")?.addEventListener("click", () => {
        setCenterMode("ai");
        const input = document.getElementById("sim-ai-input");
        if (input) {
          input.value = `Исправь ошибку песочницы в строке ${val.errors[0].line}: ${val.errors[0].msg}`;
          input.focus();
        }
      });
      return;
    }
    if (val.warnings.length) {
      bar.classList.add("is-warn");
      const rows = val.warnings.slice(0, 2).map(w => `<div>Предупреждение [стр. ${w.line}]: ${esc(w.msg)}</div>`).join("");
      bar.innerHTML = `<div class="val-row"><div>${rows}</div><span class="muted">Безопасный код</span></div>`;
      return;
    }

    const out = outputs.get(sim.id);
    const runInfo = out && out.status === "ok" && !out.empty
      ? ` · последний запуск: ${out.opsUsed.toLocaleString("ru-RU")} оп. за ${out.elapsedMs} мс`
      : "";
    bar.classList.add("is-ok");
    bar.innerHTML = `<div class="val-row"><span>Безопасная песочница (AST проверен, без eval/системных импортов)${runInfo}</span></div>`;
  }

  /* === Запуск симуляции в безопасной песочнице === */
  function runSimulation(simId, autoPlay = true) {
    const sim = sims.find(s => s.id === simId);
    if (!sim) return null;

    let upstreamOut = null;
    if (sim.inputSource?.mode === "chain" && sim.inputSource.sourceSimId) {
      upstreamOut = outputs.get(sim.inputSource.sourceSimId) || null;
      if (!upstreamOut) upstreamOut = runSimulation(sim.inputSource.sourceSimId, false);
    }

    const out = SB.runCode(sim.code || "", { simName: sim.name, upstreamOutput: upstreamOut });
    outputs.set(sim.id, out);

    if (sim.id === activeSimId) {
      stopPlayback();
      currentFrameIdx = 0;

      // Умная деградация: если text_only и пользователь не нажал «Показать графику»
      if (out.render_mode === "text_only" && !forceVisualForSim.has(sim.id)) {
        outputMode = "text";
      } else if (out.status === "error") {
        outputMode = "text";
      } else if (out.primaryVisual === "text") {
        outputMode = "text";
      } else if (out.primaryVisual !== "empty" && outputMode === "text" && out.render_mode !== "text_only") {
        outputMode = "visual";
      }

      renderStage();
      renderValidationBar();

      // Автоматически запускаем анимацию для 2D-сцены или 2D-сетки с несколькими кадрами
      const frameTotal = getAnimFrameCount(out);
      if (autoPlay && frameTotal > 1 && outputMode !== "text" && (out.primaryVisual === "grid" || out.primaryVisual === "scene")) {
        startPlayback();
      }
    }
    renderTabs();
    renderChainSidebar();
    return out;
  }

  function runAllChain() {
    const order = E.topologicalOrder(sims);
    for (const s of order) runSimulation(s.id, false);
    renderStage();
    showToast(`Цепочка выполнена (${order.length} симул.)`);
  }

  /* === Воспроизведение анимации (2D-сцена / 2D-сетка / курсор графика) === */
  function getAnimFrameCount(out) {
    if (!out) return 0;
    if (out.primaryVisual === "grid") return out.gridFrames.length;
    if (out.primaryVisual === "scene") return out.sceneFrames.length;
    if (out.primaryVisual === "chart") {
      const first = Object.values(out.series || {})[0];
      return first ? first.length : 0;
    }
    return 0;
  }

  function startPlayback() {
    const out = outputs.get(activeSimId);
    const total = getAnimFrameCount(out);
    if (total <= 1) return;
    if (currentFrameIdx >= total - 1) currentFrameIdx = 0;
    playing = true;
    updatePlayButton();
    clearInterval(playTimer);
    playTimer = setInterval(() => {
      const curOut = outputs.get(activeSimId);
      const maxN = getAnimFrameCount(curOut);
      if (maxN <= 1) { stopPlayback(); return; }
      if (currentFrameIdx < maxN - 1) {
        currentFrameIdx++;
        renderCurrentFrame();
      } else {
        stopPlayback();
      }
    }, Math.max(20, Math.round(1000 / Math.max(1, fps))));
  }

  function stopPlayback() {
    playing = false;
    clearInterval(playTimer);
    playTimer = null;
    updatePlayButton();
  }

  function updatePlayButton() {
    const btn = document.getElementById("btn-play-pause");
    if (btn) btn.textContent = playing ? "Пауза" : "Пуск";
  }

  /* =====================================================================
     УНИВЕРСАЛЬНЫЕ РЕНДЕРЕРЫ СЦЕНЫ (Графики / 2D-сцена / Сетка / Экономика)
     ===================================================================== */
  function sizeCanvas(canvas) {
    const vp = document.getElementById("viewport-box");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(360, Math.min(760, (vp?.clientWidth || 560) - 24));
    const H = Math.max(210, Math.min(400, (vp?.clientHeight || 280) - 22));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    return { ctx, W, H };
  }

  // 1. Многосерийный график plot() с живым курсором
  function renderChartCanvas(canvas, out, playIdx) {
    const { ctx, W, H } = sizeCanvas(canvas);
    ctx.fillStyle = "#080d18";
    ctx.fillRect(0, 0, W, H);

    const names = Object.keys(out.series || {});
    if (!names.length) return;

    let minY = Infinity, maxY = -Infinity, maxLen = 1;
    let minX = Infinity, maxX = -Infinity;
    for (const n of names) {
      const pts = out.series[n];
      maxLen = Math.max(maxLen, pts.length);
      for (const p of pts) {
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
        if (Number.isFinite(p.x)) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
        }
      }
    }
    if (!Number.isFinite(minY)) { minY = 0; maxY = 1; }
    if (Math.abs(maxY - minY) < 1e-6) { minY -= 1; maxY += 1; }
    const padY = (maxY - minY) * 0.08;
    minY -= padY; maxY += padY;

    const padL = 52, padR = 16, padT = 32, padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const hasRealX = Boolean(continuousValues && Number.isFinite(minX) && Number.isFinite(maxX) && (maxX - minX) > 1e-12);
    const xPos = (p, i, len) => {
      if (hasRealX) return padL + ((Number(p.x) - minX) / (maxX - minX)) * plotW;
      return padL + (len === 1 ? plotW / 2 : (i / Math.max(1, maxLen - 1)) * plotW);
    };

    // Сетка Y
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10.5px JetBrains Mono, monospace";
    for (let i = 0; i <= 4; i++) {
      const y = padT + (i / 4) * plotH;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      const val = maxY - (i / 4) * (maxY - minY);
      ctx.fillText(Math.abs(val) >= 1000 ? val.toFixed(0) : val.toFixed(1), 6, y + 3);
    }

    // Оси
    ctx.strokeStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + plotH); ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    // Кривые серий
    names.forEach((n, idx) => {
      const pts = out.series[n];
      if (!pts.length) return;
      const col = SERIES_COLORS[idx % SERIES_COLORS.length];
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const px = xPos(pts[i], i, pts.length);
        const py = padT + plotH - ((pts[i].y - minY) / (maxY - minY)) * plotH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });

    // Подписи недискретной шкалы X
    if (hasRealX) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "9.5px JetBrains Mono, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const fmtX = (v) => {
        const a = Math.abs(v);
        if (a >= 1000) return v.toFixed(1);
        if (a >= 1 || a === 0) return Number(v.toFixed(3)).toString();
        return Number(v.toPrecision(4)).toString();
      };
      for (let i = 0; i <= 4; i++) {
        const v = minX + ((maxX - minX) * i) / 4;
        ctx.fillText(fmtX(v), padL + (plotW * i) / 4, padT + plotH + 6);
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    // Легенда сверху
    let legX = padL;
    ctx.font = "600 11px Inter, sans-serif";
    names.forEach((n, idx) => {
      const col = SERIES_COLORS[idx % SERIES_COLORS.length];
      const pts = out.series[n];
      const curPt = pts[Math.min(pts.length - 1, playIdx)] || pts[pts.length - 1];
      const lbl = curPt ? `${n}: ${curPt.y.toFixed(2)}` : n;
      ctx.fillStyle = col;
      ctx.fillRect(legX, 11, 10, 10);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(lbl, legX + 14, 20);
      legX += ctx.measureText(lbl).width + 26;
    });

    // Курсор шага, если пользователь крутит таймлайн
    if (maxLen > 1 && playIdx > 0) {
      const refPts = out.series[names[0]] || [];
      const refIdx = Math.min(Math.max(0, refPts.length - 1), playIdx);
      const cx = refPts.length ? xPos(refPts[refIdx], refIdx, refPts.length) : padL + (Math.min(maxLen - 1, playIdx) / (maxLen - 1)) * plotW;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + plotH); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // 2. Векторная 2D-сцена (draw_point / draw_line / draw_circle / draw_rect / commit_frame)
  function renderSceneCanvas(canvas, out, frameIdx) {
    const { ctx, W, H } = sizeCanvas(canvas);
    ctx.fillStyle = "#080d18";
    ctx.fillRect(0, 0, W, H);

    const frame = out.sceneFrames[Math.min(out.sceneFrames.length - 1, frameIdx)] || [];
    let minX = 0, maxX = 100, minY = 0, maxY = 100;
    for (const f of out.sceneFrames) {
      for (const item of f) {
        if (item.x !== undefined) { minX = Math.min(minX, item.x); maxX = Math.max(maxX, item.x); }
        if (item.y !== undefined) { minY = Math.min(minY, item.y); maxY = Math.max(maxY, item.y); }
        if (item.x2 !== undefined) { minX = Math.min(minX, item.x1, item.x2); maxX = Math.max(maxX, item.x1, item.x2); }
        if (item.y2 !== undefined) { minY = Math.min(minY, item.y1, item.y2); maxY = Math.max(maxY, item.y1, item.y2); }
      }
    }
    const pad = 26;
    const availW = W - pad * 2, availH = H - pad * 2;
    const spanX = Math.max(1e-6, maxX - minX), spanY = Math.max(1e-6, maxY - minY);
    const scale = Math.min(availW / spanX, availH / spanY);
    const offX = pad + (availW - spanX * scale) / 2;
    const offY = pad + (availH - spanY * scale) / 2;
    const mapX = (x) => offX + (x - minX) * scale;
    const mapY = (y) => offY + (maxY - y) * scale;

    // Рамка координатной плоскости
    ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
    ctx.lineWidth = 1;
    ctx.strokeRect(offX, offY, spanX * scale, spanY * scale);

    ctx.fillStyle = "#64748b";
    ctx.font = "10px JetBrains Mono, monospace";
    ctx.fillText(`(${minX.toFixed(0)}, ${minY.toFixed(0)})`, offX, offY + spanY * scale + 13);
    ctx.fillText(`(${maxX.toFixed(0)}, ${maxY.toFixed(0)})`, offX + spanX * scale - 48, offY - 6);

    for (const it of frame) {
      if (it.kind === "line") {
        ctx.strokeStyle = it.color;
        ctx.lineWidth = it.width;
        ctx.beginPath(); ctx.moveTo(mapX(it.x1), mapY(it.y1)); ctx.lineTo(mapX(it.x2), mapY(it.y2)); ctx.stroke();
      } else if (it.kind === "circle") {
        ctx.beginPath();
        ctx.arc(mapX(it.x), mapY(it.y), Math.max(1, it.r * scale), 0, Math.PI * 2);
        if (it.fill) { ctx.fillStyle = it.color; ctx.fill(); }
        else { ctx.strokeStyle = it.color; ctx.lineWidth = 1.6; ctx.stroke(); }
      } else if (it.kind === "rect") {
        const rx = mapX(it.x), ry = mapY(it.y + it.h);
        if (it.fill) { ctx.fillStyle = it.color; ctx.fillRect(rx, ry, it.w * scale, it.h * scale); }
        else { ctx.strokeStyle = it.color; ctx.strokeRect(rx, ry, it.w * scale, it.h * scale); }
      } else if (it.kind === "point") {
        ctx.beginPath();
        ctx.arc(mapX(it.x), mapY(it.y), it.r, 0, Math.PI * 2);
        ctx.fillStyle = it.color;
        ctx.fill();
        if (it.label) {
          ctx.fillStyle = "#e2e8f0";
          ctx.font = "10.5px Inter, sans-serif";
          ctx.fillText(it.label, mapX(it.x) + it.r + 4, mapY(it.y) + 3);
        }
      } else if (it.kind === "text") {
        ctx.fillStyle = it.color;
        ctx.font = "600 12px Inter, sans-serif";
        ctx.fillText(it.text, mapX(it.x), mapY(it.y));
      }
    }
  }

  // 3. Клеточная 2D-сетка (Grid + emit_frame)
  function renderGridCanvas(canvas, out, frameIdx) {
    const grid = out.gridFrames[Math.min(out.gridFrames.length - 1, frameIdx)];
    const prev = frameIdx > 0 ? out.gridFrames[frameIdx - 1] : null;
    if (!grid) return;
    const w = out.gridWidth, h = out.gridHeight;
    const vp = document.getElementById("viewport-box");
    const maxW = Math.max(260, (vp?.clientWidth || 520) - 24);
    const maxH = Math.max(180, (vp?.clientHeight || 280) - 22);
    const cell = Math.max(4, Math.min(18, Math.floor(Math.min(maxW / w, maxH / h))));
    const cw = w * cell, ch = h * cell;
    canvas.width = cw; canvas.height = ch;
    canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, cw, ch);

    const pad = cell >= 7 ? 1 : 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const v = grid[i] || 0;
        if (v <= 0.03) continue;
        let fill = "#818cf8";
        if (v === 2) fill = "#f97316";
        else if (v < 0.99 && v > 0.03) fill = `hsl(${Math.round(220 - v * 190)}, 85%, ${Math.round(35 + v * 35)}%)`;
        else if (prev && (prev[i] || 0) <= 0.5) fill = "#38bdf8";
        ctx.fillStyle = fill;
        ctx.fillRect(x * cell + pad, y * cell + pad, cell - pad, cell - pad);
      }
    }
  }

  // 4. Экономические модели (Хотеллинг, Салоп, Тюнен)
  function renderEconCanvas(canvas, out) {
    const { ctx, W, H } = sizeCanvas(canvas);
    ctx.fillStyle = "#080d18";
    ctx.fillRect(0, 0, W, H);
    const d = out.econData;
    if (!d) return;

    if (out.econModel === "hotelling") {
      const padX = 36, lineY = 64, barH = 26, lineW = W - padX * 2;
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 11.5px Inter, sans-serif";
      ctx.fillText(`Хотеллинг [0; 1] · Классов: ${d.numClasses.toLocaleString("ru-RU")}`, padX, 22);

      const prof = d.ownerProfile || [];
      const segW = lineW / Math.max(1, prof.length);
      for (let i = 0; i < prof.length; i++) {
        const own = prof[i];
        ctx.fillStyle = own >= 0 ? SERIES_COLORS[own % SERIES_COLORS.length] : "#1e293b";
        ctx.globalAlpha = 0.38;
        ctx.fillRect(padX + i * segW, lineY - barH / 2, segW + 0.6, barH);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(padX, lineY); ctx.lineTo(padX + lineW, lineY); ctx.stroke();

      ctx.fillStyle = "#64748b"; ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText("0.0", padX - 8, lineY + 38);
      ctx.fillText("0.5", padX + lineW / 2 - 10, lineY + 38);
      ctx.fillText("1.0", padX + lineW - 14, lineY + 38);

      d.firms.forEach((f, idx) => {
        const fx = padX + f.pos * lineW;
        ctx.beginPath(); ctx.arc(fx, lineY, 8, 0, Math.PI * 2);
        ctx.fillStyle = SERIES_COLORS[idx % SERIES_COLORS.length]; ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillStyle = "#f8fafc"; ctx.font = "700 10.5px Inter, sans-serif";
        ctx.fillText(`${f.name} (p*=${f.price})`, fx, lineY - 18);
        ctx.fillStyle = "#cbd5e1"; ctx.font = "10px JetBrains Mono, monospace";
        ctx.fillText(`x=${f.pos.toFixed(2)}`, fx, lineY + 23);
      });
      ctx.textAlign = "left";

      // Столбцы долей и прибыли
      const top = 128, ch = Math.max(60, H - top - 28);
      const maxProf = Math.max(1, ...d.firms.map(f => Math.abs(f.profit)));
      const slotW = lineW / Math.max(1, d.firms.length);
      d.firms.forEach((f, idx) => {
        const cx = padX + idx * slotW + slotW / 2;
        const bw = Math.min(34, slotW * 0.25);
        const col = SERIES_COLORS[idx % SERIES_COLORS.length];
        const sH = (f.sharePct / 100) * (ch - 14);
        const pH = (Math.max(0, f.profit) / maxProf) * (ch - 14);
        ctx.fillStyle = col;
        ctx.fillRect(cx - bw - 3, top + ch - sH, bw, sH);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(cx + 3, top + ch - pH, bw, pH);
        ctx.textAlign = "center";
        ctx.fillStyle = "#e2e8f0"; ctx.font = "600 10.5px Inter, sans-serif";
        ctx.fillText(`Фирма ${f.name}`, cx, top + ch + 15);
        ctx.font = "10px JetBrains Mono, monospace";
        ctx.fillText(`${f.sharePct}%`, cx - bw / 2 - 3, top + ch - sH - 4);
        ctx.fillStyle = "#7dd3fc";
        ctx.fillText(`π=${Math.round(f.profit)}`, cx + bw / 2 + 3, top + ch - pH - 4);
      });
      ctx.textAlign = "left";
      return;
    }

    if (out.econModel === "salop") {
      const cx = W * 0.34, cy = H * 0.54, R = Math.min(W * 0.22, H * 0.34);
      ctx.strokeStyle = "#475569"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < d.N; i++) {
        const a = (i / d.N) * Math.PI * 2 - Math.PI / 2;
        const fx = cx + Math.cos(a) * R, fy = cy + Math.sin(a) * R;
        ctx.beginPath(); ctx.arc(fx, fy, 7, 0, Math.PI * 2);
        ctx.fillStyle = SERIES_COLORS[i % SERIES_COLORS.length]; ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.fillStyle = "#f8fafc"; ctx.font = "700 13px JetBrains Mono, monospace"; ctx.textAlign = "center";
      ctx.fillText(`N* = ${d.N}`, cx, cy - 4);
      ctx.fillStyle = "#a5b4fc"; ctx.font = "11px JetBrains Mono, monospace";
      ctx.fillText(`p* = ${d.pStar}`, cx, cy + 14);
      ctx.textAlign = "left";
      return;
    }

    if (out.econModel === "thunen") {
      const cx = W * 0.28, cy = H * 0.54, maxR = Math.min(W * 0.22, H * 0.36);
      [...d.zones].reverse().forEach((z) => {
        const rPx = Math.max(8, (z.to / d.maxDist) * maxR);
        ctx.beginPath(); ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
        const colorIdx = Number.isInteger(z.activityIdx) ? z.activityIdx : (z.owner || 0);
        ctx.fillStyle = SERIES_COLORS[colorIdx % SERIES_COLORS.length];
        ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1; ctx.stroke();
      });
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();

      const gx = W * 0.56, gy = 34, gw = W - gx - 20, gh = H - 64;
      ctx.strokeStyle = "#475569"; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy + gh); ctx.lineTo(gx + gw, gy + gh); ctx.stroke();
      const maxRent = Math.max(1, d.maxRent0);
      d.activities.forEach((a, idx) => {
        const r0 = a.Y * (a.p - a.c);
        const mZero = Math.min(d.maxDist, Math.max(0, r0 / (a.Y * a.f)));
        ctx.strokeStyle = SERIES_COLORS[idx % SERIES_COLORS.length]; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx, gy + gh - (Math.max(0, r0) / maxRent) * gh);
        ctx.lineTo(gx + (mZero / d.maxDist) * gw, gy + gh);
        ctx.stroke();
        ctx.fillStyle = SERIES_COLORS[idx % SERIES_COLORS.length];
        ctx.font = "600 10.5px Inter, sans-serif";
        ctx.fillText(a.name, gx + 6, gy + 12 + idx * 14);
      });
    }
  }

  /* === Обновление кадра и всей правой сцены === */
  function renderCurrentFrame() {
    const out = outputs.get(activeSimId);
    const canvas = document.getElementById("sim-canvas");
    const asciiEl = document.getElementById("sim-ascii");
    const emptyEl = document.getElementById("stage-empty-state");
    const playerBar = document.getElementById("player-bar");
    const timelineRow = document.getElementById("timeline-row");
    const readout = document.getElementById("step-readout");
    const scrubber = document.getElementById("frame-scrubber");
    const visSwitch = document.getElementById("visual-style-switch");

    if (!out || out.empty || out.primaryVisual === "empty") {
      canvas?.classList.add("hidden");
      asciiEl?.classList.add("hidden");
      emptyEl?.classList.remove("hidden");
      playerBar?.classList.add("hidden");
      timelineRow?.classList.add("hidden");
      visSwitch?.classList.add("hidden");
      return;
    }

    emptyEl?.classList.add("hidden");
    const total = getAnimFrameCount(out);
    const hasAnim = total > 1;
    currentFrameIdx = Math.max(0, Math.min(Math.max(0, total - 1), currentFrameIdx));

    playerBar?.classList.toggle("hidden", !hasAnim);
    timelineRow?.classList.toggle("hidden", !hasAnim);
    if (readout) readout.textContent = `${currentFrameIdx + 1} / ${total}`;
    if (scrubber) { scrubber.max = String(Math.max(0, total - 1)); scrubber.value = String(currentFrameIdx); }

    const canAscii = out.primaryVisual === "grid" || out.primaryVisual === "chart";
    visSwitch?.classList.toggle("hidden", !canAscii);

    if (canAscii && visualStyle === "ascii") {
      canvas?.classList.add("hidden");
      asciiEl?.classList.remove("hidden");
      if (asciiEl) {
        if (out.primaryVisual === "grid" && E.frameToAscii) {
          asciiEl.textContent = E.frameToAscii(out.gridFrames[currentFrameIdx] || out.finalGrid, out.gridWidth, out.gridHeight, out.gridKind || "life");
        } else {
          asciiEl.textContent = out.asciiFinal || "";
        }
      }
      return;
    }

    asciiEl?.classList.add("hidden");
    canvas?.classList.remove("hidden");
    if (out.primaryVisual === "econ") renderEconCanvas(canvas, out);
    else if (out.primaryVisual === "grid") renderGridCanvas(canvas, out, currentFrameIdx);
    else if (out.primaryVisual === "scene") renderSceneCanvas(canvas, out, currentFrameIdx);
    else if (out.primaryVisual === "chart") renderChartCanvas(canvas, out, currentFrameIdx);
    else if (out.primaryVisual === "bars") renderBarsCanvas(canvas, out);
    else {
      canvas?.classList.add("hidden");
      asciiEl?.classList.remove("hidden");
      if (asciiEl) asciiEl.textContent = out.summaryText || "";
    }
  }

  // 5. Столбчатая диаграмма (bar())
  function renderBarsCanvas(canvas, out) {
    const { ctx, W, H } = sizeCanvas(canvas);
    ctx.fillStyle = "#080d18";
    ctx.fillRect(0, 0, W, H);
    const list = out.bars || [];
    if (!list.length) return;

    const vals = list.map(b => b.value);
    const minV = Math.min(0, ...vals);
    const maxV = Math.max(0, ...vals);
    const span = Math.max(1e-6, maxV - minV);
    const padL = 48, padR = 16, padT = 26, padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const zeroY = padT + (maxV / span) * plotH;

    // Оси и сетка
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px JetBrains Mono, monospace";
    for (let i = 0; i <= 4; i++) {
      const y = padT + (i / 4) * plotH;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      const v = maxV - (i / 4) * span;
      ctx.fillText(Math.abs(v) >= 1000 ? v.toFixed(0) : v.toFixed(1), 6, y + 3);
    }
    ctx.strokeStyle = "#475569";
    ctx.beginPath(); ctx.moveTo(padL, zeroY); ctx.lineTo(padL + plotW, zeroY); ctx.stroke();

    const slotW = plotW / list.length;
    const barW = Math.max(12, Math.min(54, slotW * 0.62));
    list.forEach((b, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const yVal = padT + ((maxV - b.value) / span) * plotH;
      const top = Math.min(zeroY, yVal);
      const bh = Math.max(2, Math.abs(zeroY - yVal));
      ctx.fillStyle = b.color || SERIES_COLORS[idx % SERIES_COLORS.length];
      ctx.fillRect(cx - barW / 2, top, barW, bh);

      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 10.5px JetBrains Mono, monospace";
      const valTxt = Number.isInteger(b.value) ? String(b.value) : b.value.toFixed(2);
      ctx.fillText(valTxt, cx, b.value >= 0 ? top - 5 : top + bh + 12);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 10.5px Inter, sans-serif";
      const shortLbl = b.label.length > 14 ? b.label.slice(0, 13) + "…" : b.label;
      ctx.fillText(shortLbl, cx, H - 11);
    });
    ctx.textAlign = "left";
  }

  function renderReportPanel() {
    const out = outputs.get(activeSimId);
    const pre = document.getElementById("sim-report-pre");
    if (!pre) return;
    document.querySelectorAll("#report-tab-switch .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.repTab === reportTab));
    if (!out) {
      pre.textContent = "Нажмите «Запустить», чтобы выполнить симуляцию и получить отчёт.";
      return;
    }
    if (reportTab === "logs") {
      pre.textContent = out.logs?.length ? out.logs.join("\n") : "(Консольный лог пуст — добавьте блок «Печать в лог» / print())";
    } else if (reportTab === "ascii") {
      pre.textContent = out.asciiFinal || "(Нет ASCII-снимка)";
    } else if (reportTab === "json") {
      pre.textContent = JSON.stringify({
        status: out.status,
        render_mode: out.render_mode,
        warning: out.warning,
        elapsedMs: out.elapsedMs,
        opsUsed: out.opsUsed,
        kpis: out.kpis,
        seriesPoints: Object.fromEntries(Object.entries(out.series || {}).map(([k, v]) => [k, v.length])),
        logsCount: out.logs?.length || 0,
        econData: out.econData ? { ...out.econData, ownerProfile: undefined } : undefined
      }, null, 2);
    } else {
      pre.textContent = out.summaryText || "";
    }
  }

  function renderStage() {
    const sim = getActiveSim();
    const out = sim ? outputs.get(sim.id) : null;

    // Баннер автодеградации text_only
    const banner = document.getElementById("degradation-banner");
    const bannerTxt = document.getElementById("degradation-text");
    if (banner && bannerTxt) {
      const showWarn = Boolean(out && out.render_mode === "text_only" && out.warning);
      banner.classList.toggle("hidden", !showWarn);
      if (showWarn) bannerTxt.textContent = `Внимание: ${out.warning}`;
    }

    document.querySelectorAll("#output-mode-switch .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.outMode === outputMode));
    document.querySelectorAll("#visual-style-switch .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.visStyle === visualStyle));

    const content = document.getElementById("stage-content");
    const visPane = document.getElementById("stage-visual-pane");
    const repPane = document.getElementById("stage-report-pane");
    content?.classList.toggle("is-split", outputMode === "split");
    visPane?.classList.toggle("hidden", outputMode === "text");
    repPane?.classList.toggle("hidden", outputMode === "visual");

    // KPI-карточки
    const kpiRow = document.getElementById("sim-kpi-row");
    if (kpiRow) {
      const list = out?.kpis || [];
      kpiRow.classList.toggle("hidden", !list.length);
      kpiRow.innerHTML = list.slice(0, 6).map(k => `
        <div class="kpi-card">
          <div class="kpi-lbl" title="${esc(k.label)}">${esc(k.label)}</div>
          <div class="kpi-val">${esc(k.value)}</div>
        </div>
      `).join("");
    }

    renderCurrentFrame();
    renderReportPanel();
  }

  /* =====================================================================
     ОТРИСОВКА ПАЛИТРЫ БЛОКОВ И ХОЛСТА С DRAG-AND-DROP
     ===================================================================== */
  function getAllBlockDefsForCat(catId) {
    const q = paletteQuery.trim().toLowerCase();
    const list = [];
    if (catId === "custom" || q) {
      for (const c of customBlocks) {
        if (!q || c.title.toLowerCase().includes(q) || c.template.toLowerCase().includes(q)) {
          list.push({ id: c.id, title: c.title, color: c.color, sub: c.template, isCustom: true });
        }
      }
    }
    for (const [type, def] of Object.entries(B.BLOCK_DEFS)) {
      if (def.cat === "quantors") continue;
      if (!q && def.cat !== catId) continue;
      if (q && !def.title.toLowerCase().includes(q) && !type.includes(q)) continue;
      const sample = B.blocksToPython([B.createBlock(type, {}, null, null, customBlocks)], customBlocks).split("\n")[0];
      list.push({ id: type, title: def.title, color: def.color, sub: sample, isCustom: false });
    }
    return list;
  }

  /* =====================================================================
     ОТДЕЛЬНОЕ ОКНО И ПАЛИТРА КВАНТОРОВ (С ПОДКАТЕГОРИЯМИ И ПОДСКАЗКАМИ)
     ===================================================================== */
  function getAllQuantorEntries() {
    const out = [];
    for (const [type, def] of Object.entries(B.BLOCK_DEFS)) {
      if (def.cat !== "quantors") continue;
      const sample = B.blocksToPython([B.createBlock(type, {}, null, null, customBlocks)], customBlocks).split("\n")[0];
      out.push({ id: type, def, sample });
    }
    return out;
  }

  function showQuantorTooltip(def, anchorEl, sampleCode) {
    const tt = document.getElementById("quantor-tooltip");
    if (!tt || !def || !anchorEl) return;
    let subLabel = "Блок";
    if (def.cat === "quantors") {
      const subMeta = (B.QUANTOR_SUBCATEGORIES || []).find(s => s.id === def.subcat);
      subLabel = subMeta ? subMeta.label : "Кванторы";
    } else {
      const catMeta = (B.CATEGORIES || []).find(c => c.id === def.cat);
      subLabel = catMeta ? catMeta.label : "Мои блоки";
    }
    const defKey = Object.keys(B.BLOCK_DEFS).find(k => B.BLOCK_DEFS[k] === def);
    const pyLine = sampleCode || (defKey
      ? B.blocksToPython([B.createBlock(defKey, {}, null, null, customBlocks)], customBlocks).split("\n")[0]
      : (def.template || ""));

    tt.style.setProperty("--q-color", def.color || "#6366f1");
    tt.innerHTML = `
      <div class="q-tt-head">
        <span class="q-sym-badge" style="background:${esc(def.color || "#6366f1")}">${esc(def.symbol || (def.cat === "quantors" ? "Q" : "B"))}</span>
        <div class="q-tt-title-wrap">
          <div class="q-tt-title">${esc(def.title)}</div>
          <div class="q-tt-subcat">${esc(subLabel)}</div>
        </div>
      </div>
      <div class="q-tt-desc">${esc(def.desc || "Визуальный блок конструктора симуляций.")}</div>
      ${def.example ? `
        <div class="q-tt-example">
          <span class="q-tt-ex-lbl">Пример</span>
          <span class="q-tt-ex-code">${esc(def.example)}</span>
        </div>
      ` : ""}
      ${pyLine ? `<div class="q-tt-py">${esc(pyLine)}</div>` : ""}
    `;
    tt.classList.remove("hidden");

    const r = anchorEl.getBoundingClientRect();
    const ttR = tt.getBoundingClientRect();
    let left = r.right + 10;
    if (left + ttR.width > window.innerWidth - 8) {
      left = Math.max(8, r.left - ttR.width - 10);
    }
    const top = Math.max(8, Math.min(window.innerHeight - ttR.height - 8, r.top));
    tt.style.left = `${Math.round(left)}px`;
    tt.style.top = `${Math.round(top)}px`;
  }

  function hideQuantorTooltip() {
    document.getElementById("quantor-tooltip")?.classList.add("hidden");
  }

  function renderQuantorsInto(container) {
    if (!container) return;
    const all = getAllQuantorEntries();
    const subcats = B.QUANTOR_SUBCATEGORIES || [];
    const counts = Object.create(null);
    all.forEach(e => { counts[e.def.subcat] = (counts[e.def.subcat] || 0) + 1; });

    const cntEl = container.querySelector('[data-q-role="count"]');
    if (cntEl) cntEl.textContent = String(all.length);

    const subWrap = container.querySelector('[data-q-role="subcats"]');
    if (subWrap) {
      const chipsHtml = [
        `<button type="button" class="q-subcat-chip span-2 ${activeQuantorSubcat === "all" ? "active" : ""}" style="--cat-color:#e11d48" data-q-subcat="all">
          <span class="q-subcat-chip-left"><span class="cat-dot" style="background:#e11d48"></span><span>Все кванторы и логика</span></span>
          <span class="q-subcat-cnt">${all.length}</span>
        </button>`,
        ...subcats.map(sc => `
          <button type="button" class="q-subcat-chip ${sc.id === activeQuantorSubcat ? "active" : ""}" style="--cat-color:${sc.color}" data-q-subcat="${esc(sc.id)}" title="${esc(sc.desc || sc.label)}">
            <span class="q-subcat-chip-left"><span class="cat-dot" style="background:${sc.color}"></span><span>${esc(sc.label)}</span></span>
            <span class="q-subcat-cnt">${counts[sc.id] || 0}</span>
          </button>
        `)
      ].join("");
      subWrap.innerHTML = chipsHtml;
      subWrap.querySelectorAll(".q-subcat-chip").forEach(btn => {
        btn.addEventListener("click", () => {
          activeQuantorSubcat = btn.dataset.qSubcat;
          quantorsQuery = "";
          document.querySelectorAll('[data-q-role="search"]').forEach(inp => { inp.value = ""; });
          renderAllQuantorViews();
        });
      });
    }

    const listWrap = container.querySelector('[data-q-role="list"]');
    if (!listWrap) return;

    const q = quantorsQuery.trim().toLowerCase();
    const filtered = all.filter(({ id, def, sample }) => {
      if (!q && activeQuantorSubcat !== "all" && def.subcat !== activeQuantorSubcat) return false;
      if (!q) return true;
      const hay = `${def.symbol || ""} ${def.title || ""} ${def.desc || ""} ${def.example || ""} ${id} ${sample}`.toLowerCase();
      return hay.includes(q);
    });

    if (!filtered.length) {
      listWrap.innerHTML = `<div class="muted" style="padding:12px 4px;text-align:center;">Кванторы не найдены.</div>`;
      return;
    }

    const showHeaders = Boolean(q) || activeQuantorSubcat === "all";
    const subLabelMap = Object.fromEntries(subcats.map(s => [s.id, s.label]));
    let lastSub = null;
    const htmlParts = [];
    for (const item of filtered) {
      if (showHeaders && item.def.subcat !== lastSub) {
        lastSub = item.def.subcat;
        htmlParts.push(`<div class="q-group-hdr">${esc(subLabelMap[lastSub] || lastSub)}</div>`);
      }
      htmlParts.push(`
        <div class="q-card" draggable="true" data-q-type="${esc(item.id)}" style="--q-color:${esc(item.def.color)}" aria-label="${esc(item.def.title)}: ${esc(item.def.desc || "")}">
          <span class="q-sym-badge">${esc(item.def.symbol || "Q")}</span>
          <div class="q-card-body">
            <div class="q-card-title">${esc(item.def.title)}</div>
            <div class="q-card-sub">${esc(item.def.example || item.sample)}</div>
          </div>
          <button type="button" class="q-card-add" data-q-add="${esc(item.id)}" title="Добавить на холст">+</button>
        </div>
      `);
    }
    listWrap.innerHTML = htmlParts.join("");

    listWrap.querySelectorAll(".q-card").forEach(el => {
      const bType = el.dataset.qType;
      const def = B.BLOCK_DEFS[bType];
      const entry = filtered.find(x => x.id === bType);
      el.addEventListener("mouseenter", () => showQuantorTooltip(def, el, entry?.sample));
      el.addEventListener("mouseleave", hideQuantorTooltip);
      el.addEventListener("dragstart", (e) => {
        hideQuantorTooltip();
        dragState = { kind: "palette", blockType: bType };
        e.dataTransfer.effectAllowed = "copy";
        try { e.dataTransfer.setData("text/plain", bType); } catch {}
      });
      el.addEventListener("dragend", () => { dragState = null; clearDropHighlights(); });
    });

    listWrap.querySelectorAll(".q-card-add").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        hideQuantorTooltip();
        const sim = getActiveSim();
        if (!sim) return;
        sim.blocks.push(B.createBlock(btn.dataset.qAdd, {}, null, null, customBlocks));
        syncBlocksToCode(sim);
        renderBlocksCanvas();
      });
    });
  }

  function renderAllQuantorViews() {
    document.querySelectorAll("[data-quantors-view]").forEach(el => renderQuantorsInto(el));
  }

  function setQuantorsWindowOpen(open) {
    quantorsWinOpen = Boolean(open);
    const win = document.getElementById("quantors-window");
    const topBtn = document.getElementById("btn-toggle-quantors-win");
    win?.classList.toggle("hidden", !quantorsWinOpen);
    topBtn?.classList.toggle("active", quantorsWinOpen);
    if (quantorsWinOpen) renderAllQuantorViews();
    else hideQuantorTooltip();
  }

  /* === Плавающее окно операторов, сравнений и греческого алфавита === */
  const OPS_WIN_GROUPS = [
    { title: "Арифметика", items: ["+", "−", "×", "÷", "·", "^", "**", "//", "%", "(", ")"] },
    { title: "Сравнения и отношения", items: ["=", "==", "≠", "≈", ">", "<", "≥", "≤", "∈", "∉", "⊆", "⊇", "≡"] },
    { title: "Логика", items: ["∧", "∨", "¬", "⇒", "←", "↔"] },
    { title: "Латинские буквы (константы и переменные)", items: [..."abcdefghijklmnopqrstuvwxyz", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"] },
    { title: "Греческий алфавит", items: ["α", "β", "γ", "δ", "ε", "ζ", "η", "θ", "ι", "κ", "λ", "μ", "ν", "ξ", "π", "ρ", "σ", "τ", "υ", "φ", "χ", "ψ", "ω", "Γ", "Δ", "Θ", "Λ", "Ξ", "Π", "Σ", "Φ", "Ψ", "Ω", "∞"] }
  ];

  function setOpsWindowOpen(open) {
    opsWinOpen = Boolean(open);
    const win = document.getElementById("ops-window");
    const btn = document.getElementById("btn-toggle-ops-win");
    win?.classList.toggle("hidden", !opsWinOpen);
    btn?.classList.toggle("active", opsWinOpen);
  }

  function setOpsWindowPinned(pinned) {
    opsWinPinned = Boolean(pinned);
    const win = document.getElementById("ops-window");
    const btn = document.getElementById("btn-pin-ops-win");
    win?.classList.toggle("is-pinned", opsWinPinned);
    if (btn) {
      btn.classList.toggle("active", opsWinPinned);
      btn.textContent = opsWinPinned ? "Закреплено" : "Закрепить";
      btn.title = opsWinPinned ? "Открепить окно (разрешить перемещение и изменение размера)" : "Зафиксировать окно";
      btn.setAttribute("aria-pressed", opsWinPinned ? "true" : "false");
    }
    try { localStorage.setItem("scs-ops-win-pinned", opsWinPinned ? "1" : "0"); } catch {}
  }

  function renderOpsWindowContent() {
    const body = document.getElementById("ops-win-body");
    if (!body || body.dataset.ready === "1") return;
    body.innerHTML = OPS_WIN_GROUPS.map(group => `
      <div class="ops-group">
        <div class="ops-group-title">${esc(group.title)}</div>
        <div class="ops-grid">
          ${group.items.map(sym => `<button type="button" class="ops-sym-btn" data-sym="${esc(sym)}" title="Вставить ${esc(sym)}">${esc(sym)}</button>`).join("")}
        </div>
      </div>
    `).join("");
    body.dataset.ready = "1";
    body.querySelectorAll(".ops-sym-btn").forEach(btn => {
      // Не забираем фокус у поля блока — курсор остаётся на месте вставки
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => insertAtCursor(btn.dataset.sym || ""));
    });
  }

  function insertAtCursor(text) {
    const isEditable = (el) => Boolean(el && el.isConnected && (
      (el.matches && el.matches(".ws-pill-input, .ws-param-input")) || el.id === "sim-code-editor"
    ));
    let target = isEditable(document.activeElement) ? document.activeElement : (isEditable(lastEditTarget) ? lastEditTarget : null);
    if (!target) {
      showToast("Кликните в поле блока, чтобы вставить символ");
      return;
    }
    const val = String(target.value ?? "");
    const start = typeof target.selectionStart === "number" ? target.selectionStart : val.length;
    const end = typeof target.selectionEnd === "number" ? target.selectionEnd : start;
    target.value = val.slice(0, start) + text + val.slice(end);
    const pos = start + text.length;
    try { target.focus(); target.setSelectionRange(pos, pos); } catch {}
    target.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function renderPalette() {
    const catWrap = document.getElementById("palette-categories");
    const listWrap = document.getElementById("palette-blocks");
    if (!catWrap || !listWrap) return;

    catWrap.innerHTML = B.CATEGORIES.map(c => `
      <button type="button" class="cat-chip ${c.id === activeCategory ? "active" : ""}" style="--cat-color:${c.color}" data-cat-id="${c.id}">
        <span class="cat-dot" style="background:${c.color}"></span>
        <span>${esc(c.label)}</span>
      </button>
    `).join("");

    catWrap.querySelectorAll(".cat-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        activeCategory = btn.dataset.catId;
        paletteQuery = "";
        const search = document.getElementById("palette-search");
        if (search) search.value = "";
        renderPalette();
      });
    });

    const items = getAllBlockDefsForCat(activeCategory);
    if (!items.length) {
      listWrap.innerHTML = `<div class="muted" style="padding:10px 4px;text-align:center;">${
        activeCategory === "custom"
          ? "У вас пока нет своих блоков. Нажмите «+ Создать свой блок» ниже!"
          : "Ничего не найдено."
      }</div>`;
      return;
    }

    listWrap.innerHTML = items.map(it => `
      <div class="pal-block" draggable="true" data-pal-type="${esc(it.id)}" style="--blk-color:${esc(it.color)}" aria-label="${esc(it.title)}">
        <div class="pal-block-main">
          <div class="pal-block-title">${esc(it.title)}</div>
          <div class="pal-block-sub">${esc(it.sub)}</div>
        </div>
        <div style="display:flex;gap:4px;align-items:center;">
          ${it.isCustom ? `<button type="button" class="pal-block-del" data-del-custom="${esc(it.id)}" title="Удалить свой блок">×</button>` : ""}
          <button type="button" class="pal-block-add" data-add-type="${esc(it.id)}" title="Добавить блок на холст">+</button>
        </div>
      </div>
    `).join("");

    listWrap.querySelectorAll(".pal-block").forEach(el => {
      const pType = el.dataset.palType;
      const item = items.find(x => x.id === pType);
      const bDef = B.BLOCK_DEFS[pType] || (item?.isCustom ? {
        cat: "custom",
        symbol: "Мой",
        color: item.color,
        title: item.title,
        desc: "Пользовательский блок со своим шаблоном Python-кода.",
        example: item.sub,
        template: item.sub
      } : null);
      if (bDef) {
        el.addEventListener("mouseenter", () => showQuantorTooltip(bDef, el, item?.sub));
        el.addEventListener("mouseleave", hideQuantorTooltip);
      }
      el.addEventListener("dragstart", (e) => {
        hideQuantorTooltip();
        dragState = { kind: "palette", blockType: pType };
        e.dataTransfer.effectAllowed = "copy";
        try { e.dataTransfer.setData("text/plain", pType); } catch {}
      });
      el.addEventListener("dragend", () => { dragState = null; clearDropHighlights(); });
    });

    listWrap.querySelectorAll(".pal-block-add").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const sim = getActiveSim();
        if (!sim) return;
        sim.blocks.push(B.createBlock(btn.dataset.addType, {}, null, null, customBlocks));
        syncBlocksToCode(sim);
        renderBlocksCanvas();
      });
    });

    listWrap.querySelectorAll(".pal-block-del").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const delId = btn.dataset.delCustom;
        const cDef = customBlocks.find(c => c.id === delId);
        // Перед удалением разворачиваем уже стоящие на холстах экземпляры в custom_code с подставленным кодом
        const inlineDeleted = (list) => {
          for (const blk of (list || [])) {
            if (blk.type === delId && cDef) {
              let code = String(cDef.template || "pass");
              for (const pName of (cDef.params || [])) {
                code = code.split(`{${pName}}`).join(String(blk.fields?.[pName] ?? "0"));
              }
              blk.type = "custom_code";
              blk.fields = { code };
            }
            if (blk.children) inlineDeleted(blk.children);
            if (blk.elseChildren) inlineDeleted(blk.elseChildren);
          }
        };
        sims.forEach(s => inlineDeleted(s.blocks));
        customBlocks = customBlocks.filter(c => c.id !== delId);
        const cur = getActiveSim();
        if (cur) {
          syncBlocksToCode(cur);
          renderBlocksCanvas();
        }
        saveState();
        renderPalette();
        showToast("Свой блок удалён (код на холсте сохранён)");
      });
    });
  }

  function clearDropHighlights() {
    document.querySelectorAll(".drop-before, .drop-after, .is-slot-over, .is-drag-over, .is-expr-over").forEach(el => {
      el.classList.remove("drop-before", "drop-after", "is-slot-over", "is-drag-over", "is-expr-over");
    });
  }

  // Вставка перетащенного блока-выражения прямо в поле блока (подстановка кода в позицию курсора)
  function insertDraggedBlockIntoField(input, sim) {
    if (!dragState || !input || !sim) return;
    const sourceKind = dragState.kind;
    const sourceId = dragState.blockId;
    const sourceType = dragState.blockType;
    let block = null;
    if (sourceKind === "palette") {
      block = B.createBlock(sourceType, {}, null, null, customBlocks);
    } else if (sourceKind === "canvas") {
      const src = findBlockLocation(sim.blocks, sourceId);
      block = src ? src.block : null;
    }
    if (!block) return;
    const targetWrap = input.closest(".ws-block");
    const targetId = targetWrap?.dataset.blockId || null;
    if (sourceKind === "canvas" && targetId && (sourceId === targetId || containsBlockId(block, targetId))) {
      showToast("Нельзя вложить блок в самого себя");
      return;
    }
    const expr = B.blockToExpression(block, customBlocks);
    if (!expr) {
      showToast("Этот блок нельзя вставить как выражение в поле (нужен блок-значение или квантор)");
      return;
    }
    const val = String(input.value ?? "");
    const focused = document.activeElement === input || lastEditTarget === input;
    let start = focused && typeof input.selectionStart === "number" ? input.selectionStart : val.length;
    let end = focused && typeof input.selectionEnd === "number" ? input.selectionEnd : start;
    if (start < 0 || start > val.length) start = val.length;
    if (end < start || end > val.length) end = start;
    const middle = val.trim() ? `(${expr})` : expr;
    input.value = val.slice(0, start) + middle + val.slice(end);
    const pos = start + middle.length;
    try { input.focus(); input.setSelectionRange(pos, pos); } catch {}
    input.dispatchEvent(new Event("input", { bubbles: true }));
    if (sourceKind === "canvas") {
      const src = findBlockLocation(sim.blocks, sourceId);
      if (src) src.list.splice(src.index, 1);
      dragState = null;
      syncBlocksToCode(sim);
      renderBlocksCanvas();
    } else {
      dragState = null;
    }
    clearDropHighlights();
    showToast("Блок вставлен в поле как выражение");
  }

  function buildBlockElement(blk, sim) {
    const def = B.BLOCK_DEFS[blk.type];
    const cDef = !def ? customBlocks.find(c => c.id === blk.type) : null;
    const color = def?.color || cDef?.color || "#475569";
    const isContainer = Boolean(def?.isContainer);
    const hasElse = Boolean(def?.hasElse);

    const wrap = document.createElement("div");
    wrap.className = `ws-block${isContainer ? " is-container" : ""}`;
    wrap.dataset.blockId = blk.id;
    wrap.style.setProperty("--blk-color", color);

    const head = document.createElement("div");
    head.className = "ws-block-head";
    head.draggable = true;
    const tipDef = def || (cDef ? {
      cat: "custom",
      symbol: "Мой",
      color: cDef.color,
      title: cDef.title,
      desc: "Пользовательский блок со своим шаблоном Python-кода.",
      example: cDef.template,
      template: cDef.template
    } : null);
    if (tipDef && tipDef.desc) {
      head.addEventListener("mouseenter", () => {
        if (!dragState) showQuantorTooltip(tipDef, head);
      });
      head.addEventListener("mouseleave", hideQuantorTooltip);
    }

    const grip = document.createElement("span");
    grip.className = "ws-drag-grip";
    grip.textContent = "⋮⋮";
    head.appendChild(grip);

    // Собираем текстовые подписи и редактируемые inline-поля (пилюли блока)
    const parts = def
      ? def.parts
      : (cDef
          ? [cDef.title, ...(cDef.params || []).flatMap(p => [p + "=", { f: p, w: 62 }])]
          : ["Python:", { f: "code", w: 230 }]);

    for (const part of parts) {
      if (typeof part === "string") {
        const sp = document.createElement("span");
        sp.className = "ws-txt";
        sp.textContent = part;
        head.appendChild(sp);
      } else {
        const val = blk.fields?.[part.f] ?? "";
        if (part.kind === "select") {
          const sel = document.createElement("select");
          sel.className = "ws-pill-select";
          sel.style.width = `${part.w || 90}px`;
          for (const opt of (part.opts || [])) {
            const o = document.createElement("option");
            o.value = opt.v; o.textContent = opt.l;
            if (String(val) === String(opt.v)) o.selected = true;
            sel.appendChild(o);
          }
          sel.addEventListener("mousedown", e => e.stopPropagation());
          sel.addEventListener("change", () => {
            blk.fields[part.f] = sel.value;
            syncBlocksToCode(sim);
          });
          head.appendChild(sel);
        } else {
          const inp = document.createElement("input");
          inp.type = "text";
          inp.className = "ws-pill-input";
          inp.value = String(val);
          inp.dataset.field = part.f || "";
          inp.title = "Поле-выражение: сюда можно перетащить блок-значение или квантор";
          inp.style.width = `${Math.max(36, part.w || 68)}px`;
          inp.addEventListener("mousedown", e => e.stopPropagation());
          inp.addEventListener("focus", () => { head.draggable = false; hideQuantorTooltip(); lastEditTarget = inp; });
          inp.addEventListener("blur", () => { head.draggable = true; });
          inp.addEventListener("input", () => {
            blk.fields[part.f] = inp.value;
            // Живое обновление кода Python без перерисовки холста (фокус не теряется!)
            syncBlocksToCode(sim);
          });
          // Поле блока — слот для блока-выражения / вложенного квантора
          inp.addEventListener("dragover", (e) => {
            if (!dragState) return;
            e.preventDefault();
            e.stopPropagation();
            clearDropHighlights();
            inp.classList.add("is-expr-over");
          });
          inp.addEventListener("dragleave", () => inp.classList.remove("is-expr-over"));
          inp.addEventListener("drop", (e) => {
            if (!dragState) return;
            e.preventDefault();
            e.stopPropagation();
            insertDraggedBlockIntoField(inp, sim);
          });
          head.appendChild(inp);
        }
      }
    }

    // Кнопки сворачивания вложенных блоков, дублирования и удаления блока
    const nestedKidsCount = (blk.children?.length || 0) + (blk.elseChildren?.length || 0);
    if (nestedKidsCount > 0) {
      wrap.classList.toggle("is-collapsed", Boolean(blk.collapsed));
      const collBtn = document.createElement("button");
      collBtn.type = "button";
      collBtn.className = "ws-tool-btn ws-collapse-btn";
      collBtn.title = blk.collapsed ? "Показать вложенные блоки" : "Скрыть вложенные блоки";
      collBtn.textContent = blk.collapsed ? `▸ ${nestedKidsCount}` : "▾";
      collBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        blk.collapsed = !blk.collapsed;
        renderBlocksCanvas();
      });
      // кнопка будет добавлена в tools ниже
      wrap.dataset.collapseBtnPending = "1";
      // создаём tools заранее и сразу кладём кнопку сворачивания
      const tempTools = document.createElement("div");
      tempTools.className = "ws-block-tools";
      tempTools.appendChild(collBtn);
      head.appendChild(tempTools);
      wrap._hadCollapseTools = tempTools;
    }
    const tools = wrap._hadCollapseTools || document.createElement("div");
    if (!wrap._hadCollapseTools) {
      tools.className = "ws-block-tools";
      head.appendChild(tools);
    }
    const dupBtn = document.createElement("button");
    dupBtn.type = "button";
    dupBtn.className = "ws-tool-btn";
    dupBtn.title = "Дублировать блок";
    dupBtn.textContent = "⧉";
    dupBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const loc = findBlockLocation(sim.blocks, blk.id);
      if (!loc) return;
      loc.list.splice(loc.index + 1, 0, B.cloneBlockDeep(blk));
      syncBlocksToCode(sim);
      renderBlocksCanvas();
    });
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "ws-tool-btn del";
    delBtn.title = "Удалить блок";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const loc = findBlockLocation(sim.blocks, blk.id);
      if (!loc) return;
      loc.list.splice(loc.index, 1);
      syncBlocksToCode(sim);
      renderBlocksCanvas();
    });
    tools.appendChild(dupBtn);
    tools.appendChild(delBtn);
    head.appendChild(tools);
    wrap.appendChild(head);

    // Панель параметров и живых слайдеров для параметрических уравнений и слайдеров переменных
    if (def?.hasParamPanel) {
      wrap.appendChild(buildParamPanel(blk, sim, wrap));
    }

    // Drag start для перетаскивания уже существующего блока
    head.addEventListener("dragstart", (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") { e.preventDefault(); return; }
      e.stopPropagation();
      dragState = { kind: "canvas", blockId: blk.id };
      wrap.classList.add("is-dragging");
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", blk.id); } catch {}
    });
    head.addEventListener("dragend", () => {
      wrap.classList.remove("is-dragging");
      dragState = null;
      clearDropHighlights();
    });

    // Drop до/после блока
    head.addEventListener("dragover", (e) => {
      if (!dragState) return;
      if (dragState.kind === "canvas" && dragState.blockId === blk.id) return;
      e.preventDefault();
      e.stopPropagation();
      clearDropHighlights();
      const r = head.getBoundingClientRect();
      wrap.classList.add(e.clientY < r.top + r.height / 2 ? "drop-before" : "drop-after");
    });
    head.addEventListener("drop", (e) => {
      if (!dragState) return;
      e.preventDefault();
      e.stopPropagation();
      const r = head.getBoundingClientRect();
      const insertAfter = e.clientY >= r.top + r.height / 2;
      handleDropRelative(sim, blk.id, insertAfter);
      clearDropHighlights();
    });

    // Внутренний слот C-блока (циклы / если) или вложенные блоки для любого другого блока
    if (isContainer) {
      wrap.appendChild(buildSlotElement(blk, "children", sim, "Перетащите блоки внутрь..."));
      if (hasElse) {
        const mid = document.createElement("div");
        mid.className = "ws-c-mid";
        mid.textContent = "иначе";
        wrap.appendChild(mid);
        wrap.appendChild(buildSlotElement(blk, "elseChildren", sim, "Блоки ветки «иначе»..."));
      }
      const cap = document.createElement("div");
      cap.className = "ws-c-cap";
      wrap.appendChild(cap);
    } else {
      const nestSlot = buildSlotElement(blk, "children", sim, "＋ вложить блок");
      nestSlot.classList.add("ws-nest-body");
      wrap.appendChild(nestSlot);
      wrap.classList.add("has-nest");
    }

    return wrap;
  }

  function replaceIdentifierInText(text, oldName, newName) {
    if (!text || !oldName || oldName === newName) return text;
    const esc = String(oldName).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?<![\\w$\\u0370-\\u03FF\\u0400-\\u04FF])${esc}(?![\\w$\\u0370-\\u03FF\\u0400-\\u04FF])`, "gu");
    return String(text).replace(re, newName);
  }

  function isValidIdentifierName(name) {
    return /^[A-Za-z_$\u0370-\u03FF\u0400-\u04FF][\w$\u0370-\u03FF\u0400-\u04FF]*$/u.test(String(name || ""));
  }

  function buildVarSliderPanel(blk, sim, wrap) {
    const panel = document.createElement("div");
    panel.className = "ws-param-panel";

    const cfg = document.createElement("div");
    cfg.className = "ws-param-config";
    const mkCfg = (caption, field, width) => {
      const lab = document.createElement("label");
      lab.className = "ws-param-cfg-item";
      const cap = document.createElement("span");
      cap.textContent = caption;
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "ws-param-input";
      inp.dataset.paramField = field;
      inp.value = String(blk.fields?.[field] ?? "");
      inp.style.width = `${width}px`;
      inp.addEventListener("input", () => {
        blk.fields[field] = inp.value;
        syncBlocksToCode(sim);
        refreshSlider();
      });
      lab.appendChild(cap);
      lab.appendChild(inp);
      return lab;
    };
    cfg.appendChild(mkCfg("от", "min", 48));
    cfg.appendChild(mkCfg("до", "max", 48));
    cfg.appendChild(mkCfg("шаг", "step", 46));
    panel.appendChild(cfg);

    const sliders = document.createElement("div");
    sliders.className = "ws-param-sliders";
    panel.appendChild(sliders);

    function refreshSlider() {
      const min = Number(blk.fields?.min);
      const max = Number(blk.fields?.max);
      const step = Number(blk.fields?.step);
      const lo = Number.isFinite(min) ? min : -5;
      const hi = Number.isFinite(max) && max > lo ? max : lo + 10;
      const st = Number.isFinite(step) && step > 0 ? step : Math.max(1e-4, (hi - lo) / 200);
      const rawVal = Number(blk.fields?.value);
      const val = Number.isFinite(rawVal) ? Math.max(lo, Math.min(hi, rawVal)) : lo;
      blk.fields.value = B.formatParamNumber(val);
      sliders.innerHTML = "";
      const row = document.createElement("div");
      row.className = "ws-param-row";
      const nameEl = document.createElement("input");
      nameEl.type = "text";
      nameEl.className = "ws-param-name-input";
      nameEl.value = blk.fields?.name || "x";
      nameEl.title = "Изменить букву переменной";
      nameEl.addEventListener("change", () => {
        const nv = nameEl.value.trim();
        if (!isValidIdentifierName(nv)) {
          showToast("Некорректное имя переменной");
          nameEl.value = blk.fields?.name || "x";
          return;
        }
        blk.fields.name = nv;
        const headNameInput = wrap?.querySelector('.ws-pill-input[data-field="name"]');
        if (headNameInput) headNameInput.value = nv;
        syncBlocksToCode(sim);
        if (outputs.has(sim.id)) runSimulation(sim.id, false);
      });
      const range = document.createElement("input");
      range.type = "range";
      range.className = "ws-param-range";
      range.min = String(lo);
      range.max = String(hi);
      range.step = String(st);
      range.value = String(val);
      const num = document.createElement("input");
      num.type = "number";
      num.className = "ws-param-num";
      num.step = String(st);
      num.value = B.formatParamNumber(val);
      const apply = (raw, mode) => {
        const n = Number(raw);
        if (!Number.isFinite(n)) return;
        const clamped = Math.max(lo, Math.min(hi, n));
        blk.fields.value = B.formatParamNumber(clamped);
        range.value = String(clamped);
        num.value = blk.fields.value;
        syncBlocksToCode(sim);
        if (mode === "always" || (mode === "if-run" && outputs.has(sim.id))) runSimulation(sim.id, false);
      };
      range.addEventListener("input", () => apply(range.value, "if-run"));
      range.addEventListener("change", () => apply(range.value, "always"));
      num.addEventListener("input", () => apply(num.value, "if-run"));
      num.addEventListener("change", () => apply(num.value, "always"));
      row.appendChild(nameEl);
      row.appendChild(range);
      row.appendChild(num);
      sliders.appendChild(row);
    }
    refreshSlider();

    // Имя переменной редактируется и в заголовке блока — синхронизируем поле слайдера
    const nameInput = wrap?.querySelector('.ws-pill-input[data-field="name"]');
    if (nameInput) {
      nameInput.addEventListener("input", () => {
        const nameEl = sliders.querySelector(".ws-param-name-input");
        if (nameEl) nameEl.value = nameInput.value;
      });
    }
    return panel;
  }

  function buildParamPanel(blk, sim, wrap) {
    if (blk.type === "var_slider") return buildVarSliderPanel(blk, sim, wrap);
    const panel = document.createElement("div");
    panel.className = "ws-param-panel";

    const cfg = document.createElement("div");
    cfg.className = "ws-param-config";
    const mkField = (caption, field, width) => {
      const lab = document.createElement("label");
      lab.className = "ws-param-cfg-item";
      const cap = document.createElement("span");
      cap.textContent = caption;
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "ws-param-input";
      inp.dataset.paramField = field;
      inp.value = String(blk.fields?.[field] ?? "");
      inp.style.width = `${width}px`;
      inp.title = "Поле параметрического блока (можно перетащить блок-выражение)";
      inp.addEventListener("input", () => {
        blk.fields[field] = inp.value;
        syncBlocksToCode(sim);
        if (field === "params") renderSliders();
      });
      // Поле тоже поддерживает вставку блоков-выражений
      inp.addEventListener("dragover", (e) => {
        if (!dragState) return;
        e.preventDefault();
        e.stopPropagation();
        clearDropHighlights();
        inp.classList.add("is-expr-over");
      });
      inp.addEventListener("dragleave", () => inp.classList.remove("is-expr-over"));
      inp.addEventListener("drop", (e) => {
        if (!dragState) return;
        e.preventDefault();
        e.stopPropagation();
        insertDraggedBlockIntoField(inp, sim);
      });
      lab.appendChild(cap);
      lab.appendChild(inp);
      return lab;
    };

    cfg.appendChild(mkField("t от", "tMin", 42));
    cfg.appendChild(mkField("до", "tMax", 54));
    cfg.appendChild(mkField("шагов", "steps", 42));
    cfg.appendChild(mkField("Параметры:", "params", 205));

    const addParamBtn = document.createElement("button");
    addParamBtn.type = "button";
    addParamBtn.className = "flat-btn xs ws-add-param-btn";
    addParamBtn.textContent = "+ параметр";
    addParamBtn.title = "Добавить новый слайдер-параметр в это уравнение";
    addParamBtn.addEventListener("click", () => {
      const specs = B.parseParamSpecs(blk.fields?.params);
      const used = new Set(specs.map(s => s.name));
      const pool = "abcdefghijklmnopqrstuvwxyz".split("").filter(ch => !["t", "x", "y", "z"].includes(ch));
      let newName = pool.find(ch => !used.has(ch));
      if (!newName) {
        let i = 1;
        while (used.has(`p${i}`)) i++;
        newName = `p${i}`;
      }
      specs.push({ name: newName, value: 1, min: 0, max: 5, step: 0.1 });
      blk.fields.params = B.formatParamSpecs(specs);
      if (paramsInput) paramsInput.value = blk.fields.params;
      syncBlocksToCode(sim);
      renderSliders();
      if (outputs.has(sim.id)) runSimulation(sim.id, false);
      const nameInputs = sliders.querySelectorAll(".ws-param-name-input");
      const last = nameInputs[nameInputs.length - 1];
      if (last) { last.focus(); last.select(); }
    });
    cfg.appendChild(addParamBtn);
    panel.appendChild(cfg);

    // Дополнительные измерения: для каждого можно задать имя и уравнение
    const extraBox = document.createElement("div");
    extraBox.className = "ws-extra-dims";
    const extraTitle = document.createElement("div");
    extraTitle.className = "ws-extra-dims-title";
    const extraRows = document.createElement("div");
    extraRows.className = "ws-extra-dims-list";
    const addDimBtn = document.createElement("button");
    addDimBtn.type = "button";
    addDimBtn.className = "flat-btn xs ws-add-param-btn";
    addDimBtn.textContent = "+ измерение";
    addDimBtn.title = "Добавить новое измерение и задать для него уравнение";
    extraBox.appendChild(extraTitle);
    extraBox.appendChild(extraRows);
    extraBox.appendChild(addDimBtn);
    panel.appendChild(extraBox);

    const sliders = document.createElement("div");
    sliders.className = "ws-param-sliders";
    panel.appendChild(sliders);
    const paramsInput = cfg.querySelector('[data-param-field="params"]');

    function writeExtraDims(dims) {
      blk.fields.extraDims = (dims || []).map(d => `${d.name} = ${d.expr}`).join("; ");
      syncBlocksToCode(sim);
    }

    function renderExtraDims() {
      const dims = B.parseExtraDims(blk.fields?.extraDims);
      extraRows.innerHTML = "";
      if (dims.length) {
        extraTitle.textContent = `Доп. измерения (вычисляются, но не на графике): ${dims.map(d => d.name).join(", ")}`;
      } else {
        extraTitle.textContent = "Доп. измерения (не отображаются на графике):";
      }
      dims.forEach((dim, idx) => {
        const row = document.createElement("div");
        row.className = "ws-extra-dim-row";
        const nameInp = document.createElement("input");
        nameInp.type = "text";
        nameInp.className = "ws-param-name-input";
        nameInp.value = dim.name;
        nameInp.title = "Имя измерения";
        const eq = document.createElement("span");
        eq.className = "ws-extra-dim-eq";
        eq.textContent = "=";
        const exprInp = document.createElement("input");
        exprInp.type = "text";
        exprInp.className = "ws-extra-dim-expr";
        exprInp.value = dim.expr;
        exprInp.placeholder = "например, cos(t)";
        exprInp.title = "Уравнение для этого измерения (можно использовать t и параметры)";
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "ws-tool-btn del";
        delBtn.textContent = "×";
        delBtn.title = "Удалить измерение";
        const commit = (run = false) => {
          dim.name = nameInp.value.trim() || dim.name;
          dim.expr = exprInp.value;
          writeExtraDims(dims);
          if (run && outputs.has(sim.id)) runSimulation(sim.id, false);
        };
        nameInp.addEventListener("input", () => {
          dim.name = nameInp.value.trim();
          writeExtraDims(dims);
          extraTitle.textContent = dims.length
            ? `Доп. измерения (вычисляются, но не на графике): ${dims.map(d => d.name || "?").join(", ")}`
            : "Доп. измерения (не отображаются на графике):";
        });
        nameInp.addEventListener("change", () => {
          if (!isValidIdentifierName(nameInp.value.trim()) || ["t", "x", "y", "z"].includes(nameInp.value.trim())) {
            showToast("Некорректное или зарезервированное имя измерения");
            nameInp.value = dim.name;
          } else {
            dim.name = nameInp.value.trim();
          }
          commit(true);
        });
        exprInp.addEventListener("input", () => commit(false));
        exprInp.addEventListener("change", () => commit(true));
        delBtn.addEventListener("click", () => {
          dims.splice(idx, 1);
          writeExtraDims(dims);
          renderExtraDims();
          if (outputs.has(sim.id)) runSimulation(sim.id, false);
        });
        row.appendChild(nameInp);
        row.appendChild(eq);
        row.appendChild(exprInp);
        row.appendChild(delBtn);
        extraRows.appendChild(row);
      });
    }

    addDimBtn.addEventListener("click", () => {
      const dims = B.parseExtraDims(blk.fields?.extraDims);
      const params = B.parseParamSpecs(blk.fields?.params);
      const used = new Set([...dims.map(d => d.name), ...params.map(p => p.name)]);
      const pool = ["w", "v", "u", "q", "s", "r", "m", "n", "k", "p", ..."abcdefghijklmnopqrstuvwxyz".split("")].filter(ch => !["t", "x", "y", "z"].includes(ch));
      let newName = pool.find(ch => !used.has(ch));
      if (!newName) {
        let i = 4;
        while (used.has(`d${i}`)) i++;
        newName = `d${i}`;
      }
      dims.push({ name: newName, expr: "0" });
      writeExtraDims(dims);
      renderExtraDims();
      const inputs = extraRows.querySelectorAll(".ws-extra-dim-expr");
      const last = inputs[inputs.length - 1];
      if (last) { last.focus(); last.select(); }
    });

    renderExtraDims();

    function renderSliders() {
      const specs = B.parseParamSpecs(blk.fields?.params);
      sliders.innerHTML = "";
      if (!specs.length) {
        const hint = document.createElement("div");
        hint.className = "ws-param-empty";
        hint.textContent = "Формат параметров: a=2 [0, 5, 0.1]; b=1 [0, 5, 0.1]";
        sliders.appendChild(hint);
        return;
      }
      specs.forEach((spec, specIdx) => {
        const row = document.createElement("div");
        row.className = "ws-param-row";
        const nameEl = document.createElement("input");
        nameEl.type = "text";
        nameEl.className = "ws-param-name-input";
        nameEl.value = spec.name;
        nameEl.title = "Изменить букву параметра";
        nameEl.addEventListener("change", () => {
          const oldName = spec.name;
          const newName = nameEl.value.trim();
          if (!isValidIdentifierName(newName) || ["t", "x", "y", "z"].includes(newName) ||
              specs.some((s, i) => i !== specIdx && s.name === newName)) {
            showToast("Некорректное, зарезервированное или занятое имя параметра");
            nameEl.value = oldName;
            return;
          }
          if (newName === oldName) return;
          spec.name = newName;
          // Меняем букву параметра в формулах этого блока
          const exprFields = ["xExpr", "yExpr", "zExpr", "extraDims", "tMin", "tMax"];
          for (const field of exprFields) {
            if (typeof blk.fields?.[field] === "string" && blk.fields[field]) {
              blk.fields[field] = replaceIdentifierInText(blk.fields[field], oldName, newName);
              const domInput = wrap?.querySelector(`[data-field="${field}"], [data-param-field="${field}"]`);
              if (domInput && domInput.value !== blk.fields[field]) domInput.value = blk.fields[field];
            }
          }
          blk.fields.params = B.formatParamSpecs(specs);
          if (paramsInput) paramsInput.value = blk.fields.params;
          renderExtraDims();
          syncBlocksToCode(sim);
          if (outputs.has(sim.id)) runSimulation(sim.id, false);
        });

        const range = document.createElement("input");
        range.type = "range";
        range.className = "ws-param-range";
        range.min = String(spec.min);
        range.max = String(spec.max);
        range.step = String(spec.step);
        range.value = String(spec.value);
        range.title = `${spec.name}: ${spec.min} … ${spec.max} (шаг ${spec.step})`;

        const num = document.createElement("input");
        num.type = "number";
        num.className = "ws-param-num";
        num.step = String(spec.step);
        num.value = B.formatParamNumber(spec.value);

        const apply = (rawVal, mode) => {
          const val = Number(rawVal);
          if (!Number.isFinite(val)) return;
          spec.value = Math.max(spec.min, Math.min(spec.max, val));
          range.value = String(spec.value);
          num.value = B.formatParamNumber(spec.value);
          blk.fields.params = B.formatParamSpecs(specs);
          if (paramsInput) paramsInput.value = blk.fields.params;
          syncBlocksToCode(sim);
          if (mode === "always" || (mode === "if-run" && outputs.has(sim.id))) {
            runSimulation(sim.id, false);
          }
        };
        range.addEventListener("input", () => apply(range.value, "if-run"));
        range.addEventListener("change", () => apply(range.value, "always"));
        num.addEventListener("input", () => apply(num.value, "if-run"));
        num.addEventListener("change", () => apply(num.value, "always"));

        row.appendChild(nameEl);
        row.appendChild(range);
        row.appendChild(num);
        sliders.appendChild(row);
      });
    }
    renderSliders();
    return panel;
  }

  function buildSlotElement(parentBlk, prop, sim, emptyText) {
    const slot = document.createElement("div");
    slot.className = "ws-c-body";
    slot.dataset.slotParent = parentBlk.id;
    slot.dataset.slotProp = prop;

    const kids = parentBlk[prop] || [];
    slot.classList.toggle("has-kids", kids.length > 0);
    if (!kids.length) {
      const ph = document.createElement("div");
      ph.className = "ws-c-placeholder";
      ph.textContent = emptyText;
      slot.appendChild(ph);
    } else {
      kids.forEach(ch => slot.appendChild(buildBlockElement(ch, sim)));
    }

    slot.addEventListener("dragover", (e) => {
      if (!dragState) return;
      e.preventDefault();
      e.stopPropagation();
      clearDropHighlights();
      slot.classList.add("is-slot-over");
    });
    slot.addEventListener("drop", (e) => {
      if (!dragState) return;
      e.preventDefault();
      e.stopPropagation();
      handleDropIntoSlot(sim, parentBlk.id, prop);
      clearDropHighlights();
    });
    return slot;
  }

  function handleDropRelative(sim, targetBlockId, insertAfter) {
    if (!dragState) return;
    if (dragState.kind === "palette") {
      const loc = findBlockLocation(sim.blocks, targetBlockId);
      if (!loc) return;
      const nb = B.createBlock(dragState.blockType, {}, null, null, customBlocks);
      loc.list.splice(loc.index + (insertAfter ? 1 : 0), 0, nb);
    } else if (dragState.kind === "canvas") {
      if (dragState.blockId === targetBlockId) return;
      const src = findBlockLocation(sim.blocks, dragState.blockId);
      if (!src) return;
      if (containsBlockId(src.block, targetBlockId)) return; // запрет циклического вложения
      const [moved] = src.list.splice(src.index, 1);
      const dst = findBlockLocation(sim.blocks, targetBlockId);
      if (!dst) { sim.blocks.push(moved); }
      else dst.list.splice(dst.index + (insertAfter ? 1 : 0), 0, moved);
    }
    dragState = null;
    syncBlocksToCode(sim);
    renderBlocksCanvas();
  }

  function handleDropIntoSlot(sim, parentId, prop) {
    if (!dragState) return;
    const arr = findSlotArray(sim, parentId, prop);
    if (!arr) return;
    if (dragState.kind === "palette") {
      arr.push(B.createBlock(dragState.blockType, {}, null, null, customBlocks));
    } else if (dragState.kind === "canvas") {
      const src = findBlockLocation(sim.blocks, dragState.blockId);
      if (!src) return;
      if (parentId && containsBlockId(src.block, parentId)) return;
      const [moved] = src.list.splice(src.index, 1);
      const targetArr = findSlotArray(sim, parentId, prop);
      if (targetArr) targetArr.push(moved);
    }
    dragState = null;
    syncBlocksToCode(sim);
    renderBlocksCanvas();
  }

  function renderBlocksCanvas() {
    const canvasEl = document.getElementById("blocks-canvas");
    const sim = getActiveSim();
    if (!canvasEl || !sim) return;

    canvasEl.innerHTML = "";
    updateBlockBadges(sim);

    if (!sim.blocks.length) {
      const hero = document.createElement("div");
      hero.className = "empty-slide-hero";
      hero.innerHTML = `
        <div class="empty-slide-badge">Пустой слайд · Блоки + Кванторы + Python</div>
        <div class="empty-slide-title">Соберите любую симуляцию из блоков</div>
        <div class="empty-slide-desc">
          Перетащите цветные блоки из палитры слева прямо сюда (или вложите их внутрь циклов и условий) — рядом сразу напишется безопасный Python-код. Также вы можете писать код вручную справа или создать свой блок.
        </div>
        <div class="empty-slide-actions">
          <button type="button" class="flat-btn sm primary" id="empty-add-var">+ Задать переменную</button>
          <button type="button" class="flat-btn sm" id="empty-add-loop">+ Повторить N раз</button>
          <button type="button" class="flat-btn sm quantor-outline" id="empty-open-quantors">Окно кванторов</button>
          <button type="button" class="flat-btn sm accent-outline" id="empty-open-tpls">Примеры из блоков</button>
        </div>
      `;
      hero.querySelector("#empty-add-var")?.addEventListener("click", () => {
        sim.blocks.push(B.createBlock("var_set", { name: "x", expr: "10" }));
        syncBlocksToCode(sim);
        renderBlocksCanvas();
      });
      hero.querySelector("#empty-add-loop")?.addEventListener("click", () => {
        sim.blocks.push(B.createBlock("repeat_n", { count: "50", var: "t" }, []));
        syncBlocksToCode(sim);
        renderBlocksCanvas();
      });
      hero.querySelector("#empty-open-quantors")?.addEventListener("click", () => setQuantorsWindowOpen(true));
      hero.querySelector("#empty-open-tpls")?.addEventListener("click", openTemplatesModal);
      canvasEl.appendChild(hero);
      return;
    }

    for (const blk of sim.blocks) {
      canvasEl.appendChild(buildBlockElement(blk, sim));
    }
  }

  /* === Вкладки симуляций и панель Цепочки === */
  function renderTabs() {
    const strip = document.getElementById("sim-tabs-strip");
    if (!strip) return;
    const html = sims.map(s => {
      const isAct = s.id === activeSimId;
      const chained = s.inputSource?.mode === "chain" && s.inputSource.sourceSimId;
      return `
        <div class="sim-tab ${isAct ? "active" : ""}" data-tab-id="${esc(s.id)}" role="tab">
          ${chained ? `<span class="sim-tab-chain-dot" title="Связан с выводом другой симуляции"></span>` : ""}
          <span>${esc(s.name)}</span>
          ${sims.length > 1 ? `<span class="sim-tab-close" data-close-sim="${esc(s.id)}" title="Закрыть">&times;</span>` : ""}
        </div>
      `;
    }).join("") + `<button type="button" class="sim-tab-add" id="btn-tab-add" title="Новая пустая симуляция">+</button>`;
    strip.innerHTML = html;

    strip.querySelectorAll(".sim-tab").forEach(el => {
      el.addEventListener("click", (e) => {
        const closeId = e.target.closest("[data-close-sim]")?.dataset.closeSim;
        if (closeId) { removeSimulation(closeId); return; }
        selectSimulation(el.dataset.tabId);
      });
    });
    strip.querySelector("#btn-tab-add")?.addEventListener("click", addNewEmptySimulation);
  }

  function renderChainSidebar() {
    const titleEl = document.getElementById("sims-count-title");
    const listEl = document.getElementById("sim-list");
    const cfgEl = document.getElementById("chain-config-box");
    const linkBadge = document.getElementById("sim-link-badge");
    const sim = getActiveSim();

    if (titleEl) titleEl.textContent = `Симуляции (${sims.length})`;
    if (listEl) {
      listEl.innerHTML = sims.map(s => {
        const out = outputs.get(s.id);
        const src = s.inputSource?.mode === "chain" ? sims.find(x => x.id === s.inputSource.sourceSimId) : null;
        return `
          <div class="sim-card ${s.id === activeSimId ? "active" : ""}" data-sim-card="${esc(s.id)}">
            <div class="sim-card-top">
              <span class="sim-card-name">${esc(s.name)}</span>
              <span class="muted">${countBlocksTree(s.blocks)} бл.</span>
            </div>
            <div class="sim-card-meta">
              <span>${src ? `← ${esc(src.name)}` : "Автономная"}</span>
              <span>${out ? `${out.elapsedMs}мс` : "не запущена"}</span>
            </div>
          </div>
        `;
      }).join("");
      listEl.querySelectorAll(".sim-card").forEach(card => {
        card.addEventListener("click", () => selectSimulation(card.dataset.simCard));
      });
    }

    if (sim && cfgEl) {
      const candidates = sims.filter(s => s.id !== sim.id && !E.wouldCreateCycle(sims, sim.id, s.id));
      const curSrc = sim.inputSource?.mode === "chain" ? (sim.inputSource.sourceSimId || "") : "";
      cfgEl.innerHTML = `
        <div class="muted">Выберите симуляцию-источник, чтобы читать её итоги через блок <code>get_upstream()</code>:</div>
        <select id="chain-source-select" class="flat-select">
          <option value="">Без входной связи</option>
          ${candidates.map(c => `<option value="${esc(c.id)}" ${curSrc === c.id ? "selected" : ""}>← ${esc(c.name)}</option>`).join("")}
        </select>
        <button type="button" class="flat-btn sm accent-outline full-w" id="btn-sidebar-spawn-chain">+ Создать следующую в цепочке →</button>
      `;
      cfgEl.querySelector("#chain-source-select")?.addEventListener("change", (e) => {
        sim.inputSource = e.target.value ? { mode: "chain", sourceSimId: e.target.value } : { mode: "none", sourceSimId: null };
        saveState();
        renderTabs();
        renderChainSidebar();
      });
      cfgEl.querySelector("#btn-sidebar-spawn-chain")?.addEventListener("click", createChainedFromActive);
    }

    if (linkBadge && sim) {
      const src = sim.inputSource?.mode === "chain" ? sims.find(x => x.id === sim.inputSource.sourceSimId) : null;
      linkBadge.classList.toggle("hidden", !src);
      if (src) linkBadge.textContent = `← ${src.name}`;
    }
  }

  function selectSimulation(id) {
    if (!sims.some(s => s.id === id)) return;
    stopPlayback();
    activeSimId = id;
    currentFrameIdx = 0;
    const sim = getActiveSim();
    const nameInput = document.getElementById("sim-name-input");
    if (nameInput && sim) nameInput.value = sim.name;
    renderTabs();
    renderChainSidebar();
    renderBlocksCanvas();
    renderCodeEditor(sim);
    renderValidationBar();
    renderStage();
    saveState();
  }

  function addNewEmptySimulation() {
    const fresh = createEmptySim(`Пустая симуляция #${sims.length + 1}`);
    sims.push(fresh);
    selectSimulation(fresh.id);
    showToast("Создан пустой слайд симуляции");
  }

  function removeSimulation(id) {
    if (sims.length <= 1) return;
    sims = sims.filter(s => s.id !== id);
    outputs.delete(id);
    sims.forEach(s => {
      if (s.inputSource?.sourceSimId === id) s.inputSource = { mode: "none", sourceSimId: null };
    });
    if (activeSimId === id) activeSimId = sims[0].id;
    selectSimulation(activeSimId);
  }

  function createChainedFromActive() {
    const parent = getActiveSim();
    if (!parent) return;
    if (!outputs.has(parent.id) && parent.code.trim()) runSimulation(parent.id, false);
    const child = createEmptySim(`${parent.name} → Анализ`);
    child.inputSource = { mode: "chain", sourceSimId: parent.id };
    child.blocks = [
      B.createBlock("upstream_get", { var: "up" }),
      B.createBlock("out_print", { expr: 'f"Получены данные из: {up[\'name\']}"' }),
      B.createBlock("out_kpi", { label: "Источник", expr: 'up["name"]' })
    ];
    child.code = B.blocksToPython(child.blocks, customBlocks);
    sims.push(child);
    selectSimulation(child.id);
    runSimulation(child.id, true);
    showToast(`Создана связанная симуляция ← ${parent.name}`);
  }

  /* === Библиотека блочных шаблонов === */
  function openTemplatesModal() {
    const grid = document.getElementById("templates-grid");
    if (grid) {
      grid.innerHTML = B.TEMPLATES.map(tpl => `
        <button type="button" class="tpl-card" data-tpl-id="${esc(tpl.id)}">
          <div class="tpl-card-head">
            <span class="tpl-card-title">${esc(tpl.title)}</span>
            <span class="tpl-card-badge">${esc(tpl.badge)}</span>
          </div>
          <div class="tpl-card-desc">${esc(tpl.desc)}</div>
        </button>
      `).join("");
      grid.querySelectorAll(".tpl-card").forEach(btn => {
        btn.addEventListener("click", () => applyTemplate(btn.dataset.tplId));
      });
    }
    document.getElementById("templates-modal")?.classList.remove("hidden");
  }

  function applyTemplate(tplId) {
    const tpl = B.TEMPLATES.find(t => t.id === tplId);
    if (!tpl) return;
    document.getElementById("templates-modal")?.classList.add("hidden");

    if (tpl.isChainPreset) {
      const s1 = createEmptySim("Спрос (цепочка A)");
      s1.blocks = [
        B.createBlock("var_set", { name: "demand", expr: "120" }),
        B.createBlock("repeat_n", { count: "30", var: "day" }, [
          B.createBlock("math_calc", { var: "demand", formula: "demand * 1.03" }),
          B.createBlock("out_plot", { series: "Спрос", expr: "demand" })
        ]),
        B.createBlock("out_kpi", { label: "Итоговый спрос", expr: "round(demand, 1)" })
      ];
      s1.code = B.blocksToPython(s1.blocks, customBlocks);

      const s2 = createEmptySim("Выручка ← Спрос (B)");
      s2.inputSource = { mode: "chain", sourceSimId: s1.id };
      s2.blocks = [
        B.createBlock("upstream_get", { var: "up" }),
        B.createBlock("var_set", { name: "base_d", expr: 'up["last"]["Спрос"]' }),
        B.createBlock("var_set", { name: "price", expr: "25" }),
        B.createBlock("repeat_n", { count: "20", var: "m" }, [
          B.createBlock("math_calc", { var: "rev", formula: "base_d * (price + m * 0.5)" }),
          B.createBlock("out_plot", { series: "Выручка", expr: "rev" })
        ]),
        B.createBlock("out_kpi", { label: "Входной спрос", expr: "round(base_d, 1)" }),
        B.createBlock("out_kpi", { label: "Итоговая выручка", expr: "round(rev, 1)" })
      ];
      s2.code = B.blocksToPython(s2.blocks, customBlocks);

      sims.push(s1, s2);
      selectSimulation(s2.id);
      runSimulation(s1.id, false);
      runSimulation(s2.id, true);
      showToast("Создана 2-звенная цепочка из блоков");
      return;
    }

    // Если текущая вкладка абсолютно пустая — загружаем прямо в неё, иначе открываем новую
    const cur = getActiveSim();
    const target = (cur && !cur.blocks.length && !cur.code.trim()) ? cur : createEmptySim(tpl.title);
    if (target !== cur) sims.push(target);
    target.name = tpl.title.split(" (")[0];
    target.blocks = tpl.buildBlocks();
    target.code = B.blocksToPython(target.blocks, customBlocks);
    target.codeSynced = true;
    forceVisualForSim.delete(target.id);

    selectSimulation(target.id);
    if (target.code.trim()) runSimulation(target.id, true);
    showToast(`Загружен шаблон: ${target.name}`);
  }

  /* === Переключатели вкладок и панелей === */
  function setLeftTab(tab) {
    leftTab = tab;
    document.querySelectorAll("#left-tab-switch .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.leftTab === tab));
    document.getElementById("left-pane-palette")?.classList.toggle("hidden", tab !== "palette");
    document.getElementById("left-pane-quantors")?.classList.toggle("hidden", tab !== "quantors");
    document.getElementById("left-pane-chain")?.classList.toggle("hidden", tab !== "chain");
    if (tab === "quantors") renderAllQuantorViews();
    else hideQuantorTooltip();
  }

  function setCenterMode(mode) {
    centerMode = mode;
    document.querySelectorAll("#center-mode-switch .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.centerMode === mode));
    document.getElementById("center-pane-blocks")?.classList.toggle("hidden", mode !== "blocks");
    document.getElementById("center-pane-ai")?.classList.toggle("hidden", mode !== "ai");
  }

  function setRightExpand(mode) {
    expandRight = expandRight === mode ? "none" : mode;
    const col = document.getElementById("right-column");
    if (!col) return;
    const cp = document.getElementById("code-pane");
    const sp = document.getElementById("stage-pane");
    if (expandRight !== "none") {
      if (cp) cp.style.flex = "";
      if (sp) sp.style.flex = "";
    }
    col.classList.toggle("expand-code", expandRight === "code");
    col.classList.toggle("expand-stage", expandRight === "stage");
    setTimeout(() => renderCurrentFrame(), 40);
  }

  /* === AI-ассистент === */
  async function handleAiPrompt(text) {
    const msg = String(text || "").trim();
    const sim = getActiveSim();
    if (!msg || !sim) return;

    const feed = document.getElementById("sim-ai-messages");
    const sendBtn = document.getElementById("sim-ai-send");
    const userDiv = document.createElement("div");
    userDiv.className = "ai-msg user";
    userDiv.textContent = msg;
    feed?.appendChild(userDiv);

    const waitDiv = document.createElement("div");
    waitDiv.className = "ai-msg assistant";
    waitDiv.textContent = "Генерирую безопасную симуляцию...";
    feed?.appendChild(waitDiv);
    if (feed) feed.scrollTop = feed.scrollHeight;
    if (sendBtn) sendBtn.disabled = true;

    try {
      const val = SB.validateCode(sim.code || "");
      const { reply, code } = await B.askAiAssistant(msg, sim.code || "", val.errors);
      waitDiv.innerHTML = "";
      const txtEl = document.createElement("div");
      txtEl.textContent = code ? reply.replace(/```(?:python|py)?[\s\S]*?```/i, "").trim() || "Симуляция готова:" : reply;
      waitDiv.appendChild(txtEl);

      if (code) {
        const pre = document.createElement("pre");
        pre.className = "ai-code-preview";
        pre.textContent = code;
        waitDiv.appendChild(pre);

        const row = document.createElement("div");
        row.className = "ai-apply-row";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "flat-btn sm primary";
        btn.textContent = "Собрать в блоки и запустить";
        btn.addEventListener("click", () => {
          sim.code = code;
          const parsed = B.pythonToBlocks(code);
          if (parsed.ok && Array.isArray(parsed.blocks) && parsed.blocks.length) {
            sim.blocks = parsed.blocks;
            sim.codeSynced = true;
            showToast("Код AI собран в блоки и запущен");
          } else {
            // Даже если автоматический разбор не удался, не оставляем пользователя с пустым холстом
            sim.blocks = [B.createBlock("custom_code", { code }, null, null, customBlocks)];
            sim.codeSynced = true;
            showToast("Код AI вставлен на холст как Python-блок");
          }
          renderBlocksCanvas();
          renderCodeEditor(sim);
          setCenterMode("blocks");
          runSimulation(sim.id, true);
        });
        row.appendChild(btn);
        waitDiv.appendChild(row);
      }
    } catch (err) {
      waitDiv.textContent = `Ошибка AI: ${err.message || err}`;
    } finally {
      if (sendBtn) sendBtn.disabled = false;
      if (feed) feed.scrollTop = feed.scrollHeight;
    }
  }

  /* === Привязка всех событий === */
  function bindEvents() {
    // Во время перетаскивания показываем пустые слоты вложенности, чтобы можно было вложить блок
    document.addEventListener("dragstart", () => {
      if (dragState) document.body.classList.add("is-dragging-block");
    });
    document.addEventListener("dragend", () => {
      document.body.classList.remove("is-dragging-block");
    });

    // Перетаскиваемые разделители панелей: левая колонка, правая колонка, код/результат
    const workEl = document.querySelector(".studio-workspace");
    const paletteEl = document.querySelector(".palette-sidebar");
    const rightColEl = document.getElementById("right-column");
    const codePaneEl = document.getElementById("code-pane");
    const stagePaneEl = document.getElementById("stage-pane");
    const bindSplitter = (splitterEl, cursor, onMove) => {
      if (!splitterEl) return;
      splitterEl.addEventListener("mousedown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        splitterEl.classList.add("is-active");
        document.body.style.cursor = cursor;
        document.body.style.userSelect = "none";
        const move = (ev) => onMove(ev);
        const up = () => {
          document.removeEventListener("mousemove", move);
          document.removeEventListener("mouseup", up);
          splitterEl.classList.remove("is-active");
          document.body.style.cursor = "";
          document.body.style.userSelect = "";
          if (outputs.has(activeSimId)) renderCurrentFrame();
        };
        document.addEventListener("mousemove", move);
        document.addEventListener("mouseup", up);
      });
    };
    bindSplitter(document.getElementById("splitter-left"), "col-resize", (ev) => {
      if (!workEl || !paletteEl) return;
      const rect = workEl.getBoundingClientRect();
      const minW = 180;
      const maxW = Math.max(minW, rect.width - 360);
      const w = Math.max(minW, Math.min(maxW, ev.clientX - rect.left));
      paletteEl.style.width = `${Math.round(w)}px`;
    });
    bindSplitter(document.getElementById("splitter-right"), "col-resize", (ev) => {
      if (!workEl || !rightColEl) return;
      const rect = workEl.getBoundingClientRect();
      const leftW = paletteEl ? paletteEl.offsetWidth : 254;
      const minW = 260;
      const maxW = Math.max(minW, rect.width - leftW - 320);
      const w = Math.max(minW, Math.min(maxW, rect.right - ev.clientX));
      rightColEl.style.flex = `0 0 ${Math.round(w)}px`;
      rightColEl.style.width = `${Math.round(w)}px`;
    });
    bindSplitter(document.getElementById("splitter-code-stage"), "row-resize", (ev) => {
      if (!rightColEl || !codePaneEl || !stagePaneEl) return;
      const rect = rightColEl.getBoundingClientRect();
      const minCode = 90;
      const maxCode = Math.max(minCode, rect.height - 140);
      const h = Math.max(minCode, Math.min(maxCode, ev.clientY - rect.top));
      codePaneEl.style.flex = `0 0 ${Math.round(h)}px`;
      stagePaneEl.style.flex = "1 1 0";
    });

    // Drop прямо на корневой холст блоков (пустой слайд или конец списка)
    const canvasEl = document.getElementById("blocks-canvas");
    canvasEl?.addEventListener("dragover", (e) => {
      if (!dragState) return;
      e.preventDefault();
      canvasEl.classList.add("is-drag-over");
    });
    canvasEl?.addEventListener("dragleave", (e) => {
      if (e.target === canvasEl) canvasEl.classList.remove("is-drag-over");
    });
    canvasEl?.addEventListener("drop", (e) => {
      if (!dragState) return;
      e.preventDefault();
      canvasEl.classList.remove("is-drag-over");
      const sim = getActiveSim();
      if (sim) handleDropIntoSlot(sim, null, "root");
      clearDropHighlights();
    });

    // Поиск по палитре блоков
    document.getElementById("palette-search")?.addEventListener("input", (e) => {
      paletteQuery = e.target.value;
      renderPalette();
    });

    // Поиск по палитре кванторов (синхронизирован между панелью и отдельным окном)
    document.querySelectorAll('[data-q-role="search"]').forEach(inp => {
      inp.addEventListener("input", (e) => {
        quantorsQuery = e.target.value;
        document.querySelectorAll('[data-q-role="search"]').forEach(other => {
          if (other !== inp && other.value !== quantorsQuery) other.value = quantorsQuery;
        });
        renderAllQuantorViews();
      });
    });

    // Скрытие подсказки при прокрутке списков кванторов и блоков
    document.querySelectorAll('[data-q-role="list"], #palette-blocks').forEach(lst => {
      lst.addEventListener("scroll", hideQuantorTooltip);
    });

    // Отдельное плавающее окно кванторов (открыть / закрыть / вернуть в панель / перетаскивание)
    document.getElementById("btn-toggle-quantors-win")?.addEventListener("click", () => {
      setQuantorsWindowOpen(!quantorsWinOpen);
    });
    document.getElementById("btn-popout-quantors")?.addEventListener("click", () => {
      setQuantorsWindowOpen(true);
      setLeftTab("palette");
    });
    document.getElementById("btn-dock-quantors")?.addEventListener("click", () => {
      setQuantorsWindowOpen(false);
      setLeftTab("quantors");
    });
    document.getElementById("btn-close-quantors-win")?.addEventListener("click", () => {
      setQuantorsWindowOpen(false);
    });

    const qWin = document.getElementById("quantors-window");
    const qDrag = document.getElementById("quantors-window-drag");
    if (qWin && qDrag) {
      let dragWin = null;
      qDrag.addEventListener("mousedown", (e) => {
        if (e.target.closest("button")) return;
        const rect = qWin.getBoundingClientRect();
        dragWin = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
        hideQuantorTooltip();
        e.preventDefault();
      });
      window.addEventListener("mousemove", (e) => {
        if (!dragWin) return;
        const maxL = Math.max(8, window.innerWidth - qWin.offsetWidth - 8);
        const maxT = Math.max(48, window.innerHeight - 64);
        const nextL = Math.max(8, Math.min(maxL, e.clientX - dragWin.dx));
        const nextT = Math.max(48, Math.min(maxT, e.clientY - dragWin.dy));
        qWin.style.left = `${Math.round(nextL)}px`;
        qWin.style.top = `${Math.round(nextT)}px`;
      });
      window.addEventListener("mouseup", () => { dragWin = null; });
    }

    // Запоминаем последнее активное поле блока / редактора кода для вставки символов
    document.addEventListener("focusin", (e) => {
      const t = e.target;
      if (!t || !t.matches) return;
      if (t.matches(".ws-pill-input, .ws-param-input") || t.id === "sim-code-editor") {
        lastEditTarget = t;
        if ((t.matches(".ws-pill-input") || t.matches(".ws-param-input")) && !opsWinManuallyClosed && !opsWinOpen) {
          setOpsWindowOpen(true);
        }
      }
    });

    // Отдельное окно операторов и символов (открыть/закрыть, закрепить, переместить, изменить размер)
    renderOpsWindowContent();
    try {
      if (localStorage.getItem("scs-ops-win-pinned") === "1") setOpsWindowPinned(true);
    } catch {}
    document.getElementById("btn-toggle-ops-win")?.addEventListener("click", () => {
      setOpsWindowOpen(!opsWinOpen);
      opsWinManuallyClosed = !opsWinOpen;
    });
    document.getElementById("btn-close-ops-win")?.addEventListener("click", () => {
      setOpsWindowOpen(false);
      opsWinManuallyClosed = true;
    });
    document.getElementById("btn-pin-ops-win")?.addEventListener("click", () => {
      setOpsWindowPinned(!opsWinPinned);
    });

    const oWin = document.getElementById("ops-window");
    const oDrag = document.getElementById("ops-window-drag");
    const oResize = document.getElementById("ops-window-resize");
    if (oWin && oDrag) {
      let dragOps = null;
      oDrag.addEventListener("mousedown", (e) => {
        if (opsWinPinned || e.target.closest("button")) return;
        const rect = oWin.getBoundingClientRect();
        dragOps = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
        e.preventDefault();
      });
      let resizeOps = null;
      oResize?.addEventListener("mousedown", (e) => {
        if (opsWinPinned) return;
        const rect = oWin.getBoundingClientRect();
        resizeOps = { x: e.clientX, y: e.clientY, w: rect.width, h: rect.height, left: rect.left, top: rect.top };
        e.preventDefault();
        e.stopPropagation();
      });
      window.addEventListener("mousemove", (e) => {
        if (dragOps) {
          const maxL = Math.max(8, window.innerWidth - oWin.offsetWidth - 8);
          const maxT = Math.max(48, window.innerHeight - 50);
          const nextL = Math.max(8, Math.min(maxL, e.clientX - dragOps.dx));
          const nextT = Math.max(48, Math.min(maxT, e.clientY - dragOps.dy));
          oWin.style.left = `${Math.round(nextL)}px`;
          oWin.style.top = `${Math.round(nextT)}px`;
          oWin.style.right = "auto";
        }
        if (resizeOps) {
          const maxW = Math.max(250, window.innerWidth - resizeOps.left - 8);
          const maxH = Math.max(180, window.innerHeight - resizeOps.top - 8);
          const w = Math.max(250, Math.min(maxW, resizeOps.w + (e.clientX - resizeOps.x)));
          const h = Math.max(180, Math.min(maxH, resizeOps.h + (e.clientY - resizeOps.y)));
          oWin.style.width = `${Math.round(w)}px`;
          oWin.style.height = `${Math.round(h)}px`;
        }
      });
      window.addEventListener("mouseup", () => { dragOps = null; resizeOps = null; });
    }

    // Переключатели левой / центральной / правой панелей
    document.querySelectorAll("#left-tab-switch .seg-btn").forEach(b => b.addEventListener("click", () => setLeftTab(b.dataset.leftTab)));
    document.querySelectorAll("#center-mode-switch .seg-btn").forEach(b => b.addEventListener("click", () => setCenterMode(b.dataset.centerMode)));
    document.getElementById("btn-expand-code")?.addEventListener("click", () => setRightExpand("code"));
    document.getElementById("btn-expand-stage")?.addEventListener("click", () => setRightExpand("stage"));

    // Название симуляции и очистка холста
    document.getElementById("sim-name-input")?.addEventListener("input", (e) => {
      const sim = getActiveSim();
      if (!sim) return;
      sim.name = e.target.value || "Симуляция";
      renderTabs();
      renderChainSidebar();
      saveState();
    });
    document.getElementById("btn-clear-blocks")?.addEventListener("click", () => {
      const sim = getActiveSim();
      if (!sim) return;
      sim.blocks = [];
      syncBlocksToCode(sim);
      outputs.delete(sim.id);
      renderBlocksCanvas();
      renderStage();
      showToast("Слайд очищен");
    });

    // Прямое редактирование Python-кода (безопасная песочница + двусторонний мост)
    const codeTa = document.getElementById("sim-code-editor");
    codeTa?.addEventListener("input", () => {
      const sim = getActiveSim();
      if (!sim) return;
      sim.code = codeTa.value;
      sim.codeSynced = false;
      updateCodeGutter();
      updateBlockBadges(sim);
      renderValidationBar();
      saveState();
    });
    codeTa?.addEventListener("scroll", () => {
      const gutter = document.getElementById("code-gutter");
      if (gutter) gutter.scrollTop = codeTa.scrollTop;
    });
    codeTa?.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const st = codeTa.selectionStart, en = codeTa.selectionEnd;
        codeTa.value = codeTa.value.slice(0, st) + "    " + codeTa.value.slice(en);
        codeTa.selectionStart = codeTa.selectionEnd = st + 4;
        codeTa.dispatchEvent(new Event("input"));
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        runSimulation(activeSimId, true);
      }
    });

    document.getElementById("btn-code-to-blocks")?.addEventListener("click", () => {
      const sim = getActiveSim();
      if (!sim) return;
      const parsed = B.pythonToBlocks(sim.code || "");
      if (!parsed.ok) {
        showToast(`Синтаксическая ошибка в строке ${parsed.line}: ${parsed.error}`);
        return;
      }
      sim.blocks = parsed.blocks;
      sim.codeSynced = true;
      renderBlocksCanvas();
      updateBlockBadges(sim);
      saveState();
      showToast(`Собрано блоков: ${countBlocksTree(sim.blocks)}`);
    });

    document.getElementById("btn-code-run")?.addEventListener("click", () => runSimulation(activeSimId, true));
    document.getElementById("btn-run-active")?.addEventListener("click", () => runSimulation(activeSimId, true));
    document.getElementById("btn-run-chain")?.addEventListener("click", runAllChain);
    document.getElementById("btn-add-sim")?.addEventListener("click", addNewEmptySimulation);
    document.getElementById("btn-open-templates")?.addEventListener("click", openTemplatesModal);

    // Модалка «Создать свой блок»
    document.getElementById("btn-create-custom-block")?.addEventListener("click", () => {
      document.getElementById("custom-block-modal")?.classList.remove("hidden");
      document.getElementById("cb-title")?.focus();
    });

    // Импорт пользовательских блоков из JSON (готовые шаблоны блоков)
    document.getElementById("btn-import-blocks")?.addEventListener("click", () => {
      document.getElementById("blocks-import-input")?.click();
    });
    document.getElementById("blocks-import-input")?.addEventListener("change", async (e) => {
      const inp = e.target;
      const file = inp.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const items = Array.isArray(data)
          ? data
          : (Array.isArray(data.blocks) ? data.blocks : (Array.isArray(data.customBlocks) ? data.customBlocks : [data]));
        let added = 0;
        for (const item of items) {
          if (!item || typeof item !== "object") continue;
          const title = String(item.title || item.name || item.label || "").trim();
          const template = String(item.template ?? item.code ?? item.body ?? "").trim();
          if (!title || !template) continue;
          const params = Array.isArray(item.params)
            ? item.params.map(p => String(p).trim()).filter(Boolean)
            : String(item.params || "").split(",").map(s => s.trim()).filter(Boolean);
          const color = /^#[0-9a-fA-F]{6}$/.test(String(item.color || "")) ? item.color : "#db2777";
          const defaults = {};
          for (const p of params) {
            defaults[p] = item.defaults && item.defaults[p] !== undefined ? String(item.defaults[p]) : "1";
          }
          const id = "cb_imp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
          customBlocks.push({ id, title, params, defaults, color, template });
          added++;
        }
        if (!added) {
          showToast("В файле не найдено блоков: нужны поля title и template (или code)");
          return;
        }
        saveState();
        renderPalette();
        showToast(`Импортировано блоков: ${added}`);
      } catch (err) {
        showToast(`Ошибка импорта блоков: ${err.message || err}`);
      } finally {
        inp.value = "";
      }
    });
    document.getElementById("btn-export-blocks")?.addEventListener("click", () => {
      if (!customBlocks.length) {
        showToast("Пользовательских блоков пока нет");
        return;
      }
      const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), blocks: customBlocks }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "scs-blocks.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
      showToast(`Экспортировано блоков: ${customBlocks.length}`);
    });
    document.getElementById("custom-block-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const title = document.getElementById("cb-title")?.value.trim();
      const paramsRaw = document.getElementById("cb-params")?.value || "";
      const color = document.getElementById("cb-color")?.value || "#db2777";
      const template = document.getElementById("cb-template")?.value.trim();
      if (!title || !template) return;

      const params = paramsRaw.split(",").map(s => s.trim()).filter(Boolean);
      const defaults = {};
      params.forEach(p => { defaults[p] = "1"; });
      const newDef = {
        id: "custom-" + Date.now().toString(36),
        title,
        color,
        params,
        defaults,
        template
      };
      customBlocks.push(newDef);
      saveState();
      activeCategory = "custom";
      renderPalette();
      document.getElementById("custom-block-modal")?.classList.add("hidden");
      document.getElementById("cb-title").value = "";
      showToast(`Свой блок «${title}» добавлен в палитру!`);
    });

    // Режимы результата и плеер
    document.querySelectorAll("#output-mode-switch .seg-btn").forEach(b => b.addEventListener("click", () => {
      outputMode = b.dataset.outMode;
      renderStage();
    }));
    document.querySelectorAll("#visual-style-switch .seg-btn").forEach(b => b.addEventListener("click", () => {
      visualStyle = b.dataset.visStyle;
      renderStage();
    }));
    document.querySelectorAll("#report-tab-switch .seg-btn").forEach(b => b.addEventListener("click", () => {
      reportTab = b.dataset.repTab;
      renderReportPanel();
    }));
    document.getElementById("btn-force-visual")?.addEventListener("click", () => {
      if (activeSimId) forceVisualForSim.add(activeSimId);
      outputMode = "visual";
      renderStage();
    });

    const contXCheck = document.getElementById("chart-continuous-x");
    if (contXCheck) {
      try {
        const saved = localStorage.getItem("scs-chart-continuous-x");
        if (saved === "0" || saved === "1") {
          continuousValues = saved === "1";
          contXCheck.checked = continuousValues;
        }
      } catch {}
      continuousValues = contXCheck.checked !== false;
      contXCheck.addEventListener("change", () => {
        continuousValues = Boolean(contXCheck.checked);
        try { localStorage.setItem("scs-chart-continuous-x", continuousValues ? "1" : "0"); } catch {}
        renderCurrentFrame();
      });
    }

    document.getElementById("btn-play-pause")?.addEventListener("click", () => playing ? stopPlayback() : startPlayback());
    document.getElementById("btn-step-prev")?.addEventListener("click", () => { stopPlayback(); currentFrameIdx = Math.max(0, currentFrameIdx - 1); renderCurrentFrame(); });
    document.getElementById("btn-step-next")?.addEventListener("click", () => { stopPlayback(); currentFrameIdx = Math.min(Math.max(0, getAnimFrameCount(outputs.get(activeSimId)) - 1), currentFrameIdx + 1); renderCurrentFrame(); });
    document.getElementById("btn-step-reset")?.addEventListener("click", () => { stopPlayback(); currentFrameIdx = 0; renderCurrentFrame(); });
    document.getElementById("frame-scrubber")?.addEventListener("input", (e) => { stopPlayback(); currentFrameIdx = Number(e.target.value) || 0; renderCurrentFrame(); });
    document.getElementById("fps-slider")?.addEventListener("input", (e) => {
      fps = Number(e.target.value) || 15;
      const lbl = document.getElementById("fps-val");
      if (lbl) lbl.textContent = String(fps);
      if (playing) startPlayback();
    });

    // Действия отчёта
    document.getElementById("btn-copy-report")?.addEventListener("click", async () => {
      const txt = document.getElementById("sim-report-pre")?.textContent || "";
      try { await navigator.clipboard.writeText(txt); showToast("Отчёт скопирован"); } catch {}
    });
    document.getElementById("btn-download-txt")?.addEventListener("click", () => {
      const txt = document.getElementById("sim-report-pre")?.textContent || "";
      const sim = getActiveSim();
      const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(sim?.name || "simulation").replace(/[^\wа-яА-ЯёЁ-]+/g, "_")}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
    document.getElementById("btn-create-chained")?.addEventListener("click", createChainedFromActive);

    // AI форма и быстрые кнопки
    document.getElementById("sim-ai-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = document.getElementById("sim-ai-input");
      if (!inp || !inp.value.trim()) return;
      const txt = inp.value;
      inp.value = "";
      handleAiPrompt(txt);
    });
    document.querySelectorAll("#ai-quick-prompts [data-ai-prompt]").forEach(btn => {
      btn.addEventListener("click", () => handleAiPrompt(btn.dataset.aiPrompt));
    });

    // Sandbox API модалка
    document.getElementById("btn-python-contract")?.addEventListener("click", () => {
      const pre = document.getElementById("python-contract-code");
      if (pre) pre.textContent = E.PYTHON_CONTRACT_SNIPPET;
      document.getElementById("python-modal")?.classList.remove("hidden");
    });
    document.getElementById("btn-copy-python")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(E.PYTHON_CONTRACT_SNIPPET); showToast("Код песочницы скопирован"); } catch {}
    });

    // Экспорт / Импорт проекта JSON
    document.getElementById("btn-export-workspace")?.addEventListener("click", () => {
      const payload = { version: 3, exportedAt: new Date().toISOString(), customBlocks, sims };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const filename = "scs-simulations.json";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("Проект экспортирован в JSON");
      try {
        if (activeWorkId && window.SCSApi && window.SCSApi.isLoggedIn()) {
          window.SCSApi.uploadWorkExport(activeWorkId, filename, blob, "application/json")
            .then(() => showToast(`Файл ${filename} отправлен в архив`))
            .catch((err) => showToast(`JSON скачан, но не отправлен в архив: ${(err && err.message) || "ошибка"}`));
        }
      } catch {}
    });
    const impIn = document.getElementById("sim-import-input");
    document.getElementById("btn-import-workspace")?.addEventListener("click", () => impIn?.click());
    impIn?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        let incomingSims = [];
        let incomingBlocks = null;
        if (data && Array.isArray(data.sims)) incomingSims = data.sims;
        else if (data && data.payload && Array.isArray(data.payload.sims)) incomingSims = data.payload.sims;
        else if (data && data.sims === undefined && data.id && data.name) incomingSims = [data];

        if (data && Array.isArray(data.customBlocks)) incomingBlocks = data.customBlocks;
        else if (data && data.payload && Array.isArray(data.payload.customBlocks)) incomingBlocks = data.payload.customBlocks;
        if (incomingBlocks) customBlocks = incomingBlocks;

        if (incomingSims.length) {
          sims = incomingSims.map(s => ({
            id: s.id || makeSimId(),
            name: s.name || "Симуляция",
            blocks: Array.isArray(s.blocks) ? s.blocks : [],
            code: typeof s.code === "string" ? s.code : B.blocksToPython(s.blocks || [], customBlocks),
            codeSynced: s.codeSynced !== false,
            inputSource: s.inputSource || { mode: "none", sourceSimId: null }
          }));
          activeSimId = sims[0].id;
          outputs.clear();
          renderPalette();
          renderAllQuantorViews();
          selectSimulation(activeSimId);
          showToast(`Импортировано симуляций: ${sims.length}`);
        } else {
          showToast("Файл не содержит корректных симуляций");
        }
      } catch { showToast("Не удалось прочитать JSON-файл"); }
      impIn.value = "";
    });

    // Закрытие всех модалок
    document.querySelectorAll("[data-close-modal]").forEach(btn => {
      btn.addEventListener("click", () => document.getElementById(btn.dataset.closeModal)?.classList.add("hidden"));
    });
    document.querySelectorAll(".modal-backdrop").forEach(bd => {
      bd.addEventListener("click", (e) => { if (e.target === bd) bd.classList.add("hidden"); });
    });

    // Тема и горячие клавиши
    document.getElementById("btn-theme-toggle")?.addEventListener("click", () => {
      const isLight = document.documentElement.classList.toggle("theme-light");
      try { localStorage.setItem(THEME_KEY, isLight ? "light" : "dark"); } catch {}
    });
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && document.activeElement?.id !== "sim-code-editor") {
        e.preventDefault();
        runSimulation(activeSimId, true);
      }
    });
    window.addEventListener("resize", () => renderCurrentFrame());
  }

  /* === Облако и совместная работа === */
  function normalizeSimsFromPayload(payload) {
    const nextSims = Array.isArray(payload.sims) && payload.sims.length
      ? payload.sims
      : [createEmptySim("Пустая симуляция #1")];
    sims = nextSims.map(s => ({
      id: s.id || makeSimId(),
      name: s.name || "Симуляция",
      blocks: Array.isArray(s.blocks) ? s.blocks : [],
      code: typeof s.code === "string" ? s.code : B.blocksToPython(s.blocks || [], customBlocks),
      codeSynced: s.codeSynced !== false,
      inputSource: s.inputSource || { mode: "none", sourceSimId: null }
    }));
    activeSimId = sims.some(s => s.id === payload.activeSimId) ? payload.activeSimId : sims[0].id;
    if (Array.isArray(payload.customBlocks)) customBlocks = payload.customBlocks;
  }

  function buildSimCollabSnapshot() {
    const title = String((sims[0] && sims[0].name) || "Симуляция").trim() || "Симуляция";
    return {
      title,
      tag: "",
      payload: {
        sims: JSON.parse(JSON.stringify(sims)),
        activeSimId,
        customBlocks: JSON.parse(JSON.stringify(customBlocks))
      }
    };
  }

  function applySimCollabSnapshot(snap, silent) {
    if (!snap || typeof snap !== "object" || !snap.payload || typeof snap.payload !== "object") return;
    normalizeSimsFromPayload(snap.payload);
    outputs.clear();
    stopPlayback();
    currentFrameIdx = 0;
    renderPalette();
    renderAllQuantorViews();
    selectSimulation(activeSimId);
    if (!silent) showToast("Синхронизировано с соавторами");
  }

  function bindSimShareFallback() {
    const btn = document.getElementById("collab-share-btn");
    if (!btn) return;
    btn.onclick = async () => {
      if (activeWorkId && window.SCSCollab && window.SCSCollab.isConnected() && window.SCSCollab.getWorkId() === activeWorkId) {
        window.SCSCollab.openShareModal(activeWorkId);
        return;
      }
      const wasUnsaved = !activeWorkId;
      const rec = await saveSimulationToCloudCore(wasUnsaved ? true : null);
      if (rec && activeWorkId && window.SCSCollab) {
        window.SCSCollab.openShareModal(activeWorkId);
      }
    };
  }

  function startSimCollab(workId) {
    if (!workId || !window.SCSCollab || !window.SCSApi || !window.SCSApi.isLoggedIn()) return;
    if (window.SCSCollab.isActive() && window.SCSCollab.getWorkId() === workId) return;
    window.SCSCollab.setupShareButton(workId, "collab-share-btn", "collab-online");
    window.SCSCollab.connect({
      workId,
      getSnapshot: buildSimCollabSnapshot,
      applySnapshot: (snap) => applySimCollabSnapshot(snap, true),
      onForbidden: () => { activeWorkAccessRole = "editor"; },
      onDeleted: () => {
        activeWorkId = null;
        bindSimShareFallback();
      },
      onRevoked: () => {
        activeWorkId = null;
        bindSimShareFallback();
      },
      onError: (msg) => { if (msg && msg.message) showToast(msg.message); }
    });
  }

  async function saveSimulationToCloudCore(forcePrivate = null) {
    if (!window.SCSApi || !window.SCSApi.isLoggedIn()) {
      showToast("Войдите в аккаунт, чтобы сохранить симуляцию в облако");
      return null;
    }
    const wasUnsaved = !activeWorkId;
    const snap = buildSimCollabSnapshot();
    const workId = activeWorkId || ("sim_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const isPrivate = typeof forcePrivate === "boolean" ? forcePrivate : Boolean(activeWorkPrivate);
    const record = {
      id: workId,
      type: "simulation",
      title: snap.title,
      tag: "",
      excerpt: `Симуляций: ${sims.length} · ${snap.title}`.slice(0, 250),
      payload: snap.payload,
      isPrivate
    };

    if (window.SCSCollab && window.SCSCollab.isConnected() && window.SCSCollab.getWorkId() === workId) {
      window.SCSCollab.notifyLocalChange(true);
      showToast(isPrivate ? "Черновик сохранён в облаке" : "Сохранено в облако");
      return record;
    }

    try {
      await window.SCSApi.saveWork(record);
      activeWorkId = workId;
      activeWorkPrivate = isPrivate;
      if (activeWorkAccessRole !== "editor") activeWorkAccessRole = "owner";
      startSimCollab(workId);
      showToast(
        wasUnsaved && isPrivate
          ? "Симуляция сохранена как черновик в облаке — теперь пригласите соавтора по email"
          : (isPrivate ? "Черновик сохранён в облаке" : "Симуляция сохранена в облако")
      );
      return record;
    } catch (err) {
      if (err && err.status === 401) {
        try { window.SCSApi.logout(); } catch {}
        showToast("Сессия истекла — войдите снова");
        setTimeout(() => {
          const next = encodeURIComponent("simulations/simulations.html" + (window.location.search || ""));
          window.location.href = "../index.html?next=" + next;
        }, 900);
      } else {
        showToast((err && err.message) || "Не удалось сохранить симуляцию в облако");
      }
      return null;
    }
  }

  async function loadWorkFromUrl() {
    let workId = null;
    try { workId = new URLSearchParams(window.location.search).get("work"); } catch {}
    if (!workId || !window.SCSApi || !window.SCSApi.isLoggedIn()) return;
    try {
      const work = await window.SCSApi.getWork(workId);
      if (!work || !Array.isArray(work.sims) || !work.sims.length) {
        showToast("Симуляция не найдена");
        return;
      }
      activeWorkId = work.id;
      activeWorkPrivate = Boolean(work.isPrivate);
      activeWorkAccessRole = work.accessRole || "editor";
      applySimCollabSnapshot({
        title: work.title || "Симуляция",
        tag: work.tag || "",
        payload: { sims: work.sims, activeSimId: work.activeSimId, customBlocks: work.customBlocks }
      }, true);
    } catch (err) {
      if (err && err.status === 401) {
        try { window.SCSApi.logout(); } catch {}
        window.location.replace("../index.html?next=" + encodeURIComponent("simulations/simulations.html" + (window.location.search || "")));
        return;
      }
      showToast((err && err.message) || "Не удалось загрузить симуляцию из облака");
    }
  }

  async function saveSimulationToCloud() {
    return saveSimulationToCloudCore(null);
  }

  /* === Старт === */
  async function init() {
    try {
      if (localStorage.getItem(THEME_KEY) === "light") document.documentElement.classList.add("theme-light");
    } catch {}
    if (!(window.SCSApi && window.SCSApi.isLoggedIn())) {
      const next = encodeURIComponent("simulations/simulations.html" + (window.location.search || ""));
      window.location.replace("../index.html?next=" + next);
      return;
    }
    loadState();
    await loadWorkFromUrl();
    bindEvents();
    document.getElementById("btn-cloud-save")?.addEventListener("click", () => saveSimulationToCloud());
    renderPalette();
    renderAllQuantorViews();
    selectSimulation(activeSimId);
    if (activeWorkId) startSimCollab(activeWorkId);
    else bindSimShareFallback();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
