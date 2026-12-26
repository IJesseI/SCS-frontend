/* Модуль подблока «Калькулятор» */
window.SCSModules = window.SCSModules || {};

window.SCSModules.calc = {
  id: "calc",
  title: "Калькулятор",
  render() {
    return `
      <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="toggleCalc(true)">∑= Открыть инженерный калькулятор</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="toggleCalc(false)">Скрыть окно</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="calcInsertToDoc()">Вставить выражение на лист</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="calcAddToPreset()">Добавить выражение в пресет</button>
    `;
  }
};
