/* Модуль подблока «Вставка» — символы, фото, графики, ось, листы */
window.SCSModules = window.SCSModules || {};

window.SCSModules.insert = {
  id: "insert",
  title: "Вставка",
  render() {
    return `
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openSymbolsModal()">Ω Символ / Буква</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openConstructsModal()">{ [ ( Матрица / Система</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="triggerImageInsert()">▣ Фото (JPEG)</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openGraphModal()">ƒ(x) График / GeoGebra</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertAxisBlock()">—●— Ось</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertNewSheet()">⊞ Новый лист</button>
    `;
  }
};
```[cite: 9]
