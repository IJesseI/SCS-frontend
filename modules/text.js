/* Модуль подблока «Текст» — сгруппированные подблоки и подробные подсказки */
window.SCSModules = window.SCSModules || {};

window.SCS_FONTS = [
  { label: "Sans (Системный)", value: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  { label: "Inter", value: '"Inter", sans-serif' },
  { label: "Roboto", value: '"Roboto", sans-serif' },
  { label: "Open Sans", value: '"Open Sans", sans-serif' },
  { label: "Montserrat", value: '"Montserrat", sans-serif' },
  { label: "Lato", value: '"Lato", sans-serif' },
  { label: "Nunito", value: '"Nunito", sans-serif' },
  { label: "Source Sans 3", value: '"Source Sans 3", sans-serif' },
  { label: "Raleway", value: '"Raleway", sans-serif' },
  { label: "Ubuntu", value: '"Ubuntu", sans-serif' },
  { label: "Arial / Helvetica", value: 'Arial, Helvetica, sans-serif' },
  { label: "Verdana", value: 'Verdana, Geneva, sans-serif' },
  { label: "Cambria (Научный)", value: '"Cambria Math", "Cambria", "Times New Roman", serif' },
  { label: "STIX Two Text (Научный)", value: '"STIX Two Text", "Times New Roman", serif' },
  { label: "PT Serif", value: '"PT Serif", Georgia, serif' },
  { label: "Merriweather", value: '"Merriweather", Georgia, serif' },
  { label: "Lora", value: '"Lora", Georgia, serif' },
  { label: "EB Garamond", value: '"EB Garamond", Georgia, serif' },
  { label: "Crimson Pro", value: '"Crimson Pro", Georgia, serif' },
  { label: "Playfair Display", value: '"Playfair Display", Georgia, serif' },
  { label: "Georgia", value: 'Georgia, serif' },
  { label: "Times New Roman", value: '"Times New Roman", Times, serif' },
  { label: "Palatino", value: '"Palatino Linotype", "Book Antiqua", Palatino, serif' },
  { label: "JetBrains Mono (Код)", value: '"JetBrains Mono", Consolas, monospace' },
  { label: "Fira Code (Код)", value: '"Fira Code", Consolas, monospace' },
  { label: "Source Code Pro", value: '"Source Code Pro", Consolas, monospace' },
  { label: "IBM Plex Mono", value: '"IBM Plex Mono", Consolas, monospace' },
  { label: "Consolas / Monospace", value: 'ui-monospace, Consolas, "Courier New", monospace' },
  { label: "Caveat (Рукописный)", value: '"Caveat", cursive' },
  { label: "Marck Script", value: '"Marck Script", cursive' },
  { label: "Oswald (Заголовочный)", value: '"Oswald", sans-serif' }
];

window.SCS_FONT_SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36];

window.SCSModules.text = {
  id: "text",
  title: "Текст",
  render() {
    const fontOptions = window.SCS_FONTS
      .map(f => `<option value='${f.value}'>${f.label}</option>`)
      .join("");

    const sizeOptions = window.SCS_FONT_SIZES
      .map(s => `<option value="${s}" ${s === (window.currentDocFontSize || 16) ? "selected" : ""}>${s} px</option>`)
      .join("");

    const listStyleOptions = window.SCS_LIST_STYLES
      ? Object.entries(window.SCS_LIST_STYLES)
          .map(([key, cfg]) => `<option value="${key}">${cfg.label}</option>`)
          .join("")
      : "";

    return `
      <!-- Быстрая панель шрифта (всегда на виду) -->
      <div class="ribbon-primary-cluster">
        <select id="font-select" class="font-select"
          data-tip-title="Шрифт документа"
          data-tip-desc="Меняет гарнитуру для выделенного фрагмента или дальнейшего ввода текста."
          onchange="changeDocFont(this.value)">
          ${fontOptions}
        </select>

        <select id="font-size-select" class="font-select size-select"
          data-tip-title="Размер шрифта"
          data-tip-desc="Задаёт кегль (в пикселях) для выделенного фрагмента и нового текста."
          onchange="changeDocFontSize(this.value)">
          ${sizeOptions}
        </select>

        <button class="tool-btn" data-fmt="bold" onmousedown="event.preventDefault()" onclick="execFormat('bold')"
          data-tip-title="Полужирный" data-tip-key="Ctrl+B"
          data-tip-desc="Выделяет текст полужирным начертанием."><b>Ж</b></button>
        <button class="tool-btn" data-fmt="italic" onmousedown="event.preventDefault()" onclick="execFormat('italic')"
          data-tip-title="Курсив" data-tip-key="Ctrl+I"
          data-tip-desc="Делает текст наклонным (удобно для терминов, переменных и цитат)."><i>К</i></button>
        <button class="tool-btn" data-fmt="underline" onmousedown="event.preventDefault()" onclick="execFormat('underline')"
          data-tip-title="Подчёркнутый" data-tip-key="Ctrl+U"
          data-tip-desc="Добавляет подчёркивание под выделенным текстом."><u>Ч</u></button>
      </div>

      <span class="ribbon-sep"></span>

      <!-- Группа 1: Цвет, индексы и форматирование -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Цвет, индексы и формат"
          data-tip-desc="Цвет текста, маркер-выделение, надстрочный/подстрочный индекс (x², H₂O), формат по образцу и сброс стилей.">
          🎨 Формат и цвет <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Цвет и выделение</div>
          <div class="ribbon-sub-row">
            <label class="color-tool-wrap"
              data-tip-title="Цвет текста"
              data-tip-desc="Меняет цвет символов выделенного текста или следующего ввода.">
              <span>A</span>
              <input type="color" id="text-color-input" value="#f8fafc" oninput="applyTextColor(this.value)" />
            </label>
            <label class="color-tool-wrap highlight"
              data-tip-title="Заливка (маркер)"
              data-tip-desc="Подсвечивает фон выделенного фрагмента выбранным цветом.">
              <span>🖍</span>
              <input type="color" id="text-bg-input" value="#6366f1" oninput="applyTextHighlight(this.value)" />
            </label>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="clearTextHighlight()"
              data-tip-title="Убрать заливку"
              data-tip-desc="Снимает цветной фон маркера с выделенного текста.">∅ Снять маркер</button>
          </div>

          <div class="ribbon-sub-title">Индексы и кисть формата</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="execFormat('superscript')"
              data-tip-title="Надстрочный индекс"
              data-tip-desc="Поднимает символы в степень прямо в обычном тексте (м², 10⁵, примечания) без LaTeX.">x² Надстрочный</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="execFormat('subscript')"
              data-tip-title="Подстрочный индекс"
              data-tip-desc="Опускает символы вниз прямо в обычном тексте (H₂O, a₁) без LaTeX.">x₂ Подстрочный</button>
            <button class="tool-btn" id="format-painter-btn" onmousedown="event.preventDefault()" onclick="toggleFormatPainter()" data-close-group="1"
              data-tip-title="Формат по образцу"
              data-tip-desc="Копирует шрифт, размер, цвет и начертание из текущего фрагмента. Выделите другой текст, чтобы перенести стиль.">🖌 По образцу</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="clearSelectionFormatting()"
              data-tip-title="Очистить форматирование"
              data-tip-desc="Сбрасывает жирность, цвет, фон и локальные стили выделенного фрагмента к базовому виду.">Tx Очистить</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="applyNormalStyleToWholeDocument()" data-close-group="1"
              data-tip-title="Обновить стиль «Обычный» для всего документа"
              data-tip-desc="Применяет текущий размер шрифта и межстрочный интервал сразу ко всем абзацам документа.">↻ Ко всему док.</button>
          </div>
        </div>
      </div>

      <!-- Группа 2: Абзац, выравнивание и интервал -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Абзац, выравнивание и интервал"
          data-tip-desc="Выравнивание текста, точный межстрочный интервал (шаг 0.01 для выделенного фрагмента), табуляция и красная строка.">
          ≡ Абзац и интервал <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Выравнивание абзаца</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" data-fmt="align-left" onmousedown="event.preventDefault()" onclick="execFormat('justifyLeft')"
              data-tip-title="По левому краю" data-tip-key="Ctrl+L"
              data-tip-desc="Выравнивает строки абзаца по левому полю.">≡L Лево</button>
            <button class="tool-btn" data-fmt="align-center" onmousedown="event.preventDefault()" onclick="execFormat('justifyCenter')"
              data-tip-title="По центру" data-tip-key="Ctrl+E"
              data-tip-desc="Центрирует заголовок или абзац относительно полей листа.">≡C Центр</button>
            <button class="tool-btn" data-fmt="align-right" onmousedown="event.preventDefault()" onclick="execFormat('justifyRight')"
              data-tip-title="По правому краю" data-tip-key="Ctrl+R"
              data-tip-desc="Прижимает текст к правому полю (удобно для шапок заявлений и дат).">≡R Право</button>
            <button class="tool-btn" data-fmt="align-justify" onmousedown="event.preventDefault()" onclick="execFormat('justifyFull')"
              data-tip-title="По ширине (с переносами)" data-tip-key="Ctrl+J"
              data-tip-desc="Равномерно растягивает строки от левого до правого поля с автоматическими переносами слов.">≡J По ширине</button>
          </div>

          <div class="ribbon-sub-title">Интервал и отступы (для выделения / текущего абзаца)</div>
          <div class="ribbon-sub-row">
            <label class="ribbon-field"
              data-tip-title="Межстрочный интервал (точечный)"
              data-tip-desc="Меняет интервал ТОЛЬКО у выделенного фрагмента или текущего абзаца (шаг 0.01), не затрагивая весь документ.">
              <span class="ribbon-hint">Интервал:</span>
              <input
                type="number"
                id="line-height-input"
                class="font-select size-select"
                list="line-height-presets"
                min="0.7"
                max="5"
                step="0.01"
                value="${window.currentLineHeight || 1.7}"
                onmousedown="saveSelection()"
                oninput="applyLineHeight(this.value)"
              />
            </label>
            <datalist id="line-height-presets">
              <option value="1.0"></option>
              <option value="1.15"></option>
              <option value="1.25"></option>
              <option value="1.5"></option>
              <option value="1.7"></option>
              <option value="2.0"></option>
              <option value="2.5"></option>
            </datalist>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertTabIndent()"
              data-tip-title="Табуляция (отступ)" data-tip-key="Tab"
              data-tip-desc="Вставляет отступ заданного размера (настраивается в «Режиме разработчика»).">⇥ Tab</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="removeTabIndent()"
              data-tip-title="Обратный таб" data-tip-key="Shift+Tab"
              data-tip-desc="Удаляет шаг табуляции перед курсором.">⇤ Back-Tab</button>
            <button class="tool-btn" id="first-line-indent-btn" onmousedown="event.preventDefault()" onclick="toggleFirstLineIndent()"
              data-tip-title="Красная строка (1.25 см)"
              data-tip-desc="Включает или выключает абзацный отступ первой строки по ГОСТ (1.25 см).">¶ Красная строка</button>
          </div>
        </div>
      </div>

      <!-- Группа 3: Списки -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Маркированные и нумерованные списки"
          data-tip-desc="Создание многоуровневых списков, выбор типа маркеров/нумерации (1.1., I., а)) и управление вложенностью.">
          • Списки <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Тип списка</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" data-fmt="ul" onmousedown="event.preventDefault()" onclick="toggleDefaultBulletList()"
              data-tip-title="Маркированный список"
              data-tip-desc="Преобразует выделенные абзацы в маркированный список (•).">• Маркированный</button>
            <button class="tool-btn" data-fmt="ol" onmousedown="event.preventDefault()" onclick="toggleDefaultNumberList()"
              data-tip-title="Нумерованный список"
              data-tip-desc="Создаёт список с автоматической нумерацией (1., 2., 3.).">1. Нумерованный</button>
            <select class="font-select"
              data-tip-title="Стиль маркеров / автонумерации"
              data-tip-desc="Выбор формата: многоуровневый 1.1., римские I., русские а), тире или чекбоксы."
              onchange="if(this.value) applyWordList(this.value)">
              <option value="">Вид списка…</option>
              ${listStyleOptions}
            </select>
          </div>
          <div class="ribbon-sub-title">Уровень вложенности</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="indentListItem()"
              data-tip-title="Понизить уровень (сделать подпунктом)" data-tip-key="Tab"
              data-tip-desc="Сдвигает текущий пункт списка на уровень глубже (например, из 1. в 1.1.).">→ Подпункт</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="outdentListItem()"
              data-tip-title="Повысить уровень списка" data-tip-key="Shift+Tab"
              data-tip-desc="Возвращает подпункт на уровень выше.">← Выше уровнем</button>
          </div>
        </div>
      </div>

      <!-- Группа 4: Структура, типографика и рецензирование -->
      <div class="ribbon-group-wrap">
        <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
          onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
          data-tip-title="Структура, вычитка и комментарии"
          data-tip-desc="Подзаголовки, цитаты, оглавление, режим непечатаемых символов (¶), автотипографика и комментарии на полях.">
          § Структура и правка <span class="rg-chev">▾</span>
        </button>
        <div class="ribbon-subgroup-popover">
          <div class="ribbon-sub-title">Блоки и оглавление</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" data-fmt="h2" onmousedown="event.preventDefault()" onclick="execFormat('formatBlock', 'H2')"
              data-tip-title="Подзаголовок (H2)"
              data-tip-desc="Оформляет строку как заголовок 2-го уровня (автоматически попадает в дерево документа).">H2 Подзаголовок</button>
            <button class="tool-btn" data-fmt="blockquote" onmousedown="event.preventDefault()" onclick="execFormat('formatBlock', 'BLOCKQUOTE')"
              data-tip-title="Цитата"
              data-tip-desc="Выделяет абзац как блок цитаты с вертикальной полосой слева.">❝ Цитата</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openTocAddModal()" data-close-group="1"
              data-tip-title="Добавить в оглавление"
              data-tip-desc="Помечает выделенный текст как заголовок уровня 1/2/3 для автоматического оглавления.">§ В оглавление</button>
          </div>

          <div class="ribbon-sub-title">Вычитка и комментарии</div>
          <div class="ribbon-sub-row">
            <button class="tool-btn" id="nonprinting-btn" onmousedown="event.preventDefault()" onclick="toggleNonPrintingChars()"
              data-tip-title="Непечатаемые символы (¶)"
              data-tip-desc="Показывает знаки конца абзаца (¶) для точной вычитки курсовой или статьи (при печати скрываются).">¶ Символы</button>
            <button class="tool-btn" id="autotypo-btn" onmousedown="event.preventDefault()" onclick="toggleAutoTypography()"
              data-tip-title="Автотипографика"
              data-tip-desc="Автоматически заменяет кавычки на «ёлочки», -- на длинное тире — и ставит неразрывный пробел после коротких предлогов.">«» Автотипо</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="addMarginComment()" data-close-group="1"
              data-tip-title="Добавить комментарий на полях"
              data-tip-desc="Привязывает замечание с возможностью ответов к выделенному фрагменту текста.">💬 Комментарий</button>
            <button class="tool-btn" onmousedown="event.preventDefault()" onclick="toggleCommentsPanel()" data-close-group="1"
              data-tip-title="Панель комментариев"
              data-tip-desc="Открывает или закрывает боковой список всех комментариев и тредов в документе.">💬 Все коммент.</button>
          </div>
        </div>
      </div>

      <span class="ribbon-sep"></span>

      <!-- Быстрая кнопка формулы (всегда под рукой) -->
      <button class="tool-btn accent-tool" id="formula-mode-btn" onmousedown="event.preventDefault()" onclick="toggleFormulaMode()"
        data-tip-title="Режим строчной формулы LaTeX" data-tip-key="Alt+="
        data-tip-desc="Позволяет вводить математические формулы прямо внутри предложения с мгновенным живым отображением.">∑ Режим формулы</button>
      <button class="tool-btn accent-tool hidden" id="formula-constructs-btn" onmousedown="event.preventDefault()" onclick="openConstructsModal()"
        data-tip-title="Математические блоки"
        data-tip-desc="Быстрая вставка матриц, систем уравнений, дробей и скобок в активную формулу.">{ [ ( Блоки</button>
    `;
  },
  onMount() {
    const fSel = document.getElementById("font-select");
    if (fSel && typeof currentDocFont === "string") fSel.value = currentDocFont;
    const sSel = document.getElementById("font-size-select");
    if (sSel && window.currentDocFontSize) sSel.value = String(window.currentDocFontSize);
    const lInp = document.getElementById("line-height-input");
    if (lInp && window.currentLineHeight) lInp.value = String(window.currentLineHeight);
    const autoBtn = document.getElementById("autotypo-btn");
    if (autoBtn && typeof window.isAutoTypoEnabled === "function") {
      autoBtn.classList.toggle("active", window.isAutoTypoEnabled());
    }
    const npBtn = document.getElementById("nonprinting-btn");
    if (npBtn) npBtn.classList.toggle("active", document.body.classList.contains("show-nonprinting"));
    if (typeof updateFormatToolbarState === "function") updateFormatToolbarState();
    if (typeof updateFormulaModeBtn === "function") updateFormulaModeBtn();
  }
};
