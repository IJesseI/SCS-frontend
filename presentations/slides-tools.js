/* SCS Presentations — Общие инструменты с editor.html: Пресеты, 40+ фигур, Калькулятор, Символы, Конструкции, Числовая ось, GeoGebra, Поиск */
(function (global) {
  const T = global.SCSSlidesThemes;
  const Core = global.SCSSlidesCore;

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg) {
    global.SCSSlidesCanvas?.showToast?.(msg);
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add("hidden");
  }

  function renderLatexHtml(latex, display = false) {
    const trimmed = String(latex || "").trim();
    if (!trimmed) return "";
    return global.SCSLatex ? global.SCSLatex.renderToString(trimmed, display, false) : `<code>${esc(trimmed)}</code>`;
  }

  /* =====================================================================
     1. ГАЛЕРЕЯ ФИГУР (40 векторных фигур по 4 категориям)
     ===================================================================== */
  let activeShapeCat = 0;

  function openShapesModal() {
    renderShapesModal();
    document.getElementById("shapes-modal")?.classList.remove("hidden");
  }

  function renderShapesModal() {
    const tabsEl = document.getElementById("shapes-cat-tabs");
    const gridEl = document.getElementById("shapes-gallery-grid");
    if (!tabsEl || !gridEl) return;

    tabsEl.innerHTML = T.SHAPE_CATEGORIES.map((c, idx) =>
      `<button type="button" class="symbol-tab ${idx === activeShapeCat ? "active" : ""}" data-shape-cat="${idx}">${esc(c.name)} (${c.items.length})</button>`
    ).join("");
    tabsEl.querySelectorAll("[data-shape-cat]").forEach(b => {
      b.addEventListener("click", () => {
        activeShapeCat = Number(b.dataset.shapeCat);
        renderShapesModal();
      });
    });

    const items = T.SHAPE_CATEGORIES[activeShapeCat]?.items || [];
    gridEl.innerHTML = items.map(item => {
      const isLine = ["line", "dashed-line", "arrow", "arrow-left", "double-arrow"].includes(item.kind);
      const svg = T.buildShapeSvg(item.kind, 64, isLine ? 32 : 44, "rgba(99,102,241,0.18)", "#818cf8", 2.2);
      return `
        <button type="button" class="shape-tile-btn" data-insert-shape="${esc(item.kind)}" title="${esc(item.label)}">
          <div class="shape-tile-svg">${svg}</div>
          <span class="shape-tile-lbl">${esc(item.label)}</span>
        </button>
      `;
    }).join("");

    gridEl.querySelectorAll("[data-insert-shape]").forEach(btn => {
      btn.addEventListener("click", () => {
        const kind = btn.dataset.insertShape;
        const isHLine = ["line", "dashed-line", "arrow", "arrow-left", "double-arrow"].includes(kind);
        const isVLine = ["arrow-up", "arrow-down"].includes(kind);
        const isSquare = ["ellipse", "triangle", "right-triangle", "diamond", "pentagon", "hexagon", "octagon", "cross", "star-4", "star-5", "star-6", "star-8", "heart", "shield", "ring"].includes(kind);
        const w = isHLine ? 360 : (isVLine ? 60 : (isSquare ? 200 : 300));
        const h = isHLine ? 48 : (isVLine ? 260 : (isSquare ? 200 : 150));
        Core.addElement("shape", {
          w, h,
          data: { shapeKind: kind, label: "" }
        });
        closeModal("shapes-modal");
        toast(`Добавлена фигура: ${T.getShapeLabel(kind)}`);
      });
    });
  }

  /* =====================================================================
     2. ОБЩИЕ ПРЕСЕТЫ ФОРМУЛ (синхронизация с editor.html через localStorage)
     ===================================================================== */
  let activePresetFolderFilter = "";
  let varsModalLatex = "";
  let varsModalSubs = {};

  const GREEK_VARS = new Set([
    "\\alpha", "\\beta", "\\gamma", "\\delta", "\\epsilon", "\\varepsilon",
    "\\zeta", "\\eta", "\\theta", "\\vartheta", "\\iota", "\\kappa",
    "\\lambda", "\\mu", "\\nu", "\\xi", "\\pi", "\\varpi", "\\rho",
    "\\varrho", "\\sigma", "\\varsigma", "\\tau", "\\upsilon", "\\phi",
    "\\varphi", "\\chi", "\\psi", "\\omega",
    "\\Gamma", "\\Delta", "\\Theta", "\\Lambda", "\\Xi", "\\Pi",
    "\\Sigma", "\\Upsilon", "\\Phi", "\\Psi", "\\Omega"
  ]);

  function extractFormulaVariables(latex) {
    const found = new Set();
    const cleaned = String(latex || "").replace(/\\text\{[^}]*\}/g, "");
    const greekRe = /\\[a-zA-Z]+/g;
    let m;
    while ((m = greekRe.exec(cleaned)) !== null) {
      if (GREEK_VARS.has(m[0])) found.add(m[0]);
    }
    const stripped = cleaned.replace(/\\[a-zA-Z]+/g, " ");
    const letterRe = /\b([a-zA-Z])\b/g;
    while ((m = letterRe.exec(stripped)) !== null) {
      found.add(m[1]);
    }
    return Array.from(found).slice(0, 14);
  }

  function applyVarSubstitutions(latex, subs) {
    let out = String(latex || "");
    for (const [k, v] of Object.entries(subs || {})) {
      const val = String(v || "").trim();
      if (!val || val === k) continue;
      if (k.startsWith("\\")) {
        const re = new RegExp(k.replace(/\\/g, "\\\\") + "(?![a-zA-Z])", "g");
        out = out.replace(re, val);
      } else {
        const re = new RegExp(`(?<!\\\\[a-zA-Z]*)\\b${k}\\b`, "g");
        out = out.replace(re, val);
      }
    }
    return out;
  }

  function openVarsModalForFormula(latex) {
    varsModalLatex = String(latex || "").trim();
    if (!varsModalLatex) return;
    varsModalSubs = {};
    const vars = extractFormulaVariables(varsModalLatex);
    if (!vars.length) {
      Core.addElement("formula", { data: { latex: varsModalLatex, caption: "" } });
      toast("Формула из пресета добавлена на слайд");
      return;
    }

    const prevEl = document.getElementById("vars-modal-preview");
    const listEl = document.getElementById("vars-list");
    if (prevEl) prevEl.innerHTML = renderLatexHtml(varsModalLatex, true);
    if (listEl) {
      listEl.innerHTML = vars.map((v, i) => `
        <div class="vars-row">
          <span class="vars-sym">${renderLatexHtml(v, false)}</span>
          <span>→</span>
          <input type="text" class="insp-input" data-var-idx="${i}" placeholder="${esc(v)}" autocomplete="off" />
        </div>
      `).join("");
      listEl.querySelectorAll("input[data-var-idx]").forEach(inp => {
        const key = vars[Number(inp.dataset.varIdx)];
        inp.addEventListener("input", () => {
          varsModalSubs[key] = inp.value;
          if (prevEl) prevEl.innerHTML = renderLatexHtml(applyVarSubstitutions(varsModalLatex, varsModalSubs), true);
        });
      });
    }
    document.getElementById("vars-modal")?.classList.remove("hidden");
  }

  function renderPresetsSidebar() {
    const foldersEl = document.getElementById("slides-presets-folders");
    const chipsEl = document.getElementById("slides-presets-chips");
    const feedEl = document.getElementById("slides-presets-feed");
    if (!feedEl) return;

    const presets = Core.loadSharedPresets();
    const folders = Core.loadSharedPresetFolders();

    if (foldersEl) {
      if (!folders.length) {
        foldersEl.innerHTML = "";
      } else {
        foldersEl.innerHTML =
          `<button type="button" class="flat-btn sm ${activePresetFolderFilter === "" ? "accent-outline" : ""}" data-pfolder="">Все</button>` +
          folders.map(f =>
            `<button type="button" class="flat-btn sm ${activePresetFolderFilter === f.id ? "accent-outline" : ""}" data-pfolder="${esc(f.id)}">${esc(f.name)}</button>`
          ).join("");
        foldersEl.querySelectorAll("[data-pfolder]").forEach(b => {
          b.addEventListener("click", () => {
            activePresetFolderFilter = b.dataset.pfolder;
            renderPresetsSidebar();
          });
        });
      }
    }

    const filteredPresets = activePresetFolderFilter
      ? presets.filter(p => p.folderId === activePresetFolderFilter)
      : presets;

    if (chipsEl) {
      chipsEl.innerHTML = filteredPresets.map(p => {
        const st = p.color ? `style="border-color:${esc(p.color)};color:${esc(p.color)};"` : "";
        return `
          <div class="preset-chip-pill" ${st}>
            <button type="button" class="thumb-mini-btn" style="border:none;background:transparent;width:auto;padding:0 2px;color:inherit;font-size:11px;font-weight:500;" data-open-preset="${esc(p.id)}" title="Открыть вкладку пресета">${esc(p.name || "Пресет")} (${(p.formulas || []).filter(f => f.latex?.trim()).length})</button>
            <button type="button" class="thumb-mini-btn danger" data-del-preset="${esc(p.id)}" title="Удалить пресет">×</button>
          </div>
        `;
      }).join("");

      chipsEl.querySelectorAll("[data-open-preset]").forEach(btn => {
        btn.addEventListener("click", () => openPresetSheet(btn.dataset.openPreset));
      });
      chipsEl.querySelectorAll("[data-del-preset]").forEach(btn => {
        btn.addEventListener("click", () => {
          const list = Core.loadSharedPresets();
          const target = list.find(x => x.id === btn.dataset.delPreset);
          if (!target || !confirm(`Удалить пресет «${target.name}»?`)) return;
          Core.saveSharedPresets(list.filter(x => x.id !== target.id));
          if (activePresetSheetId === target.id) {
            activePresetSheetId = null;
            Core.closePresetTab();
          }
          toast(`Пресет «${target.name}» удалён`);
        });
      });
    }

    const cards = [];
    for (const p of filteredPresets) {
      const pName = (p.name || "Пресет").trim();
      for (const f of p.formulas || []) {
        const latex = (f?.latex || "").trim();
        if (!latex) continue;
        cards.push({ presetId: p.id, presetName: pName, color: p.color || "", formulaId: f.id, latex });
      }
    }

    if (!cards.length) {
      feedEl.innerHTML = `<div class="presets-empty">Пока нет формул. Нажмите «+ Пресет» или «+ Формула» выше — пресеты автоматически синхронизируются с текстовым редактором.</div>`;
      return;
    }

    feedEl.innerHTML = cards.map((c, idx) => {
      const border = c.color ? `style="border-left:3px solid ${esc(c.color)};"` : "";
      return `
        <button type="button" class="preset-formula-tile" ${border} draggable="true" data-preset-card="${idx}" data-latex="${esc(c.latex)}" title="Клик — вставить на слайд · Можно перетащить на холст">
          <div class="preset-tile-meta">${esc(c.presetName)}</div>
          <div class="preset-tile-math">${renderLatexHtml(c.latex, false)}</div>
        </button>
      `;
    }).join("");

    feedEl.querySelectorAll(".preset-formula-tile").forEach(btn => {
      btn.addEventListener("click", () => openVarsModalForFormula(btn.dataset.latex));
      btn.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", JSON.stringify({ type: "scs-formula", latex: btn.dataset.latex || "" }));
      });
    });
  }

  /* =====================================================================
     2b. ВКЛАДКИ ПРЕЗЕНТАЦИЙ (в стиле Блокнота Windows) И ЛИСТ ПРЕСЕТА
     ===================================================================== */
  let activePresetSheetId = null;
  let activePresetFormulaIdx = 0;
  let activeSpSymCat = 0;

  function renderTabsStrip() {
    const strip = document.getElementById("pres-tabs-strip");
    if (!strip) return;
    const tabs = Core.getOpenTabs();
    const view = Core.getActiveView();
    const presets = Core.loadSharedPresets();
    const activePreset = view.kind === "preset" ? presets.find(p => p.id === view.presetId) : null;
    const chartTabs = global.SCSSlidesCharts?.getOpenChartTabs?.() || [];

    strip.innerHTML = tabs.map(t => {
      const isAct = view.kind === "deck" && view.deckId === t.id;
      const closeBtn = tabs.length > 1
        ? `<button type="button" class="pres-tab-close" data-close-tab="${esc(t.id)}" title="Закрыть презентацию">×</button>`
        : "";
      return `<div class="pres-tab-item ${isAct ? "active" : ""}" role="tab" aria-selected="${isAct}" data-switch-tab="${esc(t.id)}" title="${esc(t.title)}">
        <span class="pres-tab-title">${esc(t.title)}</span>${closeBtn}
      </div>`;
    }).join("")
    + chartTabs.map(ct => {
      const isAct = view.kind === "chart" && view.chartTabId === ct.id;
      return `<div class="pres-tab-item ${isAct ? "active" : ""}" role="tab" aria-selected="${isAct}" data-switch-chart-tab="${esc(ct.id)}" title="Таблица диаграммы: ${esc(ct.title)}">
        <span class="pres-tab-title" style="color:#38bdf8;">📊 Таблица: ${esc(ct.title)}</span>
        <button type="button" class="pres-tab-close" data-close-chart-tab="${esc(ct.id)}" title="Закрыть вкладку таблицы">×</button>
      </div>`;
    }).join("")
    + (activePreset ? `<div class="pres-tab-item active" role="tab" aria-selected="true" title="Пресет: ${esc(activePreset.name || "Пресет")}">
        <span class="pres-tab-title" style="color:${esc(activePreset.color || "#a5b4fc")};">Пресет: ${esc(activePreset.name || "Пресет")}</span>
        <button type="button" class="pres-tab-close" id="sp-tab-close-btn" title="Закрыть вкладку пресета">×</button>
      </div>` : "")
    + `<button type="button" class="pres-tab-add" id="pres-tab-add-btn" title="Новая презентация">+</button>`;

    strip.querySelectorAll("[data-switch-tab]").forEach(el => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-close-tab]")) return;
        Core.switchDeckTab(el.dataset.switchTab);
      });
    });
    strip.querySelectorAll("[data-close-tab]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        Core.closeDeckTab(btn.dataset.closeTab);
      });
    });
    strip.querySelectorAll("[data-switch-chart-tab]").forEach(el => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-close-chart-tab]")) return;
        global.SCSSlidesCharts?.switchChartTab?.(el.dataset.switchChartTab);
      });
    });
    strip.querySelectorAll("[data-close-chart-tab]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        global.SCSSlidesCharts?.closeChartTab?.(btn.dataset.closeChartTab);
      });
    });
    strip.querySelector("#sp-tab-close-btn")?.addEventListener("click", () => {
      activePresetSheetId = null;
      Core.closePresetTab();
    });
    strip.querySelector("#pres-tab-add-btn")?.addEventListener("click", () => {
      Core.createDeckTab();
      toast("Создана новая презентация");
    });
  }

  function applyActiveView() {
    const view = Core.getActiveView();
    const vp = document.getElementById("stage-viewport");
    const pv = document.getElementById("slides-preset-view");
    const cv = document.getElementById("slides-chart-view");
    const isPreset = view.kind === "preset";
    const isChart = view.kind === "chart";
    vp?.classList.toggle("hidden", isPreset || isChart);
    pv?.classList.toggle("hidden", !isPreset);
    cv?.classList.toggle("hidden", !isChart);
    if (isPreset && view.presetId) {
      activePresetSheetId = view.presetId;
      renderPresetSheet();
    }
    if (isChart && view.chartTabId) {
      global.SCSSlidesCharts?.renderChartEditorTab?.();
    }
    renderTabsStrip();
  }

  function openPresetSheet(presetId) {
    activePresetSheetId = presetId;
    activePresetFormulaIdx = 0;
    Core.openPresetTab(presetId);
    renderPresetSheet();
  }

  function renderSpSymbolPalette() {
    const cats = (global.SCSSymbols && global.SCSSymbols.categories) || [];
    const tabsEl = document.getElementById("sp-symbol-tabs");
    const gridEl = document.getElementById("sp-symbol-grid");
    if (!tabsEl || !gridEl || !cats.length) return;
    tabsEl.innerHTML = cats.map((c, idx) =>
      `<button type="button" class="symbol-tab ${idx === activeSpSymCat ? "active" : ""}" data-sp-sym-cat="${idx}">${esc(c.name)}</button>`
    ).join("");
    tabsEl.querySelectorAll("[data-sp-sym-cat]").forEach(b => {
      b.addEventListener("click", () => { activeSpSymCat = Number(b.dataset.spSymCat); renderSpSymbolPalette(); });
    });
    const items = cats[activeSpSymCat]?.items || [];
    gridEl.innerHTML = items.map(it => {
      const label = Array.isArray(it) ? it[0] : (it.label || it.latex || "");
      const latex = Array.isArray(it) ? it[1] : (it.latex || it.label || "");
      return `<button type="button" class="symbol-btn" data-sp-tok="${esc(latex)}" title="${esc(latex)}">${esc(label)}</button>`;
    }).join("");
    gridEl.querySelectorAll("[data-sp-tok]").forEach(b => {
      b.addEventListener("click", () => {
        const inp = document.getElementById("sp-latex-input");
        if (!inp) return;
        const s = inp.selectionStart ?? inp.value.length;
        const e = inp.selectionEnd ?? inp.value.length;
        inp.setRangeText(b.dataset.spTok, s, e, "end");
        inp.dispatchEvent(new Event("input"));
        inp.focus();
      });
    });
  }

  function renderPresetSheet() {
    const list = Core.loadSharedPresets();
    const preset = list.find(p => p.id === activePresetSheetId);
    if (!preset) { Core.closePresetTab(); return; }
    preset.formulas = Array.isArray(preset.formulas) ? preset.formulas : [];
    if (!preset.formulas.length) preset.formulas.push({ id: Core.makeId("f"), latex: "" });
    if (activePresetFormulaIdx >= preset.formulas.length) activePresetFormulaIdx = preset.formulas.length - 1;

    const nameInp = document.getElementById("sp-name-input");
    const colInp = document.getElementById("sp-color-input");
    const folderSel = document.getElementById("sp-folder-select");
    const lbl = document.getElementById("sp-active-formula-label");
    const latexInp = document.getElementById("sp-latex-input");
    const prev = document.getElementById("sp-live-preview");
    const fList = document.getElementById("sp-formulas-list");

    if (nameInp && document.activeElement !== nameInp) nameInp.value = preset.name || "";
    if (colInp) colInp.value = preset.color || "#6366f1";
    if (folderSel) {
      const folders = Core.loadSharedPresetFolders();
      folderSel.innerHTML = `<option value="">Без папки</option>` +
        folders.map(f => `<option value="${esc(f.id)}" ${preset.folderId === f.id ? "selected" : ""}>${esc(f.name)}</option>`).join("");
    }
    const curF = preset.formulas[activePresetFormulaIdx] || preset.formulas[0];
    if (lbl) lbl.textContent = `Формула #${activePresetFormulaIdx + 1} (LaTeX)`;
    if (latexInp && document.activeElement !== latexInp) latexInp.value = curF?.latex || "";
    if (prev && document.activeElement !== prev) {
      prev.innerHTML = curF?.latex?.trim() ? renderLatexHtml(curF.latex, true) : "Пустая формула";
    }

    if (fList) {
      fList.innerHTML = preset.formulas.map((f, i) => `
        <div class="sp-formula-item ${i === activePresetFormulaIdx ? "active" : ""}" data-sp-fidx="${i}">
          <span style="font-size:11px;color:var(--text-muted);min-width:28px;">#${i + 1}</span>
          <div class="sp-formula-math">${f.latex?.trim() ? renderLatexHtml(f.latex, false) : `<span style="font-size:12px;color:var(--text-muted);">Пусто</span>`}</div>
          <button type="button" class="thumb-mini-btn danger" data-sp-fdel="${i}" title="Удалить формулу">×</button>
        </div>
      `).join("");
      fList.querySelectorAll("[data-sp-fidx]").forEach(row => {
        row.addEventListener("click", (e) => {
          if (e.target.closest("[data-sp-fdel]")) return;
          activePresetFormulaIdx = Number(row.dataset.spFidx);
          renderPresetSheet();
        });
      });
      fList.querySelectorAll("[data-sp-fdel]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const curList = Core.loadSharedPresets();
          const target = curList.find(p => p.id === activePresetSheetId);
          if (!target) return;
          target.formulas.splice(Number(btn.dataset.spFdel), 1);
          Core.saveSharedPresets(curList);
          activePresetFormulaIdx = Math.max(0, Math.min(activePresetFormulaIdx, target.formulas.length - 1));
          renderPresetSheet();
        });
      });
    }
    renderSpSymbolPalette();
  }

  function createSharedPreset() {
    const list = Core.loadSharedPresets();
    const id = Core.makeId("pr");
    const newPreset = {
      id,
      name: `Пресет ${list.length + 1}`,
      folderId: activePresetFolderFilter || "",
      color: "#6366f1",
      formulas: [{ id: Core.makeId("f"), latex: "" }]
    };
    list.push(newPreset);
    Core.saveSharedPresets(list);
    openPresetSheet(id);
    setTimeout(() => {
      const inp = document.getElementById("sp-name-input");
      inp?.focus();
      inp?.select();
    }, 30);
    toast(`Создана вкладка пресета «${newPreset.name}»`);
  }

  function promptAddFormulaToPreset(presetId = null, initialLatex = "") {
    const list = Core.loadSharedPresets();
    let target = presetId ? list.find(p => p.id === presetId) : list[0];
    if (!target) {
      target = { id: Core.makeId("pr"), name: "Общие формулы", folderId: "", color: "#6366f1", formulas: [] };
      list.push(target);
    }
    const sel = Core.getPrimarySelected();
    const defVal = initialLatex || (sel?.type === "formula" ? sel.data?.latex : "") || "";
    const latex = prompt(`Новая формула LaTeX для пресета «${target.name}»:`, defVal);
    if (!latex || !latex.trim()) return;
    target.formulas = target.formulas || [];
    target.formulas.push({ id: Core.makeId("f"), latex: latex.trim() });
    Core.saveSharedPresets(list);
    toast(`Формула сохранена в пресет «${target.name}»`);
  }

  function createSharedPresetFolder() {
    const name = prompt("Название папки пресетов:");
    if (!name || !name.trim()) return;
    const folders = Core.loadSharedPresetFolders();
    folders.push({ id: Core.makeId("pf"), name: name.trim() });
    Core.saveSharedPresetFolders(folders);
    toast(`Создана папка «${name.trim()}»`);
  }

  /* =====================================================================
     3. СИМВОЛЫ И КОНСТРУКЦИИ (Матрицы, Системы, Скобки — как в editor.html)
     ===================================================================== */
  let activeModalSymCat = 0;

  function openSymbolsModal() {
    renderSymbolsModal();
    document.getElementById("symbols-modal")?.classList.remove("hidden");
  }

  function renderSymbolsModal() {
    const cats = (global.SCSSymbols && global.SCSSymbols.categories) || [];
    const tabsEl = document.getElementById("modal-symbol-tabs");
    const gridEl = document.getElementById("modal-symbol-grid");
    if (!tabsEl || !gridEl || !cats.length) return;

    tabsEl.innerHTML = cats.map((c, idx) =>
      `<button type="button" class="symbol-tab ${idx === activeModalSymCat ? "active" : ""}" data-msym-cat="${idx}">${esc(c.name)}</button>`
    ).join("");
    tabsEl.querySelectorAll("[data-msym-cat]").forEach(b => {
      b.addEventListener("click", () => {
        activeModalSymCat = Number(b.dataset.msymCat);
        renderSymbolsModal();
      });
    });

    const items = cats[activeModalSymCat]?.items || [];
    gridEl.innerHTML = items.map(([label, code]) =>
      `<button type="button" class="symbol-btn" data-sym-label="${esc(label)}" data-sym-code="${esc(code)}" title="${esc(code)}">${esc(label)}</button>`
    ).join("");

    gridEl.querySelectorAll(".symbol-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const label = btn.dataset.symLabel || "";
        const code = btn.dataset.symCode || "";
        const sel = Core.getPrimarySelected();
        if (sel && sel.type === "formula" && !sel.locked) {
          Core.updateElement(sel.id, { data: { latex: `${sel.data?.latex || ""} ${code}`.trim() } });
        } else if (sel && sel.type === "text" && !sel.locked) {
          Core.updateElement(sel.id, { data: { text: `${sel.data?.text || ""}${label}` } });
        } else if (code.includes("\\begin{") || code.includes("\\left") || code.includes("\\frac") || code.includes("\\sum") || code.includes("\\int")) {
          Core.addElement("formula", { data: { latex: code.trim(), caption: "" } });
        } else {
          Core.addElement("text", { w: 220, h: 90, style: { fontSize: 44, textAlign: "center" }, data: { text: label } });
        }
        closeModal("symbols-modal");
      });
    });
  }

  function openConstructsModal() {
    const modal = document.getElementById("constructs-modal");
    if (!modal) return;
    modal.querySelectorAll(".construct-preview[data-latex]").forEach(el => {
      el.innerHTML = renderLatexHtml(el.dataset.latex, false);
    });
    switchConstructTab("systems");
    modal.classList.remove("hidden");
  }

  function switchConstructTab(tab) {
    ["systems", "matrices", "brackets"].forEach(name => {
      document.getElementById(`construct-tab-${name}`)?.classList.toggle("active", name === tab);
      document.getElementById(`construct-pane-${name}`)?.classList.toggle("hidden", name !== tab);
    });
  }

  function insertConstructLatex(latex) {
    closeModal("constructs-modal");
    const sel = Core.getPrimarySelected();
    if (sel && sel.type === "formula" && !sel.locked) {
      Core.updateElement(sel.id, { data: { latex: `${sel.data?.latex || ""} ${latex}`.trim() } });
      toast("Блок добавлен в формулу");
    } else {
      Core.addElement("formula", { data: { latex, caption: "" } });
      toast("Формула вставлена на слайд");
    }
  }

  function insertCustomMatrix() {
    const env = document.getElementById("matrix-env-select")?.value || "pmatrix";
    const rows = Math.max(1, Math.min(8, parseInt(document.getElementById("matrix-rows-input")?.value, 10) || 3));
    const cols = Math.max(1, Math.min(8, parseInt(document.getElementById("matrix-cols-input")?.value, 10) || 3));
    const rowStrs = [];
    for (let r = 1; r <= rows; r++) {
      const colStrs = [];
      for (let c = 1; c <= cols; c++) colStrs.push(`a_{${r}${c}}`);
      rowStrs.push(colStrs.join(" & "));
    }
    insertConstructLatex(`\\begin{${env}} ${rowStrs.join(" \\\\ ")} \\end{${env}}`);
  }

  /* =====================================================================
     4. ИНЖЕНЕРНЫЙ КАЛЬКУЛЯТОР (на общем ../math-eval.js и ../latex.js)
     ===================================================================== */
  let calcLastAns = 0;

  function toggleCalc(force) {
    const win = document.getElementById("calc-window");
    if (!win) return;
    const nextHidden = typeof force === "boolean" ? !force : !win.classList.contains("hidden");
    win.classList.toggle("hidden", nextHidden);
    if (!nextHidden) {
      updateCalcPreview();
      document.getElementById("calc-input")?.focus();
    }
  }

  function calcExprToLatex(expr) {
    return String(expr || "")
      .replace(/\^\s*\(([^()]+)\)/g, "^{$1}")
      .replace(/\*\*/g, "^")
      .replace(/\bpi\b/gi, "\\pi ")
      .replace(/\bsqrt\(/g, "\\sqrt{")
      .replace(/\*/g, " \\cdot ");
  }

  function updateCalcPreview() {
    const inp = document.getElementById("calc-input");
    const prev = document.getElementById("calc-preview");
    if (!inp || !prev) return;
    const v = inp.value.trim();
    if (!v) { prev.textContent = "0"; return; }
    prev.innerHTML = renderLatexHtml(calcExprToLatex(v), false);
  }

  function calcAppend(tok) {
    const inp = document.getElementById("calc-input");
    if (!inp) return;
    const s = inp.selectionStart ?? inp.value.length;
    const e = inp.selectionEnd ?? inp.value.length;
    inp.setRangeText(tok, s, e, "end");
    inp.focus();
    updateCalcPreview();
  }

  function calcBackspace() {
    const inp = document.getElementById("calc-input");
    if (!inp) return;
    const s = inp.selectionStart ?? inp.value.length;
    const e = inp.selectionEnd ?? inp.value.length;
    if (s !== e) inp.setRangeText("", s, e, "end");
    else if (s > 0) inp.setRangeText("", s - 1, s, "end");
    inp.focus();
    updateCalcPreview();
  }

  function calcClear() {
    const inp = document.getElementById("calc-input");
    if (!inp) return;
    inp.value = "";
    updateCalcPreview();
    inp.focus();
  }

  function calcEval() {
    const inp = document.getElementById("calc-input");
    if (!inp) return;
    const raw = inp.value.trim();
    if (!raw) return;
    try {
      const normalized = raw.replace(/\^\s*\(([^()]+)\)/g, "**($1)").replace(/\^/g, "**");
      const val = global.safeEvalMath(normalized, { ans: calcLastAns });
      if (!Number.isFinite(val)) throw new Error("Нечисловой результат");
      calcLastAns = Number(val.toFixed(10));
      inp.value = String(calcLastAns);
      updateCalcPreview();
    } catch (err) {
      toast(`Калькулятор: ${err.message}`);
    }
  }

  function calcInsertToSlide() {
    const inp = document.getElementById("calc-input");
    const raw = (inp?.value || "").trim();
    if (!raw) return toast("Введите выражение в калькуляторе");
    let latex = calcExprToLatex(raw);
    try {
      const val = global.safeEvalMath(raw.replace(/\^/g, "**"), { ans: calcLastAns });
      if (Number.isFinite(val) && String(Number(val.toFixed(8))) !== raw) {
        latex = `${latex} = ${Number(val.toFixed(8))}`;
      }
    } catch {}
    Core.addElement("formula", { data: { latex, caption: "" } });
    toast("Вычисление добавлено на слайд");
  }

  function calcAddToPreset() {
    const raw = (document.getElementById("calc-input")?.value || "").trim();
    if (!raw) return toast("Введите выражение в калькуляторе");
    promptAddFormulaToPreset(null, calcExprToLatex(raw));
  }

  /* =====================================================================
     5. ИНТЕРАКТИВНАЯ ЧИСЛОВАЯ ОСЬ (как в modules/insert.js editor.html)
     ===================================================================== */
  let editingAxisId = null;
  let axisDragPointId = null;
  let axisState = null;

  function defaultAxisState() {
    return {
      label: "x",
      useBounds: true,
      min: -5,
      max: 5,
      showTicks: true,
      step: 1,
      points: [
        { id: "p1", x: -2, type: "open", top: "", bottom: "-2", left: "", right: "" },
        { id: "p2", x: 1, type: "filled", top: "A", bottom: "1", left: "", right: "" },
        { id: "p3", x: 3, type: "tick", top: "", bottom: "3", left: "", right: "" }
      ],
      intervals: {}
    };
  }

  function buildAxisSvgString(dataInput, theme, interactiveId = "") {
    const st = dataInput || defaultAxisState();
    const SVG_W = 560, SVG_H = 160, PAD_L = 36, PAD_R = 44, AXIS_Y = 82;
    const min = st.useBounds !== false && Number.isFinite(Number(st.min)) ? Number(st.min) : 0;
    const max = st.useBounds !== false && Number.isFinite(Number(st.max)) && Number(st.max) > min ? Number(st.max) : min + 10;
    const step = Number(st.step) > 0 ? Number(st.step) : 1;
    const toSvgX = (val) => PAD_L + ((val - min) / (max - min || 1)) * (SVG_W - PAD_L - PAD_R);
    const fmtNum = (v) => (Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString());

    const bg = theme?.graphBg || "#0b1220";
    const axisCol = theme?.text || "#e2e8f0";
    const tickCol = theme?.graphTick || "#64748b";
    const accentCol = theme?.accent || "#6366f1";
    const accentText = theme?.accentText || "#c7d2fe";

    let ticksSvg = "";
    if (st.useBounds !== false && st.showTicks !== false) {
      const effStep = (max - min) / step > 120 ? (max - min) / 20 : step;
      const start = Math.ceil(min / effStep) * effStep;
      for (let v = start; v <= max + 1e-9; v += effStep) {
        const px = toSvgX(v);
        ticksSvg += `<line x1="${px}" y1="${AXIS_Y - 6}" x2="${px}" y2="${AXIS_Y + 6}" stroke="${tickCol}" stroke-width="1.4"/>`;
        ticksSvg += `<text x="${px}" y="${AXIS_Y + 20}" fill="${tickCol}" font-size="10" font-family="Inter,system-ui,sans-serif" text-anchor="middle">${fmtNum(v)}</text>`;
      }
    }

    const sorted = [...(st.points || [])].sort((a, b) => a.x - b.x);
    const intervals = [];
    if (!sorted.length) {
      intervals.push({ key: "start|end", x1: PAD_L, x2: SVG_W - PAD_R });
    } else {
      intervals.push({ key: `start|${sorted[0].id}`, x1: PAD_L - 4, x2: toSvgX(sorted[0].x) });
      for (let i = 0; i < sorted.length - 1; i++) {
        intervals.push({ key: `${sorted[i].id}|${sorted[i + 1].id}`, x1: toSvgX(sorted[i].x), x2: toSvgX(sorted[i + 1].x) });
      }
      intervals.push({ key: `${sorted[sorted.length - 1].id}|end`, x1: toSvgX(sorted[sorted.length - 1].x), x2: SVG_W - PAD_R + 4 });
    }

    let intervalsSvg = "";
    for (const iv of intervals) {
      const ivData = st.intervals?.[iv.key];
      if (!ivData) continue;
      const cx = (iv.x1 + iv.x2) / 2;
      if (ivData.top) intervalsSvg += `<text x="${cx}" y="${AXIS_Y - 26}" fill="${accentText}" font-size="13" font-family="Cambria Math,Georgia,serif" text-anchor="middle">${esc(ivData.top)}</text>`;
      if (ivData.bottom) intervalsSvg += `<text x="${cx}" y="${AXIS_Y + 46}" fill="${tickCol}" font-size="13" font-family="Cambria Math,Georgia,serif" text-anchor="middle">${esc(ivData.bottom)}</text>`;
    }

    let pointsSvg = "";
    for (const pt of sorted) {
      const px = toSvgX(pt.x);
      let marker = "";
      if (pt.type === "filled") marker = `<circle cx="${px}" cy="${AXIS_Y}" r="5.5" fill="${accentCol}" stroke="${accentText}" stroke-width="1.2"/>`;
      else if (pt.type === "open") marker = `<circle cx="${px}" cy="${AXIS_Y}" r="5.5" fill="${bg}" stroke="${accentCol}" stroke-width="2.2"/>`;
      else marker = `<line x1="${px}" y1="${AXIS_Y - 10}" x2="${px}" y2="${AXIS_Y + 10}" stroke="${axisCol}" stroke-width="2.2"/>`;

      let labels = "";
      if (pt.top) labels += `<text x="${px}" y="${AXIS_Y - 16}" fill="${axisCol}" font-size="13" font-family="Cambria Math,Georgia,serif" text-anchor="middle">${esc(pt.top)}</text>`;
      if (pt.bottom) labels += `<text x="${px}" y="${AXIS_Y + 34}" fill="${axisCol}" font-size="13" font-family="Cambria Math,Georgia,serif" text-anchor="middle">${esc(pt.bottom)}</text>`;
      if (pt.left) labels += `<text x="${px - 10}" y="${AXIS_Y - 4}" fill="${tickCol}" font-size="12" font-family="Cambria Math,Georgia,serif" text-anchor="end">${esc(pt.left)}</text>`;
      if (pt.right) labels += `<text x="${px + 10}" y="${AXIS_Y - 4}" fill="${tickCol}" font-size="12" font-family="Cambria Math,Georgia,serif" text-anchor="start">${esc(pt.right)}</text>`;

      pointsSvg += `<g class="axis-pt-group" data-pt-id="${esc(pt.id)}" style="cursor:ew-resize">${marker}${labels}</g>`;
    }

    const labelSvg = st.label
      ? `<text x="${SVG_W - 10}" y="${AXIS_Y - 10}" fill="${axisCol}" font-size="15" font-style="italic" font-family="Cambria Math,Georgia,serif" text-anchor="end">${esc(st.label)}</text>`
      : "";

    const idAttr = interactiveId ? `id="${esc(interactiveId)}"` : "";
    return `<svg ${idAttr} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SVG_W} ${SVG_H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block;background:${bg};">
      <rect width="100%" height="100%" fill="${bg}"/>
      <line x1="${PAD_L - 12}" y1="${AXIS_Y}" x2="${SVG_W - PAD_R + 16}" y2="${AXIS_Y}" stroke="${axisCol}" stroke-width="2"/>
      <polygon points="${SVG_W - PAD_R + 22},${AXIS_Y} ${SVG_W - PAD_R + 10},${AXIS_Y - 5} ${SVG_W - PAD_R + 10},${AXIS_Y + 5}" fill="${axisCol}"/>
      ${ticksSvg}${intervalsSvg}${pointsSvg}${labelSvg}
    </svg>`;
  }

  function openAxisModal(elId = null) {
    editingAxisId = elId;
    const el = elId ? Core.getElementById(elId) : null;
    axisState = el && el.data ? JSON.parse(JSON.stringify(el.data)) : defaultAxisState();

    document.getElementById("axis-label-input").value = axisState.label ?? "x";
    document.getElementById("axis-use-bounds").checked = axisState.useBounds !== false;
    document.getElementById("axis-min-input").value = String(axisState.min ?? -5);
    document.getElementById("axis-max-input").value = String(axisState.max ?? 5);
    document.getElementById("axis-show-ticks").checked = axisState.showTicks !== false;
    document.getElementById("axis-step-input").value = String(axisState.step ?? 1);

    renderAxisModalPreview();
    renderAxisModalPoints();
    document.getElementById("axis-modal")?.classList.remove("hidden");
  }

  function clientToAxisValue(svg, clientX, st) {
    const min = st.useBounds !== false && Number.isFinite(Number(st.min)) ? Number(st.min) : 0;
    const max = st.useBounds !== false && Number.isFinite(Number(st.max)) && Number(st.max) > min ? Number(st.max) : min + 10;
    let svgX = 36;
    try {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = 0;
      const ctm = svg.getScreenCTM();
      if (ctm) {
        svgX = pt.matrixTransform(ctm.inverse()).x;
      } else {
        const rect = svg.getBoundingClientRect();
        svgX = ((clientX - rect.left) / rect.width) * 560;
      }
    } catch {
      const rect = svg.getBoundingClientRect();
      svgX = ((clientX - rect.left) / rect.width) * 560;
    }
    const raw = min + ((svgX - 36) / (560 - 80)) * (max - min);
    return Math.round(Math.max(min, Math.min(max, raw)) * 100) / 100;
  }

  function renderAxisModalPreview() {
    const wrap = document.getElementById("axis-preview-wrap");
    if (!wrap || !axisState) return;
    const { theme } = Core.getState();
    wrap.innerHTML = buildAxisSvgString(axisState, theme, "slides-axis-preview-svg");

    const svg = document.getElementById("slides-axis-preview-svg");
    if (!svg) return;
    svg.addEventListener("pointerdown", (e) => {
      const grp = e.target.closest(".axis-pt-group");
      if (grp) {
        axisDragPointId = grp.dataset.ptId;
        e.preventDefault();
        return;
      }
      const x = clientToAxisValue(svg, e.clientX, axisState);
      axisState.points.push({ id: Core.makeId("pt"), x, type: "filled", top: "", bottom: String(x), left: "", right: "" });
      renderAxisModalPreview();
      renderAxisModalPoints();
    });
  }

  function renderAxisModalPoints() {
    const listEl = document.getElementById("axis-points-list");
    if (!listEl || !axisState) return;
    const sorted = [...axisState.points].sort((a, b) => a.x - b.x);
    if (!sorted.length) {
      listEl.innerHTML = `<div class="presets-empty">Кликните по оси слева или нажмите «+ Точка».</div>`;
      return;
    }
    listEl.innerHTML = sorted.map((pt, i) => `
      <div class="axis-pt-row" data-pt-id="${esc(pt.id)}">
        <div class="insp-row">
          <span style="font-size:11px;color:var(--text-muted);min-width:46px;">Т.${i + 1}</span>
          <input type="number" class="insp-input" style="width:68px;" step="0.1" data-pt-field="x" value="${pt.x}" />
          <select class="insp-select" data-pt-field="type">
            <option value="filled" ${pt.type === "filled" ? "selected" : ""}>● Закраш.</option>
            <option value="open" ${pt.type === "open" ? "selected" : ""}>○ Выкол.</option>
            <option value="tick" ${pt.type === "tick" ? "selected" : ""}>| Штрих</option>
          </select>
          <button type="button" class="thumb-mini-btn danger" data-pt-del="${esc(pt.id)}">×</button>
        </div>
        <div class="insp-grid-2" style="margin-top:4px;">
          <input type="text" class="insp-input" placeholder="Над осью" data-pt-field="top" value="${esc(pt.top || "")}" />
          <input type="text" class="insp-input" placeholder="Под осью" data-pt-field="bottom" value="${esc(pt.bottom || "")}" />
        </div>
      </div>
    `).join("");

    listEl.querySelectorAll(".axis-pt-row").forEach(row => {
      const pt = axisState.points.find(p => p.id === row.dataset.ptId);
      if (!pt) return;
      row.querySelectorAll("[data-pt-field]").forEach(inp => {
        inp.addEventListener("input", () => {
          const f = inp.dataset.ptField;
          pt[f] = f === "x" ? (parseFloat(inp.value) || 0) : inp.value;
          renderAxisModalPreview();
        });
      });
      row.querySelector("[data-pt-del]")?.addEventListener("click", () => {
        axisState.points = axisState.points.filter(p => p.id !== pt.id);
        renderAxisModalPreview();
        renderAxisModalPoints();
      });
    });
  }

  /* =====================================================================
     6. GEOGEBRA CLASSIC / 3D / EMBED
     ===================================================================== */
  function insertGeoGebraEmbed(url, title = "GeoGebra", kind = "geogebra-classic") {
    const cleanUrl = Core.sanitizeEmbedUrl(url);
    if (!cleanUrl) return toast("Введите корректную ссылку https://...");
    Core.addElement("embed", {
      data: { url: cleanUrl, title, kind }
    });
    closeModal("graph-modal");
    toast(`${title} добавлен на слайд`);
  }

  /* =====================================================================
     7. ПОИСК И ЗАМЕНА ПО ПРЕЗЕНТАЦИИ (Ctrl+F / Ctrl+H)
     ===================================================================== */
  function openFindBar(showReplace = false) {
    const bar = document.getElementById("slides-find-bar");
    if (!bar) return;
    bar.classList.remove("hidden");
    document.getElementById("slides-replace-row")?.classList.toggle("hidden", !showReplace);
    const inp = document.getElementById("slides-find-input");
    inp?.focus();
    inp?.select();
    updateFindCount();
  }

  function closeFindBar() {
    document.getElementById("slides-find-bar")?.classList.add("hidden");
  }

  function findMatchesInDeck(query) {
    const q = String(query || "").toLowerCase();
    const { deck } = Core.getState();
    const hits = [];
    if (!q || !deck) return hits;
    deck.slides.forEach((slide, sIdx) => {
      slide.elements.forEach(el => {
        const txt = el.type === "text" ? el.data?.text : (el.type === "shape" ? el.data?.label : (el.type === "code" ? el.data?.code : ""));
        if (txt && txt.toLowerCase().includes(q)) {
          hits.push({ slideId: slide.id, slideIdx: sIdx, elId: el.id });
        }
      });
    });
    return hits;
  }

  let findHitCursor = 0;

  function updateFindCount() {
    const q = document.getElementById("slides-find-input")?.value || "";
    const hits = findMatchesInDeck(q);
    const badge = document.getElementById("slides-find-count");
    if (badge) badge.textContent = hits.length ? `${Math.min(findHitCursor + 1, hits.length)} / ${hits.length}` : "0 / 0";
    return hits;
  }

  function jumpFindHit(delta) {
    const hits = updateFindCount();
    if (!hits.length) return;
    findHitCursor = (findHitCursor + delta + hits.length) % hits.length;
    const hit = hits[findHitCursor];
    Core.selectSlide(hit.slideId);
    Core.selectElements([hit.elId]);
    updateFindCount();
  }

  function replaceAllInDeck() {
    const q = document.getElementById("slides-find-input")?.value || "";
    const rep = document.getElementById("slides-replace-input")?.value ?? "";
    if (!q) return;
    const { deck } = Core.getState();
    if (!deck) return;
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    let count = 0;
    Core.pushHistory();
    deck.slides.forEach(s => {
      s.elements.forEach(el => {
        if (el.type === "text" && el.data?.text && re.test(el.data.text)) {
          el.data.text = el.data.text.replace(re, () => { count++; return rep; });
        } else if (el.type === "shape" && el.data?.label && re.test(el.data.label)) {
          el.data.label = el.data.label.replace(re, () => { count++; return rep; });
        } else if (el.type === "code" && el.data?.code && re.test(el.data.code)) {
          el.data.code = el.data.code.replace(re, () => { count++; return rep; });
        }
      });
    });
    Core.saveDraft(true);
    Core.emit("change", { reason: "replace-all" });
    updateFindCount();
    toast(`Заменено совпадений: ${count}`);
  }

  /* =====================================================================
     8. ИНИЦИАЛИЗАЦИЯ СОБЫТИЙ
     ===================================================================== */
  function initTools() {
    // Вкладки презентаций и пресетов
    Core.on("tabs", renderTabsStrip);
    Core.on("view", applyActiveView);
    Core.on("meta", renderTabsStrip);
    renderTabsStrip();

    document.getElementById("sp-back-btn")?.addEventListener("click", () => {
      activePresetSheetId = null;
      Core.closePresetTab();
    });
    document.getElementById("sp-name-input")?.addEventListener("input", (e) => {
      const list = Core.loadSharedPresets();
      const target = list.find(p => p.id === activePresetSheetId);
      if (!target) return;
      target.name = e.target.value;
      Core.saveSharedPresets(list);
      renderTabsStrip();
    });
    document.getElementById("sp-color-input")?.addEventListener("input", (e) => {
      const list = Core.loadSharedPresets();
      const target = list.find(p => p.id === activePresetSheetId);
      if (!target) return;
      target.color = e.target.value;
      Core.saveSharedPresets(list);
      renderTabsStrip();
    });
    document.getElementById("sp-folder-select")?.addEventListener("change", (e) => {
      const list = Core.loadSharedPresets();
      const target = list.find(p => p.id === activePresetSheetId);
      if (!target) return;
      target.folderId = e.target.value;
      Core.saveSharedPresets(list);
    });
    document.getElementById("sp-delete-btn")?.addEventListener("click", () => {
      const list = Core.loadSharedPresets();
      const target = list.find(p => p.id === activePresetSheetId);
      if (!target || !confirm(`Удалить пресет «${target.name}»?`)) return;
      Core.saveSharedPresets(list.filter(p => p.id !== target.id));
      activePresetSheetId = null;
      Core.closePresetTab();
      toast(`Пресет «${target.name}» удалён`);
    });
    document.getElementById("sp-new-formula-btn")?.addEventListener("click", () => {
      const list = Core.loadSharedPresets();
      const target = list.find(p => p.id === activePresetSheetId);
      if (!target) return;
      target.formulas = target.formulas || [];
      target.formulas.push({ id: Core.makeId("f"), latex: "" });
      activePresetFormulaIdx = target.formulas.length - 1;
      Core.saveSharedPresets(list);
      renderPresetSheet();
      document.getElementById("sp-latex-input")?.focus();
    });
    document.getElementById("sp-insert-slide-btn")?.addEventListener("click", () => {
      const latex = (document.getElementById("sp-latex-input")?.value || "").trim();
      if (!latex) return toast("Сначала введите формулу");
      Core.closePresetTab();
      Core.addElement("text", { data: { text: `$${latex}$` } });
      toast("Формула вставлена на слайд как текст");
    });
    document.getElementById("sp-live-preview")?.addEventListener("input", (e) => {
      const txt = (e.currentTarget.textContent || "").trim();
      const inp = document.getElementById("sp-latex-input");
      if (inp) inp.value = txt;
      const list = Core.loadSharedPresets();
      const target = list.find(p => p.id === activePresetSheetId);
      if (!target) return;
      target.formulas = target.formulas || [{ id: Core.makeId("f"), latex: "" }];
      if (!target.formulas[activePresetFormulaIdx]) {
        target.formulas[activePresetFormulaIdx] = { id: Core.makeId("f"), latex: "" };
      }
      target.formulas[activePresetFormulaIdx].latex = txt;
      Core.saveSharedPresets(list);
      const row = document.querySelector(`[data-sp-fidx="${activePresetFormulaIdx}"] .sp-formula-math`);
      if (row) row.innerHTML = txt ? renderLatexHtml(txt, false) : `<span style="font-size:12px;color:var(--text-muted);">Пусто</span>`;
    });
    document.getElementById("sp-latex-input")?.addEventListener("input", (e) => {
      const list = Core.loadSharedPresets();
      const target = list.find(p => p.id === activePresetSheetId);
      if (!target) return;
      target.formulas = target.formulas || [{ id: Core.makeId("f"), latex: "" }];
      if (!target.formulas[activePresetFormulaIdx]) {
        target.formulas[activePresetFormulaIdx] = { id: Core.makeId("f"), latex: "" };
      }
      target.formulas[activePresetFormulaIdx].latex = e.target.value;
      Core.saveSharedPresets(list);
      const prev = document.getElementById("sp-live-preview");
      if (prev) prev.innerHTML = e.target.value.trim() ? renderLatexHtml(e.target.value, true) : "Пустая формула";
      const row = document.querySelector(`[data-sp-fidx="${activePresetFormulaIdx}"] .sp-formula-math`);
      if (row) row.innerHTML = e.target.value.trim() ? renderLatexHtml(e.target.value, false) : `<span style="font-size:12px;color:var(--text-muted);">Пусто</span>`;
    });

    // Пресеты
    Core.on("presets", renderPresetsSidebar);
    window.addEventListener("storage", (e) => {
      if (e.key === Core.STORAGE_PRESETS_KEY || e.key === Core.STORAGE_PRESET_FOLDERS_KEY) renderPresetsSidebar();
    });
    document.getElementById("slides-add-preset-btn")?.addEventListener("click", createSharedPreset);
    document.getElementById("slides-add-formula-preset-btn")?.addEventListener("click", () => promptAddFormulaToPreset());
    document.getElementById("slides-add-pfolder-btn")?.addEventListener("click", createSharedPresetFolder);
    renderPresetsSidebar();

    // Модалка подстановки переменных пресета (вставляем формулу как текст с LaTeX)
    document.getElementById("vars-insert-default-btn")?.addEventListener("click", () => {
      Core.addElement("text", { data: { text: `$${varsModalLatex}$` } });
      closeModal("vars-modal");
      toast("Формула добавлена на слайд как текст");
    });
    document.getElementById("vars-insert-sub-btn")?.addEventListener("click", () => {
      const res = applyVarSubstitutions(varsModalLatex, varsModalSubs);
      Core.addElement("text", { data: { text: `$${res}$` } });
      closeModal("vars-modal");
      toast("Формула с подстановкой добавлена на слайд как текст");
    });

    // Конструкции (системы, матрицы, скобки)
    ["systems", "matrices", "brackets"].forEach(tab => {
      document.getElementById(`construct-tab-${tab}`)?.addEventListener("click", () => switchConstructTab(tab));
    });
    document.querySelectorAll("[data-construct-latex]").forEach(btn => {
      btn.addEventListener("click", () => insertConstructLatex(btn.dataset.constructLatex));
    });
    document.getElementById("insert-custom-matrix-btn")?.addEventListener("click", insertCustomMatrix);

    // Калькулятор: кнопки + перетаскивание окна
    const calcInput = document.getElementById("calc-input");
    calcInput?.addEventListener("input", updateCalcPreview);
    calcInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); calcEval(); } });
    document.querySelectorAll("[data-calc-tok]").forEach(b => b.addEventListener("click", () => calcAppend(b.dataset.calcTok)));
    document.getElementById("calc-clear-btn")?.addEventListener("click", calcClear);
    document.getElementById("calc-del-btn")?.addEventListener("click", calcBackspace);
    document.getElementById("calc-eq-btn")?.addEventListener("click", calcEval);
    document.getElementById("calc-close-btn")?.addEventListener("click", () => toggleCalc(false));
    document.getElementById("calc-to-slide-btn")?.addEventListener("click", calcInsertToSlide);
    document.getElementById("calc-to-preset-btn")?.addEventListener("click", calcAddToPreset);

    const calcHandle = document.getElementById("calc-drag-handle");
    const calcWin = document.getElementById("calc-window");
    if (calcHandle && calcWin) {
      let drag = null;
      calcHandle.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button")) return;
        const r = calcWin.getBoundingClientRect();
        drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
        calcWin.style.right = "auto";
        calcWin.style.bottom = "auto";
      });
      window.addEventListener("pointermove", (e) => {
        if (!drag) return;
        calcWin.style.left = `${Math.max(8, Math.min(window.innerWidth - 260, e.clientX - drag.dx))}px`;
        calcWin.style.top = `${Math.max(8, Math.min(window.innerHeight - 120, e.clientY - drag.dy))}px`;
      });
      window.addEventListener("pointerup", () => { drag = null; });
    }

    // Числовая ось
    const syncAxis = () => {
      if (!axisState) return;
      axisState.label = document.getElementById("axis-label-input")?.value || "";
      axisState.useBounds = Boolean(document.getElementById("axis-use-bounds")?.checked);
      axisState.min = parseFloat(document.getElementById("axis-min-input")?.value);
      axisState.max = parseFloat(document.getElementById("axis-max-input")?.value);
      axisState.showTicks = Boolean(document.getElementById("axis-show-ticks")?.checked);
      axisState.step = Math.max(0.05, parseFloat(document.getElementById("axis-step-input")?.value) || 1);
      renderAxisModalPreview();
    };
    ["axis-label-input", "axis-use-bounds", "axis-min-input", "axis-max-input", "axis-show-ticks", "axis-step-input"]
      .forEach(id => document.getElementById(id)?.addEventListener("input", syncAxis));
    document.getElementById("axis-add-point-btn")?.addEventListener("click", () => {
      if (!axisState) return;
      axisState.points.push({ id: Core.makeId("pt"), x: 0, type: "filled", top: "", bottom: "0", left: "", right: "" });
      renderAxisModalPreview();
      renderAxisModalPoints();
    });
    document.getElementById("axis-clear-points-btn")?.addEventListener("click", () => {
      if (!axisState) return;
      axisState.points = [];
      renderAxisModalPreview();
      renderAxisModalPoints();
    });
    document.getElementById("axis-modal-apply")?.addEventListener("click", () => {
      if (!axisState) return;
      const copy = JSON.parse(JSON.stringify(axisState));
      if (editingAxisId) {
        Core.updateElement(editingAxisId, { data: copy });
        toast("Числовая ось обновлена");
      } else {
        Core.addElement("axis", { data: copy });
        toast("Числовая ось добавлена на слайд");
      }
      closeModal("axis-modal");
    });

    window.addEventListener("pointermove", (e) => {
      if (!axisDragPointId || !axisState) return;
      const svg = document.getElementById("slides-axis-preview-svg");
      if (!svg) return;
      const pt = axisState.points.find(p => p.id === axisDragPointId);
      if (pt) {
        pt.x = clientToAxisValue(svg, e.clientX, axisState);
        renderAxisModalPreview();
      }
    });
    window.addEventListener("pointerup", () => {
      if (axisDragPointId) {
        axisDragPointId = null;
        renderAxisModalPoints();
      }
    });

    // GeoGebra кнопки в модалке графиков
    document.getElementById("ggb-classic-btn")?.addEventListener("click", () =>
      insertGeoGebraEmbed("https://www.geogebra.org/classic", "GeoGebra Classic", "geogebra-classic")
    );
    document.getElementById("ggb-3d-btn")?.addEventListener("click", () =>
      insertGeoGebraEmbed("https://www.geogebra.org/3d", "GeoGebra 3D", "geogebra-3d")
    );
    document.getElementById("ggb-custom-insert-btn")?.addEventListener("click", () => {
      const url = document.getElementById("graph-embed-url")?.value || "";
      insertGeoGebraEmbed(url, "GeoGebra", "custom");
    });

    // Поиск и замена
    document.getElementById("slides-find-input")?.addEventListener("input", () => { findHitCursor = 0; updateFindCount(); });
    document.getElementById("slides-find-prev")?.addEventListener("click", () => jumpFindHit(-1));
    document.getElementById("slides-find-next")?.addEventListener("click", () => jumpFindHit(1));
    document.getElementById("slides-replace-all")?.addEventListener("click", replaceAllInDeck);
    document.getElementById("slides-find-close")?.addEventListener("click", closeFindBar);
  }

  document.addEventListener("DOMContentLoaded", initTools);

  global.SCSSlidesTools = {
    openShapesModal,
    openSymbolsModal,
    openConstructsModal,
    openAxisModal,
    openFindBar,
    closeFindBar,
    toggleCalc,
    calcInsertToSlide,
    calcAddToPreset,
    renderPresetsSidebar,
    openVarsModalForFormula,
    promptAddFormulaToPreset,
    buildAxisSvgString,
    insertGeoGebraEmbed
  };
})(window);
