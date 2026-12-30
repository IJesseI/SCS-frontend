/* SCS Shared — Единый рендерер графиков y = f(x) и конвертер LaTeX → JS (для editor.html и presentations/slides.html) */
(function (global) {
  function latexToJsExpr(raw) {
    let s = String(raw || "").trim();
    if (!s) return "";
    s = s.replace(/^\$+|\$+$/g, "").replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, "");
    for (let i = 0; i < 4; i++) {
      s = s.replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1)/($2))");
      s = s.replace(/\\sqrt\s*\[([^\]]+)\]\s*\{([^{}]*)\}/g, "pow(($2), 1/($1))");
      s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, "sqrt($1)");
    }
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
    s = s.replace(/\b(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|sqrt|cbrt|log|log10|log2|ln|exp|abs|floor|ceil|pow)\s+\(/g, "$1(");
    // Неявное умножение: 2x, 2(x+1), (x+1)(x-1), (x+1)2, x(x+1), x sin(x)
    s = s.replace(/(\d)(?![eE][+-]?\d)\s*([a-zA-Z(])/g, "$1*$2");
    s = s.replace(/\)\s*([a-zA-Z0-9(])/g, ")*$1");
    s = s.replace(/\b(x|PI|e)\s*\(/g, "$1*(");
    s = s.replace(/\b(x|PI)\s+(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|sqrt|cbrt|log|log10|log2|ln|exp|abs|pow)\b/g, "$1*$2");
    return s;
  }

  function formatTickVal(v) {
    if (Math.abs(v) < 1e-9) return "0";
    return Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
  }

  function renderToCanvas(canvas, data, theme, dprOverride) {
    if (!canvas) return;
    const dpr = dprOverride || Math.min(2, global.devicePixelRatio || 1);
    const cssW = Math.max(80, Math.round(canvas.clientWidth || Number(canvas.getAttribute("width")) || 420));
    const cssH = Math.max(60, Math.round(canvas.clientHeight || Number(canvas.getAttribute("height")) || 260));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = cssW;
    const h = cssH;
    const bg = (theme && theme.graphBg) || "#0b1220";
    const gridColor = (theme && theme.graphGrid) || "#1e293b";
    const axisColor = (theme && theme.graphAxis) || "#64748b";
    const tickColor = (theme && theme.graphTick) || "#94a3b8";
    const lineColor = (data && data.lineColor) || (theme && theme.graphLine) || "#6366f1";
    const textColor = (theme && theme.text) || "#e2e8f0";

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const rawExpr = String((data && data.expr) || "").trim();
    const jsExpr = latexToJsExpr(rawExpr);
    const xmin = Number.isFinite(Number(data && data.xmin)) ? Number(data.xmin) : -10;
    const xmax = Number.isFinite(Number(data && data.xmax)) ? Number(data.xmax) : 10;
    const stepX = Math.max(0.05, Number(data && data.stepX) || 2);
    const stepY = Math.max(0.05, Number(data && data.stepY) || 1);
    const xLabel = String((data && data.xLabel) || "x").trim();
    const yLabel = String((data && data.yLabel) || "y").trim();
    const showTicks = !data || data.showTicks !== false;

    if (!jsExpr || xmax <= xmin || typeof global.compileSafeMath !== "function") {
      ctx.fillStyle = tickColor;
      ctx.font = "12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Введите корректную функцию y = f(x)", w / 2, h / 2);
      return;
    }

    let fn;
    try {
      fn = global.compileSafeMath(jsExpr);
    } catch (err) {
      ctx.fillStyle = "#f87171";
      ctx.font = "12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`Ошибка выражения: ${err.message}`, w / 2, h / 2);
      return;
    }

    const samples = [];
    let ymin = Infinity;
    let ymax = -Infinity;
    const steps = Math.max(160, Math.round(w));
    for (let i = 0; i <= steps; i++) {
      const x = xmin + (i / steps) * (xmax - xmin);
      let y;
      try { y = Number(fn(x)); } catch { y = NaN; }
      if (Number.isFinite(y) && Math.abs(y) > 1e6) y = NaN;
      samples.push({ x, y });
      if (Number.isFinite(y)) {
        if (y < ymin) ymin = y;
        if (y > ymax) ymax = y;
      }
    }

    if (!Number.isFinite(ymin) || !Number.isFinite(ymax)) {
      ctx.fillStyle = tickColor;
      ctx.font = "12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Нет конечных значений на заданном интервале", w / 2, h / 2);
      return;
    }
    if (Math.abs(ymax - ymin) < 1e-6) { ymin -= 1; ymax += 1; }
    const pad = (ymax - ymin) * 0.14;
    ymin -= pad;
    ymax += pad;

    const toX = (x) => ((x - xmin) / (xmax - xmin)) * w;
    const toY = (y) => h - ((y - ymin) / (ymax - ymin)) * h;
    const ox = xmin <= 0 && xmax >= 0 ? toX(0) : 28;
    const oy = ymin <= 0 && ymax >= 0 ? toY(0) : h - 22;

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    const maxLines = 120;
    const effStepX = (xmax - xmin) / stepX > maxLines ? (xmax - xmin) / 20 : stepX;
    const effStepY = (ymax - ymin) / stepY > maxLines ? (ymax - ymin) / 14 : stepY;

    const startX = Math.ceil(xmin / effStepX) * effStepX;
    for (let x = startX; x <= xmax + 1e-9; x += effStepX) {
      const px = toX(x);
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    }
    const startY = Math.ceil(ymin / effStepY) * effStepY;
    for (let y = startY; y <= ymax + 1e-9; y += effStepY) {
      const py = toY(y);
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
    }

    ctx.strokeStyle = axisColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w, oy); ctx.stroke();

    if (showTicks) {
      ctx.strokeStyle = tickColor;
      ctx.fillStyle = tickColor;
      ctx.font = "10px Inter, system-ui, sans-serif";
      ctx.lineWidth = 1;
      ctx.textAlign = "center";
      for (let x = startX; x <= xmax + 1e-9; x += effStepX) {
        if (Math.abs(x) < 1e-6 && xmin <= 0 && xmax >= 0) continue;
        const px = toX(x);
        ctx.beginPath(); ctx.moveTo(px, oy - 3.5); ctx.lineTo(px, oy + 3.5); ctx.stroke();
        ctx.fillText(formatTickVal(x), px, Math.min(h - 4, oy + 13));
      }
      ctx.textAlign = "right";
      for (let y = startY; y <= ymax + 1e-9; y += effStepY) {
        if (Math.abs(y) < 1e-6 && ymin <= 0 && ymax >= 0) continue;
        const py = toY(y);
        ctx.beginPath(); ctx.moveTo(ox - 3.5, py); ctx.lineTo(ox + 3.5, py); ctx.stroke();
        ctx.fillText(formatTickVal(y), Math.max(24, ox - 6), py + 3);
      }
    }

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let started = false;
    let prevPy = null;
    for (const pt of samples) {
      if (!Number.isFinite(pt.y)) {
        started = false;
        prevPy = null;
        continue;
      }
      const px = toX(pt.x);
      const py = toY(pt.y);
      if (prevPy !== null && Math.abs(py - prevPy) > h * 0.85) started = false;
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevPy = py;
    }
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = 'italic 13px "Cambria Math", Georgia, serif';
    ctx.textAlign = "right";
    ctx.fillText(xLabel, w - 8, Math.min(h - 8, Math.max(16, oy - 7)));
    ctx.textAlign = "left";
    ctx.fillText(yLabel, Math.min(w - 36, Math.max(8, ox + 7)), 15);
  }

  global.SCSGraph = {
    latexToJsExpr,
    formatTickVal,
    renderToCanvas
  };
})(window);
