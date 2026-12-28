/* Модуль подблока «Текст» — шрифты, размер, цвет, заливка, выравнивание, интервал, списки как в Word */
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
      <select id="font-select" class="font-select" title="Шрифт" onchange="changeDocFont(this.value)">
        ${fontOptions}
      </select>

      <select id="font-size-select" class="font-select size-select" title="Размер шрифта (для выделенного и нового текста)" onchange="changeDocFontSize(this.value)">
        ${sizeOptions}
      </select>

      <span class="ribbon-sep"></span>

      <button class="tool-btn" data-fmt="bold" onmousedown="event.preventDefault()" onclick="execFormat('bold')" title="Жирный (Ctrl+B)"><b>Ж</b></button>
      <button class="tool-btn" data-fmt="italic" onmousedown="event.preventDefault()" onclick="execFormat('italic')" title="Курсив (Ctrl+I)"><i>К</i></button>
      <button class="tool-btn" data-fmt="underline" onmousedown="event.preventDefault()" onclick="execFormat('underline')" title="Подчёркнутый (Ctrl+U)"><u>Ч</u></button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="execFormat('superscript')" title="Надстрочный индекс в тексте (м², 10⁵)">x²</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="execFormat('subscript')" title="Подстрочный индекс в тексте (H₂O)">x₂</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="clearSelectionFormatting()" title="Очистить форматирование">Tx</button>
      <button class="tool-btn" id="format-painter-btn" onmousedown="event.preventDefault()" onclick="toggleFormatPainter()" title="Формат по образцу (кисточка)">🖌</button>

      <label class="color-tool-wrap" title="Цвет текста">
        <span>A</span>
        <input type="color" id="text-color-input" value="#f8fafc" oninput="applyTextColor(this.value)" />
      </label>

      <label class="color-tool-wrap highlight" title="Заливка (маркер) текста">
        <span>🖍</span>
        <input type="color" id="text-bg-input" value="#6366f1" oninput="applyTextHighlight(this.value)" />
      </label>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="clearTextHighlight()" title="Убрать заливку">∅</button>

      <span class="ribbon-sep"></span>

      <button class="tool-btn" data-fmt="align-left" onmousedown="event.preventDefault()" onclick="execFormat('justifyLeft')" title="По левому краю">≡L</button>
      <button class="tool-btn" data-fmt="align-center" onmousedown="event.preventDefault()" onclick="execFormat('justifyCenter')" title="По центру">≡C</button>
      <button class="tool-btn" data-fmt="align-right" onmousedown="event.preventDefault()" onclick="execFormat('justifyRight')" title="По правому краю">≡R</button>
      <button class="tool-btn" data-fmt="align-justify" onmousedown="event.preventDefault()" onclick="execFormat('justifyFull')" title="По ширине">≡J</button>

      <span class="ribbon-sep"></span>

      <input
        type="number"
        id="line-height-input"
        class="font-select size-select"
        list="line-height-presets"
        min="0.7"
        max="5"
        step="0.01"
        value="${window.currentLineHeight || 1.7}"
        title="Межстрочный интервал для выделенного текста / текущего абзаца (шаг 0.01)"
        onmousedown="saveSelection()"
        oninput="applyLineHeight(this.value)"
      />
      <datalist id="line-height-presets">
        <option value="1.0"></option>
        <option value="1.15"></option>
        <option value="1.25"></option>
        <option value="1.5"></option>
        <option value="1.7"></option>
        <option value="2.0"></option>
        <option value="2.5"></option>
      </datalist>

      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertTabIndent()" title="Вставить табуляцию (отступ)">⇥ Tab</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="removeTabIndent()" title="Обратный таб — убрать отступ (или Shift+Tab)">⇤ Back-Tab</button>
      <button class="tool-btn" id="first-line-indent-btn" onmousedown="event.preventDefault()" onclick="toggleFirstLineIndent()" title="Красная строка для абзаца">¶ Красная строка</button>
      <button class="tool-btn" id="nonprinting-btn" onmousedown="event.preventDefault()" onclick="toggleNonPrintingChars()" title="Показать непечатаемые символы (¶)">¶ Символы</button>
      <button class="tool-btn" id="autotypo-btn" onmousedown="event.preventDefault()" onclick="toggleAutoTypography()" title="Автотипографика («ёлочки», —, неразрывные пробелы)">«» Автотипо</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="applyNormalStyleToWholeDocument()" title="Применить текущий шрифт/интервал как стиль «Обычный» ко всему документу">↻ Весь док.</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="addMarginComment()" title="Добавить комментарий к выделенному тексту">💬 Коммент.</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="toggleCommentsPanel()" title="Открыть панель комментариев">💬 Панель</button>

      <span class="ribbon-sep"></span>

      <!-- Списки как в Word -->
      <button class="tool-btn" data-fmt="ul" onmousedown="event.preventDefault()" onclick="toggleDefaultBulletList()" title="Маркированный список">• Список</button>
      <button class="tool-btn" data-fmt="ol" onmousedown="event.preventDefault()" onclick="toggleDefaultNumberList()" title="Нумерованный список (автонумерация)">1. Список</button>
      <select class="font-select" title="Тип маркеров или автонумерации" onchange="if(this.value) applyWordList(this.value)">
        <option value="">Вид списка…</option>
        ${listStyleOptions}
      </select>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="indentListItem()" title="Сделать подпунктом (или клавиша Tab в списке)">→ Подпункт</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="outdentListItem()" title="Поднять уровень (или Shift+Tab в списке)">← Уровень</button>

      <span class="ribbon-sep"></span>

      <button class="tool-btn" data-fmt="h2" onmousedown="event.preventDefault()" onclick="execFormat('formatBlock', 'H2')">Подзаголовок</button>
      <button class="tool-btn" data-fmt="blockquote" onmousedown="event.preventDefault()" onclick="execFormat('formatBlock', 'BLOCKQUOTE')">Цитата</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openTocAddModal()" title="Пометить как заголовок 1/2/3 для оглавления">§ В оглавление</button>
      <button class="tool-btn accent-tool" id="formula-mode-btn" onmousedown="event.preventDefault()" onclick="toggleFormulaMode()">Режим формулы</button>
      <button class="tool-btn accent-tool hidden" id="formula-constructs-btn" onmousedown="event.preventDefault()" onclick="openConstructsModal()">{ [ ( Блоки</button>
    `;
  },
  onMount() {
    const fSel = document.getElementById("font-select");
    if (fSel && typeof currentDocFont === "string") fSel.value = currentDocFont;
    const sSel = document.getElementById("font-size-select");
    if (sSel && window.currentDocFontSize) sSel.value = String(window.currentDocFontSize);
    const lInp = document.getElementById("line-height-input");
    if (lInp && window.currentLineHeight) lInp.value = String(window.currentLineHeight);
    if (typeof updateFormatToolbarState === "function") updateFormatToolbarState();
    if (typeof updateFormulaModeBtn === "function") updateFormulaModeBtn();
  }
};
