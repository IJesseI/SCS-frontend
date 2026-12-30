/* SCS Presentations — Темы оформления, макеты слайдов и фабрики элементов */
(function (global) {
  const SLIDE_WIDTH = 960;
  const SLIDE_HEIGHT = 540;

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
      id: "academic-light",
      name: "Академическая",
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
      name: "Индиго Наука",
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
      id: "emerald-lab",
      name: "Лаборатория",
      badge: "STEM",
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
      name: "Классическая бумага",
      badge: "Доклад",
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

  const FONT_FAMILIES = [
    { label: "Inter", value: '"Inter", system-ui, sans-serif' },
    { label: "Montserrat", value: '"Montserrat", sans-serif' },
    { label: "Roboto", value: '"Roboto", sans-serif' },
    { label: "PT Serif", value: '"PT Serif", Georgia, serif' },
    { label: "Merriweather", value: '"Merriweather", Georgia, serif' },
    { label: "Playfair Display", value: '"Playfair Display", Georgia, serif' },
    { label: "Lora", value: '"Lora", Georgia, serif' },
    { label: "STIX Two Text", value: '"STIX Two Text", Georgia, serif' },
    { label: "JetBrains Mono", value: '"JetBrains Mono", monospace' },
    { label: "Fira Code", value: '"Fira Code", monospace' }
  ];

  const LAYOUTS = [
    { id: "title", name: "Титульный", desc: "Заголовок, подзаголовок и акцентная линия" },
    { id: "title-body", name: "Заголовок и текст", desc: "Классический слайд с тезисами" },
    { id: "two-columns", name: "2 колонки", desc: "Сравнение или текст + тезисы" },
    { id: "formula-focus", name: "Формула + вывод", desc: "Ключевая формула LaTeX и пояснения" },
    { id: "graph-split", name: "График + анализ", desc: "График функции y = f(x) и выводы" },
    { id: "section-header", name: "Раздел", desc: "Акцентный разделитель главы" },
    { id: "blank", name: "Пустой", desc: "Чистый холст 16:9" }
  ];

  const SYMBOL_CATEGORIES = [
    {
      name: "Операторы",
      items: [
        ["a/b", "\\frac{a}{b}"], ["√", "\\sqrt{x}"], ["xⁿ", "x^{n}"], ["xₙ", "x_{n}"],
        ["∑", "\\sum_{i=1}^{n}"], ["∏", "\\prod_{i=1}^{n}"], ["∫", "\\int_{a}^{b}"],
        ["lim", "\\lim_{x \\to \\infty}"], ["∂", "\\partial "], ["∇", "\\nabla "],
        ["∞", "\\infty "], ["±", "\\pm "], ["·", "\\cdot "], ["×", "\\times "]
      ]
    },
    {
      name: "Греческие",
      items: [
        ["α", "\\alpha "], ["β", "\\beta "], ["γ", "\\gamma "], ["δ", "\\delta "],
        ["ε", "\\varepsilon "], ["θ", "\\theta "], ["λ", "\\lambda "], ["μ", "\\mu "],
        ["π", "\\pi "], ["ρ", "\\rho "], ["σ", "\\sigma "], ["φ", "\\varphi "],
        ["ω", "\\omega "], ["Δ", "\\Delta "], ["Σ", "\\Sigma "], ["Ω", "\\Omega "]
      ]
    },
    {
      name: "Отношения",
      items: [
        ["=", "="], ["≠", "\\neq "], ["≈", "\\approx "], ["≡", "\\equiv "],
        ["≤", "\\le "], ["≥", "\\ge "], ["→", "\\to "], ["⇒", "\\Rightarrow "],
        ["⇔", "\\Leftrightarrow "], ["∈", "\\in "], ["⊂", "\\subseteq "],
        ["∀", "\\forall "], ["∃", "\\exists "], ["ℝ", "\\mathbb{R}"]
      ]
    },
    {
      name: "Блоки",
      items: [
        ["{⋮", "\\begin{cases} a_1 x + b_1 y = c_1 \\\\ a_2 x + b_2 y = c_2 \\end{cases}"],
        ["(∶)", "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}"],
        ["[∶]", "\\begin{bmatrix} 1 & 0 \\\\ 0 & 1 \\end{bmatrix}"],
        ["|x|", "\\left| x \\right|"],
        ["‖x‖", "\\left\\| x \\right\\|"],
        ["→v", "\\vec{v}"]
      ]
    }
  ];

  function getTheme(id) {
    return THEMES.find(t => t.id === id) || THEMES[0];
  }

  function latexToJsExpr(raw) {
    let s = String(raw || "").trim();
    if (!s) return "";
    s = s.replace(/^\$+|\$+$/g, "").replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, "");
    for (let i = 0; i < 4; i++) {
      s = s.replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1)/($2))");
    }
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, "sqrt($1)");
    s = s.replace(/\^\s*\{([^{}]*)\}/g, "**($1)");
    s = s.replace(/\^\s*([a-zA-Z0-9]+)/g, "**($1)");
    s = s.replace(/\\left\||\\right\|/g, "|");
    s = s.replace(/\|([^|]+)\|/g, "abs($1)");
    s = s.replace(/\\cdot|\\times/g, "*");
    s = s.replace(/\\pi\b/g, "PI");
    s = s.replace(/\\left|\\right/g, "");
    s = s.replace(/\\(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|exp|abs|floor|ceil)\b/g, "$1");
    s = s.replace(/\\ln\b/g, "log");
    s = s.replace(/\\log_?\{?10\}?/g, "log10");
    s = s.replace(/\{/g, "(").replace(/\}/g, ")");
    s = s.replace(/\b(sin|cos|tan|sqrt|log|log10|exp|abs)\s+\(/g, "$1(");
    return s;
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
          x: 200,
          y: 190,
          w: 560,
          h: 130,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fontSize: 30,
            color: null,
            bgColor: "surface",
            borderColor: "accent",
            borderWidth: 1,
            padding: 16,
            textAlign: "center"
          },
          data: {
            latex: "\\int_{0}^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}",
            caption: ""
          }
        };
        break;

      case "graph":
        base = {
          id,
          type: "graph",
          x: 470,
          y: 120,
          w: 430,
          h: 320,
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
            expr: "\\sin(x) + 0.3*x",
            title: "y = sin(x) + 0.3x",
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

      case "image":
        base = {
          id,
          type: "image",
          x: 260,
          y: 120,
          w: 440,
          h: 280,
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
          x: 340,
          y: 190,
          w: 240,
          h: 110,
          zIndex: 5,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fillColor: "accentSoft",
            strokeColor: "accent",
            strokeWidth: 2,
            color: null,
            fontSize: 18,
            fontWeight: 600,
            textAlign: "center"
          },
          data: {
            shapeKind: "rect", // rect | rounded | ellipse | line | arrow | callout
            label: ""
          }
        };
        break;

      case "table":
        base = {
          id,
          type: "table",
          x: 100,
          y: 150,
          w: 760,
          h: 230,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fontSize: 15,
            color: null,
            borderColor: "border",
            headerBg: "accentSoft"
          },
          data: {
            headerRow: true,
            cells: [
              ["Параметр", "Значение", "Единицы", "Примечание"],
              ["Скорость v", "12.4", "м/с", "Измерено"],
              ["Ускорение a", "2.1", "м/с²", "Среднее"],
              ["Погрешность δ", "±0.05", "%", "95% ДИ"]
            ]
          }
        };
        break;

      case "code":
        base = {
          id,
          type: "code",
          x: 120,
          y: 150,
          w: 720,
          h: 240,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fontSize: 15,
            bgColor: "codeBg",
            borderColor: "border",
            borderWidth: 1,
            color: "#e2e8f0",
            padding: 16
          },
          data: {
            language: "python",
            code: "import numpy as np\n\nx = np.linspace(-8, 8, 400)\ny = np.sin(x) + 0.3 * x\nprint(f'max(y) = {y.max():.3f}')"
          }
        };
        break;

      case "text":
      default:
        base = {
          id,
          type: "text",
          x: 120,
          y: 160,
          w: 440,
          h: 120,
          zIndex: 10,
          rotation: 0,
          opacity: 1,
          locked: false,
          style: {
            fontFamily: theme.bodyFont,
            fontSize: 22,
            fontWeight: 400,
            fontStyle: "normal",
            textDecoration: "none",
            textAlign: "left",
            lineHeight: 1.4,
            color: null,
            bgColor: "transparent",
            borderColor: "transparent",
            borderWidth: 0,
            padding: 10
          },
          data: {
            text: "Новый текстовый блок.\nПоддерживаются формулы вроде $E = mc^2$.",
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

  function createElementsForLayout(layoutId, themeInput, makeId) {
    const theme = typeof themeInput === "string" ? getTheme(themeInput) : (themeInput || THEMES[0]);
    const mk = (type, ov) => createDefaultElement(type, theme, makeId, ov);

    switch (layoutId) {
      case "title":
        return [
          mk("shape", {
            x: 72, y: 128, w: 84, h: 6, zIndex: 1,
            style: { fillColor: "accent", strokeColor: "transparent", strokeWidth: 0 },
            data: { shapeKind: "rect", label: "" }
          }),
          mk("text", {
            x: 72, y: 152, w: 816, h: 124, zIndex: 2,
            style: { fontFamily: theme.headingFont, fontSize: 44, fontWeight: 700, lineHeight: 1.15, padding: 4 },
            data: { text: "Заголовок научной презентации", role: "title" }
          }),
          mk("text", {
            x: 72, y: 286, w: 760, h: 78, zIndex: 3,
            style: { fontFamily: theme.bodyFont, fontSize: 22, fontWeight: 400, color: "muted", lineHeight: 1.4, padding: 4 },
            data: { text: "Подзаголовок, цель исследования или ключевой тезис выступления", role: "subtitle" }
          }),
          mk("text", {
            x: 72, y: 442, w: 500, h: 46, zIndex: 4,
            style: { fontFamily: theme.bodyFont, fontSize: 15, fontWeight: 500, color: "muted", padding: 4 },
            data: { text: "SCS Platform · Автор · 2026", role: "meta" }
          })
        ];

      case "title-body":
        return [
          mk("text", {
            x: 60, y: 40, w: 840, h: 62, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 32, fontWeight: 700, lineHeight: 1.2, padding: 4 },
            data: { text: "Основные положения исследования", role: "title" }
          }),
          mk("shape", {
            x: 60, y: 108, w: 840, h: 2, zIndex: 2,
            style: { fillColor: "border", strokeColor: "transparent", strokeWidth: 0 },
            data: { shapeKind: "rect", label: "" }
          }),
          mk("text", {
            x: 60, y: 132, w: 840, h: 348, zIndex: 3,
            style: { fontFamily: theme.bodyFont, fontSize: 21, lineHeight: 1.55, padding: 8 },
            data: {
              text: "- Первый ключевой тезис с пояснением задачи\n- Математическая зависимость прямо в тексте: $f(x) = \\alpha x^2 + \\beta$\n- Сравнение экспериментальных и теоретических результатов\n- Практические выводы и дальнейшие шаги",
              role: "body"
            }
          })
        ];

      case "two-columns":
        return [
          mk("text", {
            x: 60, y: 38, w: 840, h: 60, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 30, fontWeight: 700, padding: 4 },
            data: { text: "Сравнение подходов", role: "title" }
          }),
          mk("text", {
            x: 60, y: 118, w: 404, h: 368, zIndex: 2,
            style: { fontFamily: theme.bodyFont, fontSize: 19, lineHeight: 1.5, bgColor: "surface", borderColor: "border", borderWidth: 1, padding: 20 },
            data: {
              text: "**Классический метод**\n\n- Простая аналитическая модель\n- Низкие вычислительные затраты\n- Ограниченная точность при нелинейности",
              role: "body"
            }
          }),
          mk("text", {
            x: 496, y: 118, w: 404, h: 368, zIndex: 3,
            style: { fontFamily: theme.bodyFont, fontSize: 19, lineHeight: 1.5, bgColor: "surface", borderColor: "accent", borderWidth: 1, padding: 20 },
            data: {
              text: "**Предложенный метод**\n\n- Устойчивость на зашумлённых данных\n- Высокая точность аппроксимации\n- Масштабируется на многомерные задачи",
              role: "body"
            }
          })
        ];

      case "formula-focus":
        return [
          mk("text", {
            x: 60, y: 38, w: 840, h: 60, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 30, fontWeight: 700, padding: 4 },
            data: { text: "Ключевая математическая модель", role: "title" }
          }),
          mk("formula", {
            x: 110, y: 132, w: 740, h: 156, zIndex: 2,
            style: { fontSize: 32, bgColor: "surface", borderColor: "accent", borderWidth: 2, padding: 20 },
            data: {
              latex: "\\mathcal{L}(\\theta) = \\frac{1}{N} \\sum_{i=1}^{N} \\left( y_i - \\hat{y}_i(\\theta) \\right)^2 + \\lambda \\|\\theta\\|_2^2",
              caption: "Функция потерь с L2-регуляризацией"
            }
          }),
          mk("text", {
            x: 110, y: 318, w: 740, h: 165, zIndex: 3,
            style: { fontFamily: theme.bodyFont, fontSize: 19, lineHeight: 1.5, color: "muted", padding: 8 },
            data: {
              text: "- $N$ — объём обучающей выборки\n- $\\lambda > 0$ — коэффициент регуляризации Тихонова\n- Квадратичный штраф предотвращает переобучение модели",
              role: "body"
            }
          })
        ];

      case "graph-split":
        return [
          mk("text", {
            x: 56, y: 34, w: 848, h: 58, zIndex: 1,
            style: { fontFamily: theme.headingFont, fontSize: 30, fontWeight: 700, padding: 4 },
            data: { text: "Динамика функции и анализ графика", role: "title" }
          }),
          mk("text", {
            x: 56, y: 116, w: 376, h: 368, zIndex: 2,
            style: { fontFamily: theme.bodyFont, fontSize: 18, lineHeight: 1.55, bgColor: "surface", borderColor: "border", borderWidth: 1, padding: 18 },
            data: {
              text: "**Наблюдения**\n\n- Периодические колебания накладываются на линейный тренд\n- Формула кривой: $y = \\sin(x) + 0.3x$\n- Двойной клик по графику справа открывает редактор функции и диапазона осей",
              role: "body"
            }
          }),
          mk("graph", {
            x: 454, y: 116, w: 450, h: 368, zIndex: 3,
            data: {
              expr: "\\sin(x) + 0.3*x",
              title: "y = sin(x) + 0.3x",
              xmin: -8,
              xmax: 8,
              stepX: 2,
              stepY: 1,
              xLabel: "x",
              yLabel: "y",
              showTicks: true,
              lineColor: ""
            }
          })
        ];

      case "section-header":
        return [
          mk("shape", {
            x: 0, y: 0, w: 18, h: 540, zIndex: 1,
            style: { fillColor: "accent", strokeColor: "transparent", strokeWidth: 0 },
            data: { shapeKind: "rect", label: "" }
          }),
          mk("text", {
            x: 84, y: 170, w: 220, h: 40, zIndex: 2,
            style: { fontFamily: theme.bodyFont, fontSize: 14, fontWeight: 700, color: "accentText", padding: 4 },
            data: { text: "РАЗДЕЛ 01", role: "meta" }
          }),
          mk("text", {
            x: 84, y: 214, w: 780, h: 116, zIndex: 3,
            style: { fontFamily: theme.headingFont, fontSize: 44, fontWeight: 700, lineHeight: 1.15, padding: 4 },
            data: { text: "Название нового раздела", role: "title" }
          }),
          mk("text", {
            x: 84, y: 342, w: 680, h: 66, zIndex: 4,
            style: { fontFamily: theme.bodyFont, fontSize: 20, color: "muted", padding: 4 },
            data: { text: "Краткое описание вопросов, рассматриваемых в этой части", role: "subtitle" }
          })
        ];

      case "blank":
      default:
        return [];
    }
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
    THEMES,
    FONT_FAMILIES,
    LAYOUTS,
    SYMBOL_CATEGORIES,
    getTheme,
    resolveThemeColor,
    latexToJsExpr,
    createDefaultElement,
    createElementsForLayout
  };
})(window);
