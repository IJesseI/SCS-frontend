/* Модуль подблока «Таблицы» — конструктор, импорт Excel (.xlsx/.csv/.tsv), границы и параметры активного блока */
window.SCSModules = window.SCSModules || {};

(function (global) {
  function parseDelimitedText(raw) {
    const text = String(raw || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!text) return [];
    const lines = text.split("\n");
    // Определяем разделитель: табуляция (вставка из Excel / TSV), точка с запятой (русский CSV) или запятая
    const first = lines[0] || "";
    let delim = "\t";
    if (!first.includes("\t")) {
      const semiCount = (first.match(/;/g) || []).length;
      const commaCount = (first.match(/,/g) || []).length;
      delim = semiCount >= commaCount && semiCount > 0 ? ";" : ",";
    }

    const rows = [];
    for (const line of lines) {
      if (delim === "\t") {
        rows.push(line.split("\t").map(c => c.trim()));
        continue;
      }
      const cells = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
          if (ch === '"' && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = false;
          } else {
            cur += ch;
          }
        } else {
          if (ch === '"') {
            inQuotes = true;
          } else if (ch === delim) {
            cells.push(cur.trim());
            cur = "";
          } else {
            cur += ch;
          }
        }
      }
      cells.push(cur.trim());
      rows.push(cells);
    }

    const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
    return rows.map(r => {
      while (r.length < maxCols) r.push("");
      return r;
    });
  }

  async function inflateRawBytes(compressed) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("Ваш браузер не поддерживает распаковку .xlsx — сохраните файл как .csv или скопируйте ячейки (Ctrl+C -> Ctrl+V)");
    }
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(compressed);
    writer.close();
    const out = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(out);
  }

  async function unzipEntries(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    const len = bytes.length;
    // Ищем End of Central Directory (EOCD: 0x06054b50)
    let eocdOffset = -1;
    for (let i = len - 22; i >= Math.max(0, len - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) throw new Error("Файл не является корректным архивом .xlsx");

    const cdCount = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const decoder = new TextDecoder("utf-8");
    const files = new Map();

    for (let i = 0; i < cdCount; i++) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOffset + 10, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localHeaderOffset = view.getUint32(cdOffset + 42, true);
      const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;

      if (
        name === "xl/sharedStrings.xml" ||
        /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)
      ) {
        const lNameLen = view.getUint16(localHeaderOffset + 26, true);
        const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
        const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
        const slice = bytes.subarray(dataStart, dataStart + compSize);
        let rawBytes;
        if (method === 0) rawBytes = slice;
        else if (method === 8) rawBytes = await inflateRawBytes(slice);
        else continue;
        files.set(name, decoder.decode(rawBytes));
      }
    }
    return files;
  }

  function colLettersToIndex(letters) {
    let idx = 0;
    for (let i = 0; i < letters.length; i++) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return Math.max(0, idx - 1);
  }

  async function parseXlsxFile(file) {
    const buf = await file.arrayBuffer();
    const files = await unzipEntries(buf);
    const parser = new DOMParser();

    const sharedStrings = [];
    if (files.has("xl/sharedStrings.xml")) {
      const ssDoc = parser.parseFromString(files.get("xl/sharedStrings.xml"), "application/xml");
      Array.from(ssDoc.getElementsByTagName("si")).forEach(si => {
        const ts = Array.from(si.getElementsByTagName("t")).map(t => t.textContent || "").join("");
        sharedStrings.push(ts);
      });
    }

    const sheetKey = files.has("xl/worksheets/sheet1.xml")
      ? "xl/worksheets/sheet1.xml"
      : Array.from(files.keys()).find(k => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));

    if (!sheetKey) throw new Error("Не найден лист таблицы внутри .xlsx файла");

    const sheetDoc = parser.parseFromString(files.get(sheetKey), "application/xml");
    const rowEls = Array.from(sheetDoc.getElementsByTagName("row"));
    const grid = [];
    let maxCols = 0;

    for (const rowEl of rowEls) {
      const rowData = [];
      const cells = Array.from(rowEl.getElementsByTagName("c"));
      for (const c of cells) {
        const ref = c.getAttribute("r") || "";
        const m = ref.match(/^([A-Z]+)\d+$/i);
        const colIdx = m ? colLettersToIndex(m[1].toUpperCase()) : rowData.length;
        const type = c.getAttribute("t") || "";
        let val = "";
        if (type === "s") {
          const vEl = c.getElementsByTagName("v")[0];
          const si = vEl ? parseInt(vEl.textContent || "0", 10) : -1;
          val = sharedStrings[si] ?? "";
        } else if (type === "inlineStr") {
          val = Array.from(c.getElementsByTagName("t")).map(t => t.textContent || "").join("");
        } else {
          const vEl = c.getElementsByTagName("v")[0];
          val = vEl ? (vEl.textContent || "") : "";
        }
        rowData[colIdx] = val;
        if (colIdx + 1 > maxCols) maxCols = colIdx + 1;
      }
      grid.push(rowData);
    }

    return grid.map(r => {
      const out = [];
      for (let i = 0; i < maxCols; i++) out.push(r[i] != null ? String(r[i]) : "");
      return out;
    });
  }

  global.parseTabularText = parseDelimitedText;
  global.parseExcelOrCsvFile = async function (file) {
    if (!file) return [];
    if (/\.xlsx$/i.test(file.name)) {
      return parseXlsxFile(file);
    }
    const text = await file.text();
    return parseDelimitedText(text);
  };
})(window);

window.SCSModules.tables = {
  id: "tables",
  title: "Таблицы",
  render() {
    const active = Boolean(window.activeTableWrap && document.body.contains(window.activeTableWrap));
    const wrap = active ? window.activeTableWrap : null;
    const hasHeader = active ? Boolean(wrap.querySelector("thead")) : false;
    const hasTitle = active ? Boolean(wrap.querySelector(".doc-table-title")) && wrap.dataset.noTitle !== "1" : false;
    const isStriped = active ? wrap.classList.contains("is-striped") : false;
    const isCompact = active ? wrap.classList.contains("is-compact") : false;

    const borderScope = active ? (wrap.dataset.borderScope || (wrap.classList.contains("is-borderless") ? "horizontal" : "all")) : "all";
    const borderStyle = active ? (wrap.style.getPropertyValue("--tbl-border-style").trim() || "solid") : "solid";
    const borderWidth = active ? (parseInt(wrap.style.getPropertyValue("--tbl-border-width"), 10) || 1) : 1;
    const borderColor = active ? (wrap.style.getPropertyValue("--tbl-border-color").trim() || "#475569") : "#475569";

    const activeControls = active
      ? `
        <span class="ribbon-sep"></span>
        <span class="ribbon-badge">Активна таблица:</span>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('add-row')">+ Строка</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('del-row')">− Строка</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('add-col')">+ Столбец</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('del-col')">− Столбец</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="mergeSelectedTableCells()" title="Объединить выделенные через Shift+Клик ячейки">⊞ Объединить</button>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="splitActiveTableCell()" title="Разбить объединённую ячейку">⊟ Разбить</button>
        <label class="color-tool-wrap" title="Заливка активной / выделенных ячеек">
          <span>▨</span>
          <input type="color" value="#1e293b" oninput="applyActiveCellFill(this.value)" />
        </label>
        <select class="font-select" title="Вертикальное выравнивание в ячейке" onchange="if(this.value) applyActiveCellVAlign(this.value)">
          <option value="">Выравн.↕</option>
          <option value="top">По верху</option>
          <option value="middle">По центру</option>
          <option value="bottom">По низу</option>
        </select>
        <button class="tool-btn ${hasHeader ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableHeader()">Заголовок</button>
        <button class="tool-btn ${hasTitle ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableTitle()">Название</button>
        <button class="tool-btn ${isStriped ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableStyle('is-striped')">Полосы</button>
        <button class="tool-btn ${isCompact ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableStyle('is-compact')">Компактно</button>
        <span class="ribbon-sep"></span>
        <label class="ribbon-field" title="Какие границы отображать">
          <span class="ribbon-hint">Границы:</span>
          <select class="font-select" onchange="updateActiveTableBorder('scope', this.value)">
            <option value="all" ${borderScope === "all" ? "selected" : ""}>Все</option>
            <option value="outer" ${borderScope === "outer" ? "selected" : ""}>Только внешние</option>
            <option value="horizontal" ${borderScope === "horizontal" ? "selected" : ""}>Горизонтальные</option>
            <option value="none" ${borderScope === "none" ? "selected" : ""}>Без границ</option>
          </select>
        </label>
        <select class="font-select" title="Стиль линий границ" onchange="updateActiveTableBorder('style', this.value)">
          <option value="solid" ${borderStyle === "solid" ? "selected" : ""}>Сплошная</option>
          <option value="dashed" ${borderStyle === "dashed" ? "selected" : ""}>Пунктир</option>
          <option value="dotted" ${borderStyle === "dotted" ? "selected" : ""}>Точки</option>
          <option value="double" ${borderStyle === "double" ? "selected" : ""}>Двойная</option>
        </select>
        <select class="font-select size-select" title="Толщина границ" onchange="updateActiveTableBorder('width', this.value)">
          <option value="1" ${borderWidth === 1 ? "selected" : ""}>1 px</option>
          <option value="2" ${borderWidth === 2 ? "selected" : ""}>2 px</option>
          <option value="3" ${borderWidth === 3 ? "selected" : ""}>3 px</option>
        </select>
        <label class="color-tool-wrap" title="Цвет границ таблицы">
          <span>▦</span>
          <input type="color" value="${borderColor}" oninput="updateActiveTableBorder('color', this.value)" />
        </label>
        <span class="ribbon-sep"></span>
        <button class="tool-btn" onmousedown="event.preventDefault()" onclick="resetActiveTableSizes()">Сбросить размеры</button>
        <button class="tool-btn danger-inline" onmousedown="event.preventDefault()" onclick="tableActionActive('del-tbl')">Удалить таблицу</button>
      `
      : `<span class="ribbon-hint">Кликните внутрь любой таблицы на листе, чтобы редактировать её границы, строки и столбцы</span>`;

    return `
      <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="openTableModal()">▦ Создать / Импорт Excel</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(2, 2)">2×2</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(3, 3)">3×3</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(4, 3)">4×3</button>
      ${activeControls}
    `;
  }
};
