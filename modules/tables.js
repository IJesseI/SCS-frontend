/* Модуль подблока «Таблицы» — создание, название, растягивание и параметры активного блока */
window.SCSModules = window.SCSModules || {};

window.SCSModules.tables = {
  id: "tables",
  title: "Таблицы",
  render() {
    const active = Boolean(window.activeTableWrap && document.body.contains(window.activeTableWrap));
    const hasHeader = active ? Boolean(window.activeTableWrap.querySelector("thead")) : false;
    const isStriped = active ? window.activeTableWrap.classList.contains("is-striped") : false;
    const isBorderless = active ? window.activeTableWrap.classList.contains("is-borderless") : false;
    const isCompact = active ? window.activeTableWrap.classList.contains("is-compact") : false;

    const activeControls = active
      ? `
        <span class="ribbon-sep"></span>
        <span class="ribbon-badge">Активна таблица:</span>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('add-row')">+ Строка</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('del-row')">− Строка</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('add-col')">+ Столбец</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('del-col')">− Столбец</button>
        <button class="tool-btn ${hasHeader ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableHeader()">Заголовок</button>
        <button class="tool-btn ${isStriped ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableStyle('is-striped')">Полосы</button>
        <button class="tool-btn ${isBorderless ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableStyle('is-borderless')">Без рамок</button>
        <button class="tool-btn ${isCompact ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableStyle('is-compact')">Компактно</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="resetActiveTableSizes()">Сбросить размеры</button>
        <button class="tool-btn danger-inline" onmousedown="event.preventDefault()" onclick="tableActionActive('del-tbl')">Удалить таблицу</button>
      `
      : `<span class="ribbon-hint">Кликните внутрь любой таблицы на листе, чтобы менять её параметры и тянуть границы строк/столбцов</span>`;

    return `
      <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="openTableModal()">▦ Создать таблицу</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(2, 2)">2×2</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(3, 3)">3×3</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(4, 3)">4×3</button>
      ${activeControls}
    `;
  }
};
