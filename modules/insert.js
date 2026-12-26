/* Модуль подблока «Вставка» — символы, фото, графики, ось, листы */
window.SCSModules = window.SCSModules || {};

window.insertAxisBlock = function () {
  saveSelection();
  if (activeTabId !== "document") switchTab("document");

  const label = (prompt("Подпись оси (например, x, t или L):", "x") || "x").trim();
  const minVal = parseFloat(prompt("Минимум:", "-5"));
  const maxVal = parseFloat(prompt("Максимум:", "5"));
  const stepVal = parseFloat(prompt("Шаг делений:", "1"));

  const xmin = Number.isFinite(minVal) ? minVal : -5;
  const xmax = Number.isFinite(maxVal) && maxVal > xmin ? maxVal : xmin + 10;
  const step = Number.isFinite(stepVal) && stepVal > 0 ? stepVal : 1;

  const w = 520;
  const h = 84;
  const padL = 28;
  const padR = 36;
  const y = 42;
  const toX = (v) => padL + ((v - xmin) / (xmax - xmin)) * (w - padL - padR);

  let ticks = "";
  const start = Math.ceil(xmin / step) * step;
  for (let v = start; v <= xmax + 1e-9; v += step) {
    const px = toX(v);
    const valStr = Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
    ticks += `<line x1="${px}" y1="${y - 6}" x2="${px}" y2="${y + 6}" stroke="#94a3b8" stroke-width="1.5"/>`;
    ticks += `<text x="${px}" y="${y + 22}" fill="#cbd5e1" font-size="11" font-family="system-ui, sans-serif" text-anchor="middle">${valStr}</text>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="100%" height="100%" fill="#0b1220"/>
    <line x1="${padL - 8}" y1="${y}" x2="${w - padR + 12}" y2="${y}" stroke="#e2e8f0" stroke-width="2"/>
    <polygon points="${w - padR + 18},${y} ${w - padR + 8},${y - 5} ${w - padR + 8},${y + 5}" fill="#e2e8f0"/>
    ${ticks}
    <text x="${w - 10}" y="${y - 8}" fill="#f8fafc" font-size="14" font-style="italic" font-family="Cambria Math, Georgia, serif" text-anchor="end">${escapeHtml(label)}</text>
  </svg>`;

  const dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  insertNodeAtCursor(buildResizableImage(dataUrl, `Ось ${label}`, 480));
  updateStats();
  saveDocumentDraft(true);
  showToast("Числовая ось вставлена");
};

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
