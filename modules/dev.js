/* Модуль подблока «Режим разработчика» — макет, размер листа, сброс, очистка */
window.SCSModules = window.SCSModules || {};

window.SCS_PAGE_PRESETS = {
  auto: { label: "Авто (на всю ширину)", width: null, height: null },
  a4: { label: "A4 (210 × 297 мм)", width: "210mm", height: "297mm" },
  a5: { label: "A5 (148 × 210 мм)", width: "148mm", height: "210mm" },
  a3: { label: "A3 (297 × 420 мм)", width: "297mm", height: "420mm" },
  b5: { label: "B5 (176 × 250 мм)", width: "176mm", height: "250mm" },
  letter: { label: "Letter (216 × 279 мм)", width: "216mm", height: "279mm" },
  legal: { label: "Legal (216 × 356 мм)", width: "216mm", height: "356mm" },
  custom: { label: "Пользовательский (мм)", width: null, height: null }
};

const STORAGE_PAGE_SIZE_KEY = "scs-page-size-v1";

window.loadPageSizeSetting = function () {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_PAGE_SIZE_KEY) || "null") || {
      preset: "auto",
      customW: 210,
      customH: 297
    };
  } catch {
    return { preset: "auto", customW: 210, customH: 297 };
  }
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
  }
};
