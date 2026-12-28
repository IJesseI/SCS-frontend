/* Модуль подблока «Режим разработчика» — размер листа (по умолчанию A4), редактор табуляции, макет, сброс, очистка */
window.SCSModules = window.SCSModules || {};

window.SCS_PAGE_PRESETS = {
  a4: { label: "A4 (210 × 297 мм)", width: "210mm", height: "297mm" },
  a5: { label: "A5 (148 × 210 мм)", width: "148mm", height: "210mm" },
  a3: { label: "A3 (297 × 420 мм)", width: "297mm", height: "420mm" },
  b5: { label: "B5 (176 × 250 мм)", width: "176mm", height: "250mm" },
  letter: { label: "Letter (216 × 279 мм)", width: "216mm", height: "279mm" },
  legal: { label: "Legal (216 × 356 мм)", width: "216mm", height: "356mm" },
  auto: { label: "Авто (на всю ширину)", width: null, height: null },
  custom: { label: "Пользовательский (мм)", width: null, height: null }
};

const STORAGE_PAGE_SIZE_KEY = "scs-page-size-v1";
const STORAGE_TAB_SIZE_KEY = "scs-tab-size-v1";

window.loadTabSizeSetting = function () {
  const val = parseInt(localStorage.getItem(STORAGE_TAB_SIZE_KEY), 10);
  if (Number.isFinite(val) && val >= 1 && val <= 16) return val;
  return 4;
};

window.applyTabSizeSetting = function (val) {
  const size = Math.max(1, Math.min(16, parseInt(val, 10) || 4));
  window.currentTabSpaces = size;
  localStorage.setItem(STORAGE_TAB_SIZE_KEY, String(size));
};

window.loadPageSizeSetting = function () {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_PAGE_SIZE_KEY) || "null");
    if (saved && saved.preset && window.SCS_PAGE_PRESETS[saved.preset]) {
      return {
        preset: saved.preset,
        customW: Math.max(50, Math.min(1000, Number(saved.customW) || 210)),
        customH: Math.max(50, Math.min(2000, Number(saved.customH) || 297))
      };
    }
  } catch {}
  return {
    preset: "a4",
    customW: 210,
    customH: 297
  };
};

window.applyPageSize = function (cfg) {
  const settings = cfg || window.loadPageSizeSetting();
  const stack = document.getElementById("pages-stack");
  const viewport = document.getElementById("pages-viewport");
  if (!stack || !viewport) return;

  localStorage.setItem(STORAGE_PAGE_SIZE_KEY, JSON.stringify(settings));

  if (settings.preset === "auto") {
    stack.classList.remove("fixed-page-mode");
    document.documentElement.style.removeProperty("--fixed-page-w");
    document.documentElement.style.removeProperty("--fixed-page-h");
    requestAnimationFrame(() => {
      if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
      if (typeof window.refreshRulers === "function") window.refreshRulers();
    });
    return;
  }

  let w = "210mm";
  let h = "297mm";
  if (settings.preset === "custom") {
    const cw = Math.max(50, Math.min(1000, Number(settings.customW) || 210));
    const ch = Math.max(50, Math.min(2000, Number(settings.customH) || 297));
    w = `${cw}mm`;
    h = `${ch}mm`;
  } else if (window.SCS_PAGE_PRESETS[settings.preset]) {
    w = window.SCS_PAGE_PRESETS[settings.preset].width;
    h = window.SCS_PAGE_PRESETS[settings.preset].height;
  }

  document.documentElement.style.setProperty("--fixed-page-w", w);
  document.documentElement.style.setProperty("--fixed-page-h", h);
  stack.classList.add("fixed-page-mode");
  requestAnimationFrame(() => {
    if (typeof window.clampMarginsToCurrentSheet === "function") window.clampMarginsToCurrentSheet();
    if (typeof window.reflowAllPagesForCurrentSize === "function") window.reflowAllPagesForCurrentSize();
    if (typeof window.refreshRulers === "function") window.refreshRulers();
  });
};

window.onPagePresetChange = function (presetKey) {
  const current = window.loadPageSizeSetting();
  current.preset = presetKey;
  window.applyPageSize(current);
  switchRibbonTab("dev");
};

window.onCustomPageSizeChange = function () {
  const wEl = document.getElementById("dev-page-w");
  const hEl = document.getElementById("dev-page-h");
  const current = window.loadPageSizeSetting();
  current.preset = "custom";
  current.customW = Math.max(50, Math.min(1000, Number(wEl?.value) || 210));
  current.customH = Math.max(50, Math.min(2000, Number(hEl?.value) || 297));
  window.applyPageSize(current);
};

window.SCSModules.dev = {
  id: "dev",
  title: "Режим разработчика",
  render() {
    const cfg = window.loadPageSizeSetting();
    const tabSize = window.loadTabSizeSetting();

    const options = Object.entries(window.SCS_PAGE_PRESETS)
      .map(([key, item]) => `<option value="${key}" ${cfg.preset === key ? "selected" : ""}>${item.label}</option>`)
      .join("");

    const customInputs = cfg.preset === "custom"
      ? `
        <span class="dev-size-pair">
          <input type="number" id="dev-page-w" class="font-select size-select" min="50" max="1000" value="${cfg.customW}" title="Ширина (мм)" oninput="onCustomPageSizeChange()" />
          ×
          <input type="number" id="dev-page-h" class="font-select size-select" min="50" max="2000" value="${cfg.customH}" title="Высота (мм)" oninput="onCustomPageSizeChange()" />
          <span class="ribbon-hint">мм</span>
        </span>
      `
      : "";

    return `
      <label class="ribbon-field" title="Фиксированный размер листа">
        <span class="ribbon-hint">Лист:</span>
        <select id="dev-page-size-select" class="font-select" onchange="onPagePresetChange(this.value)">
          ${options}
        </select>
      </label>
      ${customInputs}
      <span class="ribbon-sep"></span>
      <label class="ribbon-field" title="Количество пробелов на один шаг Tab / Shift+Tab">
        <span class="ribbon-hint">Табуляция:</span>
        <input type="number" id="dev-tab-size-input" class="font-select size-select" min="1" max="16" value="${tabSize}" oninput="applyTabSizeSetting(this.value)" />
        <span class="ribbon-hint">пробелов</span>
      </label>
      <span class="ribbon-sep"></span>
      <button class="tool-btn accent-tool" onclick="window.print()">⎙ Печать / PDF</button>
      <button class="tool-btn accent-tool" onclick="exportDocumentDocx()" title="Экспорт в нативный Word .docx (стили, таблицы, OMML-формулы)">⬇ Экспорт .docx</button>
      <button class="tool-btn" onclick="importDocumentDocx()" title="Импорт файла Microsoft Word (.docx)">⬆ Импорт .docx</button>
      <button class="tool-btn" onclick="openVersionHistoryModal()" title="История версий документа в IndexedDB">🕒 Версии</button>
      <button class="tool-btn accent-tool" onclick="openSheetLayoutModal()" title="Открыть макет листа и двигать колонтитулы линейкой">📐 Режим изменения листа</button>
      <button class="tool-btn" onclick="openRulerSettingsModal()" title="Тонкая настройка делений (сотые), шага привязки и точных полей">⚙ Настройка линеек</button>
      <button class="tool-btn" onclick="applyGostMargins()" title="Установить поля ГОСТ: 30 / 15 / 20 / 20 мм">Поля ГОСТ</button>
      <button class="tool-btn" onclick="exportDocumentBackup()">↓ Бэкап .json</button>
      <button class="tool-btn" onclick="importDocumentBackup()">↑ Восстановить .json</button>
      <button class="tool-btn" onclick="exportDocumentAstJson()" title="Скачать структурную AST-модель документа в JSON">AST .json</button>
      <span class="ribbon-sep"></span>
      <button class="tool-btn accent-tool" id="btn-layout-mode" onclick="toggleLayoutEditMode()">◫ Режим макета (тянуть панели)</button>
      <button class="tool-btn" onclick="resetWorkspaceLayout()">↺ Сбросить ширину панелей</button>
      <button class="tool-btn" onclick="togglePanelVisibility('ai')">Показать / скрыть AI</button>
      <button class="tool-btn" onclick="togglePanelVisibility('presets')">Показать / скрыть пресеты</button>
      <button class="tool-btn danger-inline" onclick="clearDocument()">⌫ Очистить текущий лист</button>
    `;
  },
  onMount() {
    const btn = document.getElementById("btn-layout-mode");
    if (btn) btn.classList.toggle("active", Boolean(layoutEditMode));
    const rBtn = document.getElementById("btn-toggle-rulers");
    if (rBtn && typeof window.isWordRulersVisible === "function") {
      rBtn.classList.toggle("active", Boolean(window.isWordRulersVisible()));
    }
  }
};
