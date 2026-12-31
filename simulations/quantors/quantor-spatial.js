/* SCS Platform — Quantors Spatial: окрестности, ближайший сосед, градиент и лапласиан */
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
      nx = (nx + w) % w;
      ny = (ny + h) % h;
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

  // Ближайший элемент из множества S к точке x (Хотеллинг, Салоп, кластеризация)
  Q.nearest = function (point, candidates, distFn) {
    const arr = Array.isArray(candidates) ? candidates : Array.from(candidates || []);
    if (!arr.length) return null;
    const metric = distFn || ((a, b) => Math.abs(Number(a) - Number(b)));
    return Q.argmin(arr, (c) => metric(point, c));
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
