/* SCS Presentations — Темы, 31 шрифт, нейтральные макеты с SVG-превью, 40 фигур и размеры слайдов */
(function (global) {
  const SLIDE_WIDTH = 1280;
  const SLIDE_HEIGHT = 720;

  const SLIDE_SIZE_PRESETS = [
    { id: "wide-16-9", label: "PowerPoint 16:9 (1280 × 720)", width: 1280, height: 720 },
    { id: "std-4-3", label: "Стандарт 4:3 (960 × 720)", width: 960, height: 720 },
    { id: "fhd-16-9", label: "Full HD 16:9 (1920 × 1080)", width: 1920, height: 1080 },
    { id: "vert-9-16", label: "Вертикальный 9:16 (720 × 1280)", width: 720, height: 1280 },
    { id: "a4-land", label: "A4 альбомный (1123 × 794)", width: 1123, height: 794 },
    { id: "a4-port", label: "A4 книжный (794 × 1123)", width: 794, height: 1123 },
    { id: "square", label: "Квадрат 1:1 (900 × 900)", width: 900, height: 900 }
  ];

  const THEMES = [
    {
      id: "scs-dark",
      name: "SCS Тёмная",
      badge: "По умолчанию",
      bg: "#0f172a",
      bgGradient: "linear-gradient(135deg, #0b1120 0%, #111c33 100%)",
      surface: "#172033",
      surfaceAlt: "#1e293b",
      text: "#f1f5f9",
      muted: "#94a3b8",
      accent: "#6366f1",
      accentSoft: "rgba(99, 102, 241, 0.16)",
      accentText: "#a5b4fc",
      border: "rgba(148, 163, 184, 0.28)",
      codeBg: "#090e1a",
      graphBg: "#0b1220",
      graphGrid: "#1e293b",
      graphAxis: "#64748b",
      graphTick: "#94a3b8",
      graphLine: "#818cf8",
      headingFont: '"Inter", system-ui, sans-serif',
      bodyFont: '"Inter", system-ui, sans-serif'
    },
    {
      id: "classic-light",
      name: "Светлая классика",
      badge: "Светлая",
      bg: "#ffffff",
      bgGradient: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
      surface: "#f1f5f9",
      surfaceAlt: "#e2e8f0",
      text: "#0f172a",
      muted: "#475569",
      accent: "#4f46e5",
      accentSoft: "rgba(79, 70, 229, 0.10)",
      accentText: "#4338ca",
      border: "rgba(15, 23, 42, 0.16)",
      codeBg: "#0f172a",
      graphBg: "#ffffff",
      graphGrid: "#e2e8f0",
      graphAxis: "#475569",
      graphTick: "#64748b",
      graphLine: "#4f46e5",
      headingFont: '"Merriweather", "PT Serif", Georgia, serif',
      bodyFont: '"Inter", system-ui, sans-serif'
    },
    {
      id: "midnight-indigo",
      name: "Глубокий индиго",
      badge: "Контрастная",
      bg: "#111328",
      bgGradient: "radial-gradient(circle at 85% 15%, #23275a 0%, #111328 62%)",
      surface: "#1a1e3c",
      surfaceAlt: "#232852",
      text: "#f8fafc",
      muted: "#a5b4fc",
      accent: "#38bdf8",
      accentSoft: "rgba(56, 189, 248, 0.16)",
      accentText: "#7dd3fc",
      border: "rgba(165, 180, 252, 0.25)",
      codeBg: "#090b1a",
      graphBg: "#0d1024",
      graphGrid: "#1f254d",
      graphAxis: "#64748b",
      graphTick: "#a5b4fc",
      graphLine: "#38bdf8",
      headingFont: '"Montserrat", "Inter", sans-serif',
      bodyFont: '"Inter", system-ui, sans-serif'
    },
    {
      id: "emerald-studio",
      name: "Изумруд",
      badge: "Тёмная",
      bg: "#071815",
      bgGradient: "linear-gradient(135deg, #061412 0%, #0d2621 100%)",
      surface: "#0f2d27",
      surfaceAlt: "#143a32",
      text: "#ecfdf5",
      muted: "#99d5c9",
      accent: "#10b981",
      accentSoft: "rgba(16, 185, 129, 0.16)",
      accentText: "#6ee7b7",
      border: "rgba(110, 231, 183, 0.24)",
      codeBg: "#040d0b",
      graphBg: "#061512",
      graphGrid: "#12342c",
      graphAxis: "#4d7c71",
      graphTick: "#99d5c9",
      graphLine: "#34d399",
      headingFont: '"Inter", system-ui, sans-serif',
      bodyFont: '"Inter", system-ui, sans-serif'
    },
    {
      id: "warm-paper",
      name: "Тёплая бумага",
      badge: "Светлая",
      bg: "#faf7f2",
      bgGradient: "linear-gradient(180deg, #fcfaf6 0%, #f3ede2 100%)",
      surface: "#f0e9dc",
      surfaceAlt: "#e6dccb",
      text: "#1f1b16",
      muted: "#6b5e4f",
      accent: "#b45309",
      accentSoft: "rgba(180, 83, 9, 0.11)",
      accentText: "#92400e",
      border: "rgba(31, 27, 22, 0.16)",
      codeBg: "#1f1b16",
      graphBg: "#fffdf9",
      graphGrid: "#e7dfd2",
      graphAxis: "#786958",
      graphTick: "#6b5e4f",
      graphLine: "#b45309",
      headingFont: '"Playfair Display", "PT Serif", Georgia, serif',
      bodyFont: '"Lora", "PT Serif", Georgia, serif'
    },
    {
      id: "obsidian-mono",
      name: "Обсидиан",
      badge: "Минимал",
      bg: "#09090b",
      bgGradient: "linear-gradient(135deg, #09090b 0%, #18181b 100%)",
      surface: "#18181b",
      surfaceAlt: "#27272a",
      text: "#fafafa",
      muted: "#a1a1aa",
      accent: "#f43f5e",
      accentSoft: "rgba(244, 63, 94, 0.15)",
      accentText: "#fda4af",
      border: "rgba(161, 161, 170, 0.24)",
      codeBg: "#050507",
      graphBg: "#0c0c0f",
      graphGrid: "#27272a",
      graphAxis: "#71717a",
      graphTick: "#a1a1aa",
      graphLine: "#fb7185",
      headingFont: '"Inter", system-ui, sans-serif',
      bodyFont: '"Inter", system-ui, sans-serif'
    }
  ];

  // Полный набор из 31 шрифта (идентичен текстовому редактору editor.html)
  const FONT_FAMILIES = [
    { label: "Sans (Системный)", value: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
    { label: "Inter", value: '"Inter", system-ui, sans-serif' },
    { label: "Roboto", value: '"Roboto", sans-serif' },
    { label: "Open Sans", value: '"Open Sans", sans-serif' },
    { label: "Montserrat", value: '"Montserrat", sans-serif' },
    { label: "Lato", value: '"Lato", sans-serif' },
    { label: "Nunito", value: '"Nunito", sans-serif' },
    { label: "Source Sans 3", value: '"Source Sans 3", sans-serif' },
    { label: "Raleway", value: '"Raleway", sans-serif' },
    { label: "Ubuntu", value: '"Ubuntu", sans-serif' },
    { label: "Arial / Helvetica", value: "Arial, Helvetica, sans-serif" },
    { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
    { label: "Cambria", value: '"Cambria Math", "Cambria", "Times New Roman", serif' },
    { label: "STIX Two Text", value: '"STIX Two Text", "Times New Roman", serif' },
    { label: "PT Serif", value: '"PT Serif", Georgia, serif' },
    { label: "Merriweather", value: '"Merriweather", Georgia, serif' },
    { label: "Lora", value: '"Lora", Georgia, serif' },
    { label: "EB Garamond", value: '"EB Garamond", Georgia, serif' },
    { label: "Crimson Pro", value: '"Crimson Pro", Georgia, serif' },
    { label: "Playfair Display", value: '"Playfair Display", Georgia, serif' },
    { label: "Georgia", value: "Georgia, serif" },
    { label: "Times New Roman", value: '"Times New Roman", Times, serif' },
    { label: "Palatino", value: '"Palatino Linotype", "Book Antiqua", Palatino, serif' },
    { label: "JetBrains Mono", value: '"JetBrains Mono", Consolas, monospace' },
    { label: "Fira Code", value: '"Fira Code", Consolas, monospace' },
    { label: "Source Code Pro", value: '"Source Code Pro", Consolas, monospace' },
    { label: "IBM Plex Mono", value: '"IBM Plex Mono", Consolas, monospace' },
    { label: "Consolas / Mono", value: 'ui-monospace, Consolas, "Courier New", monospace' },
    { label: "Caveat", value: '"Caveat", cursive' },
    { label: "Marck Script", value: '"Marck Script", cursive' },
    { label: "Oswald", value: '"Oswald", sans-serif' }
  ];

  // Пресеты стилей текста (аналог вкладки «Стили» в editor.html)
  const TEXT_STYLE_PRESETS = [
    { id: "normal", name: "Обычный", style: { fontSize: 26, fontWeight: 400, fontStyle: "normal", lineHeight: 1.40, bgColor: "transparent", borderWidth: 0, padding: 10 } },
    { id: "h1", name: "Заголовок 1", style: { fontSize: 54, fontWeight: 700, fontStyle: "normal", lineHeight: 1.15, bgColor: "transparent", borderWidth: 0, padding: 6 } },
    { id: "h2", name: "Заголовок 2", style: { fontSize: 38, fontWeight: 700, fontStyle: "normal", lineHeight: 1.22, bgColor: "transparent", borderWidth: 0, padding: 6 } },
    { id: "subtitle", name: "Подзаголовок", style: { fontSize: 28, fontWeight: 400, fontStyle: "italic", color: "muted", lineHeight: 1.35, bgColor: "transparent", borderWidth: 0, padding: 6 } },
    { id: "accent-box", name: "Акцентный блок", style: { fontSize: 24, fontWeight: 500, fontStyle: "normal", lineHeight: 1.45, bgColor: "accentSoft", borderColor: "accent", borderWidth: 2, padding: 18 } },
    { id: "card", name: "Карточка", style: { fontSize: 24, fontWeight: 400, fontStyle: "normal", lineHeight: 1.45, bgColor: "surface", borderColor: "border", borderWidth: 1, padding: 18 } },
    { id: "quote", name: "Цитата", style: { fontSize: 26, fontWeight: 400, fontStyle: "italic", color: "muted", lineHeight: 1.50, bgColor: "surface", borderColor: "accent", borderWidth: 2, padding: 20 } },
    { id: "mono", name: "Моноширинный", style: { fontFamily: '"JetBrains Mono", Consolas, monospace', fontSize: 20, fontWeight: 400, fontStyle: "normal", lineHeight: 1.45, bgColor: "codeBg", borderColor: "border", borderWidth: 1, padding: 16 } }
  ];

  const LAYOUTS = [
    { id: "title", name: "Титульный", desc: "Заголовок и подзаголовок" },
    { id: "title-body", name: "Заголовок и текст", desc: "Заголовок и список пунктов" },
    { id: "two-columns", name: "2 колонки", desc: "Две равнозначные колонки" },
    { id: "title-media", name: "Текст и объект", desc: "Описание слева и блок справа" },
    { id: "formula-focus", name: "Формула и текст", desc: "Крупная формула и пояснение" },
    { id: "graph-split", name: "График и текст", desc: "Описание и график функции" },
    { id: "section-header", name: "Раздел", desc: "Заголовок нового раздела" },
    { id: "blank", name: "Пустой", desc: "Чистый холст" }
  ];

  // Визуальные мини-превью (SVG 96×54) для меню «+ Слайд» и вкладки «Макет»
  function getLayoutPreviewSvg(layoutId) {
    const bg = "#0f172a";
    const card = "#1e293b";
    const fg = "#e2e8f0";
    const muted = "#64748b";
    const acc = "#6366f1";
    let body = "";

    switch (layoutId) {
      case "title":
        body = `
          <rect x="12" y="16" width="14" height="2.5" fill="${acc}"/>
          <rect x="12" y="22" width="66" height="6" fill="${fg}" opacity="0.92"/>
          <rect x="12" y="32" width="46" height="3.5" fill="${muted}"/>
          <rect x="12" y="43" width="26" height="2.5" fill="${muted}" opacity="0.65"/>
        `;
        break;
      case "title-body":
        body = `
          <rect x="8" y="7" width="54" height="5" fill="${fg}" opacity="0.9"/>
          <line x1="8" y1="15" x2="88" y2="15" stroke="${muted}" stroke-width="0.8" opacity="0.6"/>
          <circle cx="11" cy="23" r="1.4" fill="${acc}"/><rect x="15" y="21.6" width="62" height="2.8" fill="${muted}"/>
          <circle cx="11" cy="31" r="1.4" fill="${acc}"/><rect x="15" y="29.6" width="52" height="2.8" fill="${muted}"/>
          <circle cx="11" cy="39" r="1.4" fill="${acc}"/><rect x="15" y="37.6" width="58" height="2.8" fill="${muted}"/>
        `;
        break;
      case "two-columns":
        body = `
          <rect x="8" y="7" width="48" height="5" fill="${fg}" opacity="0.9"/>
          <rect x="8" y="16" width="38" height="31" fill="${card}" stroke="${muted}" stroke-width="0.8"/>
          <rect x="12" y="21" width="22" height="3" fill="${fg}" opacity="0.85"/>
          <rect x="12" y="27" width="28" height="2.2" fill="${muted}"/>
          <rect x="12" y="32" width="24" height="2.2" fill="${muted}"/>
          <rect x="50" y="16" width="38" height="31" fill="${card}" stroke="${acc}" stroke-width="0.9"/>
          <rect x="54" y="21" width="22" height="3" fill="${fg}" opacity="0.85"/>
          <rect x="54" y="27" width="28" height="2.2" fill="${muted}"/>
          <rect x="54" y="32" width="24" height="2.2" fill="${muted}"/>
        `;
        break;
      case "title-media":
        body = `
          <rect x="8" y="7" width="48" height="5" fill="${fg}" opacity="0.9"/>
          <rect x="8" y="17" width="34" height="3" fill="${muted}"/>
          <rect x="8" y="23" width="30" height="2.5" fill="${muted}" opacity="0.8"/>
          <rect x="8" y="29" width="32" height="2.5" fill="${muted}" opacity="0.8"/>
          <rect x="48" y="16" width="40" height="31" fill="${card}" stroke="${acc}" stroke-width="0.9" stroke-dasharray="2.5 1.5"/>
          <circle cx="60" cy="26" r="3" fill="${acc}" opacity="0.8"/>
          <path d="M52,43 L62,33 L70,39 L76,34 L84,43 Z" fill="${muted}" opacity="0.7"/>
        `;
        break;
      case "formula-focus":
        body = `
          <rect x="8" y="7" width="48" height="5" fill="${fg}" opacity="0.9"/>
          <rect x="14" y="16" width="68" height="16" fill="${card}" stroke="${acc}" stroke-width="1"/>
          <text x="48" y="27" fill="${fg}" font-size="9" font-family="Georgia,serif" font-style="italic" text-anchor="middle">a² + b² = c²</text>
          <rect x="16" y="37" width="54" height="2.6" fill="${muted}"/>
          <rect x="16" y="42.5" width="42" height="2.6" fill="${muted}"/>
        `;
        break;
      case "graph-split":
        body = `
          <rect x="8" y="7" width="48" height="5" fill="${fg}" opacity="0.9"/>
          <rect x="8" y="16" width="34" height="31" fill="${card}" stroke="${muted}" stroke-width="0.8"/>
          <rect x="12" y="21" width="20" height="3" fill="${fg}" opacity="0.85"/>
          <rect x="12" y="27" width="25" height="2.2" fill="${muted}"/>
          <rect x="12" y="32" width="22" height="2.2" fill="${muted}"/>
          <rect x="46" y="16" width="42" height="31" fill="#090e1a" stroke="${muted}" stroke-width="0.8"/>
          <line x1="48" y1="32" x2="86" y2="32" stroke="${muted}" stroke-width="0.7"/>
          <line x1="67" y1="18" x2="67" y2="45" stroke="${muted}" stroke-width="0.7"/>
          <path d="M50,39 Q58,19 67,32 T84,23" fill="none" stroke="${acc}" stroke-width="1.6"/>
        `;
        break;
      case "section-header":
        body = `
          <rect x="0" y="0" width="5" height="54" fill="${acc}"/>
          <rect x="14" y="17" width="18" height="2.5" fill="${acc}"/>
          <rect x="14" y="23" width="58" height="6" fill="${fg}" opacity="0.92"/>
          <rect x="14" y="33" width="40" height="3" fill="${muted}"/>
        `;
        break;
      case "blank":
      default:
        body = `
          <rect x="8" y="8" width="80" height="38" fill="none" stroke="${muted}" stroke-width="0.8" stroke-dasharray="3 2" opacity="0.6"/>
        `;
        break;
    }

    return `<svg class="layout-preview-svg" viewBox="0 0 96 54" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="96" height="54" fill="${bg}"/>
      ${body}
    </svg>`;
  }

  // === 40 векторных фигур по 4 категориям ===
  const SHAPE_CATEGORIES = [
    {
      name: "Базовые",
      items: [
        { kind: "rect", label: "Прямоугольник" },
        { kind: "rounded", label: "Скруглённый" },
        { kind: "pill", label: "Капсула" },
        { kind: "ellipse", label: "Круг / Эллипс" },
        { kind: "triangle", label: "Треугольник" },
        { kind: "right-triangle", label: "Прямоуг. треуг." },
        { kind: "diamond", label: "Ромб" },
        { kind: "parallelogram", label: "Параллелограмм" },
        { kind: "trapezoid", label: "Трапеция" },
        { kind: "pentagon", label: "Пятиугольник" },
        { kind: "hexagon", label: "Шестиугольник" },
        { kind: "octagon", label: "Восьмиугольник" },
        { kind: "cross", label: "Крест / Плюс" },
        { kind: "semicircle", label: "Полукруг" },
        { kind: "frame", label: "Рамка" },
        { kind: "ring", label: "Кольцо" }
      ]
    },
    {
      name: "Линии и стрелки",
      items: [
        { kind: "line", label: "Линия" },
        { kind: "dashed-line", label: "Пунктир" },
        { kind: "arrow", label: "Стрелка вправо" },
        { kind: "arrow-left", label: "Стрелка влево" },
        { kind: "arrow-up", label: "Стрелка вверх" },
        { kind: "arrow-down", label: "Стрелка вниз" },
        { kind: "double-arrow", label: "Двойная стрелка" },
        { kind: "block-arrow", label: "Блочная стрелка" },
        { kind: "chevron", label: "Шеврон" },
        { kind: "elbow-arrow", label: "Угловая стрелка" }
      ]
    },
    {
      name: "Блок-схемы",
      items: [
        { kind: "flow-process", label: "Процесс" },
        { kind: "flow-decision", label: "Условие" },
        { kind: "flow-data", label: "Данные" },
        { kind: "cylinder", label: "База данных" },
        { kind: "document", label: "Документ" },
        { kind: "cloud", label: "Облако" }
      ]
    },
    {
      name: "Звёзды и выноски",
      items: [
        { kind: "star-4", label: "Звезда 4" },
        { kind: "star-5", label: "Звезда 5" },
        { kind: "star-6", label: "Звезда 6" },
        { kind: "star-8", label: "Звезда 8" },
        { kind: "callout", label: "Выноска" },
        { kind: "callout-round", label: "Выноска мягкая" },
        { kind: "callout-cloud", label: "Мысль" },
        { kind: "ribbon", label: "Лента / Баннер" },
        { kind: "heart", label: "Сердце" },
        { kind: "shield", label: "Щит" }
      ]
    }
  ];

  const ALL_SHAPES_FLAT = SHAPE_CATEGORIES.flatMap(c => c.items);

  function getShapeLabel(kind) {
    return ALL_SHAPES_FLAT.find(s => s.kind === kind)?.label || "Фигура";
  }

  function escAttr(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function regularPolygonPoints(n, w, h, pad, startDeg = -90) {
    const cx = w / 2;
    const cy = h / 2;
    const rx = Math.max(2, w / 2 - pad);
    const ry = Math.max(2, h / 2 - pad);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = ((startDeg + (360 / n) * i) * Math.PI) / 180;
      pts.push(`${(cx + rx * Math.cos(a)).toFixed(1)},${(cy + ry * Math.sin(a)).toFixed(1)}`);
    }
    return pts.join(" ");
  }

  function starPolygonPoints(spikes, w, h, pad, innerRatio = 0.44) {
    const cx = w / 2;
    const cy = h / 2;
    const rx = Math.max(2, w / 2 - pad);
    const ry = Math.max(2, h / 2 - pad);
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const rScale = i % 2 === 0 ? 1 : innerRatio;
      const a = ((-90 + (180 / spikes) * i) * Math.PI) / 180;
      pts.push(`${(cx + rx * rScale * Math.cos(a)).toFixed(1)},${(cy + ry * rScale * Math.sin(a)).toFixed(1)}`);
    }
    return pts.join(" ");
  }

  let shapeGradSeq = 0;

  function buildShapeSvg(kind, wIn, hIn, fill, stroke, strokeWidth, gradOpts, shapeOpts) {
    const w = Math.max(2, Number(wIn) || 120);
    const h = Math.max(2, Number(hIn) || 80);
    const hasStroke = Boolean(stroke && stroke !== "transparent" && Number(strokeWidth ?? 2) > 0);
    const sw = hasStroke ? Number(strokeWidth ?? 2) : 0;
    const p = hasStroke ? Math.min(Math.min(w, h) * 0.45, Math.max(0.5, sw / 2)) : 0;
    let defs = "";
    let f = escAttr(fill || "transparent");
    if (gradOpts && gradOpts.enabled && gradOpts.color1 && gradOpts.color2 && gradOpts.color1 !== "transparent") {
      const gid = `sg_${String(gradOpts.id || "s").replace(/[^a-zA-Z0-9_-]/g, "")}_${++shapeGradSeq}`;
      const rad = ((Number(gradOpts.angle ?? 135) - 90) * Math.PI) / 180;
      const x1 = `${(50 - Math.cos(rad) * 50).toFixed(1)}%`;
      const y1 = `${(50 - Math.sin(rad) * 50).toFixed(1)}%`;
      const x2 = `${(50 + Math.cos(rad) * 50).toFixed(1)}%`;
      const y2 = `${(50 + Math.sin(rad) * 50).toFixed(1)}%`;
      defs = `<defs><linearGradient id="${gid}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0%" stop-color="${escAttr(gradOpts.color1)}"/><stop offset="100%" stop-color="${escAttr(gradOpts.color2)}"/></linearGradient></defs>`;
      f = `url(#${gid})`;
    }
    const st = escAttr(hasStroke ? stroke : "none");
    const common = `fill="${f}" stroke="${st}" stroke-width="${sw}" stroke-linejoin="round"`;
    let inner = "";

    switch (kind) {
      case "rounded": {
        const customR = shapeOpts && Number.isFinite(Number(shapeOpts.borderRadius)) ? Number(shapeOpts.borderRadius) : null;
        const r = customR !== null
          ? Math.max(0, Math.min(w / 2, h / 2, customR))
          : Math.min(20, w * 0.2, h * 0.2);
        inner = `<rect x="${p}" y="${p}" width="${Math.max(1, w - 2 * p)}" height="${Math.max(1, h - 2 * p)}" rx="${r.toFixed(1)}" ry="${r.toFixed(1)}" ${common}/>`;
        break;
      }
      case "pill": {
        const r = Math.min(w, h) / 2;
        inner = `<rect x="${p}" y="${p}" width="${Math.max(1, w - 2 * p)}" height="${Math.max(1, h - 2 * p)}" rx="${r}" ry="${r}" ${common}/>`;
        break;
      }
      case "ellipse":
        inner = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${Math.max(1, w / 2 - p)}" ry="${Math.max(1, h / 2 - p)}" ${common}/>`;
        break;
      case "triangle":
        inner = `<polygon points="${w / 2},${p} ${w - p},${h - p} ${p},${h - p}" ${common}/>`;
        break;
      case "right-triangle":
        inner = `<polygon points="${p},${p} ${w - p},${h - p} ${p},${h - p}" ${common}/>`;
        break;
      case "diamond":
      case "flow-decision":
        inner = `<polygon points="${w / 2},${p} ${w - p},${h / 2} ${w / 2},${h - p} ${p},${h / 2}" ${common}/>`;
        break;
      case "parallelogram":
      case "flow-data": {
        const skew = Math.min(w * 0.22, h * 0.5);
        inner = `<polygon points="${skew},${p} ${w - p},${p} ${w - skew},${h - p} ${p},${h - p}" ${common}/>`;
        break;
      }
      case "trapezoid": {
        const inset = Math.min(w * 0.2, h * 0.45);
        inner = `<polygon points="${inset},${p} ${w - inset},${p} ${w - p},${h - p} ${p},${h - p}" ${common}/>`;
        break;
      }
      case "pentagon":
        inner = `<polygon points="${regularPolygonPoints(5, w, h, p, -90)}" ${common}/>`;
        break;
      case "hexagon":
        inner = `<polygon points="${regularPolygonPoints(6, w, h, p, 0)}" ${common}/>`;
        break;
      case "octagon":
        inner = `<polygon points="${regularPolygonPoints(8, w, h, p, 22.5)}" ${common}/>`;
        break;
      case "cross": {
        const x1 = w * 0.33, x2 = w * 0.67, y1 = h * 0.33, y2 = h * 0.67;
        inner = `<polygon points="${x1},${p} ${x2},${p} ${x2},${y1} ${w - p},${y1} ${w - p},${y2} ${x2},${y2} ${x2},${h - p} ${x1},${h - p} ${x1},${y2} ${p},${y2} ${p},${y1} ${x1},${y1}" ${common}/>`;
        break;
      }
      case "semicircle":
        inner = `<path d="M ${p},${h - p} A ${Math.max(1, w / 2 - p)},${Math.max(1, h - 2 * p)} 0 0 1 ${w - p},${h - p} Z" ${common}/>`;
        break;
      case "frame": {
        const t = Math.max(6, Math.min(w, h) * 0.16);
        inner = `<path fill-rule="evenodd" d="M ${p},${p} H ${w - p} V ${h - p} H ${p} Z M ${t},${t} V ${h - t} H ${w - t} V ${t} Z" ${common}/>`;
        break;
      }
      case "ring": {
        const rx = Math.max(2, w / 2 - p), ry = Math.max(2, h / 2 - p);
        const irx = rx * 0.58, iry = ry * 0.58;
        const cx = w / 2, cy = h / 2;
        inner = `<path fill-rule="evenodd" d="M ${cx - rx},${cy} a ${rx},${ry} 0 1,0 ${2 * rx},0 a ${rx},${ry} 0 1,0 ${-2 * rx},0 Z M ${cx - irx},${cy} a ${irx},${iry} 0 1,0 ${2 * irx},0 a ${irx},${iry} 0 1,0 ${-2 * irx},0 Z" ${common}/>`;
        break;
      }
      case "line": {
        const lm = shapeOpts?.lineMeta;
        const lineSw = Math.max(1, sw || 2);
        if (lm) {
          let ax = Number(lm.x1 ?? 0) * w;
          let ay = Number(lm.y1 ?? 0.5) * h;
          let bx = Number(lm.x2 ?? 1) * w;
          let by = Number(lm.y2 ?? 0.5) * h;
          const dx = bx - ax;
          const dy = by - ay;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          const px = -uy;
          const py = ux;
          const headLen = Math.min(len * 0.4, Math.max(7, lineSw * 4.5));
          const headHalfW = headLen * 0.46;
          const hasHead = Boolean(lm.headEnd && lm.headEnd !== "none");
          const hasTail = Boolean(lm.tailEnd && lm.tailEnd !== "none");
          const lx1 = hasHead ? ax + ux * (headLen * 0.78) : ax;
          const ly1 = hasHead ? ay + uy * (headLen * 0.78) : ay;
          const lx2 = hasTail ? bx - ux * (headLen * 0.78) : bx;
          const ly2 = hasTail ? by - uy * (headLen * 0.78) : by;
          const dashMap = {
            dash: "7 5", sysDash: "6 4", lgDash: "12 6", dot: "2.5 3.5", sysDot: "2.5 3.5",
            dashDot: "9 4 2.5 4", lgDashDot: "12 4 2.5 4"
          };
          const dashAttr = lm.dash && dashMap[lm.dash] ? ` stroke-dasharray="${dashMap[lm.dash]}"` : "";
          inner = `<line x1="${lx1.toFixed(1)}" y1="${ly1.toFixed(1)}" x2="${lx2.toFixed(1)}" y2="${ly2.toFixed(1)}" stroke="${st}" stroke-width="${lineSw}" stroke-linecap="butt"${dashAttr}/>`;
          if (hasTail) {
            const tx = bx - ux * headLen, ty = by - uy * headLen;
            inner += `<polygon points="${bx.toFixed(1)},${by.toFixed(1)} ${(tx + px * headHalfW).toFixed(1)},${(ty + py * headHalfW).toFixed(1)} ${(tx - px * headHalfW).toFixed(1)},${(ty - py * headHalfW).toFixed(1)}" fill="${st}"/>`;
          }
          if (hasHead) {
            const hx = ax + ux * headLen, hy = ay + uy * headLen;
            inner += `<polygon points="${ax.toFixed(1)},${ay.toFixed(1)} ${(hx + px * headHalfW).toFixed(1)},${(hy + py * headHalfW).toFixed(1)} ${(hx - px * headHalfW).toFixed(1)},${(hy - py * headHalfW).toFixed(1)}" fill="${st}"/>`;
          }
        } else {
          inner = `<line x1="${p}" y1="${h / 2}" x2="${w - p}" y2="${h / 2}" stroke="${st}" stroke-width="${Math.max(2, sw)}" stroke-linecap="round"/>`;
        }
        break;
      }
      case "dashed-line":
        inner = `<line x1="${p}" y1="${h / 2}" x2="${w - p}" y2="${h / 2}" stroke="${st}" stroke-width="${Math.max(2, sw)}" stroke-dasharray="10 6" stroke-linecap="round"/>`;
        break;
      case "arrow": {
        const cy = h / 2;
        const head = Math.min(26, w * 0.3, Math.max(10, h * 0.48));
        inner = `<line x1="${p}" y1="${cy}" x2="${Math.max(p + 2, w - head)}" y2="${cy}" stroke="${st}" stroke-width="${Math.max(2, sw)}"/>
          <polygon points="${w - p},${cy} ${Math.max(p + 2, w - head)},${cy - head * 0.52} ${Math.max(p + 2, w - head)},${cy + head * 0.52}" fill="${st}"/>`;
        break;
      }
      case "arrow-left": {
        const cy = h / 2;
        const head = Math.min(26, w * 0.3, Math.max(10, h * 0.48));
        inner = `<line x1="${Math.min(w - p, head)}" y1="${cy}" x2="${w - p}" y2="${cy}" stroke="${st}" stroke-width="${Math.max(2, sw)}"/>
          <polygon points="${p},${cy} ${Math.min(w - p, head)},${cy - head * 0.52} ${Math.min(w - p, head)},${cy + head * 0.52}" fill="${st}"/>`;
        break;
      }
      case "arrow-up": {
        const cx = w / 2;
        const head = Math.min(26, h * 0.3, Math.max(10, w * 0.48));
        inner = `<line x1="${cx}" y1="${Math.min(h - p, head)}" x2="${cx}" y2="${h - p}" stroke="${st}" stroke-width="${Math.max(2, sw)}"/>
          <polygon points="${cx},${p} ${cx - head * 0.52},${Math.min(h - p, head)} ${cx + head * 0.52},${Math.min(h - p, head)}" fill="${st}"/>`;
        break;
      }
      case "arrow-down": {
        const cx = w / 2;
        const head = Math.min(26, h * 0.3, Math.max(10, w * 0.48));
        inner = `<line x1="${cx}" y1="${p}" x2="${cx}" y2="${Math.max(p + 2, h - head)}" stroke="${st}" stroke-width="${Math.max(2, sw)}"/>
          <polygon points="${cx},${h - p} ${cx - head * 0.52},${Math.max(p + 2, h - head)} ${cx + head * 0.52},${Math.max(p + 2, h - head)}" fill="${st}"/>`;
        break;
      }
      case "double-arrow": {
        const cy = h / 2;
        const head = Math.min(22, w * 0.24, Math.max(9, h * 0.45));
        inner = `<line x1="${head}" y1="${cy}" x2="${Math.max(head, w - head)}" y2="${cy}" stroke="${st}" stroke-width="${Math.max(2, sw)}"/>
          <polygon points="${p},${cy} ${head},${cy - head * 0.5} ${head},${cy + head * 0.5}" fill="${st}"/>
          <polygon points="${w - p},${cy} ${w - head},${cy - head * 0.5} ${w - head},${cy + head * 0.5}" fill="${st}"/>`;
        break;
      }
      case "block-arrow": {
        const shaftT = h * 0.28, shaftB = h * 0.72, headX = w * 0.66;
        inner = `<polygon points="${p},${shaftT} ${headX},${shaftT} ${headX},${p} ${w - p},${h / 2} ${headX},${h - p} ${headX},${shaftB} ${p},${shaftB}" ${common}/>`;
        break;
      }
      case "chevron": {
        const tip = Math.min(w * 0.28, h * 0.55);
        inner = `<polygon points="${p},${p} ${w - tip},${p} ${w - p},${h / 2} ${w - tip},${h - p} ${p},${h - p} ${tip},${h / 2}" ${common}/>`;
        break;
      }
      case "elbow-arrow": {
        const head = Math.min(20, w * 0.22, h * 0.35);
        inner = `<polyline points="${p},${p + 4} ${w * 0.5},${p + 4} ${w * 0.5},${h - p - head * 0.5} ${w - head},${h - p - head * 0.5}" fill="none" stroke="${st}" stroke-width="${Math.max(2, sw)}"/>
          <polygon points="${w - p},${h - p - head * 0.5} ${w - head},${h - p - head} ${w - head},${h - p}" fill="${st}"/>`;
        break;
      }
      case "cylinder": {
        const ry = Math.min(18, h * 0.16);
        inner = `<path d="M ${p},${p + ry} A ${w / 2 - p},${ry} 0 0 1 ${w - p},${p + ry} V ${h - p - ry} A ${w / 2 - p},${ry} 0 0 1 ${p},${h - p - ry} Z" ${common}/>
          <ellipse cx="${w / 2}" cy="${p + ry}" rx="${Math.max(1, w / 2 - p)}" ry="${ry}" fill="none" stroke="${st}" stroke-width="${sw}"/>`;
        break;
      }
      case "document": {
        const wave = Math.min(22, h * 0.18);
        inner = `<path d="M ${p},${p} H ${w - p} V ${h - wave} Q ${w * 0.75},${h - wave * 2} ${w * 0.5},${h - wave} T ${p},${h - wave} Z" ${common}/>`;
        break;
      }
      case "cloud":
        inner = `<path d="M ${w * 0.24},${h * 0.78} H ${w * 0.76} C ${w * 0.90},${h * 0.78} ${w * 0.95},${h * 0.62} ${w * 0.87},${h * 0.50} C ${w * 0.92},${h * 0.34} ${w * 0.76},${h * 0.20} ${w * 0.62},${h * 0.26} C ${w * 0.54},${h * 0.10} ${w * 0.30},${h * 0.14} ${w * 0.27},${h * 0.33} C ${w * 0.12},${h * 0.34} ${w * 0.06},${h * 0.50} ${w * 0.13},${h * 0.64} C ${w * 0.11},${h * 0.73} ${w * 0.16},${h * 0.78} ${w * 0.24},${h * 0.78} Z" ${common}/>`;
        break;
      case "star-4":
        inner = `<polygon points="${starPolygonPoints(4, w, h, p, 0.36)}" ${common}/>`;
        break;
      case "star-5":
        inner = `<polygon points="${starPolygonPoints(5, w, h, p, 0.42)}" ${common}/>`;
        break;
      case "star-6":
        inner = `<polygon points="${starPolygonPoints(6, w, h, p, 0.50)}" ${common}/>`;
        break;
      case "star-8":
        inner = `<polygon points="${starPolygonPoints(8, w, h, p, 0.52)}" ${common}/>`;
        break;
      case "callout": {
        const tail = Math.min(22, h * 0.24);
        const bh = Math.max(12, h - tail);
        inner = `<path d="M ${p},${p} H ${w - p} V ${bh} H ${Math.min(w - 22, 56)} L 26,${h - p} L 34,${bh} H ${p} Z" ${common}/>`;
        break;
      }
      case "callout-round": {
        const tail = Math.min(22, h * 0.24);
        const bh = Math.max(18, h - tail);
        const r = Math.min(16, w * 0.15, bh * 0.3);
        inner = `<path d="M ${p + r},${p} H ${w - p - r} Q ${w - p},${p} ${w - p},${p + r} V ${bh - r} Q ${w - p},${bh} ${w - p - r},${bh} H ${Math.min(w - 28, 60)} L 28,${h - p} L 36,${bh} H ${p + r} Q ${p},${bh} ${p},${bh - r} V ${p + r} Q ${p},${p} ${p + r},${p} Z" ${common}/>`;
        break;
      }
      case "callout-cloud":
        inner = `<path d="M ${w * 0.24},${h * 0.70} H ${w * 0.76} C ${w * 0.90},${h * 0.70} ${w * 0.94},${h * 0.55} ${w * 0.86},${h * 0.44} C ${w * 0.90},${h * 0.28} ${w * 0.75},${h * 0.15} ${w * 0.60},${h * 0.22} C ${w * 0.52},${h * 0.08} ${w * 0.28},${h * 0.12} ${w * 0.26},${h * 0.30} C ${w * 0.10},${h * 0.32} ${w * 0.07},${h * 0.52} ${w * 0.16},${h * 0.64} Z" ${common}/>
          <circle cx="${w * 0.26}" cy="${h * 0.82}" r="${Math.max(3, Math.min(w, h) * 0.055)}" ${common}/>
          <circle cx="${w * 0.18}" cy="${h * 0.91}" r="${Math.max(2, Math.min(w, h) * 0.035)}" ${common}/>`;
        break;
      case "ribbon": {
        const notch = Math.min(26, w * 0.14);
        inner = `<polygon points="${p},${p} ${w - p},${p} ${w - notch},${h / 2} ${w - p},${h - p} ${p},${h - p} ${notch},${h / 2}" ${common}/>`;
        break;
      }
      case "heart":
        inner = `<path d="M ${w / 2},${h * 0.88} C ${w * 0.12},${h * 0.62} ${w * 0.06},${h * 0.28} ${w * 0.28},${h * 0.16} C ${w * 0.40},${h * 0.10} ${w * 0.48},${h * 0.22} ${w / 2},${h * 0.30} C ${w * 0.52},${h * 0.22} ${w * 0.60},${h * 0.10} ${w * 0.72},${h * 0.16} C ${w * 0.94},${h * 0.28} ${w * 0.88},${h * 0.62} ${w / 2},${h * 0.88} Z" ${common}/>`;
        break;
      case "shield":
        inner = `<path d="M ${w / 2},${p} L ${w - p},${h * 0.22} V ${h * 0.54} C ${w - p},${h * 0.76} ${w * 0.70},${h * 0.90} ${w / 2},${h - p} C ${w * 0.30},${h * 0.90} ${p},${h * 0.76} ${p},${h * 0.54} V ${h * 0.22} Z" ${common}/>`;
        break;
      case "flow-process":
      case "rect":
      default:
        inner = `<rect x="${p}" y="${p}" width="${Math.max(1, w - 2 * p)}" height="${Math.max(1, h - 2 * p)}" ${common}/>`;
        break;
    }

    return `<svg class="el-shape-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${defs}${inner}</svg>`;
  }

  function getTheme(id) {
    return THEMES.find(t => t.id === id) || THEMES[0];
  }

  function latexToJsExpr(raw) {
    if (global.SCSGraph && typeof global.SCSGraph.latexToJsExpr === "function") {
      return global.SCSGraph.latexToJsExpr(raw);
    }
    return String(raw || "").trim();
  }

  function createDefaultElement(type, themeInput, makeId, overrides) {
    const theme = typeof themeInput === "string" ? getTheme(themeInput) : (themeInput || THEMES[0]);
    const id = typeof makeId === "function" ? makeId("el") : ("el_" + Math.random().toString(36).slice(2, 9));
    const ov = overrides || {};

    let base;
    switch (type) {
      case "formula":
        base = {
          id,
          type: "formula",
          x: 280,
          y: 250,
          w: 720,
          h: 160,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fontSize: 38,
            color: null,
            bgColor: "transparent",
            borderColor: "transparent",
            borderWidth: 0,
            padding: 8,
            textAlign: "center"
          },
          data: {
            latex: "a^2 + b^2 = c^2",
            caption: ""
          }
        };
        break;

      case "graph":
        base = {
          id,
          type: "graph",
          x: 620,
          y: 160,
          w: 580,
          h: 440,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            borderColor: "border",
            borderWidth: 1,
            bgColor: "graphBg",
            padding: 0
          },
          data: {
            expr: "\\sin(x)",
            title: "y = sin(x)",
            xmin: -8,
            xmax: 8,
            stepX: 2,
            stepY: 1,
            xLabel: "x",
            yLabel: "y",
            showTicks: true,
            lineColor: ""
          }
        };
        break;

      case "chart":
        base = {
          id,
          type: "chart",
          x: 240,
          y: 130,
          w: 800,
          h: 470,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            borderColor: "border",
            borderWidth: 1,
            bgColor: "graphBg",
            padding: 0
          },
          data: {
            chartType: "bar",
            title: "Диаграмма",
            showLegend: true,
            showValues: true,
            showGrid: true,
            columns: [
              { id: "c0", name: "Категория", role: "category", color: "#94a3b8" },
              { id: "c1", name: "Показатель 1", role: "series", color: "#6366f1" },
              { id: "c2", name: "Показатель 2", role: "series", color: "#22c55e" }
            ],
            rows: [
              { id: "r0", role: "data", values: ["Пункт 1", "42", "28"] },
              { id: "r1", role: "data", values: ["Пункт 2", "58", "39"] },
              { id: "r2", role: "data", values: ["Пункт 3", "49", "61"] },
              { id: "r3", role: "data", values: ["Пункт 4", "74", "55"] }
            ]
          }
        };
        break;

      case "embed":
        base = {
          id,
          type: "embed",
          x: 220,
          y: 110,
          w: 840,
          h: 520,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            borderColor: "accent",
            borderWidth: 1,
            bgColor: "surface"
          },
          data: {
            url: "https://www.geogebra.org/classic",
            title: "GeoGebra",
            kind: "geogebra-classic"
          }
        };
        break;

      case "axis":
        base = {
          id,
          type: "axis",
          x: 240,
          y: 240,
          w: 800,
          h: 220,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            borderColor: "border",
            borderWidth: 1,
            bgColor: "graphBg"
          },
          data: {
            label: "x",
            useBounds: true,
            min: -5,
            max: 5,
            showTicks: true,
            step: 1,
            points: [
              { id: "p1", x: -2, type: "open", top: "", bottom: "-2", left: "", right: "" },
              { id: "p2", x: 1, type: "filled", top: "A", bottom: "1", left: "", right: "" },
              { id: "p3", x: 3, type: "tick", top: "", bottom: "3", left: "", right: "" }
            ],
            intervals: {}
          }
        };
        break;

      case "image":
        base = {
          id,
          type: "image",
          x: 340,
          y: 160,
          w: 600,
          h: 380,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            borderColor: "border",
            borderWidth: 1,
            bgColor: "transparent",
            objectFit: "contain"
          },
          data: {
            src: "",
            alt: "Изображение",
            caption: ""
          }
        };
        break;

      case "shape":
        base = {
          id,
          type: "shape",
          x: 470,
          y: 260,
          w: 320,
          h: 150,
          zIndex: 5,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fillColor: "accentSoft",
            strokeColor: "accent",
            strokeWidth: 2,
            color: null,
            fontSize: 22,
            fontWeight: 600,
            textAlign: "center"
          },
          data: {
            shapeKind: "rect",
            label: ""
          }
        };
        break;

      case "table":
        base = {
          id,
          type: "table",
          x: 140,
          y: 190,
          w: 1000,
          h: 310,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fontSize: 20,
            color: null,
            borderColor: "border",
            headerBg: "accentSoft"
          },
          data: {
            headerRow: true,
            cells: [
              ["Заголовок 1", "Заголовок 2", "Заголовок 3"],
              ["Ячейка 1", "Ячейка 2", "Ячейка 3"],
              ["Ячейка 4", "Ячейка 5", "Ячейка 6"]
            ]
          }
        };
        break;

      case "code":
        base = {
          id,
          type: "code",
          x: 160,
          y: 180,
          w: 960,
          h: 340,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fontSize: 20,
            bgColor: "codeBg",
            borderColor: "border",
            borderWidth: 1,
            color: "#e2e8f0",
            padding: 20
          },
          data: {
            language: "text",
            code: "// Введите код"
          }
        };
        break;

      case "text":
      default:
        base = {
          id,
          type: "text",
          x: 180,
          y: 220,
          w: 580,
          h: 140,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fontFamily: theme.bodyFont,
            fontSize: 28,
            fontWeight: 400,
            fontStyle: "normal",
            textDecoration: "none",
            textAlign: "left",
            lineHeight: 1.35,
            color: null,
            bgColor: "transparent",
            borderColor: "transparent",
            borderWidth: 0,
            padding: 12
          },
          data: {
            text: "Текст слайда",
            role: "body"
          }
        };
        break;
    }

    return {
      ...base,
      ...ov,
      style: { ...base.style, ...(ov.style || {}) },
      data: { ...base.data, ...(ov.data || {}) }
    };
  }

  // Максимально общие, нейтральные макеты, масштабируемые под любой размер слайда (W × H)
  function createElementsForLayout(layoutId, themeInput, makeId, size) {
    const theme = typeof themeInput === "string" ? getTheme(themeInput) : (themeInput || THEMES[0]);
    const W = Math.max(320, Number(size?.width) || SLIDE_WIDTH);
    const H = Math.max(240, Number(size?.height) || SLIDE_HEIGHT);
    const sx = W / SLIDE_WIDTH;
    const sy = H / SLIDE_HEIGHT;
    const sf = Math.min(sx, sy);

    const mk = (type, ov) => {
      const scaled = { ...ov };
      if (scaled.x !== undefined) scaled.x = Math.round(scaled.x * sx);
      if (scaled.y !== undefined) scaled.y = Math.round(scaled.y * sy);
      if (scaled.w !== undefined) scaled.w = Math.max(24, Math.round(scaled.w * sx));
      if (scaled.h !== undefined) scaled.h = Math.max(4, Math.round(scaled.h * sy));
      if (scaled.style && scaled.style.fontSize) {
        scaled.style = { ...scaled.style, fontSize: Math.max(12, Math.round(scaled.style.fontSize * sf)) };
      }
      return createDefaultElement(type, theme, makeId, scaled);
    };

    switch (layoutId) {
      case "title":
        return [
          mk("shape", {
            x: 96, y: 190, w: 112, h: 8, zIndex: 1,
            style: { fillColor: "accent", strokeColor: "transparent", strokeWidth: 0 },
            data: { shapeKind: "rect", label: "" }
          }),
          mk("text", {
            x: 96, y: 220, w: 1088, h: 150, zIndex: 2,
            style: { fontFamily: theme.headingFont, fontSize: 58, fontWeight: 700, lineHeight: 1.15, padding: 6 },
            data: { text: "Заголовок слайда", role: "title" }
          }),
          mk("text", {
            x: 96, y: 386, w: 980, h: 96, zIndex: 3,
            style: { fontFamily: theme.bodyFont, fontSize: 30, fontWeight: 400, color: "muted", lineHeight: 1.35, padding: 6 },
            data: { text: "Подзаголовок", role: "subtitle" }
          })
        ];

      case "title-body":
        return [
          mk("text", {
            x: 80, y: 54, w: 1120, h: 80, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 42, fontWeight: 700, lineHeight: 1.2, padding: 6 },
            data: { text: "Заголовок слайда", role: "title" }
          }),
          mk("shape", {
            x: 80, y: 142, w: 1120, h: 2, zIndex: 2,
            style: { fillColor: "border", strokeColor: "transparent", strokeWidth: 0 },
            data: { shapeKind: "rect", label: "" }
          }),
          mk("text", {
            x: 80, y: 174, w: 1120, h: 468, zIndex: 3,
            style: { fontFamily: theme.bodyFont, fontSize: 28, lineHeight: 1.50, padding: 10 },
            data: { text: "- Первый пункт\n- Второй пункт\n- Третий пункт", role: "body" }
          })
        ];

      case "two-columns":
        return [
          mk("text", {
            x: 80, y: 50, w: 1120, h: 78, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 40, fontWeight: 700, padding: 6 },
            data: { text: "Заголовок слайда", role: "title" }
          }),
          mk("text", {
            x: 80, y: 156, w: 538, h: 492, zIndex: 2,
            style: { fontFamily: theme.bodyFont, fontSize: 26, lineHeight: 1.48, bgColor: "surface", borderColor: "border", borderWidth: 1, padding: 26 },
            data: { text: "**Колонка 1**\n\n- Пункт 1\n- Пункт 2\n- Пункт 3", role: "body" }
          }),
          mk("text", {
            x: 662, y: 156, w: 538, h: 492, zIndex: 3,
            style: { fontFamily: theme.bodyFont, fontSize: 26, lineHeight: 1.48, bgColor: "surface", borderColor: "accent", borderWidth: 1, padding: 26 },
            data: { text: "**Колонка 2**\n\n- Пункт 1\n- Пункт 2\n- Пункт 3", role: "body" }
          })
        ];

      case "title-media":
        return [
          mk("text", {
            x: 80, y: 50, w: 1120, h: 78, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 40, fontWeight: 700, padding: 6 },
            data: { text: "Заголовок слайда", role: "title" }
          }),
          mk("text", {
            x: 80, y: 156, w: 520, h: 492, zIndex: 2,
            style: { fontFamily: theme.bodyFont, fontSize: 26, lineHeight: 1.50, padding: 12 },
            data: { text: "Основной текст слайда.\n\n- Пункт 1\n- Пункт 2", role: "body" }
          }),
          mk("image", {
            x: 636, y: 156, w: 564, h: 492, zIndex: 3,
            data: { src: "", alt: "Изображение", caption: "" }
          })
        ];

      case "formula-focus":
        return [
          mk("text", {
            x: 80, y: 50, w: 1120, h: 78, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 40, fontWeight: 700, padding: 6 },
            data: { text: "Заголовок слайда", role: "title" }
          }),
          mk("formula", {
            x: 150, y: 176, w: 980, h: 204, zIndex: 2,
            style: { fontSize: 44, bgColor: "transparent", borderColor: "transparent", borderWidth: 0, padding: 12 },
            data: { latex: "a^2 + b^2 = c^2", caption: "Подпись" }
          }),
          mk("text", {
            x: 150, y: 422, w: 980, h: 214, zIndex: 3,
            style: { fontFamily: theme.bodyFont, fontSize: 26, lineHeight: 1.48, color: "muted", padding: 10 },
            data: { text: "- Пояснение 1\n- Пояснение 2", role: "body" }
          })
        ];

      case "graph-split":
        return [
          mk("text", {
            x: 76, y: 46, w: 1128, h: 76, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 40, fontWeight: 700, padding: 6 },
            data: { text: "Заголовок слайда", role: "title" }
          }),
          mk("text", {
            x: 76, y: 154, w: 500, h: 492, zIndex: 2,
            style: { fontFamily: theme.bodyFont, fontSize: 25, lineHeight: 1.50, bgColor: "surface", borderColor: "border", borderWidth: 1, padding: 24 },
            data: { text: "**Описание**\n\n- Пункт 1\n- Пункт 2", role: "body" }
          }),
          mk("graph", {
            x: 604, y: 154, w: 600, h: 492, zIndex: 3,
            data: {
              expr: "\\sin(x)",
              title: "y = sin(x)",
              xmin: -8, xmax: 8, stepX: 2, stepY: 1,
              xLabel: "x", yLabel: "y", showTicks: true, lineColor: ""
            }
          })
        ];

      case "section-header":
        return [
          mk("shape", {
            x: 0, y: 0, w: 24, h: 720, zIndex: 1,
            style: { fillColor: "accent", strokeColor: "transparent", strokeWidth: 0 },
            data: { shapeKind: "rect", label: "" }
          }),
          mk("text", {
            x: 112, y: 220, w: 300, h: 52, zIndex: 2,
            style: { fontFamily: theme.bodyFont, fontSize: 20, fontWeight: 700, color: "accentText", padding: 6 },
            data: { text: "РАЗДЕЛ", role: "meta" }
          }),
          mk("text", {
            x: 112, y: 280, w: 1040, h: 152, zIndex: 3,
            style: { fontFamily: theme.headingFont, fontSize: 58, fontWeight: 700, lineHeight: 1.15, padding: 6 },
            data: { text: "Заголовок раздела", role: "title" }
          }),
          mk("text", {
            x: 112, y: 452, w: 900, h: 86, zIndex: 4,
            style: { fontFamily: theme.bodyFont, fontSize: 28, color: "muted", padding: 6 },
            data: { text: "Подзаголовок", role: "subtitle" }
          })
        ];

      case "blank":
      default:
        return [];
    }
  }

  /* === Переходы между слайдами (11 самых полезных, включая Трансформацию / Morph) === */
  const SLIDE_TRANSITIONS = [
    { id: "none", label: "Без перехода" },
    { id: "morph", label: "Трансформация (Morph)" },
    { id: "fade", label: "Плавное появление (Fade)" },
    { id: "slide-left", label: "Сдвиг справа (←)" },
    { id: "slide-right", label: "Сдвиг слева (→)" },
    { id: "slide-up", label: "Сдвиг снизу (↑)" },
    { id: "push-left", label: "Выталкивание (Push)" },
    { id: "zoom", label: "Масштаб (Zoom In)" },
    { id: "zoom-out", label: "Отдаление (Zoom Out)" },
    { id: "wipe", label: "Шторка (Wipe)" },
    { id: "flip", label: "Переворот 3D (Flip)" }
  ];

  /* === Анимации элементов (12 самых популярных: Появление / Выделение / Исчезновение) === */
  const ELEMENT_ANIMATIONS = [
    { id: "none", label: "Без анимации", kind: "none" },
    { id: "fade-in", label: "Появление", kind: "entrance" },
    { id: "fly-up", label: "Выезд снизу", kind: "entrance" },
    { id: "fly-left", label: "Выезд справа", kind: "entrance" },
    { id: "fly-right", label: "Выезд слева", kind: "entrance" },
    { id: "fly-down", label: "Выезд сверху", kind: "entrance" },
    { id: "zoom-in", label: "Увеличение", kind: "entrance" },
    { id: "bounce-in", label: "Пружина", kind: "entrance" },
    { id: "pulse", label: "Пульсация (акцент)", kind: "emphasis" },
    { id: "shake", label: "Покачивание (акцент)", kind: "emphasis" },
    { id: "glow", label: "Подсветка (акцент)", kind: "emphasis" },
    { id: "fade-out", label: "Растворение (исчезновение)", kind: "exit" },
    { id: "zoom-out", label: "Уменьшение (исчезновение)", kind: "exit" }
  ];

  function isValidSlideTransition(id) {
    if (id === "slide") return true;
    return SLIDE_TRANSITIONS.some(t => t.id === id);
  }

  function normalizeSlideTransition(id) {
    if (id === "slide") return "slide-left";
    return SLIDE_TRANSITIONS.some(t => t.id === id) ? id : "fade";
  }

  function isValidElementAnimation(id) {
    return ELEMENT_ANIMATIONS.some(a => a.id === id);
  }

  function getElementAnimationMeta(id) {
    return ELEMENT_ANIMATIONS.find(a => a.id === id) || ELEMENT_ANIMATIONS[0];
  }

  /* === Формы обрезки изображений (10 рамок / масок) === */
  const IMAGE_CLIP_SHAPES = [
    { id: "none", label: "Без обрезки", clipPath: "", borderRadius: "" },
    { id: "rounded", label: "Скруглённая", clipPath: "", borderRadius: "18px" },
    { id: "circle", label: "Круг", clipPath: "circle(50% at 50% 50%)", borderRadius: "" },
    { id: "ellipse", label: "Овал", clipPath: "ellipse(50% 50% at 50% 50%)", borderRadius: "" },
    { id: "diamond", label: "Ромб", clipPath: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)", borderRadius: "" },
    { id: "hexagon", label: "Шестиугольник", clipPath: "polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0% 50%)", borderRadius: "" },
    { id: "star", label: "Звезда", clipPath: "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)", borderRadius: "" },
    { id: "triangle", label: "Треугольник", clipPath: "polygon(50% 3%, 98% 97%, 2% 97%)", borderRadius: "" },
    { id: "arch", label: "Арка", clipPath: "", borderRadius: "50% 50% 0 0 / 42% 42% 0 0" },
    { id: "frame", label: "Рамка / Полароид", clipPath: "", borderRadius: "4px", isFrame: true }
  ];

  function getImageClipMeta(id) {
    return IMAGE_CLIP_SHAPES.find(s => s.id === id) || IMAGE_CLIP_SHAPES[0];
  }

  function resolveThemeColor(token, theme, fallback) {
    if (!token) return fallback !== undefined ? fallback : theme.text;
    if (token === "transparent") return "transparent";
    if (Object.prototype.hasOwnProperty.call(theme, token)) return theme[token];
    return token;
  }

  global.SCSSlidesThemes = {
    SLIDE_WIDTH,
    SLIDE_HEIGHT,
    SLIDE_SIZE_PRESETS,
    SLIDE_TRANSITIONS,
    ELEMENT_ANIMATIONS,
    IMAGE_CLIP_SHAPES,
    THEMES,
    FONT_FAMILIES,
    TEXT_STYLE_PRESETS,
    LAYOUTS,
    SHAPE_CATEGORIES,
    ALL_SHAPES_FLAT,
    SYMBOL_CATEGORIES: (global.SCSSymbols && global.SCSSymbols.categories) || [],
    getTheme,
    getImageClipMeta,
    isValidSlideTransition,
    normalizeSlideTransition,
    isValidElementAnimation,
    getElementAnimationMeta,
    getLayoutPreviewSvg,
    getShapeLabel,
    buildShapeSvg,
    resolveThemeColor,
    latexToJsExpr,
    createDefaultElement,
    createElementsForLayout
  };
})(window);
