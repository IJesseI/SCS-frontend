/* Модуль подблока «Таблицы» */
window.SCSModules = window.SCSModules || {};

window.SCSModules.tables = {
  id: "tables",
  title: "Таблицы",
  render() {
    return `
      <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="openTableModal()">▦ Вставить таблицу (выбрать размер)</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(2, 2)">2×2</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(3, 3)">3×3</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(4, 3)">4×3</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(5, 4)">5×4</button>
      <span class="ribbon-hint">Кликните по таблице на листе, чтобы добавлять/удалять строки и столбцы</span>
    `;
  }
};
