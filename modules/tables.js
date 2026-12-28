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
        <span class="ribbon-badge">Таблица:</span>

        <div class="ribbon-group-wrap">
          <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
            onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
            data-tip-title="Строки, столбцы и ячейки"
            data-tip-desc="Добавление/удаление строк и столбцов, объединение выделенных через Shift+Клик ячеек, разбиение и сброс размеров.">
            ⊞ Строки и ячейки <span class="rg-chev">▾</span>
          </button>
          <div class="ribbon-subgroup-popover">
            <div class="ribbon-sub-title">Структура таблицы</div>
            <div class="ribbon-sub-row">
              <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('add-row')"
                data-tip-title="Добавить строку" data-tip-key="Tab в конце"
                data-tip-desc="Добавляет новую строку в конец активной таблицы.">+ Строка</button>
              <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('del-row')"
                data-tip-title="Удалить строку"
                data-tip-desc="Удаляет последнюю строку активной таблицы.">− Строка</button>
              <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('add-col')"
                data-tip-title="Добавить столбец"
                data-tip-desc="Добавляет новый столбец справа к активной таблице.">+ Столбец</button>
              <button class="tool-btn" onmousedown="event.preventDefault()" onclick="tableActionActive('del-col')"
                data-tip-title="Удалить столбец"
                data-tip-desc="Удаляет крайний правый столбец таблицы.">− Столбец</button>
            </div>
            <div class="ribbon-sub-title">Объединение и размеры</div>
            <div class="ribbon-sub-row">
              <button class="tool-btn" onmousedown="event.preventDefault()" onclick="mergeSelectedTableCells()"
                data-tip-title="Объединить ячейки (Merge)" data-tip-key="Shift+Клик"
                data-tip-desc="Выделите диапазон ячеек с зажатым Shift, затем нажмите сюда, чтобы слить их в одну.">⊞ Объединить</button>
              <button class="tool-btn" onmousedown="event.preventDefault()" onclick="splitActiveTableCell()"
                data-tip-title="Разбить ячейку (Split)"
                data-tip-desc="Разъединяет ранее объединённую ячейку обратно на отдельные ячейки.">⊟ Разбить</button>
              <button class="tool-btn" onmousedown="event.preventDefault()" onclick="resetActiveTableSizes()"
                data-tip-title="Сбросить ширину и высоту"
                data-tip-desc="Возвращает всем столбцам и строкам таблицы равномерные размеры по умолчанию.">↺ Сбросить размеры</button>
            </div>
          </div>
        </div>

        <div class="ribbon-group-wrap">
          <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
            onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
            data-tip-title="Оформление таблицы и ячейки"
            data-tip-desc="Строка заголовков, название таблицы, чередование полос, компактный вид, заливка и вертикальное выравнивание ячеек.">
            🎨 Оформление <span class="rg-chev">▾</span>
          </button>
          <div class="ribbon-subgroup-popover">
            <div class="ribbon-sub-title">Отображение таблицы</div>
            <div class="ribbon-sub-row">
              <button class="tool-btn ${hasHeader ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableHeader()"
                data-tip-title="Строка заголовков"
                data-tip-desc="Включает или скрывает верхнюю шапку таблицы (thead).">Заголовок</button>
              <button class="tool-btn ${hasTitle ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableTitle()"
                data-tip-title="Название таблицы"
                data-tip-desc="Показывает или полностью убирает подпись «Название таблицы…» сверху.">Название</button>
              <button class="tool-btn ${isStriped ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableStyle('is-striped')"
                data-tip-title="Чередование полос"
                data-tip-desc="Подсвечивает чётные строки для удобного чтения широких таблиц.">Полосы</button>
              <button class="tool-btn ${isCompact ? "active" : ""}" onmousedown="event.preventDefault()" onclick="toggleActiveTableStyle('is-compact')"
                data-tip-title="Компактный режим"
                data-tip-desc="Уменьшает внутренние отступы и шрифт ячеек, чтобы поместить больше данных на лист.">Компактно</button>
            </div>
            <div class="ribbon-sub-title">Заливка и выравнивание в ячейке</div>
            <div class="ribbon-sub-row">
              <label class="color-tool-wrap"
                data-tip-title="Заливка ячейки"
                data-tip-desc="Задаёт цвет фона активной ячейки или выделенного через Shift+Клик диапазона.">
                <span>▨</span>
                <input type="color" value="#1e293b" oninput="applyActiveCellFill(this.value)" />
              </label>
              <select class="font-select"
                data-tip-title="Вертикальное выравнивание"
                data-tip-desc="Выравнивает текст в ячейке по верхнему краю, по центру или по нижнему краю."
                onchange="if(this.value) applyActiveCellVAlign(this.value)">
                <option value="">Выравнивание ↕</option>
                <option value="top">По верху</option>
                <option value="middle">По центру</option>
                <option value="bottom">По низу</option>
              </select>
            </div>
          </div>
        </div>

        <div class="ribbon-group-wrap">
          <button type="button" class="tool-btn ribbon-group-btn" aria-expanded="false"
            onmousedown="event.preventDefault()" onclick="toggleRibbonGroup(this, event)"
            data-tip-title="Границы таблицы"
            data-tip-desc="Настройка области границ (все, внешние, горизонтальные, без границ), стиля линий, толщины и цвета.">
            ▦ Границы <span class="rg-chev">▾</span>
          </button>
          <div class="ribbon-subgroup-popover">
            <div class="ribbon-sub-title">Параметры линий и рамки</div>
            <div class="ribbon-sub-row">
              <select class="font-select"
                data-tip-title="Область границ"
                data-tip-desc="Какие линии рисовать: полная сетка, только внешняя рамка, только горизонтальные или без границ."
                onchange="updateActiveTableBorder('scope', this.value)">
                <option value="all" ${borderScope === "all" ? "selected" : ""}>Все границы</option>
                <option value="outer" ${borderScope === "outer" ? "selected" : ""}>Только внешние</option>
                <option value="horizontal" ${borderScope === "horizontal" ? "selected" : ""}>Горизонтальные</option>
                <option value="none" ${borderScope === "none" ? "selected" : ""}>Без границ</option>
              </select>
              <select class="font-select"
                data-tip-title="Стиль линий"
                data-tip-desc="Тип обводки ячеек: сплошная, пунктир, точки или двойная линия."
                onchange="updateActiveTableBorder('style', this.value)">
                <option value="solid" ${borderStyle === "solid" ? "selected" : ""}>Сплошная</option>
                <option value="dashed" ${borderStyle === "dashed" ? "selected" : ""}>Пунктир</option>
                <option value="dotted" ${borderStyle === "dotted" ? "selected" : ""}>Точки</option>
                <option value="double" ${borderStyle === "double" ? "selected" : ""}>Двойная</option>
              </select>
              <select class="font-select size-select"
                data-tip-title="Толщина границ"
                data-tip-desc="Толщина линий сетки таблицы в пикселях (1–3 px)."
                onchange="updateActiveTableBorder('width', this.value)">
                <option value="1" ${borderWidth === 1 ? "selected" : ""}>1 px</option>
                <option value="2" ${borderWidth === 2 ? "selected" : ""}>2 px</option>
                <option value="3" ${borderWidth === 3 ? "selected" : ""}>3 px</option>
              </select>
              <label class="color-tool-wrap"
                data-tip-title="Цвет границ"
                data-tip-desc="Задаёт цвет линий активной таблицы.">
                <span>▦</span>
                <input type="color" value="${borderColor}" oninput="updateActiveTableBorder('color', this.value)" />
              </label>
            </div>
          </div>
        </div>

        <button class="tool-btn danger-inline" onmousedown="event.preventDefault()" onclick="tableActionActive('del-tbl')"
          data-tip-title="Удалить таблицу"
          data-tip-desc="Удаляет активную таблицу с листа (можно вернуть через Ctrl+Z).">✕ Удалить</button>
      `
      : `<span class="ribbon-hint">Кликните внутрь любой таблицы на листе, чтобы открыть группы её настроек</span>`;

    return `
      <button class="tool-btn accent-tool" onmousedown="event.preventDefault()" onclick="openTableModal()"
        data-tip-title="Конструктор таблиц и импорт Excel"
        data-tip-desc="Открывает окно создания таблицы с заполнением ячеек, настройкой границ, отключением названия и импортом .xlsx/.csv/буфера Excel.">▦ Создать / Импорт Excel</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(2, 2)"
        data-tip-title="Быстрый шаблон 2×2"
        data-tip-desc="Открывает конструктор таблицы, сразу предзаполненный на 2 строки и 2 столбца.">2×2</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(3, 3)"
        data-tip-title="Быстрый шаблон 3×3"
        data-tip-desc="Открывает конструктор таблицы, сразу предзаполненный на 3 строки и 3 столбца.">3×3</button>
      <button class="tool-btn" onmousedown="event.preventDefault()" onclick="quickInsertTable(4, 3)"
        data-tip-title="Быстрый шаблон 4×3"
        data-tip-desc="Открывает конструктор таблицы, сразу предзаполненный на 4 строки и 3 столбца.">4×3</button>
      ${activeControls}
    `;
  }
};
