/* Модуль подблока «Вставка» — символы, фото, графики, листы, ось */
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
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertNewSheet()">⊞ Новый лист</button>
      <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="insertAxisBlock()">—●— Ось</button>
    `;
  }
};
```[cite: 9]

А CSS-блок для оси (`.doc-axis-wrap` и всё, что ниже него) нужно положить в конец файла **`editor.css`**, а не в `insert.js`. После этого сохрани оба файла и сделай **Ctrl + Shift + R** (или пересобери контейнер в Docker)[cite: 1].
