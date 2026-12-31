/* SCS Platform — Quantors Core: логические, кардинальные, агрегационные и стохастические кванторы */
(function (global) {
  "use strict";

  const Q = (global.SCSQuantors = global.SCSQuantors || {});

  function toArray(domain) {
    if (Array.isArray(domain)) return domain;
    if (domain && typeof domain[Symbol.iterator] === "function") return Array.from(domain);
    throw new Error("Квантор ожидает итерируемую область определения (список / множество).");
  }

  /* === 1. Классические логические кванторы === */
  Q.forall = function (domain, pred) {
    const arr = toArray(domain);
    for (let i = 0; i < arr.length; i++) {
      if (!pred(arr[i], i)) return false;
    }
    return true;
  };

  Q.exists = function (domain, pred) {
    const arr = toArray(domain);
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) return true;
    }
    return false;
  };

  Q.not_exists = function (domain, pred) {
    return !Q.exists(domain, pred);
  };

  Q.exists_unique = function (domain, pred) {
    const arr = toArray(domain);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count > 1) return false;
      }
    }
    return count === 1;
  };

  /* === 2. Кардинальные кванторы численности === */
  Q.count_where = function (domain, pred) {
    const arr = toArray(domain);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) count++;
    }
    return count;
  };

  Q.at_least = function (domain, k, pred) {
    const arr = toArray(domain);
    const need = Math.max(0, Number(k) || 0);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count >= need) return true;
      }
    }
    return count >= need;
  };

  Q.exactly = function (domain, k, pred) {
    const arr = toArray(domain);
    const need = Math.max(0, Number(k) || 0);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count > need) return false;
      }
    }
    return count === need;
  };

  Q.most = function (domain, pred, threshold = 0.5) {
    const arr = toArray(domain);
    if (!arr.length) return false;
    return Q.count_where(arr, pred) / arr.length >= Number(threshold);
  };

  /* === 3. Взвешенные и агрегационные кванторы === */
  Q.filter = function (domain, pred) {
    const arr = toArray(domain);
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) out.push(arr[i]);
    }
    return out;
  };

  Q.sum = function (domain, fn, weightFn = null) {
    const arr = toArray(domain);
    let total = 0;
    for (let i = 0; i < arr.length; i++) {
      const w = weightFn ? Number(weightFn(arr[i], i)) : 1;
      const v = fn ? Number(fn(arr[i], i)) : Number(arr[i]);
      total += w * v;
    }
    return total;
  };

  Q.expect = function (domain, fn, weightFn = null) {
    const arr = toArray(domain);
    if (!arr.length) return 0;
    let wSum = 0;
    let vSum = 0;
    for (let i = 0; i < arr.length; i++) {
      const w = weightFn ? Number(weightFn(arr[i], i)) : 1;
      const v = fn ? Number(fn(arr[i], i)) : Number(arr[i]);
      wSum += w;
      vSum += w * v;
    }
    return wSum > 0 ? vSum / wSum : 0;
  };

  Q.variance = function (domain, fn, weightFn = null) {
    const arr = toArray(domain);
    if (arr.length < 2) return 0;
    const mu = Q.expect(arr, fn, weightFn);
    let wSum = 0;
    let acc = 0;
    for (let i = 0; i < arr.length; i++) {
      const w = weightFn ? Number(weightFn(arr[i], i)) : 1;
      const v = fn ? Number(fn(arr[i], i)) : Number(arr[i]);
      wSum += w;
      acc += w * (v - mu) * (v - mu);
    }
    return wSum > 0 ? acc / wSum : 0;
  };

  Q.quantile = function (domain, alpha = 0.5, fn = null) {
    const arr = toArray(domain);
    if (!arr.length) return 0;
    const vals = arr.map((x, i) => (fn ? Number(fn(x, i)) : Number(x))).sort((a, b) => a - b);
    const p = Math.max(0, Math.min(1, Number(alpha)));
    const pos = p * (vals.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return vals[lo];
    return vals[lo] + (vals[hi] - vals[lo]) * (pos - lo);
  };

  /* === 4. Вероятностные / стохастические кванторы === */
  Q.prob = function (samples, pred) {
    const arr = toArray(samples);
    if (!arr.length) return 0;
    return Q.count_where(arr, pred) / arr.length;
  };

  Q.sample = function (domain, rng = Math.random) {
    const arr = toArray(domain);
    if (!arr.length) throw new Error("sample(): пустая область определения.");
    return arr[Math.floor(rng() * arr.length)];
  };

  Q.almost_all = function (samples, pred, eps = 0.05) {
    return Q.prob(samples, pred) >= 1 - Math.max(0, Math.min(1, Number(eps)));
  };
})(window);
