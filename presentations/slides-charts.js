/* SCS Presentations — Построение диаграмм (по таблице или во встроенной вкладке-таблице с ролями элементов) */
(function (global) {
  const Core = global.SCSSlidesCore;
  const T = global.SCSSlidesThemes;

  const CHART_PALETTE = [
    "#6366f1", "#22c55e", "#f59e0b", "#ec4899",
    "#06b6d4", "#a855f7", "#ef4444", "#14b8a6",
    "#f97316", "#3b82f6"
  ];

  const CHART_TYPES = [
    { id: "bar", label: "Столбчатая (вертикальная)" },
    { id: "hbar", label: "Линейчатая (горизонтальная)" },
    { id: "line", label: "Линейная" },
    { id: "area", label: "С областями" },
    { id: "pie", label: "Круговая" },
    { id: "donut", label: "Кольцевая" },
    { id: "scatter", label: "Точечная (X–Y)" }
  ];

  const COLUMN_ROLES = [
    { id: "series", label: "Ряд данных (значения Y)", badge: "Ряд Y", desc: "Числовые значения для столбцов, линий или секторов" },
    { id: "category", label: "Категории / подписи оси X", badge: "Ось X", desc: "Текстовые названия категорий или сегментов" },
    { id: "x_value", label: "Координата X (числовая)", badge: "Коорд. X", desc: "Числовая ось X для точечной диаграммы" },
    { id: "annotation", label: "Подписи значений (аннотации)", badge: "Подпись", desc: "Пользовательский текст поверх столбцов или точек" },
    { id: "ignore", label: "Справочный столбец (не рисовать)", badge: "Скрыт", desc: "Хранится в таблице, но не строится на диаграмме" }
  ];

  const ROW_ROLES = [
    { id: "data", label: "Точка / категория данных", badge: "Данные", desc: "Обычная строка данных на диаграмме" },
    { id: "target", label: "Целевая линия / порог", badge: "Цель", desc: "Пунктирная горизонтальная/вертикальная линия ориентира" },
    { id: "summary", label: "Итоговая строка (не рисовать)", badge: "Итого", desc: "Показывается в таблице, но не искажает масштаб диаграммы" }
  ];

  const openChartTabs = []; // [{ id, title, targetElementId, data, initialSnapshot }]
  let activeChartTabId = null;
  let pendingRoleAction = null; // { mode: 'add-col' | 'add-row' | 'edit-col' | 'edit-row', index? }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function toast(msg) {
    global.SCSSlidesCanvas?.showToast?.(msg);
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add("hidden");
  }

  function parseNum(v) {
    const cleaned = String(v ?? "").trim().replace(/\s+/g, "").replace(",", ".");
    if (!cleaned) return NaN;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : NaN;
  }

  function pickNextColor(columns) {
    const used = new Set((columns || []).filter(c => c.role === "series").map(c => c.color));
    return CHART_PALETTE.find(c => !used.has(c)) || CHART_PALETTE[(columns?.length || 0) % CHART_PALETTE.length];
  }

  function colRoleMeta(roleId) {
    return COLUMN_ROLES.find(r => r.id === roleId) || COLUMN_ROLES[0];
  }

  function rowRoleMeta(roleId) {
    return ROW_ROLES.find(r => r.id === roleId) || ROW_ROLES[0];
  }

  function createDefaultChartData(title = "Диаграмма") {
    return {
      chartType: "bar",
      title,
      showLegend: true,
      showValues: true,
      showGrid: true,
      columns: [
        { id: Core.makeId("col"), name: "Категория", role: "category", color: "#94a3b8" },
        { id: Core.makeId("col"), name: "Показатель 1", role: "series", color: "#6366f1" },
        { id: Core.makeId("col"), name: "Показатель 2", role: "series", color: "#22c55e" }
      ],
      rows: [
        { id: Core.makeId("row"), role: "data", values: ["Пункт 1", "42", "28"] },
        { id: Core.makeId("row"), role: "data", values: ["Пункт 2", "58", "39"] },
        { id: Core.makeId("row"), role: "data", values: ["Пункт 3", "49", "61"] },
        { id: Core.makeId("row"), role: "data", values: ["Пункт 4", "74", "55"] }
      ]
    };
  }

  function normalizeChartData(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.columns) || !raw.columns.length) {
      return createDefaultChartData(raw?.title || "Диаграмма");
    }
    const cols = raw.columns.map((c, idx) => ({
      id: c.id || Core.makeId("col"),
      name: String(c.name ?? `Столбец ${idx + 1}`),
      role: COLUMN_ROLES.some(r => r.id === c.role) ? c.role : (idx === 0 ? "category" : "series"),
      color: c.color || CHART_PALETTE[idx % CHART_PALETTE.length]
    }));
    const rows = (Array.isArray(raw.rows) && raw.rows.length ? raw.rows : [{ id: Core.makeId("row"), role: "data", values: cols.map((_, i) => i === 0 ? "Пункт 1" : "10") }])
      .map(r => {
        const vals = Array.isArray(r.values) ? r.values.map(v => String(v ?? "")) : [];
        while (vals.length < cols.length) vals.push("");
        return {
          id: r.id || Core.makeId("row"),
          role: ROW_ROLES.some(rr => rr.id === r.role) ? r.role : "data",
          values: vals.slice(0, cols.length)
        };
      });
    return {
      chartType: CHART_TYPES.some(t => t.id === raw.chartType) ? raw.chartType : "bar",
      title: String(raw.title ?? "Диаграмма"),
      showLegend: raw.showLegend !== false,
      showValues: raw.showValues !== false,
      showGrid: raw.showGrid !== false,
      columns: cols,
      rows
    };
  }

  /* =====================================================================
     1. КОНВЕРТАЦИЯ ТАБЛИЦЫ (со слайда / CSV / Excel TSV) В ДАННЫЕ ДИАГРАММЫ
     ===================================================================== */
  function parseDelimitedText(text) {
    const lines = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter(l => l.trim().length > 0);
    if (!lines.length) return [];
    const sep = lines[0].includes("\t") ? "\t" : (lines[0].includes(";") ? ";" : ",");
    const grid = lines.map(line => line.split(sep).map(c => c.trim().replace(/^"|"$/g, "")));
    const maxCols = Math.max(...grid.map(r => r.length));
    return grid.map(r => {
      const row = [...r];
      while (row.length < maxCols) row.push("");
      return row;
    });
  }

  function chartDataFromMatrix(matrix, title = "Диаграмма по таблице", hasHeader = true) {
    if (!Array.isArray(matrix) || !matrix.length) return createDefaultChartData(title);
    const colsCount = Math.max(1, ...matrix.map(r => (Array.isArray(r) ? r.length : 0)));
    const normalized = matrix.map(r => {
      const copy = (Array.isArray(r) ? r : []).map(v => String(v ?? "").trim());
      while (copy.length < colsCount) copy.push("");
      return copy;
    });

    const headerRow = hasHeader && normalized.length > 1
      ? normalized[0]
      : Array.from({ length: colsCount }, (_, i) => i === 0 ? "Категория" : `Ряд ${i}`);
    const bodyRows = hasHeader && normalized.length > 1 ? normalized.slice(1) : normalized;

    let seriesIdx = 0;
    const columns = headerRow.map((name, cIdx) => {
      let numericCount = 0;
      let nonEmptyCount = 0;
      for (const r of bodyRows) {
        if (r[cIdx]) {
          nonEmptyCount++;
          if (Number.isFinite(parseNum(r[cIdx]))) numericCount++;
        }
      }
      const isCategory = cIdx === 0 && (nonEmptyCount === 0 || numericCount < nonEmptyCount * 0.7);
      const role = isCategory ? "category" : (numericCount > 0 ? "series" : (cIdx === 0 ? "category" : "annotation"));
      const color = role === "series" ? CHART_PALETTE[seriesIdx++ % CHART_PALETTE.length] : "#94a3b8";
      return {
        id: Core.makeId("col"),
        name: name || (role === "category" ? "Категория" : `Столбец ${cIdx + 1}`),
        role,
        color
      };
    });

    // Гарантируем хотя бы 1 числовой ряд, если таблица текстовая
    if (!columns.some(c => c.role === "series") && columns.length > 1) {
      columns[1].role = "series";
      columns[1].color = CHART_PALETTE[0];
    }

    const rows = bodyRows.map(vals => {
      const first = (vals[0] || "").toLowerCase();
      const role = /^(итого|всего|сумма|total)\b/.test(first) ? "summary" : "data";
      return { id: Core.makeId("row"), role, values: vals };
    });

    return normalizeChartData({
      chartType: "bar",
      title,
      showLegend: true,
      showValues: true,
      showGrid: true,
      columns,
      rows
    });
  }

  /* =====================================================================
     2. МОДАЛКА ВЫБОРА ИСТОЧНИКА: «По таблице» или «Внутри сайта»
     ===================================================================== */
  function openChartSourceModal() {
    const { activeSlide } = Core.getState();
    const tables = (activeSlide?.elements || []).filter(e => e.type === "table");
    const sel = Core.getPrimarySelected();

    const selWrap = document.getElementById("chart-src-table-select");
    const emptyHint = document.getElementById("chart-src-no-tables");
    const fromSlideBtn = document.getElementById("chart-src-from-slide-btn");

    if (selWrap) {
      if (tables.length) {
        selWrap.innerHTML = tables.map((t, idx) => {
          const rows = t.data?.cells?.length || 0;
          const cols = t.data?.cells?.[0]?.length || 0;
          const preview = (t.data?.cells?.[0]?.[0] || "").slice(0, 22);
          const isSel = sel && sel.id === t.id;
          return `<option value="${esc(t.id)}" ${isSel ? "selected" : ""}>Таблица ${idx + 1} (${rows}×${cols}${preview ? ` — ${esc(preview)}` : ""})</option>`;
        }).join("");
        selWrap.classList.remove("hidden");
        emptyHint?.classList.add("hidden");
        if (fromSlideBtn) fromSlideBtn.disabled = false;
      } else {
        selWrap.innerHTML = "";
        selWrap.classList.add("hidden");
        emptyHint?.classList.remove("hidden");
        if (fromSlideBtn) fromSlideBtn.disabled = true;
      }
    }

    const pasteArea = document.getElementById("chart-src-paste-input");
    if (pasteArea) pasteArea.value = "";

    document.getElementById("chart-source-modal")?.classList.remove("hidden");
  }

  /* =====================================================================
     3. УПРАВЛЕНИЕ ВКЛАДКАМИ ТАБЛИЦ ДИАГРАММ (в полосе вкладок как в Блокноте)
     ===================================================================== */
  function getOpenChartTabs() {
    return openChartTabs.map(t => ({
      id: t.id,
      title: (t.data?.title || t.title || "Диаграмма").trim() || "Диаграмма",
      targetElementId: t.targetElementId
    }));
  }

  function getActiveChartTab() {
    return openChartTabs.find(t => t.id === activeChartTabId) || null;
  }

  function openNewChartTab(initialData = null, targetElementId = null) {
    // Если уже открыта вкладка для этого же элемента слайда — переключаемся на неё
    if (targetElementId) {
      const existing = openChartTabs.find(t => t.targetElementId === targetElementId);
      if (existing) {
        activeChartTabId = existing.id;
        Core.openChartTab(existing.id);
        renderChartEditorTab();
        return existing;
      }
    }

    const n = openChartTabs.length + 1;
    const data = normalizeChartData(initialData || createDefaultChartData(`Диаграмма ${n}`));
    const tab = {
      id: Core.makeId("ctab"),
      title: data.title || `Диаграмма ${n}`,
      targetElementId: targetElementId || null,
      data,
      initialSnapshot: clone(data)
    };
    openChartTabs.push(tab);
    activeChartTabId = tab.id;
    Core.openChartTab(tab.id);
    renderChartEditorTab();
    return tab;
  }

  function switchChartTab(tabId) {
    const found = openChartTabs.find(t => t.id === tabId);
    if (!found) return;
    activeChartTabId = found.id;
    Core.openChartTab(found.id);
    renderChartEditorTab();
  }

  function closeChartTab(tabId) {
    const idx = openChartTabs.findIndex(t => t.id === tabId);
    if (idx < 0) return;
    openChartTabs.splice(idx, 1);
    if (activeChartTabId === tabId) {
      activeChartTabId = null;
      Core.closeChartTab();
    } else {
      Core.emit("tabs", { activeDeckId: Core.getState().deck?.id, tabs: Core.getOpenTabs() });
    }
  }

  function openChartForElement(elId) {
    const el = Core.getElementById(elId);
    if (!el || el.type !== "chart") return;
    openNewChartTab(clone(el.data), el.id);
  }

  /* =====================================================================
     4. ДИАЛОГ ВЫБОРА РОЛИ ЭЛЕМЕНТА ПРИ ДОБАВЛЕНИИ СТОЛБЦА ИЛИ СТРОКИ
     ===================================================================== */
  function openRoleModal(mode, index = -1) {
    const tab = getActiveChartTab();
    if (!tab) return;
    pendingRoleAction = { mode, index };

    const isCol = mode === "add-col" || mode === "edit-col";
    const isEdit = mode === "edit-col" || mode === "edit-row";
    const roles = isCol ? COLUMN_ROLES : ROW_ROLES;

    const titleEl = document.getElementById("chart-role-title");
    const nameInp = document.getElementById("chart-role-name");
    const colorWrap = document.getElementById("chart-role-color-wrap");
    const colorInp = document.getElementById("chart-role-color");
    const valWrap = document.getElementById("chart-role-default-wrap");
    const valInp = document.getElementById("chart-role-default");
    const listEl = document.getElementById("chart-role-options");
    const applyBtn = document.getElementById("chart-role-apply-btn");

    let curRole = isCol ? "series" : "data";
    let curName = "";
    let curColor = pickNextColor(tab.data.columns);
    let curDefault = isCol ? "20" : "30";

    if (mode === "add-col") {
      const serCount = tab.data.columns.filter(c => c.role === "series").length;
      curName = `Показатель ${serCount + 1}`;
      if (titleEl) titleEl.textContent = "Новый столбец — какой это элемент диаграммы?";
    } else if (mode === "add-row") {
      const dataRows = tab.data.rows.filter(r => r.role === "data").length;
      curName = `Пункт ${dataRows + 1}`;
      if (titleEl) titleEl.textContent = "Новая строка — какой это элемент диаграммы?";
    } else if (mode === "edit-col" && tab.data.columns[index]) {
      const c = tab.data.columns[index];
      curRole = c.role;
      curName = c.name;
      curColor = c.color || curColor;
      if (titleEl) titleEl.textContent = `Роль столбца «${c.name}»`;
    } else if (mode === "edit-row" && tab.data.rows[index]) {
      const r = tab.data.rows[index];
      curRole = r.role;
      curName = r.values[0] || `Строка ${index + 1}`;
      if (titleEl) titleEl.textContent = `Роль строки #${index + 1}`;
    }

    if (nameInp) nameInp.value = curName;
    if (colorInp) colorInp.value = curColor;
    if (valInp) valInp.value = curDefault;
    if (applyBtn) applyBtn.textContent = isEdit ? "Сохранить роль" : (isCol ? "Добавить столбец" : "Добавить строку");

    const syncFieldVisibility = (selectedRole) => {
      if (colorWrap) colorWrap.classList.toggle("hidden", !(isCol && selectedRole === "series"));
      if (valWrap) valWrap.classList.toggle("hidden", isEdit || selectedRole === "ignore" || selectedRole === "summary");
      if (!isEdit && nameInp) {
        if (isCol && selectedRole === "category" && nameInp.value.startsWith("Показатель")) nameInp.value = "Категория";
        else if (isCol && selectedRole === "x_value" && nameInp.value.startsWith("Показатель")) nameInp.value = "X";
        else if (isCol && selectedRole === "annotation" && nameInp.value.startsWith("Показатель")) nameInp.value = "Подпись";
        else if (!isCol && selectedRole === "target" && nameInp.value.startsWith("Пункт")) nameInp.value = "Цель / Порог";
        else if (!isCol && selectedRole === "summary" && nameInp.value.startsWith("Пункт")) nameInp.value = "Итого";
      }
    };

    if (listEl) {
      listEl.innerHTML = roles.map(r => `
        <label class="chart-role-card ${r.id === curRole ? "active" : ""}" data-role-card="${esc(r.id)}">
          <input type="radio" name="chart-role-radio" value="${esc(r.id)}" ${r.id === curRole ? "checked" : ""} />
          <div>
            <div class="chart-role-card-title">${esc(r.label)}</div>
            <div class="chart-role-card-desc">${esc(r.desc)}</div>
          </div>
        </label>
      `).join("");

      listEl.querySelectorAll('input[name="chart-role-radio"]').forEach(rad => {
        rad.addEventListener("change", () => {
          listEl.querySelectorAll(".chart-role-card").forEach(card => {
            card.classList.toggle("active", card.dataset.roleCard === rad.value);
          });
          syncFieldVisibility(rad.value);
        });
      });
    }

    syncFieldVisibility(curRole);
    document.getElementById("chart-role-modal")?.classList.remove("hidden");
  }

  function applyPendingRoleAction() {
    const tab = getActiveChartTab();
    if (!tab || !pendingRoleAction) return;
    const chosenRadio = document.querySelector('#chart-role-options input[name="chart-role-radio"]:checked');
    const role = chosenRadio ? chosenRadio.value : (pendingRoleAction.mode.includes("col") ? "series" : "data");
    const name = (document.getElementById("chart-role-name")?.value || "").trim();
    const color = document.getElementById("chart-role-color")?.value || pickNextColor(tab.data.columns);
    const defVal = (document.getElementById("chart-role-default")?.value ?? "").trim();

    const { mode, index } = pendingRoleAction;
    const d = tab.data;

    if (mode === "add-col") {
      // Если выбрана новая ось категорий — старую категорию можно оставить справочной, чтобы не было конфликта
      if (role === "category") {
        d.columns.forEach(c => { if (c.role === "category") c.role = "ignore"; });
      }
      d.columns.push({
        id: Core.makeId("col"),
        name: name || colRoleMeta(role).badge,
        role,
        color
      });
      d.rows.forEach((r, rIdx) => {
        if (role === "category") r.values.push(`Элемент ${rIdx + 1}`);
        else if (role === "series" || role === "x_value") r.values.push(defVal || String((rIdx + 1) * 15));
        else if (role === "annotation") r.values.push(defVal || "");
        else r.values.push("");
      });
      toast(`Добавлен столбец (${colRoleMeta(role).label})`);
    } else if (mode === "edit-col" && d.columns[index]) {
      if (role === "category") {
        d.columns.forEach((c, i) => { if (i !== index && c.role === "category") c.role = "ignore"; });
      }
      d.columns[index].role = role;
      if (name) d.columns[index].name = name;
      if (role === "series") d.columns[index].color = color;
    } else if (mode === "add-row") {
      const catIdx = d.columns.findIndex(c => c.role === "category");
      const vals = d.columns.map((c, cIdx) => {
        if (cIdx === catIdx || (catIdx < 0 && cIdx === 0)) {
          return name || (role === "target" ? "Цель" : (role === "summary" ? "Итого" : `Пункт ${d.rows.length + 1}`));
        }
        if (role === "summary" && c.role === "series") {
          const sum = d.rows
            .filter(r => r.role === "data")
            .reduce((acc, r) => acc + (parseNum(r.values[cIdx]) || 0), 0);
          return String(Math.round(sum * 100) / 100);
        }
        if (c.role === "series" || c.role === "x_value") {
          return defVal || (role === "target" ? "50" : "30");
        }
        return "";
      });
      d.rows.push({ id: Core.makeId("row"), role, values: vals });
      toast(`Добавлена строка (${rowRoleMeta(role).label})`);
    } else if (mode === "edit-row" && d.rows[index]) {
      d.rows[index].role = role;
      const catIdx = d.columns.findIndex(c => c.role === "category");
      if (name && catIdx >= 0) d.rows[index].values[catIdx] = name;
    }

    pendingRoleAction = null;
    closeModal("chart-role-modal");
    renderChartEditorTab();
  }

  /* =====================================================================
     5. РЕНДЕР ВКЛАДКИ ТАБЛИЦЫ ДИАГРАММЫ (#slides-chart-view)
     ===================================================================== */
  function renderChartEditorTab() {
    const tab = getActiveChartTab();
    if (!tab) return;
    const d = tab.data;

    const titleInp = document.getElementById("sc-title-input");
    const typeSel = document.getElementById("sc-type-select");
    const legChk = document.getElementById("sc-legend-chk");
    const valChk = document.getElementById("sc-values-chk");
    const gridChk = document.getElementById("sc-grid-chk");
    const applySlideBtn = document.getElementById("sc-apply-slide-btn");

    if (titleInp && document.activeElement !== titleInp) titleInp.value = d.title || "";
    if (typeSel) {
      if (!typeSel.options.length) {
        typeSel.innerHTML = CHART_TYPES.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join("");
      }
      typeSel.value = d.chartType;
    }
    if (legChk) legChk.checked = d.showLegend !== false;
    if (valChk) valChk.checked = d.showValues !== false;
    if (gridChk) gridChk.checked = d.showGrid !== false;
    if (applySlideBtn) {
      applySlideBtn.textContent = tab.targetElementId ? "Обновить на слайде" : "Вставить на слайд";
    }

    renderChartDataTable(tab);
    renderChartLivePreview(tab);
  }

  function renderChartDataTable(tab) {
    const wrap = document.getElementById("sc-table-wrap");
    if (!wrap || !tab) return;
    const d = tab.data;

    const headerCells = d.columns.map((c, cIdx) => {
      const rm = colRoleMeta(c.role);
      const colorDot = c.role === "series"
        ? `<input type="color" class="sc-col-color" data-sc-col-color="${cIdx}" value="${esc(c.color || "#6366f1")}" title="Цвет ряда" />`
        : "";
      const delBtn = d.columns.length > 2
        ? `<button type="button" class="thumb-mini-btn danger" data-sc-del-col="${cIdx}" title="Удалить столбец">×</button>`
        : "";
      return `
        <th>
          <div class="sc-th-top">
            ${colorDot}
            <input type="text" class="sc-th-name" data-sc-col-name="${cIdx}" value="${esc(c.name)}" />
            ${delBtn}
          </div>
          <button type="button" class="sc-role-pill role-${esc(c.role)}" data-sc-edit-col="${cIdx}" title="Изменить роль столбца на диаграмме">${esc(rm.badge)} ▾</button>
        </th>
      `;
    }).join("");

    const bodyRows = d.rows.map((r, rIdx) => {
      const rm = rowRoleMeta(r.role);
      const delBtn = d.rows.length > 1
        ? `<button type="button" class="thumb-mini-btn danger" data-sc-del-row="${rIdx}" title="Удалить строку">×</button>`
        : "";
      const tds = d.columns.map((c, cIdx) => `
        <td>
          <input type="text" class="sc-cell-inp" data-sc-r="${rIdx}" data-sc-c="${cIdx}" value="${esc(r.values[cIdx] ?? "")}" />
        </td>
      `).join("");
      return `
        <tr class="sc-row-role-${esc(r.role)}">
          <td class="sc-row-meta-cell">
            <span class="sc-row-num">${rIdx + 1}</span>
            <button type="button" class="sc-role-pill role-${esc(r.role)}" data-sc-edit-row="${rIdx}" title="Изменить роль строки на диаграмме">${esc(rm.badge)} ▾</button>
            ${delBtn}
          </td>
          ${tds}
        </tr>
      `;
    }).join("");

    wrap.innerHTML = `
      <table class="sc-data-table">
        <thead>
          <tr>
            <th style="width:128px;">Элемент строки</th>
            ${headerCells}
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    `;

    wrap.querySelectorAll("[data-sc-col-name]").forEach(inp => {
      inp.addEventListener("input", () => {
        const idx = Number(inp.dataset.scColName);
        if (d.columns[idx]) {
          d.columns[idx].name = inp.value;
          renderChartLivePreview(tab);
        }
      });
    });

    wrap.querySelectorAll("[data-sc-col-color]").forEach(inp => {
      inp.addEventListener("input", () => {
        const idx = Number(inp.dataset.scColColor);
        if (d.columns[idx]) {
          d.columns[idx].color = inp.value;
          renderChartLivePreview(tab);
        }
      });
    });

    wrap.querySelectorAll("[data-sc-edit-col]").forEach(btn => {
      btn.addEventListener("click", () => openRoleModal("edit-col", Number(btn.dataset.scEditCol)));
    });

    wrap.querySelectorAll("[data-sc-del-col]").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.scDelCol);
        if (d.columns.length <= 2) return;
        d.columns.splice(idx, 1);
        d.rows.forEach(r => r.values.splice(idx, 1));
        renderChartEditorTab();
      });
    });

    wrap.querySelectorAll("[data-sc-edit-row]").forEach(btn => {
      btn.addEventListener("click", () => openRoleModal("edit-row", Number(btn.dataset.scEditRow)));
    });

    wrap.querySelectorAll("[data-sc-del-row]").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.scDelRow);
        if (d.rows.length <= 1) return;
        d.rows.splice(idx, 1);
        renderChartEditorTab();
      });
    });

    wrap.querySelectorAll(".sc-cell-inp").forEach(inp => {
      inp.addEventListener("input", () => {
        const r = Number(inp.dataset.scR);
        const c = Number(inp.dataset.scC);
        if (d.rows[r]) {
          d.rows[r].values[c] = inp.value;
          renderChartLivePreview(tab);
        }
      });
      // Вставка таблицы из Excel прямо в ячейки
      inp.addEventListener("paste", (e) => {
        const txt = e.clipboardData?.getData("text/plain") || "";
        if (!txt.includes("\t") && !txt.includes("\n")) return;
        e.preventDefault();
        const pasted = parseDelimitedText(txt);
        if (!pasted.length) return;
        const startR = Number(inp.dataset.scR);
        const startC = Number(inp.dataset.scC);
        const needCols = startC + Math.max(...pasted.map(p => p.length));
        while (d.columns.length < needCols) {
          d.columns.push({ id: Core.makeId("col"), name: `Ряд ${d.columns.length}`, role: "series", color: pickNextColor(d.columns) });
          d.rows.forEach(row => row.values.push(""));
        }
        const needRows = startR + pasted.length;
        while (d.rows.length < needRows) {
          d.rows.push({ id: Core.makeId("row"), role: "data", values: new Array(d.columns.length).fill("") });
        }
        pasted.forEach((pRow, dr) => {
          pRow.forEach((val, dc) => {
            d.rows[startR + dr].values[startC + dc] = val;
          });
        });
        renderChartEditorTab();
        toast("Данные вставлены из таблицы");
      });
    });
  }

  function renderChartLivePreview(tab) {
    const canvas = document.getElementById("sc-live-canvas");
    if (!canvas || !tab) return;
    const { theme } = Core.getState();
    renderChartToCanvas(canvas, tab.data, theme, 2);
  }

  /* =====================================================================
     6. HIGH-DPI CANVAS РЕНДЕРЕР ДИАГРАММ (7 типов + целевые линии + аннотации)
     ===================================================================== */
  function extractPlotModel(rawData) {
    const d = normalizeChartData(rawData);
    const catColIdx = d.columns.findIndex(c => c.role === "category");
    const xColIdx = d.columns.findIndex(c => c.role === "x_value");
    const annColIdx = d.columns.findIndex(c => c.role === "annotation");
    const seriesCols = d.columns
      .map((c, idx) => ({ ...c, idx }))
      .filter(c => c.role === "series");

    const dataRows = d.rows.filter(r => r.role === "data");
    const targetRows = d.rows.filter(r => r.role === "target");

    const categories = dataRows.map((r, i) => {
      if (catColIdx >= 0 && r.values[catColIdx]) return r.values[catColIdx];
      return `Пункт ${i + 1}`;
    });
    const annotations = dataRows.map(r => (annColIdx >= 0 ? (r.values[annColIdx] || "") : ""));
    const xValues = dataRows.map((r, i) => {
      if (xColIdx >= 0) {
        const n = parseNum(r.values[xColIdx]);
        if (Number.isFinite(n)) return n;
      }
      return i + 1;
    });

    const series = seriesCols.map(sc => ({
      name: sc.name,
      color: sc.color || "#6366f1",
      values: dataRows.map(r => {
        const n = parseNum(r.values[sc.idx]);
        return Number.isFinite(n) ? n : 0;
      })
    }));

    const targets = targetRows.map((r, idx) => {
      const label = (catColIdx >= 0 && r.values[catColIdx]) ? r.values[catColIdx] : `Цель ${idx + 1}`;
      let val = NaN;
      for (const sc of seriesCols) {
        const n = parseNum(r.values[sc.idx]);
        if (Number.isFinite(n)) { val = n; break; }
      }
      return { label, value: val };
    }).filter(t => Number.isFinite(t.value));

    return { d, categories, annotations, xValues, series, targets };
  }

  function formatTickNum(n) {
    if (Math.abs(n) >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (Math.abs(n) >= 10000) return `${(n / 1000).toFixed(1)}k`;
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
  }

  function renderChartToCanvas(canvas, rawData, themeInput, dpr = 2) {
    if (!canvas) return;
    const theme = themeInput || T.THEMES[0];
    if (!canvas.dataset.baseW) {
      canvas.dataset.baseW = String(Number(canvas.getAttribute("width")) || canvas.clientWidth || 680);
    }
    if (!canvas.dataset.baseH) {
      canvas.dataset.baseH = String(Number(canvas.getAttribute("height")) || canvas.clientHeight || 420);
    }
    const cssW = Math.max(180, Math.round(canvas.clientWidth || Number(canvas.dataset.baseW) || 680));
    const cssH = Math.max(140, Math.round(canvas.clientHeight || Number(canvas.dataset.baseH) || 420));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    const bg = theme.graphBg || theme.surface || "#0f172a";
    const fg = theme.text || "#f1f5f9";
    const muted = theme.muted || "#94a3b8";
    const gridCol = theme.isLight ? "rgba(15,23,42,0.12)" : "rgba(148,163,184,0.18)";
    const axisCol = theme.isLight ? "rgba(15,23,42,0.38)" : "rgba(148,163,184,0.45)";

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const { d, categories, annotations, xValues, series, targets } = extractPlotModel(rawData);

    let topY = 14;
    if (d.title && d.title.trim()) {
      ctx.fillStyle = fg;
      ctx.font = `700 ${Math.max(13, Math.min(19, Math.round(cssW * 0.028)))}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(d.title.trim(), cssW / 2, topY);
      topY += 28;
    }

    if (!series.length || !categories.length) {
      ctx.fillStyle = muted;
      ctx.font = "500 14px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Добавьте хотя бы один ряд числовых данных", cssW / 2, cssH / 2);
      ctx.restore();
      return;
    }

    // Легенда сверху под заголовком
    if (d.showLegend) {
      const legendItems = (d.chartType === "pie" || d.chartType === "donut")
        ? categories.map((cat, i) => ({ name: cat, color: CHART_PALETTE[i % CHART_PALETTE.length] }))
        : series.map(s => ({ name: s.name, color: s.color }));

      ctx.font = "500 11.5px Inter, sans-serif";
      const itemWidths = legendItems.map(it => 16 + ctx.measureText(it.name).width + 14);
      const totalW = itemWidths.reduce((a, b) => a + b, 0);
      let lx = Math.max(16, (cssW - Math.min(totalW, cssW - 32)) / 2);
      let ly = topY;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      legendItems.forEach((it, i) => {
        if (lx + itemWidths[i] > cssW - 12 && lx > 20) {
          lx = 16;
          ly += 18;
        }
        ctx.fillStyle = it.color;
        ctx.fillRect(lx, ly + 1, 10, 10);
        ctx.fillStyle = fg;
        ctx.fillText(it.name, lx + 14, ly + 6);
        lx += itemWidths[i];
      });
      topY = ly + 22;
    }

    const padL = d.chartType === "hbar" ? Math.min(130, Math.max(66, cssW * 0.18)) : 52;
    const padR = 22;
    const padB = 34;
    const plotX = padL;
    const plotY = topY + 6;
    const plotW = Math.max(80, cssW - padL - padR);
    const plotH = Math.max(70, cssH - plotY - padB);

    if (d.chartType === "pie" || d.chartType === "donut") {
      const vals = series[0].values.map(v => Math.max(0, v));
      const sum = vals.reduce((a, b) => a + b, 0) || 1;
      const cx = cssW / 2;
      const cy = plotY + plotH / 2;
      const r = Math.max(30, Math.min(plotW, plotH) * 0.44);
      let angle = -Math.PI / 2;

      vals.forEach((val, i) => {
        const sweep = (val / sum) * Math.PI * 2;
        const col = CHART_PALETTE[i % CHART_PALETTE.length];
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, angle, angle + sweep);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = bg;
        ctx.lineWidth = 2;
        ctx.stroke();

        if (d.showValues && val > 0 && sweep > 0.22) {
          const midA = angle + sweep / 2;
          const lr = d.chartType === "donut" ? r * 0.76 : r * 0.64;
          const pct = `${Math.round((val / sum) * 100)}%`;
          const lbl = annotations[i] ? `${annotations[i]} (${pct})` : `${formatTickNum(val)} (${pct})`;
          ctx.fillStyle = "#ffffff";
          ctx.font = "600 11px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(lbl, cx + Math.cos(midA) * lr, cy + Math.sin(midA) * lr);
        }
        angle += sweep;
      });

      if (d.chartType === "donut") {
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.fillStyle = fg;
        ctx.font = "700 15px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(formatTickNum(sum), cx, cy - 5);
        ctx.fillStyle = muted;
        ctx.font = "500 10.5px Inter, sans-serif";
        ctx.fillText("Всего", cx, cy + 12);
      }

      ctx.restore();
      return;
    }

    // Диапазон числовых значений
    const allNums = [];
    series.forEach(s => s.values.forEach(v => allNums.push(v)));
    targets.forEach(t => allNums.push(t.value));
    let minV = Math.min(0, ...allNums);
    let maxV = Math.max(0, ...allNums);
    if (maxV === minV) maxV = minV + 10;
    const rangePad = (maxV - minV) * 0.12;
    maxV += rangePad;
    if (minV < 0) minV -= rangePad;

    const ticks = 5;

    if (d.chartType === "hbar") {
      // Горизонтальная линейчатая диаграмма
      const valToX = (v) => plotX + ((v - minV) / (maxV - minV)) * plotW;
      const zeroX = valToX(0);

      for (let i = 0; i <= ticks; i++) {
        const v = minV + ((maxV - minV) * i) / ticks;
        const x = valToX(v);
        if (d.showGrid) {
          ctx.strokeStyle = gridCol;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, plotY);
          ctx.lineTo(x, plotY + plotH);
          ctx.stroke();
        }
        ctx.fillStyle = muted;
        ctx.font = "500 10.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(formatTickNum(v), x, plotY + plotH + 6);
      }

      const groupH = plotH / categories.length;
      const barH = Math.max(6, Math.min(28, (groupH * 0.72) / series.length));

      categories.forEach((cat, cIdx) => {
        const gy = plotY + cIdx * groupH;
        ctx.fillStyle = fg;
        ctx.font = "500 11.5px Inter, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(cat.slice(0, 18), plotX - 8, gy + groupH / 2);

        const totalBarsH = barH * series.length + (series.length - 1) * 3;
        const startY = gy + (groupH - totalBarsH) / 2;
        series.forEach((s, sIdx) => {
          const val = s.values[cIdx];
          const x1 = Math.min(zeroX, valToX(val));
          const x2 = Math.max(zeroX, valToX(val));
          const by = startY + sIdx * (barH + 3);
          ctx.fillStyle = s.color;
          ctx.fillRect(x1, by, Math.max(2, x2 - x1), barH);
          if (d.showValues) {
            const lbl = sIdx === 0 && annotations[cIdx] ? annotations[cIdx] : formatTickNum(val);
            ctx.fillStyle = fg;
            ctx.font = "600 10.5px Inter, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(lbl, x2 + 5, by + barH / 2);
          }
        });
      });

      // Целевые линии (вертикальные)
      targets.forEach(t => {
        const tx = valToX(t.value);
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tx, plotY);
        ctx.lineTo(tx, plotY + plotH);
        ctx.stroke();
        ctx.fillStyle = "#f43f5e";
        ctx.font = "600 10.5px Inter, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(`${t.label}: ${formatTickNum(t.value)}`, tx + 4, plotY + 2);
        ctx.restore();
      });

      ctx.strokeStyle = axisCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(zeroX, plotY);
      ctx.lineTo(zeroX, plotY + plotH);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Вертикальные оси для bar / line / area / scatter
    const valToY = (v) => plotY + plotH - ((v - minV) / (maxV - minV)) * plotH;
    const zeroY = valToY(0);

    for (let i = 0; i <= ticks; i++) {
      const v = minV + ((maxV - minV) * i) / ticks;
      const y = valToY(v);
      if (d.showGrid) {
        ctx.strokeStyle = gridCol;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(plotX, y);
        ctx.lineTo(plotX + plotW, y);
        ctx.stroke();
      }
      ctx.fillStyle = muted;
      ctx.font = "500 10.5px Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(formatTickNum(v), plotX - 8, y);
    }

    // Оси X и Y
    ctx.strokeStyle = axisCol;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(plotX, plotY);
    ctx.lineTo(plotX, plotY + plotH);
    ctx.moveTo(plotX, zeroY);
    ctx.lineTo(plotX + plotW, zeroY);
    ctx.stroke();

    if (d.chartType === "scatter") {
      let minX = Math.min(...xValues);
      let maxX = Math.max(...xValues);
      if (maxX === minX) { minX -= 1; maxX += 1; }
      const xPad = (maxX - minX) * 0.08;
      minX -= xPad; maxX += xPad;
      const xToPx = (xv) => plotX + ((xv - minX) / (maxX - minX)) * plotW;

      for (let i = 0; i <= 5; i++) {
        const xv = minX + ((maxX - minX) * i) / 5;
        ctx.fillStyle = muted;
        ctx.font = "500 10.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(formatTickNum(xv), xToPx(xv), plotY + plotH + 6);
      }

      series.forEach((s, sIdx) => {
        s.values.forEach((yv, i) => {
          const px = xToPx(xValues[i]);
          const py = valToY(yv);
          ctx.beginPath();
          ctx.arc(px, py, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = s.color;
          ctx.fill();
          ctx.strokeStyle = bg;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          if (d.showValues) {
            const lbl = sIdx === 0 && annotations[i] ? annotations[i] : `(${formatTickNum(xValues[i])}; ${formatTickNum(yv)})`;
            ctx.fillStyle = fg;
            ctx.font = "500 10px Inter, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.fillText(lbl, px, py - 7);
          }
        });
      });
    } else if (d.chartType === "bar") {
      const groupW = plotW / categories.length;
      const barW = Math.max(8, Math.min(44, (groupW * 0.72) / series.length));

      categories.forEach((cat, cIdx) => {
        const gx = plotX + cIdx * groupW;
        ctx.fillStyle = fg;
        ctx.font = "500 11px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(cat.slice(0, 16), gx + groupW / 2, plotY + plotH + 8);

        const totalBarsW = barW * series.length + (series.length - 1) * 4;
        const startX = gx + (groupW - totalBarsW) / 2;
        series.forEach((s, sIdx) => {
          const val = s.values[cIdx];
          const bx = startX + sIdx * (barW + 4);
          const y1 = Math.min(zeroY, valToY(val));
          const y2 = Math.max(zeroY, valToY(val));
          ctx.fillStyle = s.color;
          ctx.fillRect(bx, y1, barW, Math.max(2, y2 - y1));

          if (d.showValues) {
            const lbl = sIdx === 0 && annotations[cIdx] ? annotations[cIdx] : formatTickNum(val);
            ctx.fillStyle = fg;
            ctx.font = "600 10.5px Inter, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = val >= 0 ? "bottom" : "top";
            ctx.fillText(lbl, bx + barW / 2, val >= 0 ? y1 - 4 : y2 + 4);
          }
        });
      });
    } else {
      // line / area
      const stepX = categories.length > 1 ? plotW / (categories.length - 1) : 0;
      const ptX = (i) => categories.length > 1 ? (plotX + i * stepX) : (plotX + plotW / 2);

      categories.forEach((cat, i) => {
        ctx.fillStyle = fg;
        ctx.font = "500 11px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(cat.slice(0, 16), ptX(i), plotY + plotH + 8);
      });

      series.forEach((s, sIdx) => {
        if (d.chartType === "area") {
          ctx.beginPath();
          ctx.moveTo(ptX(0), zeroY);
          s.values.forEach((v, i) => ctx.lineTo(ptX(i), valToY(v)));
          ctx.lineTo(ptX(s.values.length - 1), zeroY);
          ctx.closePath();
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = s.color;
          ctx.fill();
          ctx.restore();
        }

        ctx.beginPath();
        s.values.forEach((v, i) => {
          const x = ptX(i), y = valToY(v);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2.6;
        ctx.stroke();

        s.values.forEach((v, i) => {
          const x = ptX(i), y = valToY(v);
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = s.color;
          ctx.fill();
          ctx.strokeStyle = bg;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          if (d.showValues) {
            const lbl = sIdx === 0 && annotations[i] ? annotations[i] : formatTickNum(v);
            ctx.fillStyle = fg;
            ctx.font = "600 10.5px Inter, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.fillText(lbl, x, y - 7);
          }
        });
      });
    }

    // Целевые горизонтальные линии (порог / норма)
    targets.forEach(t => {
      const ty = valToY(t.value);
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(plotX, ty);
      ctx.lineTo(plotX + plotW, ty);
      ctx.stroke();
      ctx.fillStyle = "#f43f5e";
      ctx.font = "600 11px Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${t.label}: ${formatTickNum(t.value)}`, plotX + plotW - 4, ty - 4);
      ctx.restore();
    });

    ctx.restore();
  }

  /* =====================================================================
     7. ИНИЦИАЛИЗАЦИЯ СОБЫТИЙ
     ===================================================================== */
  function initCharts() {
    // Выбор способа построения диаграммы (#chart-source-modal)
    document.getElementById("chart-src-inapp-btn")?.addEventListener("click", () => {
      closeModal("chart-source-modal");
      openNewChartTab(null, null);
      toast("Открыта вкладка таблицы для построения диаграммы");
    });

    document.getElementById("chart-src-from-slide-btn")?.addEventListener("click", () => {
      const elId = document.getElementById("chart-src-table-select")?.value;
      const el = elId ? Core.getElementById(elId) : null;
      if (!el || el.type !== "table") return toast("Сначала выберите таблицу на слайде");
      const data = chartDataFromMatrix(el.data?.cells || [], "Диаграмма по таблице", el.data?.headerRow !== false);
      closeModal("chart-source-modal");
      openNewChartTab(data, null);
      toast("Таблица перенесена во вкладку диаграммы");
    });

    document.getElementById("chart-src-from-paste-btn")?.addEventListener("click", () => {
      const raw = document.getElementById("chart-src-paste-input")?.value || "";
      const grid = parseDelimitedText(raw);
      if (!grid.length) return toast("Вставьте данные из Excel или CSV");
      const data = chartDataFromMatrix(grid, "Диаграмма по данным", true);
      closeModal("chart-source-modal");
      openNewChartTab(data, null);
      toast("Данные загружены во вкладку диаграммы");
    });

    const csvInp = document.getElementById("chart-csv-input");
    document.getElementById("chart-src-csv-btn")?.addEventListener("click", () => csvInp?.click());
    csvInp?.addEventListener("change", () => {
      const file = csvInp.files?.[0];
      csvInp.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const grid = parseDelimitedText(String(reader.result || ""));
        if (!grid.length) return toast("Файл пустой");
        const title = file.name.replace(/\.(csv|tsv|txt)$/i, "");
        closeModal("chart-source-modal");
        openNewChartTab(chartDataFromMatrix(grid, title, true), null);
        toast(`Импортировано из ${file.name}`);
      };
      reader.readAsText(file, "utf-8");
    });

    // Контролы внутри вкладки таблицы диаграммы (#slides-chart-view)
    document.getElementById("sc-back-btn")?.addEventListener("click", () => Core.closeChartTab());
    document.getElementById("sc-title-input")?.addEventListener("input", (e) => {
      const tab = getActiveChartTab();
      if (!tab) return;
      tab.data.title = e.target.value;
      tab.title = e.target.value || "Диаграмма";
      renderChartLivePreview(tab);
      Core.emit("tabs", { activeDeckId: Core.getState().deck?.id, tabs: Core.getOpenTabs() });
    });
    document.getElementById("sc-type-select")?.addEventListener("change", (e) => {
      const tab = getActiveChartTab();
      if (!tab) return;
      tab.data.chartType = e.target.value;
      renderChartLivePreview(tab);
    });
    document.getElementById("sc-legend-chk")?.addEventListener("change", (e) => {
      const tab = getActiveChartTab();
      if (!tab) return;
      tab.data.showLegend = Boolean(e.target.checked);
      renderChartLivePreview(tab);
    });
    document.getElementById("sc-values-chk")?.addEventListener("change", (e) => {
      const tab = getActiveChartTab();
      if (!tab) return;
      tab.data.showValues = Boolean(e.target.checked);
      renderChartLivePreview(tab);
    });
    document.getElementById("sc-grid-chk")?.addEventListener("change", (e) => {
      const tab = getActiveChartTab();
      if (!tab) return;
      tab.data.showGrid = Boolean(e.target.checked);
      renderChartLivePreview(tab);
    });

    document.getElementById("sc-add-col-btn")?.addEventListener("click", () => openRoleModal("add-col"));
    document.getElementById("sc-add-row-btn")?.addEventListener("click", () => openRoleModal("add-row"));

    document.getElementById("sc-reset-btn")?.addEventListener("click", () => {
      const tab = getActiveChartTab();
      if (!tab) return;
      tab.data = clone(tab.initialSnapshot);
      renderChartEditorTab();
      toast("Данные диаграммы возвращены к исходному состоянию");
    });

    document.getElementById("sc-apply-slide-btn")?.addEventListener("click", () => {
      const tab = getActiveChartTab();
      if (!tab) return;
      const snapshot = clone(tab.data);
      Core.closeChartTab();
      if (tab.targetElementId && Core.getElementById(tab.targetElementId)) {
        Core.updateElement(tab.targetElementId, { data: snapshot });
        toast("Диаграмма на слайде обновлена");
      } else {
        const added = Core.addElement("chart", { data: snapshot });
        if (added) tab.targetElementId = added.id;
        toast("Диаграмма вставлена на слайд (Ctrl+Z — отменить)");
      }
    });

    document.getElementById("chart-role-apply-btn")?.addEventListener("click", applyPendingRoleAction);

    Core.on("view", (v) => {
      if (v && v.kind === "chart" && v.chartTabId) {
        activeChartTabId = v.chartTabId;
        renderChartEditorTab();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", initCharts);

  global.SCSSlidesCharts = {
    CHART_TYPES,
    COLUMN_ROLES,
    ROW_ROLES,
    createDefaultChartData,
    normalizeChartData,
    renderChartToCanvas,
    openChartSourceModal,
    openNewChartTab,
    openChartForElement,
    getOpenChartTabs,
    switchChartTab,
    closeChartTab,
    renderChartEditorTab
  };
})(window);
