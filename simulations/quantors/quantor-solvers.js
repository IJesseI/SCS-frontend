/* SCS Platform — Quantors Solvers: оптимизация, неподвижная точка (Fix) и темпоральные кванторы (G, F, X, U) */
(function (global) {
  "use strict";

  const Q = (global.SCSQuantors = global.SCSQuantors || {});

  /* === 1. Кванторы оптимизации (дискретная область или 1D-интервал [lo, hi]) === */
  function isInterval(domain) {
    return domain && !Array.isArray(domain) && typeof domain.lo === "number" && typeof domain.hi === "number";
  }

  function optimize1D(lo, hi, fn, isMax, steps = 64) {
    let bestX = lo;
    let bestVal = fn(lo);
    const n = Math.max(8, Math.min(500, Math.round(steps)));
    for (let i = 1; i <= n; i++) {
      const x = lo + ((hi - lo) * i) / n;
      const v = fn(x);
      if (isMax ? v > bestVal : v < bestVal) {
        bestVal = v;
        bestX = x;
      }
    }
    // Локальное уточнение вокруг найденной точки
    const dx = (hi - lo) / n;
    let l = Math.max(lo, bestX - dx);
    let r = Math.min(hi, bestX + dx);
    for (let k = 0; k < 20; k++) {
      const m1 = l + (r - l) / 3;
      const m2 = r - (r - l) / 3;
      const v1 = fn(m1);
      const v2 = fn(m2);
      if (isMax ? v1 < v2 : v1 > v2) l = m1;
      else r = m2;
    }
    const xOpt = (l + r) / 2;
    return { x: xOpt, value: fn(xOpt) };
  }

  function optimizeOver(domain, fn, isMax) {
    if (isInterval(domain)) {
      return optimize1D(domain.lo, domain.hi, fn, isMax, domain.steps || 64);
    }
    const arr = Array.isArray(domain) ? domain : Array.from(domain || []);
    if (!arr.length) throw new Error("Квантор оптимизации получил пустую область определения.");
    let bestX = arr[0];
    let bestVal = Number(fn(arr[0], 0));
    for (let i = 1; i < arr.length; i++) {
      const v = Number(fn(arr[i], i));
      if (isMax ? v > bestVal : v < bestVal) {
        bestVal = v;
        bestX = arr[i];
      }
    }
    return { x: bestX, value: bestVal };
  }

  Q.argmax = (domain, fn) => optimizeOver(domain, fn, true).x;
  Q.argmin = (domain, fn) => optimizeOver(domain, fn, false).x;
  Q.max_of = (domain, fn) => optimizeOver(domain, fn, true).value;
  Q.min_of = (domain, fn) => optimizeOver(domain, fn, false).value;

  // Наилучший ответ (Best Response) игрока i при фиксированных действиях остальных
  Q.best_response = function (strategyDomain, payoffFn, othersStrategies) {
    return Q.argmax(strategyDomain, (si) => payoffFn(si, othersStrategies));
  };

  /* === 2. Квантор неподвижной точки: Fix(T) === */
  Q.fix = function (initialState, operator, opts = {}) {
    const maxIter = Math.max(1, Math.min(2000, Number(opts.maxIter ?? 80)));
    const tol = Math.max(1e-12, Number(opts.tol ?? 1e-4));
    const damping = Math.max(0.05, Math.min(1, Number(opts.damping ?? 0.7)));

    const dist = (a, b) => {
      if (typeof a === "number" && typeof b === "number") return Math.abs(a - b);
      if (Array.isArray(a) && Array.isArray(b)) {
        let m = 0;
        for (let i = 0; i < Math.min(a.length, b.length); i++) m = Math.max(m, dist(a[i], b[i]));
        return m;
      }
      return JSON.stringify(a) === JSON.stringify(b) ? 0 : Infinity;
    };

    const blend = (a, b) => {
      if (typeof a === "number" && typeof b === "number") return a * (1 - damping) + b * damping;
      if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => blend(v, b[i]));
      return b;
    };

    let state = initialState;
    for (let it = 1; it <= maxIter; it++) {
      const target = operator(state, it);
      const next = blend(state, target);
      const err = dist(state, next);
      state = next;
      if (err <= tol) {
        return { state, converged: true, iterations: it, error: err };
      }
    }
    return { state, converged: false, iterations: maxIter, error: null };
  };

  /* === 3. Темпоральные кванторы (LTL по траектории состояний) === */
  Q.globally = function (trajectory, pred) {
    return Q.forall(trajectory, pred);
  };

  Q.finally = function (trajectory, pred) {
    return Q.exists(trajectory, pred);
  };

  Q.next = function (trajectory, t, pred) {
    if (!Array.isArray(trajectory) || t + 1 >= trajectory.length) return false;
    return Boolean(pred(trajectory[t + 1], t + 1));
  };

  Q.until = function (trajectory, predP, predQ) {
    const arr = Array.isArray(trajectory) ? trajectory : [];
    for (let i = 0; i < arr.length; i++) {
      if (predQ(arr[i], i)) return true;
      if (!predP(arr[i], i)) return false;
    }
    return false;
  };
})(window);
