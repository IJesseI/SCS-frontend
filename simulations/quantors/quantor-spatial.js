/* SCS Platform — Quantors Spatial: окрестности, метрический шар, ближайший сосед, диаметр, градиент и лапласиан */
(function (global) {
  "use strict";

  const Q = (global.SCSQuantors = global.SCSQuantors || {});

  function readGrid(grid, x, y, wrap = true) {
    const w = grid.width;
    const h = grid.height;
    const data = grid._data || grid;
    let nx = x;
    let ny = y;
    if (wrap) {
      nx = ((nx % w) + w) % w;
      ny = ((ny % h) + h) % h;
    } else if (nx < 0 || nx >= w || ny < 0 || ny >= h) {
      return 0;
    }
    return data[ny * w + nx] || 0;
  }

  // Окрестность Мура (8 соседей) или фон Неймана (4 соседа)
  Q.neighbors = function (grid, x, y, opts = {}) {
    const mode = opts.mode || "moore"; // "moore" | "von_neumann"
    const wrap = opts.wrap !== false;
    const dirs = mode === "von_neumann"
      ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
      : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    return dirs.map(([dx, dy]) => readGrid(grid, x + dx, y + dy, wrap));
  };

  function toList(domain) {
    if (Array.isArray(domain)) return domain;
    if (domain && domain.__scsType === "MathSet" && typeof domain.toArray === "function") return domain.toArray();
    return Array.from(domain || []);
  }

  // Ближайший элемент из множества S к точке x (Хотеллинг, Салоп, кластеризация)
  Q.nearest = function (point, candidates, distFn) {
    const arr = toList(candidates);
    if (!arr.length) return null;
    const metric = distFn || ((a, b) => Math.abs(Number(a) - Number(b)));
    return Q.argmin(candidates && candidates.__scsType === "MathSet" && candidates.isContinuous ? candidates : arr, (c) => metric(point, c));
  };

  // Замкнутый метрический шар B_r(p) = {x ∈ S | d(p, x) <= r}
  Q.ball = function (point, radius, candidates, distFn) {
    const arr = toList(candidates);
    const r = Math.max(0, Number(radius) || 0);
    const metric = distFn || ((a, b) => Math.abs(Number(a) - Number(b)));
    return arr.filter((c) => metric(point, c) <= r);
  };

  // Диаметр множества diam(S) = sup_{x, y ∈ S} d(x, y)
  Q.diameter = function (domain, distFn) {
    if (domain && domain.__scsType === "MathSet" && !domain.isFinite && (!Number.isFinite(domain.boundLo) || !Number.isFinite(domain.boundHi))) {
      return Infinity;
    }
    const arr = toList(domain);
    if (arr.length < 2) return 0;
    if (!distFn) {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < arr.length; i++) {
        const v = Number(arr[i]);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      return Math.max(0, hi - lo);
    }
    let best = 0;
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const d = Number(distFn(arr[i], arr[j]));
        if (d > best) best = d;
      }
    }
    return best;
  };

  // Дискретный градиент ∇f(x, y)
  Q.grad = function (grid, x, y, wrap = true) {
    const gx = (readGrid(grid, x + 1, y, wrap) - readGrid(grid, x - 1, y, wrap)) * 0.5;
    const gy = (readGrid(grid, x, y + 1, wrap) - readGrid(grid, x, y - 1, wrap)) * 0.5;
    return { gx, gy, norm: Math.hypot(gx, gy) };
  };

  // Дискретный лапласиан Δf(x, y)
  Q.laplacian = function (grid, x, y, wrap = true) {
    const c = readGrid(grid, x, y, wrap);
    const up = readGrid(grid, x, y - 1, wrap);
    const dn = readGrid(grid, x, y + 1, wrap);
    const lt = readGrid(grid, x - 1, y, wrap);
    const rt = readGrid(grid, x + 1, y, wrap);
    return (up + dn + lt + rt) - 4 * c;
  };
})(window);
