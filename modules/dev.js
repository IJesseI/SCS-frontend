/* Модуль подблока «Режим разработчика» — макет, сброс, очистка */
window.SCSModules = window.SCSModules || {};

window.SCSModules.dev = {
  id: "dev",
  title: "Режим разработчика",
  render() {
    return `
      <button class="tool-btn accent-tool" id="btn-layout-mode" onclick="toggleLayoutEditMode()">◫ Режим макета (тянуть панели)</button>
      <button class="tool-btn" onclick="resetWorkspaceLayout()">↺ Сбросить ширину панелей</button>
      <button class="tool-btn" onclick="togglePanelVisibility('ai')">Показать / скрыть AI</button>
      <button class="tool-btn" onclick="togglePanelVisibility('presets')">Показать / скрыть пресеты</button>
      <button class="tool-btn danger-inline" onclick="clearDocument()">⌫ Очистить текущий лист</button>
    `;
  },
  onMount() {
    const btn = document.getElementById("btn-layout-mode");
    if (btn) btn.classList.toggle("active", Boolean(layoutEditMode));
  }
};
