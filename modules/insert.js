/* Модуль подблока «Вставка» — символы, фото, графики, листы */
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
```[cite: 9]

---

### 2. Файл `editor.css` (стили для оси, точек, чёрточек и блоков между ними)

В **самый конец** файла `editor.css` добавь этот блок:

```css
/* === Интерактивная ось с точками, чёрточками и блоками текста === */
.doc-axis-wrap {
  margin: 22px 0;
  padding: 12px 14px 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  position: relative;
  user-select: none;
}
.doc-axis-wrap:hover { border-color: var(--accent); }

.doc-axis-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}
.doc-axis-tools button {
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}
.doc-axis-tools button:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent-text);
}
.doc-axis-tools button.danger:hover {
  border-color: var(--danger);
  color: var(--danger);
  background: var(--danger-soft);
}

.doc-axis-canvas {
  position: relative;
  min-height: 156px;
  padding: 58px 28px 66px 14px;
  display: flex;
  align-items: center;
}

.doc-axis-line {
  position: relative;
  width: 100%;
  height: 2px;
  background: var(--text);
}

.doc-axis-arrow {
  position: absolute;
  right: -2px;
  top: 50%;
  transform: translateY(-50%);
  width: 0;
  height: 0;
  border-top: 6px solid transparent;
  border-bottom: 6px solid transparent;
  border-left: 10px solid var(--text);
}

.doc-axis-label {
  position: absolute;
  right: -18px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 15px;
  font-style: italic;
  color: var(--text);
  outline: none;
  min-width: 14px;
  text-align: center;
  user-select: text;
}
.doc-axis-label:focus { border-bottom: 1px dashed var(--accent); }

/* Точка / чёрточка на оси */
.doc-axis-point {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  z-index: 4;
  cursor: ew-resize;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.doc-axis-marker {
  width: 12px;
  height: 12px;
  background: var(--accent);
  border: 2px solid var(--surface);
  transition: transform 0.1s;
}
.doc-axis-point.is-dot .doc-axis-marker {
  border-radius: 50% !important;
}
.doc-axis-point.is-tick .doc-axis-marker {
  width: 3px;
  height: 18px;
  background: var(--accent);
  border: none;
  border-radius: 0 !important;
}
.doc-axis-point:hover .doc-axis-marker {
  transform: scale(1.25);
}

.doc-axis-pt-label {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
  background: var(--surface);
  padding: 1px 4px;
  border: 1px solid transparent;
  outline: none;
  white-space: nowrap;
  user-select: text;
  cursor: text;
}
.doc-axis-pt-label:focus {
  border-color: var(--accent);
  background: var(--bg);
}

.doc-axis-pt-del {
  position: absolute;
  top: -20px;
  left: 50%;
  transform: translateX(-50%);
  width: 16px;
  height: 16px;
  font-size: 11px;
  line-height: 1;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text-muted);
  cursor: pointer;
  opacity: 0;
  padding: 0;
}
.doc-axis-point:hover .doc-axis-pt-del { opacity: 1; }
.doc-axis-pt-del:hover {
  background: var(--danger);
  border-color: var(--danger);
  color: #ffffff;
}

/* Блоки для текста между точками (над и под осью) */
.doc-axis-interval {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 3px 6px;
  font-size: 12px;
  color: var(--text);
  background: rgba(99, 102, 241, 0.08);
  border: 1px dashed var(--border);
  outline: none;
  text-align: center;
  word-wrap: break-word;
  overflow-wrap: anywhere;
  min-height: 24px;
  user-select: text;
  cursor: text;
  z-index: 2;
}
.doc-axis-interval.pos-top {
  bottom: calc(50% + 14px);
}
.doc-axis-interval.pos-bottom {
  top: calc(50% + 36px);
}
.doc-axis-interval:focus {
  border-style: solid;
  border-color: var(--accent);
  background: var(--bg);
  z-index: 5;
}
.doc-axis-interval:empty::before {
  content: attr(data-placeholder);
  color: var(--text-muted);
  font-size: 11px;
}
    `;
  }
};
