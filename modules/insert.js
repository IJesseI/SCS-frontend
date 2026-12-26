/* Модуль подблока «Вставка» — символы, фото, графики, интерактивная ось, листы */
window.SCSModules = window.SCSModules || {};

(function () {
  let axisState = {
    label: "x",
    min: -5,
    max: 5,
    showTicks: true,
    step: 1,
    points: [
      { id: "p1", x: -2, type: "open", top: "", bottom: "-2", left: "", right: "" },
      { id: "p2", x: 1, type: "filled", top: "A", bottom: "1", left: "", right: "" },
      { id: "p3", x: 3, type: "tick", top: "", bottom: "3", left: "", right: "" }
    ]
  };

  let axisDragPointId = null;

  const SVG_W = 560;
  const SVG_H = 148;
  const PAD_L = 36;
  const PAD_R = 44;
  const AXIS_Y = 74;

  function toSvgX(val) {
    const span = axisState.max - axisState.min || 1;
    return PAD_L + ((val - axisState.min) / span) * (SVG_W - PAD_L - PAD_R);
  }

  function fromSvgX(px) {
    const usable = SVG_W - PAD_L - PAD_R;
    const raw = axisState.min + ((px - PAD_L) / usable) * (axisState.max - axisState.min);
    return Math.round(raw * 100) / 100;
  }

  function fmtNum(v) {
    return Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
  }

  function buildAxisSvgString() {
    const xmin = axisState.min;
    const xmax = axisState.max > xmin ? axisState.max : xmin + 1;
    const step = axisState.step > 0 ? axisState.step : 1;

    let ticksSvg = "";
    if (axisState.showTicks) {
      const start = Math.ceil(xmin / step) * step;
      for (let v = start; v <= xmax + 1e-9; v += step) {
        const px = toSvgX(v);
        ticksSvg += `<line x1="${px}" y1="${AXIS_Y - 6}" x2="${px}" y2="${AXIS_Y + 6}" stroke="#64748b" stroke-width="1.4"/>`;
        ticksSvg += `<text x="${px}" y="${AXIS_Y + 20}" fill="#64748b" font-size="10" font-family="system-ui, sans-serif" text-anchor="middle">${fmtNum(v)}</text>`;
      }
    }

    let pointsSvg = "";
    for (const pt of axisState.points) {
      const px = toSvgX(pt.x);
      let marker = "";
      if (pt.type === "filled") {
        marker = `<circle cx="${px}" cy="${AXIS_Y}" r="5.5" fill="#6366f1" stroke="#c7d2fe" stroke-width="1.2"/>`;
      } else if (pt.type === "open") {
        marker = `<circle cx="${px}" cy="${AXIS_Y}" r="5.5" fill="#0b1220" stroke="#6366f1" stroke-width="2.2"/>`;
      } else {
        marker = `<line x1="${px}" y1="${AXIS_Y - 10}" x2="${px}" y2="${AXIS_Y + 10}" stroke="#f8fafc" stroke-width="2.2"/>`;
      }

      const labels = [];
      if (pt.top) {
        labels.push(`<text x="${px}" y="${AXIS_Y - 18}" fill="#f8fafc" font-size="13" font-family="Cambria Math, Georgia, serif" text-anchor="middle">${escapeHtml(pt.top)}</text>`);
      }
      if (pt.bottom) {
        labels.push(`<text x="${px}" y="${AXIS_Y + 38}" fill="#e2e8f0" font-size="13" font-family="Cambria Math, Georgia, serif" text-anchor="middle">${escapeHtml(pt.bottom)}</text>`);
      }
      if (pt.left) {
        labels.push(`<text x="${px - 10}" y="${AXIS_Y - 4}" fill="#cbd5e1" font-size="12" font-family="Cambria Math, Georgia, serif" text-anchor="end">${escapeHtml(pt.left)}</text>`);
      }
      if (pt.right) {
        labels.push(`<text x="${px + 10}" y="${AXIS_Y - 4}" fill="#cbd5e1" font-size="12" font-family="Cambria Math, Georgia, serif" text-anchor="start">${escapeHtml(pt.right)}</text>`);
      }

      pointsSvg += `<g class="axis-pt-group" data-pt-id="${pt.id}" style="cursor:ew-resize">${marker}${labels.join("")}</g>`;
    }

    const labelSvg = axisState.label
      ? `<text x="${SVG_W - 10}" y="${AXIS_Y - 10}" fill="#f8fafc" font-size="15" font-style="italic" font-family="Cambria Math, Georgia, serif" text-anchor="end">${escapeHtml(axisState.label)}</text>`
      : "";

    return `<svg id="axis-preview-svg" xmlns="http://www.w3.org/2000/svg" width="${SVG_W}" height="${SVG_H}" viewBox="0 0 ${SVG_W} ${SVG_H}" style="width:100%;height:auto;display:block;border:1px solid var(--border);background:#0b1220;cursor:crosshair;">
      <rect width="100%" height="100%" fill="#0b1220"/>
      <line x1="${PAD_L - 12}" y1="${AXIS_Y}" x2="${SVG_W - PAD_R + 16}" y2="${AXIS_Y}" stroke="#e2e8f0" stroke-width="2"/>
      <polygon points="${SVG_W - PAD_R + 22},${AXIS_Y} ${SVG_W - PAD_R + 10},${AXIS_Y - 5} ${SVG_W - PAD_R + 10},${AXIS_Y + 5}" fill="#e2e8f0"/>
      ${ticksSvg}
      ${pointsSvg}
      ${labelSvg}
    </svg>`;
  }

  function renderAxisPreviewOnly() {
    const wrap = document.getElementById("axis-preview-wrap");
    if (!wrap) return;
    wrap.innerHTML = buildAxisSvgString();

    const svg = document.getElementById("axis-preview-svg");
    if (!svg) return;

    svg.addEventListener("pointerdown", (e) => {
      const ptGroup = e.target.closest(".axis-pt-group");
      if (ptGroup) {
        axisDragPointId = ptGroup.dataset.ptId;
        e.stopPropagation();
        e.preventDefault();
        return;
      }

      const rect = svg.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
      const newX = fromSvgX(svgX);
      const clampedX = Math.max(axisState.min, Math.min(axisState.max, newX));
      window.addAxisPoint(clampedX);
    });
  }

  function renderAxisPointsList() {
    const listEl = document.getElementById("axis-points-list");
    if (!listEl) return;

    if (!axisState.points.length) {
      listEl.innerHTML = `<div class="empty-state">Нет точек. Кликни прямо по оси слева или нажми «+ Точка».</div>`;
      return;
    }

    listEl.innerHTML = axisState.points.map((pt, idx) => `
      <div class="axis-pt-card" data-id="${pt.id}">
        <div class="axis-pt-top-row">
          <span class="axis-pt-badge">#${idx + 1}</span>
          <label class="axis-mini-field">x:
            <input type="number" step="0.1" value="${pt.x}" onchange="updateAxisPoint('${pt.id}', 'x', parseFloat(this.value))" />
          </label>
          <select class="font-select axis-type-select" onchange="updateAxisPoint('${pt.id}', 'type', this.value)">
            <option value="filled" ${pt.type === "filled" ? "selected" : ""}>● Кружок</option>
            <option value="open" ${pt.type === "open" ? "selected" : ""}>○ Выколотый</option>
            <option value="tick" ${pt.type === "tick" ? "selected" : ""}>| Чёрточка</option>
          </select>
          <button type="button" class="formula-delete-btn" onclick="removeAxisPoint('${pt.id}')" title="Удалить точку">&times;</button>
        </div>
        <div class="axis-pt-labels-grid">
          <input type="text" placeholder="Над осью" value="${escapeHtml(pt.top)}" oninput="updateAxisPoint('${pt.id}', 'top', this.value)" />
          <input type="text" placeholder="Под осью" value="${escapeHtml(pt.bottom)}" oninput="updateAxisPoint('${pt.id}', 'bottom', this.value)" />
          <input type="text" placeholder="Слева" value="${escapeHtml(pt.left)}" oninput="updateAxisPoint('${pt.id}', 'left', this.value)" />
          <input type="text" placeholder="Справа" value="${escapeHtml(pt.right)}" oninput="updateAxisPoint('${pt.id}', 'right', this.value)" />
        </div>
      </div>
    `).join("");
  }

  document.addEventListener("pointermove", (e) => {
    if (!axisDragPointId) return;
    const svg = document.getElementById("axis-preview-svg");
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const newX = Math.max(axisState.min, Math.min(axisState.max, fromSvgX(svgX)));
    const pt = axisState.points.find(p => p.id === axisDragPointId);
    if (pt) {
      pt.x = newX;
      renderAxisPreviewOnly();
    }
  });

  document.addEventListener("pointerup", () => {
    if (axisDragPointId) {
      axisDragPointId = null;
      renderAxisPointsList();
    }
  });

  window.openAxisModal = function () {
    saveSelection();
    const modal = document.getElementById("axis-modal");
    if (!modal) return showToast("Добавьте #axis-modal в editor.html");

    const labelEl = document.getElementById("axis-label-input");
    const minEl = document.getElementById("axis-min-input");
    const maxEl = document.getElementById("axis-max-input");
    const ticksEl = document.getElementById("axis-show-ticks");
    const stepEl = document.getElementById("axis-step-input");

    if (labelEl) labelEl.value = axisState.label;
    if (minEl) minEl.value = axisState.min;
    if (maxEl) maxEl.value = axisState.max;
    if (ticksEl) ticksEl.checked = axisState.showTicks;
    if (stepEl) {
      stepEl.value = axisState.step;
      stepEl.disabled = !axisState.showTicks;
    }

    renderAxisPreviewOnly();
    renderAxisPointsList();
    modal.classList.remove("hidden");
  };

  window.syncAxisSettings = function () {
    const labelEl = document.getElementById("axis-label-input");
    const minEl = document.getElementById("axis-min-input");
    const maxEl = document.getElementById("axis-max-input");
    const ticksEl = document.getElementById("axis-show-ticks");
    const stepEl = document.getElementById("axis-step-input");

    axisState.label = (labelEl?.value ?? "").trim();
    const minV = parseFloat(minEl?.value);
    const maxV = parseFloat(maxEl?.value);
    axisState.min = Number.isFinite(minV) ? minV : -5;
    axisState.max = Number.isFinite(maxV) && maxV > axisState.min ? maxV : axisState.min + 1;
    axisState.showTicks = Boolean(ticksEl?.checked);
    const stepV = parseFloat(stepEl?.value);
    axisState.step = Number.isFinite(stepV) && stepV > 0 ? stepV : 1;

    if (stepEl) stepEl.disabled = !axisState.showTicks;
    renderAxisPreviewOnly();
  };

  window.addAxisPoint = function (xVal) {
    const val = Number.isFinite(xVal)
      ? xVal
      : Math.round(((axisState.min + axisState.max) / 2) * 100) / 100;
    axisState.points.push({
      id: "pt_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      x: val,
      type: "filled",
      top: "",
      bottom: fmtNum(val),
      left: "",
      right: ""
    });
    renderAxisPreviewOnly();
    renderAxisPointsList();
  };

  window.updateAxisPoint = function (id, field, value) {
    const pt = axisState.points.find(p => p.id === id);
    if (!pt) return;
    if (field === "x") {
      pt.x = Number.isFinite(value) ? value : 0;
    } else {
      pt[field] = value;
    }
    renderAxisPreviewOnly();
  };

  window.removeAxisPoint = function (id) {
    axisState.points = axisState.points.filter(p => p.id !== id);
    renderAxisPreviewOnly();
    renderAxisPointsList();
  };

  window.clearAxisPoints = function () {
    axisState.points = [];
    renderAxisPreviewOnly();
    renderAxisPointsList();
  };

  window.insertAxisFromModal = function () {
    const svgRaw = buildAxisSvgString()
      .replace(/\s+id="axis-preview-svg"/, "")
      .replace(/cursor:crosshair;/g, "")
      .replace(/cursor:ew-resize/g, "");
    const dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgRaw);
    closeModal("axis-modal");
    if (activeTabId !== "document") switchTab("document");
    insertNodeAtCursor(buildResizableImage(dataUrl, `Ось ${axisState.label || ""}`.trim(), 520));
    updateStats();
    saveDocumentDraft(true);
    showToast("Числовая ось вставлена на лист");
  };

  window.insertAxisBlock = window.openAxisModal;
})();

window.SCSModules.insert = {
  id: "insert",
  title: "Вставка",
  render() {
    return `
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openSymbolsModal()">Ω Символ / Буква</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openConstructsModal()">{ [ ( Матрица / Система</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="triggerImageInsert()">▣ Фото (JPEG)</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openGraphModal()">ƒ(x) График / GeoGebra</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="openAxisModal()">—●— Ось</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="insertNewSheet()">⊞ Новый лист</button>
    `;
  }
};
