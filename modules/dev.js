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
      <!-- Быстрые основные действия -->
      <label class="ribbon-field"
        data-tip-title="Формат листа"
        data-tip-desc="Фиксированный размер страницы (A4, A5, A3, B5, Letter, Legal, свой в мм или автоширина). Текст автоматически переразбивается без потерь.">
        <span class="ribbon-hint">Лист:</span>
        <select id="dev-page-size-select" class="font-select" onchange="onPagePresetChange(this.value)">
          ${options}
        </select>
      </label>
      ${customInputs}

      <button class="tool-btn accent-tool" onclick="(typeof printDocumentClean==='function'?printDocumentClean():window.print())"
        data-tip-title="Печать / Сохранить в PDF" data-tip-key="Ctrl+P"
        data-tip-desc="Подготавливает листы (колонтитулы, сноски, альбомные разделы) и открывает чистую печать документа как в Word без панелей интерфейса.">Печать / PDF</button>
      <button class="tool-btn accent-tool" onclick="exportDocumentDocx()"
        data-tip-title="Экспорт в Word (.docx)"
        data-tip-desc="Скачивает нативный документ Microsoft Word с сохранением стилей Heading 1–4, редактируемых таблиц, полей и OMML-формул.">Экспорт .docx</button>

      <span class="ribbon-sep"></span>

      <!-- Группа 1: Страница, поля и линейки -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Страница, поля и линейки"
          data-tip-desc="Визуальный макет листа для перемещения колонтитулов, тонкая настройка сотых делений линеек, пресет полей ГОСТ и шаг табуляции.">
          Лист и линейки <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Макет и линейки</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn accent-tool" onclick="openSheetLayoutModal()" data-close-group="1"
              data-tip-title="Режим изменения листа (макет)"
              data-tip-desc="Открывает интерактивный макет листа с вертикальной линейкой — можно мышью двигать отступ верхнего и нижнего колонтитулов до 0.01 см.">Изменение листа</button>
            <button class="tool-btn" onclick="openRulerSettingsModal()" data-close-group="1"
              data-tip-title="Тонкая настройка линеек"
              data-tip-desc="Выбор единиц (см/мм), плотности делений (сотые 0.01 см), шага привязки и точный числовой ввод всех 4 полей и колонтитулов.">Настройка линеек</button>
            <button class="tool-btn" onclick="applyGostMargins()" data-close-group="1"
              data-tip-title="Поля ГОСТ (СТП БГУИР)"
              data-tip-desc="Одним кликом выставляет академические поля: левое 30 мм, правое 15 мм, верхнее и нижнее по 20 мм.">Поля ГОСТ</button>
          </div>
          <div class="ribbon-sub-title">Табуляция</div>
          <div class="ribbon-sub-row">
            <label class="ribbon-field"
              data-tip-title="Шаг табуляции"
              data-tip-desc="Количество неразрывных пробелов, вставляемых по нажатию Tab / Shift+Tab (от 1 до 16).">
              <span class="ribbon-hint">Пробелов на Tab:</span>
              <input type="number" id="dev-tab-size-input" class="font-select size-select" min="1" max="16" value="${tabSize}" oninput="applyTabSizeSetting(this.value)" />
            </label>
          </div>
        </div>
      </div>

      <!-- Группа 2: Файлы, импорт и история версий -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Файлы, экспорт/импорт и история версий"
          data-tip-desc="Импорт файлов Microsoft Word (.docx), снимки версий в IndexedDB, резервные копии .json и экспорт структурного AST.">
          Файлы и версии <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Совместимость с Word</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn accent-tool" onclick="exportDocumentDocx()" data-close-group="1"
              data-tip-title="Экспорт .docx"
              data-tip-desc="Сохраняет документ в родном формате Microsoft Word с таблицами, стилями заголовков и OMML-формулами.">Экспорт .docx</button>
            <button class="tool-btn" onclick="importDocumentDocx()" data-close-group="1"
              data-tip-title="Импорт .docx"
              data-tip-desc="Загружает готовый файл Word (.docx) — переносит заголовки, абзацы, разрывы страниц и редактируемые таблицы.">Импорт .docx</button>
          </div>
          <div class="ribbon-sub-title">Версии и резервные копии</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onclick="openVersionHistoryModal()" data-close-group="1"
              data-tip-title="История версий (IndexedDB)"
              data-tip-desc="Автоматические и ручные снимки документа в IndexedDB — позволяет в 1 клик откатиться к состоянию часовой давности.">История версий</button>
            <button class="tool-btn" onclick="exportDocumentBackup()" data-close-group="1"
              data-tip-title="Скачать бэкап .json"
              data-tip-desc="Сохраняет весь проект (листы, колонтитулы, пресеты, историю AI-чата) в один файл .json на диск.">Бэкап .json</button>
            <button class="tool-btn" onclick="importDocumentBackup()" data-close-group="1"
              data-tip-title="Восстановить из .json"
              data-tip-desc="Открывает ранее сохранённую резервную копию .json со всеми листами и настройками.">Восстановить .json</button>
            <button class="tool-btn" onclick="exportDocumentAstJson()" data-close-group="1"
              data-tip-title="Экспорт структурной модели (AST JSON)"
              data-tip-desc="Выгружает чистое дерево узлов документа (заголовки, абзацы, формулы, таблицы, рисунки) в JSON.">AST .json</button>
          </div>
        </div>
      </div>

      <!-- Группа 3: Интерфейс, навигация и поиск -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Панели, навигация и поиск"
          data-tip-desc="Дерево заголовков, поиск и замена (Ctrl+F/H), настройка ширины боковых панелей AI и пресетов.">
          Панели и поиск <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Навигация по документу</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onclick="toggleOutlinePanel()" data-close-group="1"
              data-tip-title="Дерево документа (Outline)"
              data-tip-desc="Боковая панель со всеми заголовками H1–H4 и номерами страниц для мгновенных переходов по длинному документу.">Дерево документа</button>
            <button class="tool-btn" onclick="openFindReplaceBar(true)" data-close-group="1"
              data-tip-title="Поиск и замена" data-tip-key="Ctrl+H"
              data-tip-desc="Поиск с подсветкой всех совпадений по документу и формулам, учёт регистра, целые слова и «Заменить всё».">Поиск и замена</button>
            <button class="tool-btn" onclick="scsUndo()"
              data-tip-title="Отменить последнее действие" data-tip-key="Ctrl+Z"
              data-tip-desc="Откатывает набор текста, вставку объектов, форматирование и даже очистку листа.">Отменить</button>
            <button class="tool-btn" onclick="scsRedo()"
              data-tip-title="Повторить отменённое действие" data-tip-key="Ctrl+Y"
              data-tip-desc="Возвращает действие, отменённое через Ctrl+Z.">Повторить</button>
          </div>
          <div class="ribbon-sub-title">Макет боковых панелей</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn accent-tool" id="btn-layout-mode" onclick="toggleLayoutEditMode()" data-close-group="1"
              data-tip-title="Режим макета (тянуть панели)"
              data-tip-desc="Показывает ручки перетаскивания на границах панелей AI и пресетов для гибкой настройки ширины.">Тянуть панели</button>
            <button class="tool-btn" onclick="resetWorkspaceLayout()" data-close-group="1"
              data-tip-title="Сбросить ширину панелей"
              data-tip-desc="Возвращает стандартную ширину боковых панелей AI и пресетов.">Сбросить ширину</button>
            <button class="tool-btn" onclick="togglePanelVisibility('ai')"
              data-tip-title="Показать / скрыть панель AI"
              data-tip-desc="Сворачивает или разворачивает левую панель AI-ассистента, освобождая место под лист.">AI-панель</button>
            <button class="tool-btn" onclick="togglePanelVisibility('presets')"
              data-tip-title="Показать / скрыть пресеты"
              data-tip-desc="Сворачивает или разворачивает правую панель пресетов формул.">Пресеты</button>
          </div>
        </div>
      </div>

      <!-- Группа 4: Опасные действия (изолировано, чтобы не нажать случайно) -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn danger-inline ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Очистка документа"
          data-tip-desc="Безопасно вынесено в отдельную группу: очистка с запросом подтверждения и возможностью отмены по Ctrl+Z.">
          Очистка <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Сброс содержимого</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn danger-inline" onclick="clearDocument()" data-close-group="1"
              data-tip-title="Очистить документ" data-tip-key="Отмена: Ctrl+Z"
              data-tip-desc="Очищает листы документа после подтверждения. Если нажали случайно — можно сразу вернуть через Ctrl+Z или «Историю версий».">Очистить документ</button>
          </div>
        </div>
      </div>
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
