/* Модуль подблока «Калькулятор» — чистая типографика без стикеров */
window.SCSModules = window.SCSModules || {};

window.SCSModules.calc = {
  id: "calc",
  title: "Калькулятор",
  render() {
    return `
      <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="toggleCalc(true)"
        data-tip-title="Открыть инженерный калькулятор"
        data-tip-desc="Плавающее окно калькулятора с безопасным вычислением тригонометрии, степеней, факториалов и живым LaTeX-предпросмотром.">Открыть калькулятор</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="toggleCalc(false)"
        data-tip-title="Скрыть окно калькулятора"
        data-tip-desc="Сворачивает плавающее окно калькулятора (введённое выражение сохраняется).">Скрыть окно</button>
      <span class="ribbon-sep"></span>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="calcInsertToDoc()"
        data-tip-title="Вставить вычисление на лист"
        data-tip-desc="Преобразует текущее выражение из калькулятора в формулу LaTeX и вставляет её на место курсора.">Вставить на лист</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="calcAddToPreset()"
        data-tip-title="Сохранить выражение в пресет"
        data-tip-desc="Добавляет текущую формулу из калькулятора в активный набор пресетов в правой панели.">В пресет</button>
    `;
  }
};
