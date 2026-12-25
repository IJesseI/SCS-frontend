/* Модуль подблока «Текст» — шрифты, форматирование, режим формулы */
window.SCSModules = window.SCSModules || {};

window.SCS_FONTS = [
  // Системные и базовые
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
  // Научные и с засечками (Serif)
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
  // Моноширинные (Код / LaTeX)
  { label: "JetBrains Mono (Код)", value: '"JetBrains Mono", Consolas, monospace' },
  { label: "Fira Code (Код)", value: '"Fira Code", Consolas, monospace' },
  { label: "Source Code Pro", value: '"Source Code Pro", Consolas, monospace' },
  { label: "IBM Plex Mono", value: '"IBM Plex Mono", Consolas, monospace' },
  { label: "Consolas / Monospace", value: 'ui-monospace, Consolas, "Courier New", monospace' },
  // Декоративные / Рукописные (с кириллицей)
  { label: "Caveat (Рукописный)", value: '"Caveat", cursive' },
  { label: "Marck Script", value: '"Marck Script", cursive' },
  { label: "Oswald (Заголовочный)", value: '"Oswald", sans-serif' }
];

window.SCSModules.text = {
  id: "text",
  title: "Текст",
  render() {
    const options = window.SCS_FONTS
      .map(f => `<option value='${f.value}'>${f.label}</option>`)
      .join("");

    return `
      <select id="font-select" class="font-select" title="Шрифт для текста" onchange="changeDocFont(this.value)">
        ${options}
      </select>
      <button class="tool-btn" data-fmt="bold" onmousedown="event.preventDefault()" onclick="execFormat('bold')"><b>Ж</b> Жирный</button>
      <button class="tool-btn" data-fmt="italic" onmousedown="event.preventDefault()" onclick="execFormat('italic')"><i>К</i> Курсив</button>
      <button class="tool-btn" data-fmt="underline" onmousedown="event.preventDefault()" onclick="execFormat('underline')"><u>Ч</u> Подчёркнутый</button>
      <button class="tool-btn" data-fmt="h2" onmousedown="event.preventDefault()" onclick="execFormat('formatBlock', 'H2')">Подзаголовок</button>
      <button class="tool-btn" data-fmt="ul" onmousedown="event.preventDefault()" onclick="execFormat('insertUnorderedList')">Список</button>
      <button class="tool-btn" data-fmt="blockquote" onmousedown="event.preventDefault()" onclick="execFormat('formatBlock', 'BLOCKQUOTE')">Цитата</button>
      <button class="tool-btn accent-tool" id="formula-mode-btn" onmousedown="event.preventDefault()" onclick="toggleFormulaMode()">Режим формулы</button>
      <button class="tool-btn accent-tool hidden" id="formula-constructs-btn" onmousedown="event.preventDefault()" onclick="openConstructsModal()" title="Вставить скобки, систему или матрицу">{ [ ( Скобки / Блоки</button>
    `;
  },
  onMount() {
    const select = document.getElementById("font-select");
    if (select && typeof currentDocFont === "string") select.value = currentDocFont;
    if (typeof updateFormatToolbarState === "function") updateFormatToolbarState();
    if (typeof updateFormulaModeBtn === "function") updateFormulaModeBtn();
  }
};
